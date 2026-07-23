/**
 * CollateralRiskEngine — dynamic collateral ratio calculation
 *
 * Formula: capacity = lockedCollateral × collateralRatio
 *
 * Dynamic ratio based on:
 *   - provider reputation (0-100)
 *   - transaction history
 *   - fraud score (0-100, higher = riskier)
 *   - settlement success rate (0-1)
 *   - PSP connection
 *   - verification level
 *   - community risk
 *
 * New provider: ~50%
 * Trusted provider: ~90%
 * Exceptional provider: ~95%
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import type { CollateralPolicyInfo } from "../../packages/shared/m5";

export interface RiskFactors {
  reputationScore: number; // 0-100
  verificationStatus: string; // NONE | BASIC | FULL | ENHANCED
  fraudScore: number; // 0-100, higher = riskier
  settlementSuccessRate: number; // 0-1
  hasPspConnection?: boolean;
  transactionHistoryCount?: number;
  communityRiskAdjustment?: number; // -0.1 to +0.1
}

export class CollateralRiskEngine {
  /**
   * Calculate the dynamic collateral ratio (0.5 - 0.95).
   */
  async calculateRatio(factors: RiskFactors): Promise<number> {
    // Start with policy default
    const policy = await this.getActivePolicy();
    let ratio = policy.defaultRatio;

    // New providers start at minimum
    if (factors.reputationScore < 20 && factors.transactionHistoryCount === 0) {
      return policy.minimumRatio;
    }

    // Reputation: each 10 points above 50 increases ratio by 4%
    if (factors.reputationScore > 50) {
      ratio += ((factors.reputationScore - 50) / 10) * 0.04;
    } else if (factors.reputationScore < 50) {
      ratio -= ((50 - factors.reputationScore) / 10) * 0.04;
    }

    // Verification level
    const verificationBonus: Record<string, number> = {
      NONE: 0,
      BASIC: 0.05,
      FULL: 0.1,
      ENHANCED: 0.15,
    };
    ratio += verificationBonus[factors.verificationStatus] ?? 0;

    // Settlement success rate
    if (factors.settlementSuccessRate > 0.98) ratio += 0.05;
    else if (factors.settlementSuccessRate > 0.95) ratio += 0.03;
    else if (factors.settlementSuccessRate < 0.9 && factors.settlementSuccessRate > 0) ratio -= 0.05;

    // PSP connection
    if (factors.hasPspConnection) ratio += 0.03;

    // Transaction history
    if ((factors.transactionHistoryCount ?? 0) > 100) ratio += 0.03;
    else if ((factors.transactionHistoryCount ?? 0) > 10) ratio += 0.01;

    // Fraud score: high fraud decreases ratio
    if (factors.fraudScore > 50) ratio -= (factors.fraudScore - 50) / 100;
    else if (factors.fraudScore > 20) ratio -= 0.02;

    // Community risk adjustment
    if (factors.communityRiskAdjustment) ratio += factors.communityRiskAdjustment;

    // Clamp to policy bounds
    return Math.max(policy.minimumRatio, Math.min(policy.maximumRatio, ratio));
  }

  /**
   * Calculate capacity: lockedCollateral × ratio
   */
  async calculateCapacity(lockedCollateral: string, factors: RiskFactors): Promise<{ capacity: string; ratio: number }> {
    const ratio = await this.calculateRatio(factors);
    const capacity = Math.floor(Number(lockedCollateral) * ratio);
    return { capacity: String(capacity), ratio };
  }

  /**
   * Get the active collateral policy.
   */
  async getActivePolicy(): Promise<CollateralPolicyInfo> {
    let policy = await db.collateralPolicy.findFirst({ where: { isActive: true } });
    if (!policy) {
      // Create default policy
      policy = await db.collateralPolicy.create({
        data: {
          name: "default",
          minimumRatio: 0.5,
          maximumRatio: 0.95,
          defaultRatio: 0.9,
          riskFactors: safeJsonStringify({ newProviderRatio: 0.5, trustedProviderRatio: 0.9, exceptionalRatio: 0.95 }),
          description: "Default collateral policy",
          isActive: true,
        },
      });
    }
    return {
      id: policy.id,
      name: policy.name,
      minimumRatio: policy.minimumRatio,
      maximumRatio: policy.maximumRatio,
      defaultRatio: policy.defaultRatio,
      riskFactors: parseJsonField(policy.riskFactors, {}),
      isActive: policy.isActive,
      effectiveDate: policy.effectiveDate.toISOString(),
    };
  }

  /**
   * Update or create a collateral policy.
   */
  async setPolicy(input: {
    name: string;
    minimumRatio: number;
    maximumRatio: number;
    defaultRatio: number;
    riskFactors?: Record<string, unknown>;
    description?: string;
  }): Promise<CollateralPolicyInfo> {
    const existing = await db.collateralPolicy.findUnique({ where: { name: input.name } });
    const data = {
      minimumRatio: input.minimumRatio,
      maximumRatio: input.maximumRatio,
      defaultRatio: input.defaultRatio,
      riskFactors: safeJsonStringify(input.riskFactors ?? {}),
      description: input.description ?? "",
      isActive: true,
      effectiveDate: new Date(),
    };
    const policy = existing
      ? await db.collateralPolicy.update({ where: { name: input.name }, data })
      : await db.collateralPolicy.create({ data: { name: input.name, ...data } });
    return {
      id: policy.id,
      name: policy.name,
      minimumRatio: policy.minimumRatio,
      maximumRatio: policy.maximumRatio,
      defaultRatio: policy.defaultRatio,
      riskFactors: parseJsonField(policy.riskFactors, {}),
      isActive: policy.isActive,
      effectiveDate: policy.effectiveDate.toISOString(),
    };
  }
}

export const collateralRiskEngine = new CollateralRiskEngine();
