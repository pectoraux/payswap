/**
 * MerchantReserveContributionService
 *
 * Merchants voluntarily contribute settlement capacity (10%, 25%, 50% of volume).
 * They earn: routing fees, liquidity rewards, better FX pricing, reputation.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { ReserveSourceType, ContributionStatus, type ReserveContributionInfo } from "../../packages/shared/m3";
import { virtualReserveNetworkService } from "../virtual-reserve/virtual-reserve-service";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const M3_EVENTS = {
  CONTRIBUTION_CREATED: "merchant_contribution.created",
  CONTRIBUTION_UPDATED: "merchant_contribution.updated",
  CONTRIBUTION_WITHDRAWN: "merchant_contribution.withdrawn",
  REWARDS_ACCRUED: "merchant_contribution.rewards_accrued",
} as const;

function toInfo(row: {
  id: string; merchantId: string; currency: string; percentage: number;
  lockedAmount: string; availableAmount: string; status: string;
  rewardsEarned: string; routingFeesEarned: string;
}): ReserveContributionInfo {
  return {
    id: row.id,
    merchantId: row.merchantId,
    currency: row.currency,
    percentage: row.percentage,
    lockedAmount: row.lockedAmount,
    availableAmount: row.availableAmount,
    status: row.status as ContributionStatus,
    rewardsEarned: row.rewardsEarned,
    routingFeesEarned: row.routingFeesEarned,
  };
}

export interface ContributeInput {
  merchantId: string;
  currency: string;
  percentage: number; // 0-1
  amount: string; // initial contribution
}

export class MerchantReserveContributionService {
  /**
   * Create a contribution. Also creates a MERCHANT_CONTRIBUTED virtual reserve.
   */
  async contribute(input: ContributeInput): Promise<ReserveContributionInfo> {
    if (input.percentage < 0 || input.percentage > 1) throw new Error("Percentage must be 0-1");

    // Create the virtual reserve backing this contribution
    const virtualReserve = await virtualReserveNetworkService.create({
      sourceType: ReserveSourceType.MERCHANT_CONTRIBUTED,
      merchantId: input.merchantId,
      currency: input.currency,
      availableBalance: input.amount,
      totalCapacity: input.amount,
      reputationScore: 80, // merchants start with decent reputation
      riskScore: 15,
      complianceScore: 75,
    });

    const row = await db.reserveContribution.create({
      data: {
        merchantId: input.merchantId,
        currency: input.currency,
        percentage: input.percentage,
        lockedAmount: input.amount,
        availableAmount: input.amount,
        status: ContributionStatus.ACTIVE,
      },
    });

    const info = toInfo(row);
    const bus = getEventBus();
    await bus.publish(M3_EVENTS.CONTRIBUTION_CREATED, info, { contributionId: row.id, virtualReserveId: virtualReserve.id });

    await auditService.log({
      action: "merchant_contribution.created",
      resource: "reserve_contribution",
      metadata: { contributionId: row.id, merchantId: input.merchantId, percentage: input.percentage, amount: input.amount, virtualReserveId: virtualReserve.id },
    });

    return info;
  }

  async getById(id: string): Promise<ReserveContributionInfo | null> {
    const row = await db.reserveContribution.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async getByMerchant(merchantId: string): Promise<ReserveContributionInfo[]> {
    const rows = await db.reserveContribution.findMany({ where: { merchantId }, orderBy: { createdAt: "desc" } });
    return rows.map(toInfo);
  }

  async list(filters?: { status?: ContributionStatus }): Promise<ReserveContributionInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.status) where.status = filters.status;
    const rows = await db.reserveContribution.findMany({ where, orderBy: { createdAt: "desc" } });
    return rows.map(toInfo);
  }

  /**
   * Update contribution percentage (e.g., from 10% to 25%).
   */
  async updatePercentage(id: string, percentage: number, additionalAmount?: string): Promise<ReserveContributionInfo> {
    if (percentage < 0 || percentage > 1) throw new Error("Percentage must be 0-1");
    const row = await db.reserveContribution.findUnique({ where: { id } });
    if (!row) throw new Error("Contribution not found");

    const data: Record<string, unknown> = { percentage };
    if (additionalAmount) {
      data.lockedAmount = String(Number(row.lockedAmount) + Number(additionalAmount));
      data.availableAmount = String(Number(row.availableAmount) + Number(additionalAmount));
    }

    const updated = await db.reserveContribution.update({ where: { id }, data });
    const bus = getEventBus();
    await bus.publish(M3_EVENTS.CONTRIBUTION_UPDATED, toInfo(updated), { contributionId: id });
    return toInfo(updated);
  }

  /**
   * Pause contribution (stop participating in routing).
   */
  async pause(id: string): Promise<ReserveContributionInfo> {
    const updated = await db.reserveContribution.update({ where: { id }, data: { status: ContributionStatus.PAUSED } });
    return toInfo(updated);
  }

  /**
   * Withdraw contribution (funds returned to merchant).
   */
  async withdraw(id: string): Promise<ReserveContributionInfo> {
    const row = await db.reserveContribution.findUnique({ where: { id } });
    if (!row) throw new Error("Contribution not found");
    if (Number(row.lockedAmount) > Number(row.availableAmount)) {
      throw new Error("Cannot withdraw: some funds are locked in active settlements");
    }

    const updated = await db.reserveContribution.update({
      where: { id },
      data: { status: ContributionStatus.WITHDRAWN, availableAmount: "0" },
    });

    const bus = getEventBus();
    await bus.publish(M3_EVENTS.CONTRIBUTION_WITHDRAWN, toInfo(updated), { contributionId: id });
    await auditService.log({ action: "merchant_contribution.withdrawn", resource: "reserve_contribution", metadata: { contributionId: id, merchantId: row.merchantId } });
    return toInfo(updated);
  }

  /**
   * Accrue rewards to a contribution (called after settlement).
   */
  async accrueRewards(id: string, routingFee: string, liquidityReward: string): Promise<ReserveContributionInfo> {
    const row = await db.reserveContribution.findUnique({ where: { id } });
    if (!row) throw new Error("Contribution not found");

    const updated = await db.reserveContribution.update({
      where: { id },
      data: {
        routingFeesEarned: String(Number(row.routingFeesEarned) + Number(routingFee)),
        rewardsEarned: String(Number(row.rewardsEarned) + Number(liquidityReward)),
      },
    });

    const bus = getEventBus();
    await bus.publish(M3_EVENTS.REWARDS_ACCRUED, { contributionId: id, routingFee, liquidityReward }, { contributionId: id });
    return toInfo(updated);
  }

  /**
   * Aggregate stats across all contributions.
   */
  async getOverview() {
    const contributions = await this.list({ status: ContributionStatus.ACTIVE });
    let totalLocked = 0;
    let totalAvailable = 0;
    let totalRewards = 0;
    const byCurrency: Record<string, { locked: number; available: number }> = {};

    for (const c of contributions) {
      totalLocked += Number(c.lockedAmount);
      totalAvailable += Number(c.availableAmount);
      totalRewards += Number(c.rewardsEarned) + Number(c.routingFeesEarned);
      if (!byCurrency[c.currency]) byCurrency[c.currency] = { locked: 0, available: 0 };
      byCurrency[c.currency].locked += Number(c.lockedAmount);
      byCurrency[c.currency].available += Number(c.availableAmount);
    }

    return {
      activeContributions: contributions.length,
      totalLocked: String(totalLocked),
      totalAvailable: String(totalAvailable),
      totalRewardsEarned: String(totalRewards),
      byCurrency,
    };
  }
}

export const merchantReserveContributionService = new MerchantReserveContributionService();
export { M3_EVENTS as CONTRIBUTION_EVENTS };
