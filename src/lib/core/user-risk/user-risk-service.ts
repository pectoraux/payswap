/**
 * UserRiskService — user fraud protection
 *
 * Tracks false claims, chargebacks, disputes, fraud signals.
 * If claim rejected: user gets reputation reduction, claim restrictions, higher verification.
 *
 * Risk levels: LOW → MEDIUM → HIGH → BANNED
 * Restrictions: NONE → LIMITED → RESTRICTED → BLOCKED
 */

import { db } from "../../db";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const USER_RISK_EVENTS = {
  RISK_INCREASED: "user_risk.increased",
  USER_BLOCKED: "user_risk.blocked",
  CLAIM_RESTRICTED: "user_risk.claim_restricted",
} as const;

function toInfo(row: {
  id: string; userId: string; falseClaims: number; chargebacks: number; disputes: number;
  fraudSignals: number; riskScore: number; riskLevel: string; claimRestrictionLevel: string;
  verificationRequired: string; totalClaimsFiled: number; approvedClaims: number; rejectedClaims: number;
  lastUpdated: Date; createdAt: Date;
}) {
  return {
    id: row.id,
    userId: row.userId,
    falseClaims: row.falseClaims,
    chargebacks: row.chargebacks,
    disputes: row.disputes,
    fraudSignals: row.fraudSignals,
    riskScore: row.riskScore,
    riskLevel: row.riskLevel,
    claimRestrictionLevel: row.claimRestrictionLevel,
    verificationRequired: row.verificationRequired,
    totalClaimsFiled: row.totalClaimsFiled,
    approvedClaims: row.approvedClaims,
    rejectedClaims: row.rejectedClaims,
    lastUpdated: row.lastUpdated.toISOString(),
  };
}

export class UserRiskService {
  async getOrCreate(userId: string) {
    let profile = await db.userRiskProfile.findUnique({ where: { userId } });
    if (!profile) {
      profile = await db.userRiskProfile.create({ data: { userId } });
    }
    return toInfo(profile);
  }

  async getById(id: string) {
    const row = await db.userRiskProfile.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async getByUserId(userId: string) {
    return this.getOrCreate(userId);
  }

  async list(filters?: { riskLevel?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.riskLevel) where.riskLevel = filters.riskLevel;
    const rows = await db.userRiskProfile.findMany({ where, orderBy: { riskScore: "desc" }, take: 100 });
    return rows.map(toInfo);
  }

  /**
   * Record a claim filed by the user.
   */
  async recordClaimFiled(userId: string) {
    const profile = await this.getOrCreate(userId);
    await db.userRiskProfile.update({
      where: { userId },
      data: { totalClaimsFiled: { increment: 1 }, lastUpdated: new Date() },
    });
  }

  /**
   * Record an approved claim (user was right).
   */
  async recordClaimApproved(userId: string) {
    const profile = await this.getOrCreate(userId);
    await db.userRiskProfile.update({
      where: { userId },
      data: {
        approvedClaims: { increment: 1 },
        // Slightly reduce risk score for legitimate claims
        riskScore: Math.max(0, profile.riskScore - 2),
        lastUpdated: new Date(),
      },
    });
  }

  /**
   * Record a rejected claim (potential false claim).
   */
  async recordClaimRejected(userId: string) {
    const profile = await this.getOrCreate(userId);
    const newFalseClaims = profile.falseClaims + 1;
    const newRejected = profile.rejectedClaims + 1;
    const newRiskScore = Math.min(100, profile.riskScore + 20);

    // Determine new risk level + restrictions
    let riskLevel = "LOW";
    let restrictionLevel = "NONE";
    let verificationRequired = "BASIC";

    if (newRiskScore >= 80) {
      riskLevel = "BANNED";
      restrictionLevel = "BLOCKED";
      verificationRequired = "FULL";
    } else if (newRiskScore >= 60) {
      riskLevel = "HIGH";
      restrictionLevel = "RESTRICTED";
      verificationRequired = "ENHANCED";
    } else if (newRiskScore >= 30) {
      riskLevel = "MEDIUM";
      restrictionLevel = "LIMITED";
      verificationRequired = "ENHANCED";
    }

    await db.userRiskProfile.update({
      where: { userId },
      data: {
        falseClaims: newFalseClaims,
        rejectedClaims: newRejected,
        riskScore: newRiskScore,
        riskLevel,
        claimRestrictionLevel: restrictionLevel,
        verificationRequired,
        lastUpdated: new Date(),
      },
    });

    const bus = getEventBus();
    if (riskLevel === "BANNED") {
      await bus.publish(USER_RISK_EVENTS.USER_BLOCKED, { userId, riskScore: newRiskScore }, { userId });
    }
    if (restrictionLevel !== "NONE") {
      await bus.publish(USER_RISK_EVENTS.CLAIM_RESTRICTED, { userId, restrictionLevel }, { userId });
    }

    await auditService.log({
      action: "user_risk.claim_rejected",
      resource: "user_risk_profile",
      metadata: { userId, falseClaims: newFalseClaims, riskScore: newRiskScore, riskLevel, restrictionLevel },
    });

    return { riskScore: newRiskScore, riskLevel, restrictionLevel };
  }

  /**
   * Record a chargeback.
   */
  async recordChargeback(userId: string) {
    const profile = await this.getOrCreate(userId);
    const newRiskScore = Math.min(100, profile.riskScore + 10);
    await db.userRiskProfile.update({
      where: { userId },
      data: { chargebacks: { increment: 1 }, riskScore: newRiskScore, lastUpdated: new Date() },
    });
  }

  /**
   * Record a fraud signal.
   */
  async recordFraudSignal(userId: string) {
    const profile = await this.getOrCreate(userId);
    const newRiskScore = Math.min(100, profile.riskScore + 15);
    await db.userRiskProfile.update({
      where: { userId },
      data: { fraudSignals: { increment: 1 }, riskScore: newRiskScore, lastUpdated: new Date() },
    });

    const bus = getEventBus();
    await bus.publish(USER_RISK_EVENTS.RISK_INCREASED, { userId, riskScore: newRiskScore }, { userId });
  }

  /**
   * Check if a user can file a claim.
   */
  async canFileClaim(userId: string): Promise<{ canFile: boolean; reason: string }> {
    const profile = await this.getOrCreate(userId);
    if (profile.claimRestrictionLevel === "BLOCKED") {
      return { canFile: false, reason: "User is blocked from filing claims" };
    }
    if (profile.claimRestrictionLevel === "RESTRICTED" && profile.totalClaimsFiled > 10) {
      return { canFile: false, reason: "User has reached claim limit due to restrictions" };
    }
    return { canFile: true, reason: "OK" };
  }
}

export const userRiskService = new UserRiskService();
export { USER_RISK_EVENTS };
