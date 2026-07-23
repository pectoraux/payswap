/**
 * ReputationService — multi-entity reputation scoring
 *
 * Entities: User, Merchant, Liquidity Provider, Community, Application
 *
 * Score components: transaction success, fraud history, settlement speed,
 * chargebacks, disputes, verification, liquidity reliability.
 *
 * Tiers: NEW → BRONZE → SILVER → GOLD → PLATINUM
 */

import { db } from "../../db";
import { ReputationTier, type ReputationScoreInfo } from "../../packages/shared/m5";
import { auditService } from "../audit/audit-service";

function toInfo(row: {
  id: string; entityType: string; entityId: string; transactionSuccess: number;
  fraudHistory: number; settlementSpeed: number; chargebackRate: number;
  disputeRate: number; verificationLevel: number; liquidityReliability: number;
  overallScore: number; tier: string; transactionCount: number; lastUpdated: Date;
}): ReputationScoreInfo {
  return {
    id: row.id,
    entityType: row.entityType,
    entityId: row.entityId,
    transactionSuccess: row.transactionSuccess,
    fraudHistory: row.fraudHistory,
    settlementSpeed: row.settlementSpeed,
    chargebackRate: row.chargebackRate,
    disputeRate: row.disputeRate,
    verificationLevel: row.verificationLevel,
    liquidityReliability: row.liquidityReliability,
    overallScore: row.overallScore,
    tier: row.tier as ReputationTier,
    transactionCount: row.transactionCount,
    lastUpdated: row.lastUpdated.toISOString(),
  };
}

export interface ReputationUpdate {
  transactionSuccess?: number;
  fraudHistory?: number;
  settlementSpeed?: number;
  chargebackRate?: number;
  disputeRate?: number;
  verificationLevel?: number;
  liquidityReliability?: number;
  transactionCountDelta?: number;
}

export class ReputationService {
  /**
   * Get or create a reputation score for an entity.
   */
  async getOrCreate(entityType: string, entityId: string, communityProviderId?: string): Promise<ReputationScoreInfo> {
    const existing = await db.reputationScore.findUnique({
      where: { entityType_entityId: { entityType, entityId } },
    });
    if (existing) return toInfo(existing);

    const created = await db.reputationScore.create({
      data: {
        entityType,
        entityId,
        communityProviderId: communityProviderId ?? null,
        transactionSuccess: 0,
        fraudHistory: 100,
        settlementSpeed: 0,
        chargebackRate: 0,
        disputeRate: 0,
        verificationLevel: 0,
        liquidityReliability: 0,
        overallScore: 0,
        tier: ReputationTier.NEW,
        transactionCount: 0,
      },
    });

    return toInfo(created);
  }

  async getById(id: string): Promise<ReputationScoreInfo | null> {
    const row = await db.reputationScore.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async getByEntity(entityType: string, entityId: string): Promise<ReputationScoreInfo | null> {
    const row = await db.reputationScore.findUnique({
      where: { entityType_entityId: { entityType, entityId } },
    });
    return row ? toInfo(row) : null;
  }

  async list(filters?: { entityType?: string; tier?: ReputationTier; minScore?: number }): Promise<ReputationScoreInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.entityType) where.entityType = filters.entityType;
    if (filters?.tier) where.tier = filters.tier;
    if (filters?.minScore) where.overallScore = { gte: filters.minScore };
    const rows = await db.reputationScore.findMany({ where, orderBy: { overallScore: "desc" }, take: 100 });
    return rows.map(toInfo);
  }

  /**
   * Update reputation score and recalculate overall + tier.
   */
  async update(entityType: string, entityId: string, update: ReputationUpdate): Promise<ReputationScoreInfo> {
    const current = await this.getOrCreate(entityType, entityId);
    const row = await db.reputationScore.findUnique({ where: { id: current.id } });
    if (!row) throw new Error("Reputation score not found");

    // Merge updates
    const newScores = {
      transactionSuccess: update.transactionSuccess ?? row.transactionSuccess,
      fraudHistory: update.fraudHistory ?? row.fraudHistory,
      settlementSpeed: update.settlementSpeed ?? row.settlementSpeed,
      chargebackRate: update.chargebackRate ?? row.chargebackRate,
      disputeRate: update.disputeRate ?? row.disputeRate,
      verificationLevel: update.verificationLevel ?? row.verificationLevel,
      liquidityReliability: update.liquidityReliability ?? row.liquidityReliability,
    };

    // Calculate overall score (weighted average)
    const overallScore = Math.round(
      newScores.transactionSuccess * 0.25 +
      newScores.fraudHistory * 0.2 +
      newScores.settlementSpeed * 0.15 +
      (100 - Math.min(100, newScores.chargebackRate * 10)) * 0.1 +
      (100 - Math.min(100, newScores.disputeRate * 10)) * 0.1 +
      newScores.verificationLevel * 0.1 +
      newScores.liquidityReliability * 0.1
    );

    // Determine tier
    const tier = this.calculateTier(overallScore, row.transactionCount + (update.transactionCountDelta ?? 0));

    const updated = await db.reputationScore.update({
      where: { id: current.id },
      data: {
        ...newScores,
        overallScore,
        tier,
        transactionCount: row.transactionCount + (update.transactionCountDelta ?? 0),
        lastUpdated: new Date(),
      },
    });

    await auditService.log({
      action: "reputation.updated",
      resource: "reputation_score",
      metadata: { entityType, entityId, overallScore, tier },
    });

    return toInfo(updated);
  }

  /**
   * Record a successful transaction (increases reputation).
   */
  async recordSuccess(entityType: string, entityId: string, settlementSpeedScore: number): Promise<ReputationScoreInfo> {
    const current = await this.getOrCreate(entityType, entityId);
    const newSuccessRate = Math.min(100, current.transactionSuccess + 1);
    const newSpeed = Math.min(100, Math.max(current.settlementSpeed, settlementSpeedScore));
    const newReliability = Math.min(100, current.liquidityReliability + 1);

    return this.update(entityType, entityId, {
      transactionSuccess: newSuccessRate,
      settlementSpeed: newSpeed,
      liquidityReliability: newReliability,
      transactionCountDelta: 1,
    });
  }

  /**
   * Record a fraud event (decreases reputation).
   */
  async recordFraud(entityType: string, entityId: string, fraudScoreIncrease: number): Promise<ReputationScoreInfo> {
    const current = await this.getOrCreate(entityType, entityId);
    const newFraud = Math.max(0, current.fraudHistory - fraudScoreIncrease);
    return this.update(entityType, entityId, { fraudHistory: newFraud });
  }

  private calculateTier(score: number, transactionCount: number): ReputationTier {
    if (transactionCount < 5) return ReputationTier.NEW;
    if (score >= 90) return ReputationTier.PLATINUM;
    if (score >= 75) return ReputationTier.GOLD;
    if (score >= 60) return ReputationTier.SILVER;
    if (score >= 40) return ReputationTier.BRONZE;
    return ReputationTier.NEW;
  }
}

export const reputationService = new ReputationService();
