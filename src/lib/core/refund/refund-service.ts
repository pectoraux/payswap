/**
 * RefundService — process refunds via payment providers
 */

import { db } from "../../db";
import { safeJsonStringify } from "../../packages/shared";
import { getRailProvider } from "../payment-rail/rail-providers";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const REFUND_EVENTS = {
  REFUND_CREATED: "refund.created",
  REFUND_COMPLETED: "refund.completed",
  REFUND_FAILED: "refund.failed",
} as const;

export class RefundService {
  async create(input: {
    paymentIntentId?: string;
    checkoutSessionId?: string;
    merchantId?: string;
    amount: string;
    currency: string;
    reason?: string;
    providerName?: string;
  }) {
    // Determine provider from the original transaction
    let providerName = input.providerName;
    if (!providerName && input.checkoutSessionId) {
      const railTxn = await db.paymentRailTransaction.findFirst({ where: { checkoutSessionId: input.checkoutSessionId } });
      if (railTxn) providerName = railTxn.providerId;
    }

    const refund = await db.refund.create({
      data: {
        paymentIntentId: input.paymentIntentId ?? null,
        checkoutSessionId: input.checkoutSessionId ?? null,
        merchantId: input.merchantId ?? null,
        amount: input.amount,
        currency: input.currency,
        reason: input.reason ?? "",
        status: "PENDING",
        providerId: providerName ?? null,
      },
    });

    const bus = getEventBus();
    await bus.publish(REFUND_EVENTS.REFUND_CREATED, { refundId: refund.id }, { refundId: refund.id });
    await auditService.log({ action: "refund.created", resource: "refund", metadata: { refundId: refund.id, amount: input.amount } });

    return refund;
  }

  async process(refundId: string) {
    const refund = await db.refund.findUnique({ where: { id: refundId } });
    if (!refund) throw new Error("Refund not found");
    if (refund.status !== "PENDING") throw new Error(`Refund not pending: ${refund.status}`);

    await db.refund.update({ where: { id: refundId }, data: { status: "PROCESSING" } });

    try {
      if (!refund.providerId) throw new Error("No provider for refund");
      // refund.providerId may be a DB record ID or a name — look up DB to get name
      const dbProvider = await db.paymentRailProvider.findUnique({ where: { id: refund.providerId } })
        ?? await db.paymentRailProvider.findUnique({ where: { name: refund.providerId } });
      const providerName = dbProvider?.name ?? refund.providerId;
      const provider = getRailProvider(providerName);

      // Find original provider reference
      let originalRef: string | undefined;
      if (refund.checkoutSessionId) {
        const railTxn = await db.paymentRailTransaction.findFirst({ where: { checkoutSessionId: refund.checkoutSessionId } });
        originalRef = railTxn?.providerReference ?? undefined;
      }

      const result = await provider.refundPayment(originalRef ?? refundId, refund.amount);

      // Record rail transaction
      await db.paymentRailTransaction.create({
        data: {
          providerId: dbProvider?.id ?? refund.providerId!,
          providerType: provider.providerType,
          refundId,
          providerReference: result.providerReference,
          type: "REFUND",
          amount: refund.amount,
          currency: refund.currency,
          status: "SUCCESS",
          fee: result.fee,
          completedAt: new Date(),
          responseData: safeJsonStringify(result.details),
        },
      });

      const updated = await db.refund.update({
        where: { id: refundId },
        data: { status: "COMPLETED", processedAt: new Date(), providerReference: result.providerReference },
      });

      // Update checkout session if applicable
      if (refund.checkoutSessionId) {
        await db.checkoutSession.update({
          where: { id: refund.checkoutSessionId },
          data: { status: "REFUNDED" },
        });
      }

      const bus = getEventBus();
      await bus.publish(REFUND_EVENTS.REFUND_COMPLETED, { refundId }, { refundId: refundId });
      await auditService.log({ action: "refund.completed", resource: "refund", metadata: { refundId, provider: refund.providerId } });

      return updated;
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Unknown";
      await db.refund.update({ where: { id: refundId }, data: { status: "FAILED", failedAt: new Date(), failureReason: reason } });
      const bus = getEventBus();
      await bus.publish(REFUND_EVENTS.REFUND_FAILED, { refundId, reason }, { refundId: refundId });
      throw err;
    }
  }

  async getById(id: string) {
    return db.refund.findUnique({ where: { id } });
  }

  async list(filters?: { merchantId?: string; status?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.merchantId) where.merchantId = filters.merchantId;
    if (filters?.status) where.status = filters.status;
    return db.refund.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }
}

export const refundService = new RefundService();
export { REFUND_EVENTS };
