/**
 * EscrowService — manages collateral escrow positions
 *
 * Splits collateral into:
 *   - Operational collateral (determines transaction capacity)
 *   - Insurance collateral (reserved exclusively for user compensation)
 *
 * Collateral cannot be withdrawn while obligations remain outstanding.
 */

import { db } from "../../db";
import { EscrowStatus, type CollateralEscrowInfo } from "../../packages/shared/m6";
import { getEscrowContract } from "../security/smart-contracts";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const M6_EVENTS = {
  COLLATERAL_LOCKED: "escrow.collateral_locked",
  COLLATERAL_RELEASED: "escrow.collateral_released",
  COLLATERAL_FROZEN: "escrow.collateral_frozen",
  COLLATERAL_SLASHED: "escrow.collateral_slashed",
} as const;

function toInfo(row: {
  id: string; providerId: string; providerType: string; currency: string;
  operationalCollateral: string; insuranceCollateral: string; totalCollateral: string;
  collateralRatio: number; maxCapacity: string; status: string; network: string;
  escrowAddress: string | null; lockedAt: Date; releasedAt: Date | null;
}): CollateralEscrowInfo {
  return {
    id: row.id,
    providerId: row.providerId,
    providerType: row.providerType,
    currency: row.currency,
    operationalCollateral: row.operationalCollateral,
    insuranceCollateral: row.insuranceCollateral,
    totalCollateral: row.totalCollateral,
    collateralRatio: row.collateralRatio,
    maxCapacity: row.maxCapacity,
    status: row.status as EscrowStatus,
    network: row.network,
    escrowAddress: row.escrowAddress,
    lockedAt: row.lockedAt.toISOString(),
    releasedAt: row.releasedAt ? row.releasedAt.toISOString() : null,
  };
}

export interface DepositInput {
  providerId: string;
  providerType?: string;
  currency: string;
  totalAmount: string;
  operationalPercentage?: number; // default 0.9 (90% operational, 10% insurance)
  collateralRatio?: number; // default 0.9
  network?: string;
}

export class EscrowService {
  /**
   * Deposit collateral into escrow. Splits into operational + insurance.
   */
  async deposit(input: DepositInput): Promise<CollateralEscrowInfo> {
    const operationalPct = input.operationalPercentage ?? 0.9;
    const total = Number(input.totalAmount);
    const operational = String(Math.floor(total * operationalPct));
    const insurance = String(total - Number(operational));
    const ratio = input.collateralRatio ?? 0.9;
    const maxCapacity = String(Math.floor(Number(operational) * ratio));
    const network = input.network ?? "mock";

    // Call the escrow contract (mock)
    const contract = getEscrowContract(network);
    const { escrowAddress, txHash } = await contract.deposit({
      providerId: input.providerId,
      amount: input.totalAmount,
      currency: input.currency,
      split: { operational, insurance },
    });

    const row = await db.collateralEscrow.create({
      data: {
        providerId: input.providerId,
        providerType: input.providerType ?? "COMMUNITY",
        currency: input.currency,
        operationalCollateral: operational,
        insuranceCollateral: insurance,
        totalCollateral: input.totalAmount,
        collateralRatio: ratio,
        maxCapacity,
        status: EscrowStatus.ACTIVE,
        network,
        escrowAddress,
      },
    });

    // Create exposure record
    await db.providerExposure.create({
      data: {
        providerId: input.providerId,
        escrowId: row.id,
        currency: input.currency,
        maxExposure: maxCapacity,
        availableCapacity: maxCapacity,
      },
    });

    const info = toInfo(row);
    const bus = getEventBus();
    await bus.publish(M6_EVENTS.COLLATERAL_LOCKED, info, { escrowId: row.id, txHash });
    await auditService.log({ action: "escrow.deposited", resource: "collateral_escrow", metadata: { escrowId: row.id, providerId: input.providerId, total: input.totalAmount, operational, insurance, txHash } });

    return info;
  }

  async getById(id: string): Promise<CollateralEscrowInfo | null> {
    const row = await db.collateralEscrow.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async getByProvider(providerId: string): Promise<CollateralEscrowInfo[]> {
    const rows = await db.collateralEscrow.findMany({ where: { providerId }, orderBy: { createdAt: "desc" } });
    return rows.map(toInfo);
  }

  async list(filters?: { status?: EscrowStatus }): Promise<CollateralEscrowInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.status) where.status = filters.status;
    const rows = await db.collateralEscrow.findMany({ where, orderBy: { createdAt: "desc" } });
    return rows.map(toInfo);
  }

  /**
   * Freeze escrow (when fraud detected).
   */
  async freeze(id: string, reason: string): Promise<CollateralEscrowInfo> {
    const escrow = await db.collateralEscrow.findUnique({ where: { id } });
    if (!escrow) throw new Error("Escrow not found");

    const contract = getEscrowContract(escrow.network);
    if (escrow.escrowAddress) {
      await contract.freeze(escrow.escrowAddress);
    }

    const updated = await db.collateralEscrow.update({ where: { id }, data: { status: EscrowStatus.FROZEN } });
    const bus = getEventBus();
    await bus.publish(M6_EVENTS.COLLATERAL_FROZEN, { escrowId: id, reason }, { escrowId: id });
    await auditService.log({ action: "escrow.frozen", resource: "collateral_escrow", metadata: { escrowId: id, reason } });
    return toInfo(updated);
  }

  /**
   * Slash a percentage of collateral.
   */
  async slash(id: string, percentage: number, reason: string): Promise<{ slashedAmount: string; escrow: CollateralEscrowInfo }> {
    const escrow = await db.collateralEscrow.findUnique({ where: { id } });
    if (!escrow) throw new Error("Escrow not found");

    const slashAmount = Math.floor(Number(escrow.totalCollateral) * percentage);
    const newOperational = String(Math.max(0, Number(escrow.operationalCollateral) - Math.floor(slashAmount * 0.9)));
    const newInsurance = String(Math.max(0, Number(escrow.insuranceCollateral) - Math.floor(slashAmount * 0.1)));
    const newTotal = String(Number(newOperational) + Number(newInsurance));
    const newCapacity = String(Math.floor(Number(newOperational) * escrow.collateralRatio));

    const contract = getEscrowContract(escrow.network);
    if (escrow.escrowAddress) {
      await contract.slash({ escrowAddress: escrow.escrowAddress, percentage });
    }

    const updated = await db.collateralEscrow.update({
      where: { id },
      data: {
        operationalCollateral: newOperational,
        insuranceCollateral: newInsurance,
        totalCollateral: newTotal,
        maxCapacity: newCapacity,
        status: percentage >= 1.0 ? EscrowStatus.SLASHED : escrow.status,
      },
    });

    const bus = getEventBus();
    await bus.publish(M6_EVENTS.COLLATERAL_SLASHED, { escrowId: id, slashedAmount: String(slashAmount), percentage, reason }, { escrowId: id });
    await auditService.log({ action: "escrow.slashed", resource: "collateral_escrow", metadata: { escrowId: id, slashedAmount: String(slashAmount), percentage, reason } });

    return { slashedAmount: String(slashAmount), escrow: toInfo(updated) };
  }

  /**
   * Release escrow (when provider withdraws after all obligations settle).
   */
  async release(id: string): Promise<CollateralEscrowInfo> {
    const escrow = await db.collateralEscrow.findUnique({ where: { id } });
    if (!escrow) throw new Error("Escrow not found");

    // Check no outstanding exposure
    const exposure = await db.providerExposure.findFirst({ where: { escrowId: id } });
    if (exposure && Number(exposure.currentExposure) > 0) {
      throw new Error("Cannot release: outstanding exposure");
    }

    const contract = getEscrowContract(escrow.network);
    if (escrow.escrowAddress) {
      await contract.withdraw({ escrowAddress: escrow.escrowAddress, amount: escrow.totalCollateral });
    }

    const updated = await db.collateralEscrow.update({
      where: { id },
      data: { status: EscrowStatus.RELEASED, releasedAt: new Date() },
    });

    const bus = getEventBus();
    await bus.publish(M6_EVENTS.COLLATERAL_RELEASED, { escrowId: id }, { escrowId: id });
    await auditService.log({ action: "escrow.released", resource: "collateral_escrow", metadata: { escrowId: id } });
    return toInfo(updated);
  }
}

export const escrowService = new EscrowService();
export { M6_EVENTS as ESCROW_EVENTS };
