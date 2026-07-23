/**
 * GuaranteeService — per-payment settlement guarantees
 *
 * Lifecycle: PENDING → GUARANTEED → SETTLED (success) or CLAIMABLE → COMPENSATED (default)
 *
 * Every payment gets a guarantee. Collateral is earmarked (reserved) for the guarantee.
 * If settlement succeeds → release guarantee.
 * If provider defaults → guarantee becomes claimable → user compensated.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { GuaranteeStatus, type SettlementGuaranteeInfo } from "../../packages/shared/m6";
import { exposureService } from "../exposure/exposure-service";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const GUARANTEE_EVENTS = {
  GUARANTEE_CREATED: "guarantee.created",
  GUARANTEE_RELEASED: "guarantee.released",
  GUARANTEE_CLAIMABLE: "guarantee.claimable",
  GUARANTEE_COMPENSATED: "guarantee.compensated",
} as const;

function toInfo(row: {
  id: string; paymentIntentId: string | null; providerId: string; escrowId: string;
  amount: string; currency: string; status: string; reservedAmount: string;
  reservedAt: Date | null; guaranteedAt: Date | null; settledAt: Date | null;
  claimableAt: Date | null; compensatedAt: Date | null; expiresAt: Date | null;
  fraudIncidentId: string | null; compensationClaimId: string | null;
}): SettlementGuaranteeInfo {
  return {
    id: row.id,
    paymentIntentId: row.paymentIntentId,
    providerId: row.providerId,
    escrowId: row.escrowId,
    amount: row.amount,
    currency: row.currency,
    status: row.status as GuaranteeStatus,
    reservedAmount: row.reservedAmount,
    guaranteedAt: row.guaranteedAt ? row.guaranteedAt.toISOString() : null,
    settledAt: row.settledAt ? row.settledAt.toISOString() : null,
    claimableAt: row.claimableAt ? row.claimableAt.toISOString() : null,
    compensatedAt: row.compensatedAt ? row.compensatedAt.toISOString() : null,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    fraudIncidentId: row.fraudIncidentId,
    compensationClaimId: row.compensationClaimId,
  };
}

export interface CreateGuaranteeInput {
  paymentIntentId?: string;
  providerId: string;
  escrowId: string;
  amount: string;
  currency: string;
  ttlMinutes?: number;
}

export class GuaranteeService {
  /**
   * Create a guarantee for a payment. Reserves collateral + increases exposure.
   */
  async create(input: CreateGuaranteeInput): Promise<SettlementGuaranteeInfo> {
    // Check exposure capacity
    const canAccept = await exposureService.canAccept(input.providerId, input.amount);
    if (!canAccept.canAccept) throw new Error(`Cannot create guarantee: ${canAccept.reason}`);

    // Create guarantee
    const row = await db.settlementGuarantee.create({
      data: {
        paymentIntentId: input.paymentIntentId ?? null,
        providerId: input.providerId,
        escrowId: input.escrowId,
        amount: input.amount,
        currency: input.currency,
        status: GuaranteeStatus.PENDING,
        reservedAmount: input.amount,
        reservedAt: new Date(),
        expiresAt: new Date(Date.now() + (input.ttlMinutes ?? 30) * 60_000),
      },
    });

    // Increase exposure
    await exposureService.increase(input.providerId, input.amount);

    // Move to GUARANTEED
    const guaranteed = await db.settlementGuarantee.update({
      where: { id: row.id },
      data: { status: GuaranteeStatus.GUARANTEED, guaranteedAt: new Date() },
    });

    const info = toInfo(guaranteed);
    const bus = getEventBus();
    await bus.publish(GUARANTEE_EVENTS.GUARANTEE_CREATED, info, { guaranteeId: row.id });
    await auditService.log({ action: "guarantee.created", resource: "settlement_guarantee", metadata: { guaranteeId: row.id, providerId: input.providerId, amount: input.amount } });

    return info;
  }

  /**
   * Mark guarantee as settled (payment succeeded) — release the reservation.
   */
  async settle(id: string): Promise<SettlementGuaranteeInfo> {
    const guarantee = await db.settlementGuarantee.findUnique({ where: { id } });
    if (!guarantee) throw new Error("Guarantee not found");
    if (guarantee.status !== GuaranteeStatus.GUARANTEED) throw new Error(`Cannot settle guarantee in status: ${guarantee.status}`);

    // Decrease exposure (settlement complete)
    await exposureService.decrease(guarantee.providerId, guarantee.amount);

    const updated = await db.settlementGuarantee.update({
      where: { id },
      data: { status: GuaranteeStatus.SETTLED, settledAt: new Date() },
    });

    const bus = getEventBus();
    await bus.publish(GUARANTEE_EVENTS.GUARANTEE_RELEASED, { guaranteeId: id }, { guaranteeId: id });
    await auditService.log({ action: "guarantee.settled", resource: "settlement_guarantee", metadata: { guaranteeId: id } });
    return toInfo(updated);
  }

  /**
   * Mark guarantee as claimable (provider defaulted).
   */
  async makeClaimable(id: string, fraudIncidentId: string): Promise<SettlementGuaranteeInfo> {
    const updated = await db.settlementGuarantee.update({
      where: { id },
      data: {
        status: GuaranteeStatus.CLAIMABLE,
        claimableAt: new Date(),
        fraudIncidentId,
      },
    });

    const bus = getEventBus();
    await bus.publish(GUARANTEE_EVENTS.GUARANTEE_CLAIMABLE, { guaranteeId: id, fraudIncidentId }, { guaranteeId: id });
    await auditService.log({ action: "guarantee.claimable", resource: "settlement_guarantee", metadata: { guaranteeId: id, fraudIncidentId } });
    return toInfo(updated);
  }

  /**
   * Mark guarantee as compensated (user paid).
   */
  async markCompensated(id: string, compensationClaimId: string): Promise<SettlementGuaranteeInfo> {
    const updated = await db.settlementGuarantee.update({
      where: { id },
      data: {
        status: GuaranteeStatus.COMPENSATED,
        compensatedAt: new Date(),
        compensationClaimId,
      },
    });

    const bus = getEventBus();
    await bus.publish(GUARANTEE_EVENTS.GUARANTEE_COMPENSATED, { guaranteeId: id, compensationClaimId }, { guaranteeId: id });
    return toInfo(updated);
  }

  async getById(id: string): Promise<SettlementGuaranteeInfo | null> {
    const row = await db.settlementGuarantee.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async list(filters?: { providerId?: string; status?: GuaranteeStatus }): Promise<SettlementGuaranteeInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.providerId) where.providerId = filters.providerId;
    if (filters?.status) where.status = filters.status;
    const rows = await db.settlementGuarantee.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
    return rows.map(toInfo);
  }
}

export const guaranteeService = new GuaranteeService();
export { GUARANTEE_EVENTS };
