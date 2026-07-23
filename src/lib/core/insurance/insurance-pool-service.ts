/**
 * InsurancePoolService — protocol-wide insurance reserve
 *
 * Sources: protocol fees, merchant contributions, community rewards, governance funding.
 * Used only when provider collateral is insufficient.
 *
 * Compensation priority: Provider collateral → Insurance pool → Emergency reserve
 */

import { db } from "../../db";
import { type InsurancePoolInfo } from "../../packages/shared/m6";
import { getInsuranceContract } from "../security/smart-contracts";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const INSURANCE_EVENTS = {
  INSURANCE_CONTRIBUTED: "insurance.contributed",
  INSURANCE_USED: "insurance.used",
  INSURANCE_DEPLETED: "insurance.depleted",
} as const;

function toInfo(row: {
  id: string; currency: string; totalBalance: string; reservedBalance: string;
  availableBalance: string; minThreshold: string; targetBalance: string; isActive: boolean;
}): InsurancePoolInfo {
  return {
    id: row.id,
    currency: row.currency,
    totalBalance: row.totalBalance,
    reservedBalance: row.reservedBalance,
    availableBalance: row.availableBalance,
    minThreshold: row.minThreshold,
    targetBalance: row.targetBalance,
    isActive: row.isActive,
  };
}

export class InsurancePoolService {
  /**
   * Get or create an insurance pool for a currency.
   */
  async getOrCreate(currency: string): Promise<InsurancePoolInfo> {
    let pool = await db.insurancePool.findUnique({ where: { currency } });
    if (!pool) {
      pool = await db.insurancePool.create({ data: { currency } });
    }
    return toInfo(pool);
  }

  /**
   * Contribute to the insurance pool.
   */
  async contribute(input: { currency: string; amount: string; source: string; sourceId?: string; description?: string }): Promise<InsurancePoolInfo> {
    const pool = await this.getOrCreate(input.currency);

    // Call insurance contract (mock)
    const contract = getInsuranceContract("mock");
    await contract.contribute({ amount: input.amount, currency: input.currency, source: input.source });

    const newTotal = String(Number(pool.totalBalance) + Number(input.amount));
    const newAvailable = String(Number(pool.availableBalance) + Number(input.amount));

    const updated = await db.insurancePool.update({
      where: { id: pool.id },
      data: { totalBalance: newTotal, availableBalance: newAvailable, lastUpdated: new Date() },
    });

    await db.insuranceContribution.create({
      data: {
        insurancePoolId: pool.id,
        source: input.source,
        sourceId: input.sourceId ?? null,
        amount: input.amount,
        currency: input.currency,
        description: input.description ?? "",
      },
    });

    const bus = getEventBus();
    await bus.publish(INSURANCE_EVENTS.INSURANCE_CONTRIBUTED, { poolId: pool.id, amount: input.amount, source: input.source }, { poolId: pool.id });
    await auditService.log({ action: "insurance.contributed", resource: "insurance_pool", metadata: { poolId: pool.id, amount: input.amount, source: input.source } });

    return toInfo(updated);
  }

  /**
   * Use insurance to compensate a user (when provider collateral is insufficient).
   */
  async useForCompensation(input: { currency: string; amount: string; claimId: string }): Promise<{ used: boolean; remaining: string; pool: InsurancePoolInfo }> {
    const pool = await this.getOrCreate(input.currency);
    const available = Number(pool.availableBalance);
    const amount = Number(input.amount);

    if (available < amount) {
      const bus = getEventBus();
      await bus.publish(INSURANCE_EVENTS.INSURANCE_DEPLETED, { poolId: pool.id, needed: input.amount, available: pool.availableBalance }, { poolId: pool.id });
      return { used: false, remaining: pool.availableBalance, pool };
    }

    // Call insurance contract
    const contract = getInsuranceContract("mock");
    const { remaining } = await contract.withdraw({ amount: input.amount, currency: input.currency, claimId: input.claimId });

    const newAvailable = String(available - amount);
    const newTotal = String(Number(pool.totalBalance) - amount);
    const updated = await db.insurancePool.update({
      where: { id: pool.id },
      data: { totalBalance: newTotal, availableBalance: newAvailable, lastUpdated: new Date() },
    });

    const bus = getEventBus();
    await bus.publish(INSURANCE_EVENTS.INSURANCE_USED, { poolId: pool.id, amount: input.amount, claimId: input.claimId }, { poolId: pool.id });
    await auditService.log({ action: "insurance.used", resource: "insurance_pool", metadata: { poolId: pool.id, amount: input.amount, claimId: input.claimId } });

    return { used: true, remaining, pool: toInfo(updated) };
  }

  async getByCurrency(currency: string): Promise<InsurancePoolInfo | null> {
    const row = await db.insurancePool.findUnique({ where: { currency } });
    return row ? toInfo(row) : null;
  }

  async list(): Promise<InsurancePoolInfo[]> {
    const rows = await db.insurancePool.findMany();
    return rows.map(toInfo);
  }

  async getContributions(poolId: string) {
    const contributions = await db.insuranceContribution.findMany({ where: { insurancePoolId: poolId }, orderBy: { createdAt: "desc" } });
    return contributions.map((c) => ({
      id: c.id,
      source: c.source,
      sourceId: c.sourceId,
      amount: c.amount,
      currency: c.currency,
      description: c.description,
      createdAt: c.createdAt.toISOString(),
    }));
  }

  async getStats() {
    const pools = await this.list();
    let totalBalance = 0;
    let totalAvailable = 0;
    let totalReserved = 0;
    for (const p of pools) {
      totalBalance += Number(p.totalBalance);
      totalAvailable += Number(p.availableBalance);
      totalReserved += Number(p.reservedBalance);
    }
    return {
      poolCount: pools.length,
      totalBalance: String(totalBalance),
      totalAvailable: String(totalAvailable),
      totalReserved: String(totalReserved),
      pools,
    };
  }
}

export const insurancePoolService = new InsurancePoolService();
export { INSURANCE_EVENTS };
