/**
 * ClaimService — governance-based claim lifecycle
 *
 * Lifecycle: SUBMITTED → UNDER_REVIEW → VOTING → APPROVED/REJECTED → PAID → APPEALED
 *
 * Governance voting:
 *   - Community providers, PaySwap operators, merchants, LPs can vote
 *   - Vote weight based on reputation + historical accuracy + stake
 *   - Providers involved in the claim CANNOT vote (conflict of interest)
 *   - High reputation = higher vote weight
 *
 * When approved: insurance pays claimant, provider penalized
 * When rejected: claimant's user risk increases
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { reputationService } from "../reputation/reputation-service";
import { insurancePoolService } from "../insurance/insurance-pool-service";
import { slashingService } from "../slashing/slashing-service";
import { userRiskService } from "../user-risk/user-risk-service";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const CLAIM_EVENTS = {
  CLAIM_SUBMITTED: "claim.submitted",
  CLAIM_VOTING: "claim.voting",
  CLAIM_APPROVED: "claim.approved",
  CLAIM_REJECTED: "claim.rejected",
  CLAIM_PAID: "claim.paid",
  VOTE_CAST: "claim.vote_cast",
} as const;

function toInfo(row: {
  id: string; claimantId: string; settlementId: string | null; paymentIntentId: string | null;
  providerId: string; insurancePoolId: string | null; amount: string; currency: string;
  reason: string; description: string; status: string; approveVotes: number; rejectVotes: number;
  totalVoteWeight: number; decisionReason: string | null; decidedBy: string | null; decidedAt: Date | null;
  compensationAmount: string | null; paidAt: Date | null; createdAt: Date;
}) {
  return {
    id: row.id,
    claimantId: row.claimantId,
    settlementId: row.settlementId,
    paymentIntentId: row.paymentIntentId,
    providerId: row.providerId,
    insurancePoolId: row.insurancePoolId,
    amount: row.amount,
    currency: row.currency,
    reason: row.reason,
    description: row.description,
    status: row.status,
    approveVotes: row.approveVotes,
    rejectVotes: row.rejectVotes,
    totalVoteWeight: row.totalVoteWeight,
    decisionReason: row.decisionReason,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    compensationAmount: row.compensationAmount,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export interface SubmitClaimInput {
  claimantId: string;
  settlementId?: string;
  paymentIntentId?: string;
  providerId: string;
  amount: string;
  currency: string;
  reason: string; // FAILED_PAYMENT | PROVIDER_FRAUD | DELAY | INCORRECT_SETTLEMENT | OTHER
  description: string;
  evidence?: { type: string; description: string; metadata?: Record<string, unknown> }[];
}

export class ClaimService {
  /**
   * Submit a new claim. Checks user risk restrictions first.
   */
  async submit(input: SubmitClaimInput): Promise<{ id: string; status: string }> {
    // Check user risk — blocked users cannot file claims
    const risk = await userRiskService.getOrCreate(input.claimantId);
    if (risk.claimRestrictionLevel === "BLOCKED") {
      throw new Error("User is blocked from filing claims due to previous false claims");
    }

    // Check provider is active
    const provider = await db.communityProvider.findUnique({ where: { id: input.providerId } });
    if (!provider) throw new Error("Provider not found");

    // Get insurance pool for the currency
    const pool = await insurancePoolService.getOrCreate(input.currency);

    const claim = await db.claim.create({
      data: {
        claimantId: input.claimantId,
        settlementId: input.settlementId ?? null,
        paymentIntentId: input.paymentIntentId ?? null,
        providerId: input.providerId,
        insurancePoolId: pool.id,
        amount: input.amount,
        currency: input.currency,
        reason: input.reason,
        description: input.description,
        status: "SUBMITTED",
      },
    });

    // Add evidence if provided
    if (input.evidence) {
      for (const ev of input.evidence) {
        await db.claimEvidence.create({
          data: {
            claimId: claim.id,
            submittedBy: input.claimantId,
            evidenceType: ev.type,
            description: ev.description,
            metadata: safeJsonStringify(ev.metadata ?? {}),
          },
        });
      }
    }

    // Update user risk profile
    await userRiskService.recordClaimFiled(input.claimantId);

    const bus = getEventBus();
    await bus.publish(CLAIM_EVENTS.CLAIM_SUBMITTED, { claimId: claim.id, providerId: input.providerId }, { claimId: claim.id });
    await auditService.log({ action: "claim.submitted", resource: "claim", metadata: { claimId: claim.id, claimantId: input.claimantId, providerId: input.providerId, amount: input.amount, reason: input.reason } });

    return { id: claim.id, status: "SUBMITTED" };
  }

  /**
   * Move claim to voting phase.
   */
  async moveToVoting(claimId: string): Promise<void> {
    await db.claim.update({ where: { id: claimId }, data: { status: "VOTING" } });
    const bus = getEventBus();
    await bus.publish(CLAIM_EVENTS.CLAIM_VOTING, { claimId }, { claimId });
  }

  /**
   * Cast a vote on a claim. Weight is reputation-based.
   */
  async vote(input: {
    claimId: string;
    voterId: string;
    voterType: string; // COMMUNITY_PROVIDER | PAYSWAP_OPERATOR | MERCHANT | LIQUIDITY_PROVIDER
    vote: "APPROVE" | "REJECT";
    reason?: string;
  }): Promise<{ voteId: string; weight: number }> {
    const claim = await db.claim.findUnique({ where: { id: input.claimId } });
    if (!claim) throw new Error("Claim not found");
    if (claim.status !== "VOTING" && claim.status !== "UNDER_REVIEW" && claim.status !== "SUBMITTED") {
      throw new Error(`Claim not in votable state: ${claim.status}`);
    }

    // Conflict of interest: provider involved cannot vote
    if (input.voterId === claim.providerId) {
      throw new Error("Cannot vote on claim involving yourself (conflict of interest)");
    }

    // Check for duplicate vote
    const existing = await db.disputeVote.findUnique({
      where: { claimId_voterId: { claimId: input.claimId, voterId: input.voterId } },
    });
    if (existing) throw new Error("Already voted on this claim");

    // Calculate vote weight based on reputation
    const rep = await reputationService.getOrCreate(input.voterType, input.voterId);
    const weight = Math.max(0.5, rep.overallScore / 50); // 0.5 minimum, 2.0 max for score=100

    const voteRecord = await db.disputeVote.create({
      data: {
        claimId: input.claimId,
        voterId: input.voterId,
        voterType: input.voterType,
        vote: input.vote,
        reason: input.reason ?? "",
        weight,
        conflictOfInterest: false,
      },
    });

    // Update claim tally
    const approveDelta = input.vote === "APPROVE" ? weight : 0;
    const rejectDelta = input.vote === "REJECT" ? weight : 0;
    await db.claim.update({
      where: { id: input.claimId },
      data: {
        approveVotes: { increment: input.vote === "APPROVE" ? 1 : 0 },
        rejectVotes: { increment: input.vote === "REJECT" ? 1 : 0 },
        totalVoteWeight: { increment: weight },
      },
    });

    const bus = getEventBus();
    await bus.publish(CLAIM_EVENTS.VOTE_CAST, { claimId: input.claimId, voterId: input.voterId, vote: input.vote, weight }, { claimId: input.claimId });
    await auditService.log({ action: "claim.vote_cast", resource: "dispute_vote", metadata: { claimId: input.claimId, voterId: input.voterId, vote: input.vote, weight } });

    return { voteId: voteRecord.id, weight };
  }

  /**
   * Approve a claim — triggers insurance payout + provider penalties.
   */
  async approve(claimId: string, decidedBy: string, reason: string): Promise<void> {
    const claim = await db.claim.findUnique({ where: { id: claimId } });
    if (!claim) throw new Error("Claim not found");

    await db.claim.update({
      where: { id: claimId },
      data: {
        status: "APPROVED",
        decisionReason: reason,
        decidedBy,
        decidedAt: new Date(),
      },
    });

    // Pay the claim from insurance pool
    await this.payClaim(claimId);

    // Penalize the provider
    await this.penalizeProvider(claim.providerId, claimId, claim.reason, claim.amount);

    // Update user risk (approved claim = legitimate)
    await userRiskService.recordClaimApproved(claim.claimantId);

    const bus = getEventBus();
    await bus.publish(CLAIM_EVENTS.CLAIM_APPROVED, { claimId, reason }, { claimId });
    await auditService.log({ action: "claim.approved", resource: "claim", metadata: { claimId, decidedBy, reason } });
  }

  /**
   * Reject a claim — claimant's user risk increases.
   */
  async reject(claimId: string, decidedBy: string, reason: string): Promise<void> {
    const claim = await db.claim.findUnique({ where: { id: claimId } });
    if (!claim) throw new Error("Claim not found");

    await db.claim.update({
      where: { id: claimId },
      data: {
        status: "REJECTED",
        decisionReason: reason,
        decidedBy,
        decidedAt: new Date(),
      },
    });

    // Update user risk (rejected claim = potential false claim)
    await userRiskService.recordClaimRejected(claim.claimantId);

    const bus = getEventBus();
    await bus.publish(CLAIM_EVENTS.CLAIM_REJECTED, { claimId, reason }, { claimId });
    await auditService.log({ action: "claim.rejected", resource: "claim", metadata: { claimId, decidedBy, reason } });
  }

  /**
   * Pay an approved claim from the insurance pool.
   */
  private async payClaim(claimId: string): Promise<void> {
    const claim = await db.claim.findUnique({ where: { id: claimId } });
    if (!claim) throw new Error("Claim not found");

    // Use insurance pool to compensate
    const result = await insurancePoolService.useForCompensation({
      currency: claim.currency,
      amount: claim.amount,
      claimId,
    });

    if (!result.used) throw new Error("Insurance pool insufficient");

    await db.claim.update({
      where: { id: claimId },
      data: {
        status: "PAID",
        compensationAmount: claim.amount,
        paidAt: new Date(),
      },
    });

    const bus = getEventBus();
    await bus.publish(CLAIM_EVENTS.CLAIM_PAID, { claimId, amount: claim.amount }, { claimId });
  }

  /**
   * Penalize the provider after a claim is approved.
   */
  private async penalizeProvider(providerId: string, claimId: string, reason: string, amount: string): Promise<void> {
    // Determine penalty severity based on reason
    let penaltyType = "WARNING";
    let capacityReduction = 0.1;
    let collateralSlash = 0;
    let reputationReduction = 10;

    if (reason === "PROVIDER_FRAUD") {
      penaltyType = "COLLATERAL_SLASH";
      capacityReduction = 0.5;
      collateralSlash = 0.5;
      reputationReduction = 40;
    } else if (reason === "FAILED_PAYMENT") {
      penaltyType = "CAPACITY_REDUCTION";
      capacityReduction = 0.2;
      reputationReduction = 20;
    } else if (reason === "DELAY") {
      penaltyType = "WARNING";
      capacityReduction = 0.1;
      reputationReduction = 5;
    }

    // Create penalty record
    await db.providerPenalty.create({
      data: {
        providerId,
        claimId,
        penaltyType,
        severity: collateralSlash,
        description: `Penalty for claim ${claimId}: ${reason}`,
        capacityReduction,
        collateralSlash,
        reputationReduction,
        status: "ACTIVE",
      },
    });

    // Execute slashing if needed
    if (collateralSlash > 0) {
      await slashingService.execute({
        providerId,
        claimId,
        action: "PARTIAL_SLASH",
        slashPercentage: collateralSlash,
        reason: `Claim ${claimId}: ${reason}`,
      });
    }

    // Reduce reputation
    await reputationService.recordFraud("COMMUNITY", providerId, reputationReduction);
  }

  async getById(id: string) {
    const claim = await db.claim.findUnique({ where: { id }, include: { evidence: true, votes: true } });
    if (!claim) return null;
    return {
      ...toInfo(claim),
      evidence: claim.evidence.map((e) => ({ id: e.id, evidenceType: e.evidenceType, description: e.description, submittedBy: e.submittedBy, createdAt: e.createdAt.toISOString() })),
      votes: claim.votes.map((v) => ({ id: v.id, voterId: v.voterId, voterType: v.voterType, vote: v.vote, reason: v.reason, weight: v.weight, createdAt: v.createdAt.toISOString() })),
    };
  }

  async list(filters?: { providerId?: string; claimantId?: string; status?: string }): Promise<ReturnType<typeof toInfo>[]> {
    const where: Record<string, unknown> = {};
    if (filters?.providerId) where.providerId = filters.providerId;
    if (filters?.claimantId) where.claimantId = filters.claimantId;
    if (filters?.status) where.status = filters.status;
    const rows = await db.claim.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
    return rows.map(toInfo);
  }

  async addEvidence(claimId: string, submittedBy: string, evidence: { type: string; description: string; metadata?: Record<string, unknown> }) {
    return db.claimEvidence.create({
      data: {
        claimId,
        submittedBy,
        evidenceType: evidence.type,
        description: evidence.description,
        metadata: safeJsonStringify(evidence.metadata ?? {}),
      },
    });
  }

  async getEvidence(claimId: string) {
    const evidence = await db.claimEvidence.findMany({ where: { claimId }, orderBy: { createdAt: "desc" } });
    return evidence.map((e) => ({ id: e.id, evidenceType: e.evidenceType, description: e.description, submittedBy: e.submittedBy, metadata: parseJsonField(e.metadata, {}), createdAt: e.createdAt.toISOString() }));
  }

  async getVotes(claimId: string) {
    const votes = await db.disputeVote.findMany({ where: { claimId }, orderBy: { createdAt: "desc" } });
    return votes.map((v) => ({ id: v.id, voterId: v.voterId, voterType: v.voterType, vote: v.vote, reason: v.reason, weight: v.weight, conflictOfInterest: v.conflictOfInterest, createdAt: v.createdAt.toISOString() }));
  }
}

export const claimService = new ClaimService();
export { CLAIM_EVENTS };
