/**
 * CompensationService — pays users when providers default
 *
 * Compensation priority:
 *   1. Provider collateral (insurance portion of escrow)
 *   2. Insurance pool (protocol-wide)
 *   3. Emergency reserve (future)
 *
 * Generates: ledger entries, evidence packages, audit logs, blockchain placeholders.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { ClaimStatus, CompensationSource, type CompensationClaimInfo } from "../../packages/shared/m6";
import { escrowService } from "../escrow/escrow-service";
import { insurancePoolService } from "../insurance/insurance-pool-service";
import { fraudDetectionService } from "../fraud/fraud-detection-service";
import { getCompensationContract } from "../security/smart-contracts";
import { ledgerService } from "../ledger/ledger-service";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const COMPENSATION_EVENTS = {
  CLAIM_CREATED: "claim.created",
  CLAIM_PAID: "claim.paid",
  CLAIM_REJECTED: "claim.rejected",
} as const;

function toInfo(row: {
  id: string; fraudIncidentId: string | null; providerId: string; affectedUserId: string;
  amount: string; currency: string; status: string; sourceType: string; sourceAmount: string;
  insuranceAmount: string; evidenceHash: string | null; ledgerReference: string | null;
  blockchainTx: string | null; paidAt: Date | null;
}): CompensationClaimInfo {
  return {
    id: row.id,
    fraudIncidentId: row.fraudIncidentId,
    providerId: row.providerId,
    affectedUserId: row.affectedUserId,
    amount: row.amount,
    currency: row.currency,
    status: row.status as ClaimStatus,
    sourceType: row.sourceType as CompensationSource,
    sourceAmount: row.sourceAmount,
    insuranceAmount: row.insuranceAmount,
    evidenceHash: row.evidenceHash,
    ledgerReference: row.ledgerReference,
    blockchainTx: row.blockchainTx,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
  };
}

export class CompensationService {
  /**
   * Create a compensation claim for an affected user.
   */
  async createClaim(input: {
    fraudIncidentId?: string;
    providerId: string;
    affectedUserId: string;
    amount: string;
    currency: string;
  }): Promise<CompensationClaimInfo> {
    const row = await db.compensationClaim.create({
      data: {
        fraudIncidentId: input.fraudIncidentId ?? null,
        providerId: input.providerId,
        affectedUserId: input.affectedUserId,
        amount: input.amount,
        currency: input.currency,
        status: ClaimStatus.PENDING,
      },
    });

    const info = toInfo(row);
    const bus = getEventBus();
    await bus.publish(COMPENSATION_EVENTS.CLAIM_CREATED, info, { claimId: row.id });
    await auditService.log({ action: "claim.created", resource: "compensation_claim", metadata: { claimId: row.id, providerId: input.providerId, affectedUserId: input.affectedUserId, amount: input.amount } });
    return info;
  }

  /**
   * Pay a claim — provider collateral first, insurance pool second.
   */
  async payClaim(claimId: string): Promise<CompensationClaimInfo & { paid: boolean; sourceBreakdown: { collateral: string; insurance: string } }> {
    const claim = await db.compensationClaim.findUnique({ where: { id: claimId } });
    if (!claim) throw new Error("Claim not found");
    if (claim.status === ClaimStatus.PAID) throw new Error("Claim already paid");

    const amount = Number(claim.amount);
    let collateralUsed = 0;
    let insuranceUsed = 0;
    let sourceType = CompensationSource.PROVIDER_COLLATERAL;

    // 1. Try provider collateral (insurance portion of escrow)
    const escrows = await escrowService.getByProvider(claim.providerId);
    for (const escrow of escrows) {
      if (escrow.status !== "ACTIVE" && escrow.status !== "FROZEN") continue;
      const insuranceAvailable = Number(escrow.insuranceCollateral);
      if (insuranceAvailable > 0) {
        const use = Math.min(insuranceAvailable, amount - collateralUsed - insuranceUsed);
        if (use > 0) {
          // Slash the insurance portion
          await escrowService.slash(escrow.id, use / Number(escrow.totalCollateral), `Compensation for claim ${claimId}`);
          collateralUsed += use;
        }
      }
      if (collateralUsed + insuranceUsed >= amount) break;
    }

    // 2. If collateral insufficient, use insurance pool
    if (collateralUsed < amount) {
      const remaining = amount - collateralUsed;
      const result = await insurancePoolService.useForCompensation({
        currency: claim.currency,
        amount: String(remaining),
        claimId,
      });
      if (result.used) {
        insuranceUsed = remaining;
        sourceType = CompensationSource.INSURANCE_POOL;
      } else {
        // Cannot fully compensate
        throw new Error(`Insufficient funds: collateral=${collateralUsed}, insurance available=${result.remaining}, needed=${remaining}`);
      }
    }

    // Call compensation contract (mock)
    const contract = getCompensationContract("mock");
    const { txHash } = await contract.payout({
      claimId,
      recipient: claim.affectedUserId,
      amount: claim.amount,
      currency: claim.currency,
    });

    // Generate evidence package
    const evidencePackage = claim.fraudIncidentId
      ? await fraudDetectionService.generateEvidencePackage(claim.fraudIncidentId, [claim.paymentIntentId ?? ""].filter(Boolean), [], [claimId])
      : null;

    // Post ledger entry
    let ledgerReference: string | null = null;
    try {
      const treasuryAccount = await ledgerService.getAccountByCode(`treasury:clearing:${claim.currency}`);
      if (treasuryAccount) {
        const txn = await ledgerService.postTransaction({
          reference: `compensation_${claimId}`,
          description: `Compensation payout for claim ${claimId}`,
          debitAccountId: treasuryAccount.id,
          creditAccountId: treasuryAccount.id, // simplified — in production, credit user's account
          amount: claim.amount,
          currency: claim.currency,
        });
        ledgerReference = txn.id;
      }
    } catch { /* best effort */ }

    const updated = await db.compensationClaim.update({
      where: { id: claimId },
      data: {
        status: ClaimStatus.PAID,
        sourceType,
        sourceAmount: String(collateralUsed),
        insuranceAmount: String(insuranceUsed),
        evidenceHash: evidencePackage?.evidenceHash ?? null,
        ledgerReference,
        blockchainTx: txHash,
        paidAt: new Date(),
      },
    });

    const info = toInfo(updated);
    const bus = getEventBus();
    await bus.publish(COMPENSATION_EVENTS.CLAIM_PAID, info, { claimId, collateralUsed: String(collateralUsed), insuranceUsed: String(insuranceUsed) });
    await auditService.log({ action: "claim.paid", resource: "compensation_claim", metadata: { claimId, collateralUsed: String(collateralUsed), insuranceUsed: String(insuranceUsed), txHash } });

    return { ...info, paid: true, sourceBreakdown: { collateral: String(collateralUsed), insurance: String(insuranceUsed) } };
  }

  async rejectClaim(claimId: string, reason: string): Promise<CompensationClaimInfo> {
    const updated = await db.compensationClaim.update({
      where: { id: claimId },
      data: { status: ClaimStatus.REJECTED },
    });
    const bus = getEventBus();
    await bus.publish(COMPENSATION_EVENTS.CLAIM_REJECTED, { claimId, reason }, { claimId });
    await auditService.log({ action: "claim.rejected", resource: "compensation_claim", metadata: { claimId, reason } });
    return toInfo(updated);
  }

  async getById(id: string): Promise<CompensationClaimInfo | null> {
    const row = await db.compensationClaim.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async list(filters?: { providerId?: string; status?: ClaimStatus }): Promise<CompensationClaimInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.providerId) where.providerId = filters.providerId;
    if (filters?.status) where.status = filters.status;
    const rows = await db.compensationClaim.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
    return rows.map(toInfo);
  }
}

export const compensationService = new CompensationService();
export { COMPENSATION_EVENTS };
