/**
 * CollateralManagementService
 *
 * Manages collateral positions backing virtual reserves.
 * Default: maxExposure = collateral × 90%
 * But dynamic based on: reputation, verification status, PSP connection,
 * transaction history, fraud score, settlement success rate.
 *
 * New provider: ~100% collateral requirement
 * Trusted provider: ~60% collateral requirement
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import type { CollateralPositionInfo } from "../../packages/shared/m3";
import { auditService } from "../audit/audit-service";

export interface CreateCollateralInput {
  liquidityProviderId?: string;
  merchantId?: string;
  currency: string;
  collateralAmount: string;
  reputationScore?: number;
  verificationStatus?: string;
  fraudScore?: number;
  settlementSuccessRate?: number;
}

function toInfo(row: {
  id: string; liquidityProviderId: string | null; merchantId: string | null; currency: string;
  collateralAmount: string; maxExposure: string; collateralRatio: number; currentExposure: string;
  status: string; reputationScore: number; verificationStatus: string; fraudScore: number; settlementSuccessRate: number;
}): CollateralPositionInfo {
  return {
    id: row.id,
    liquidityProviderId: row.liquidityProviderId,
    merchantId: row.merchantId,
    currency: row.currency,
    collateralAmount: row.collateralAmount,
    maxExposure: row.maxExposure,
    collateralRatio: row.collateralRatio,
    currentExposure: row.currentExposure,
    status: row.status,
    reputationScore: row.reputationScore,
    verificationStatus: row.verificationStatus,
    fraudScore: row.fraudScore,
    settlementSuccessRate: row.settlementSuccessRate,
  };
}

export class CollateralManagementService {
  /**
   * Calculate dynamic collateral ratio based on provider trust factors.
   * Returns a value between 0.5 (trusted) and 1.0 (untrusted).
   */
  calculateDynamicRatio(factors: {
    reputationScore: number; // 0-100
    verificationStatus: string; // NONE | BASIC | FULL | ENHANCED
    fraudScore: number; // 0-100, higher = riskier
    settlementSuccessRate: number; // 0-1
    hasPspConnection?: boolean;
    transactionHistoryCount?: number;
  }): number {
    let ratio = 1.0; // start at 100% (full collateral required)

    // Reputation: each 10 points above 50 reduces ratio by 4%
    if (factors.reputationScore > 50) {
      ratio -= ((factors.reputationScore - 50) / 10) * 0.04;
    }

    // Verification: FULL/ENHANCED reduces ratio
    const verificationBonus: Record<string, number> = {
      NONE: 0,
      BASIC: 0.05,
      FULL: 0.15,
      ENHANCED: 0.2,
    };
    ratio -= verificationBonus[factors.verificationStatus] ?? 0;

    // Settlement success rate: high success reduces ratio
    if (factors.settlementSuccessRate > 0.95) ratio -= 0.1;
    else if (factors.settlementSuccessRate > 0.9) ratio -= 0.05;

    // PSP connection: connected providers are more trusted
    if (factors.hasPspConnection) ratio -= 0.05;

    // Transaction history: seasoned providers are trusted
    if ((factors.transactionHistoryCount ?? 0) > 100) ratio -= 0.05;
    else if ((factors.transactionHistoryCount ?? 0) > 10) ratio -= 0.02;

    // Fraud score: high fraud INCREASES ratio (more collateral needed)
    if (factors.fraudScore > 50) ratio += (factors.fraudScore - 50) / 100;

    // Clamp between 0.5 and 1.0
    return Math.max(0.5, Math.min(1.0, ratio));
  }

  async create(input: CreateCollateralInput): Promise<CollateralPositionInfo> {
    const reputation = input.reputationScore ?? 0;
    const verification = input.verificationStatus ?? "NONE";
    const fraud = input.fraudScore ?? 0;
    const successRate = input.settlementSuccessRate ?? 0;

    const ratio = this.calculateDynamicRatio({
      reputationScore: reputation,
      verificationStatus: verification,
      fraudScore: fraud,
      settlementSuccessRate: successRate,
    });

    const collateral = Number(input.collateralAmount);
    const maxExposure = String(Math.floor(collateral * ratio));

    const row = await db.collateralPosition.create({
      data: {
        liquidityProviderId: input.liquidityProviderId ?? null,
        merchantId: input.merchantId ?? null,
        currency: input.currency,
        collateralAmount: input.collateralAmount,
        maxExposure,
        collateralRatio: ratio,
        currentExposure: "0",
        status: "LOCKED",
        reputationScore: reputation,
        verificationStatus: verification,
        fraudScore: fraud,
        settlementSuccessRate: successRate,
      },
    });

    await auditService.log({
      action: "collateral.locked",
      resource: "collateral_position",
      metadata: { positionId: row.id, collateralAmount: input.collateralAmount, ratio, maxExposure },
    });

    return toInfo(row);
  }

  async getById(id: string): Promise<CollateralPositionInfo | null> {
    const row = await db.collateralPosition.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async list(filters?: { liquidityProviderId?: string; merchantId?: string }): Promise<CollateralPositionInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.liquidityProviderId) where.liquidityProviderId = filters.liquidityProviderId;
    if (filters?.merchantId) where.merchantId = filters.merchantId;
    const rows = await db.collateralPosition.findMany({ where, orderBy: { createdAt: "desc" } });
    return rows.map(toInfo);
  }

  /**
   * Increase exposure on a collateral position (when liquidity is reserved).
   */
  async increaseExposure(id: string, amount: string): Promise<CollateralPositionInfo> {
    const row = await db.collateralPosition.findUnique({ where: { id } });
    if (!row) throw new Error("Collateral position not found");

    const newExposure = Number(row.currentExposure) + Number(amount);
    if (newExposure > Number(row.maxExposure)) {
      throw new Error(`Collateral limit exceeded: ${newExposure} > ${row.maxExposure}`);
    }

    const updated = await db.collateralPosition.update({
      where: { id },
      data: { currentExposure: String(newExposure) },
    });
    return toInfo(updated);
  }

  /**
   * Decrease exposure (when settlement completes or releases).
   */
  async decreaseExposure(id: string, amount: string): Promise<CollateralPositionInfo> {
    const row = await db.collateralPosition.findUnique({ where: { id } });
    if (!row) throw new Error("Collateral position not found");
    const newExposure = Math.max(0, Number(row.currentExposure) - Number(amount));
    const updated = await db.collateralPosition.update({
      where: { id },
      data: { currentExposure: String(newExposure) },
    });
    return toInfo(updated);
  }

  /**
   * Release collateral (when provider offboards or withdraws).
   */
  async release(id: string): Promise<CollateralPositionInfo> {
    const row = await db.collateralPosition.findUnique({ where: { id } });
    if (!row) throw new Error("Collateral position not found");
    if (Number(row.currentExposure) > 0) throw new Error("Cannot release: exposure outstanding");

    const updated = await db.collateralPosition.update({
      where: { id },
      data: { status: "RELEASED" },
    });

    await auditService.log({ action: "collateral.released", resource: "collateral_position", metadata: { positionId: id } });
    return toInfo(updated);
  }

  /**
   * Update trust factors and recalculate ratio.
   */
  async updateTrustFactors(id: string, factors: {
    reputationScore?: number;
    verificationStatus?: string;
    fraudScore?: number;
    settlementSuccessRate?: number;
  }): Promise<CollateralPositionInfo> {
    const row = await db.collateralPosition.findUnique({ where: { id } });
    if (!row) throw new Error("Collateral position not found");

    const merged = {
      reputationScore: factors.reputationScore ?? row.reputationScore,
      verificationStatus: factors.verificationStatus ?? row.verificationStatus,
      fraudScore: factors.fraudScore ?? row.fraudScore,
      settlementSuccessRate: factors.settlementSuccessRate ?? row.settlementSuccessRate,
    };

    const newRatio = this.calculateDynamicRatio(merged);
    const newMaxExposure = String(Math.floor(Number(row.collateralAmount) * newRatio));

    const updated = await db.collateralPosition.update({
      where: { id },
      data: {
        reputationScore: merged.reputationScore,
        verificationStatus: merged.verificationStatus,
        fraudScore: merged.fraudScore,
        settlementSuccessRate: merged.settlementSuccessRate,
        collateralRatio: newRatio,
        maxExposure: newMaxExposure,
      },
    });

    await auditService.log({
      action: "collateral.trust_updated",
      resource: "collateral_position",
      metadata: { positionId: id, newRatio, newMaxExposure },
    });

    return toInfo(updated);
  }
}

export const collateralManagementService = new CollateralManagementService();
