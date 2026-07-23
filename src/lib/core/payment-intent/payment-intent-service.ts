/**
 * PaymentIntentService — Stripe-like transaction lifecycle
 *
 * Types: PAYMENT, TRANSFER, WITHDRAWAL, DEPOSIT
 * Lifecycle: CREATED → REQUIRES_ACTION → PROCESSING → SETTLED → COMPLETED
 * Failure: FAILED → REVERSED
 *
 * Features: idempotency keys, retry handling, saga pattern, compensation actions,
 * event publishing.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import {
  PaymentIntentType,
  PaymentIntentStatus,
  type PaymentIntentInfo,
} from "../../packages/shared/m4";
import { getEventBus, PaySwapEvents } from "../events/event-bus";
import { auditService } from "../audit/audit-service";
import { generateSessionToken } from "../../packages/security";

const PAYMENT_EVENTS = {
  ...PaySwapEvents,
  PAYMENT_INTENT_CREATED: "payment_intent.created",
  PAYMENT_INTENT_PROCESSING: "payment_intent.processing",
  PAYMENT_INTENT_SETTLED: "payment_intent.settled",
  PAYMENT_INTENT_COMPLETED: "payment_intent.completed",
  PAYMENT_INTENT_FAILED: "payment_intent.failed",
  PAYMENT_INTENT_REVERSED: "payment_intent.reversed",
} as const;

function toInfo(row: {
  id: string; type: string; status: string; senderWalletId: string | null; recipientWalletId: string | null;
  merchantId: string | null; organizationId: string | null; amount: string; currency: string;
  destinationCurrency: string | null; destinationAmount: string | null; fxRate: string | null;
  settlementRouteId: string | null; virtualReserveId: string | null; reservationId: string | null;
  providerName: string | null; idempotencyKey: string | null; clientSecret: string | null;
  metadata: string; failureReason: string | null; createdAt: Date; requiresActionAt: Date | null;
  processingAt: Date | null; settledAt: Date | null; completedAt: Date | null; failedAt: Date | null; reversedAt: Date | null;
}): PaymentIntentInfo {
  return {
    id: row.id,
    type: row.type as PaymentIntentType,
    status: row.status as PaymentIntentStatus,
    senderWalletId: row.senderWalletId,
    recipientWalletId: row.recipientWalletId,
    merchantId: row.merchantId,
    organizationId: row.organizationId,
    amount: row.amount,
    currency: row.currency,
    destinationCurrency: row.destinationCurrency,
    destinationAmount: row.destinationAmount,
    fxRate: row.fxRate,
    settlementRouteId: row.settlementRouteId,
    virtualReserveId: row.virtualReserveId,
    reservationId: row.reservationId,
    providerName: row.providerName,
    idempotencyKey: row.idempotencyKey,
    clientSecret: row.clientSecret,
    metadata: parseJsonField(row.metadata, {}),
    failureReason: row.failureReason,
    createdAt: row.createdAt.toISOString(),
    requiresActionAt: row.requiresActionAt ? row.requiresActionAt.toISOString() : null,
    processingAt: row.processingAt ? row.processingAt.toISOString() : null,
    settledAt: row.settledAt ? row.settledAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    failedAt: row.failedAt ? row.failedAt.toISOString() : null,
    reversedAt: row.reversedAt ? row.reversedAt.toISOString() : null,
  };
}

export interface CreatePaymentIntentInput {
  type: PaymentIntentType;
  senderWalletId?: string;
  recipientWalletId?: string;
  merchantId?: string;
  organizationId?: string;
  amount: string;
  currency: string;
  destinationCurrency?: string;
  destinationAmount?: string;
  fxRate?: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}

export class PaymentIntentService {
  /**
   * Create a payment intent. Idempotent via idempotencyKey.
   */
  async create(input: CreatePaymentIntentInput): Promise<PaymentIntentInfo> {
    // Idempotency check
    if (input.idempotencyKey) {
      const existing = await db.paymentIntent.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (existing) return toInfo(existing);
    }

    const clientSecret = input.idempotencyKey ? `ps_secret_${generateSessionToken().slice(0, 24)}` : null;

    const row = await db.paymentIntent.create({
      data: {
        type: input.type,
        status: PaymentIntentStatus.CREATED,
        senderWalletId: input.senderWalletId ?? null,
        recipientWalletId: input.recipientWalletId ?? null,
        merchantId: input.merchantId ?? null,
        organizationId: input.organizationId ?? null,
        amount: input.amount,
        currency: input.currency,
        destinationCurrency: input.destinationCurrency ?? null,
        destinationAmount: input.destinationAmount ?? null,
        fxRate: input.fxRate ?? null,
        idempotencyKey: input.idempotencyKey ?? null,
        clientSecret,
        metadata: safeJsonStringify(input.metadata ?? {}),
      },
    });

    const info = toInfo(row);
    const bus = getEventBus();
    await bus.publish(PAYMENT_EVENTS.PAYMENT_INTENT_CREATED, info, { intentId: row.id });
    await auditService.log({ action: "payment_intent.created", resource: "payment_intent", metadata: { intentId: row.id, type: input.type, amount: input.amount, currency: input.currency } });

    return info;
  }

  async getById(id: string): Promise<PaymentIntentInfo | null> {
    const row = await db.paymentIntent.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async getByClientSecret(clientSecret: string): Promise<PaymentIntentInfo | null> {
    const row = await db.paymentIntent.findUnique({ where: { clientSecret } });
    return row ? toInfo(row) : null;
  }

  async list(filters?: { status?: PaymentIntentStatus; type?: PaymentIntentType; merchantId?: string; organizationId?: string; limit?: number }): Promise<PaymentIntentInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.status) where.status = filters.status;
    if (filters?.type) where.type = filters.type;
    if (filters?.merchantId) where.merchantId = filters.merchantId;
    if (filters?.organizationId) where.organizationId = filters.organizationId;
    const rows = await db.paymentIntent.findMany({ where, orderBy: { createdAt: "desc" }, take: Math.min(filters?.limit ?? 50, 200) });
    return rows.map(toInfo);
  }

  /**
   * Transition the intent to a new status with saga pattern.
   */
  async transition(id: string, newStatus: PaymentIntentStatus, updates?: {
    failureReason?: string;
    reservationId?: string;
    virtualReserveId?: string;
    providerName?: string;
    settlementRouteId?: string;
    destinationAmount?: string;
    fxRate?: string;
  }): Promise<PaymentIntentInfo> {
    const row = await db.paymentIntent.findUnique({ where: { id } });
    if (!row) throw new Error(`Payment intent not found: ${id}`);

    const data: Record<string, unknown> = { status: newStatus };
    if (updates?.failureReason !== undefined) data.failureReason = updates.failureReason;
    if (updates?.reservationId) data.reservationId = updates.reservationId;
    if (updates?.virtualReserveId) data.virtualReserveId = updates.virtualReserveId;
    if (updates?.providerName) data.providerName = updates.providerName;
    if (updates?.settlementRouteId) data.settlementRouteId = updates.settlementRouteId;
    if (updates?.destinationAmount) data.destinationAmount = updates.destinationAmount;
    if (updates?.fxRate) data.fxRate = updates.fxRate;

    // Set timeline timestamps
    if (newStatus === PaymentIntentStatus.REQUIRES_ACTION) data.requiresActionAt = new Date();
    if (newStatus === PaymentIntentStatus.PROCESSING) data.processingAt = new Date();
    if (newStatus === PaymentIntentStatus.SETTLED) data.settledAt = new Date();
    if (newStatus === PaymentIntentStatus.COMPLETED) data.completedAt = new Date();
    if (newStatus === PaymentIntentStatus.FAILED) data.failedAt = new Date();
    if (newStatus === PaymentIntentStatus.REVERSED) data.reversedAt = new Date();

    const updated = await db.paymentIntent.update({ where: { id }, data });
    const info = toInfo(updated);

    const bus = getEventBus();
    const eventMap: Partial<Record<PaymentIntentStatus, string>> = {
      [PaymentIntentStatus.PROCESSING]: PAYMENT_EVENTS.PAYMENT_INTENT_PROCESSING,
      [PaymentIntentStatus.SETTLED]: PAYMENT_EVENTS.PAYMENT_INTENT_SETTLED,
      [PaymentIntentStatus.COMPLETED]: PAYMENT_EVENTS.PAYMENT_INTENT_COMPLETED,
      [PaymentIntentStatus.FAILED]: PAYMENT_EVENTS.PAYMENT_INTENT_FAILED,
      [PaymentIntentStatus.REVERSED]: PAYMENT_EVENTS.PAYMENT_INTENT_REVERSED,
    };
    if (eventMap[newStatus]) {
      await bus.publish(eventMap[newStatus]!, info, { intentId: id });
    }

    await auditService.log({
      action: "payment_intent.status_changed",
      resource: "payment_intent",
      metadata: { intentId: id, from: row.status, to: newStatus },
    });

    return info;
  }

  /**
   * Retry a failed intent (saga compensation).
   */
  async retry(id: string): Promise<PaymentIntentInfo> {
    const row = await db.paymentIntent.findUnique({ where: { id } });
    if (!row) throw new Error("Payment intent not found");
    if (row.status !== PaymentIntentStatus.FAILED) throw new Error("Can only retry failed intents");

    return this.transition(id, PaymentIntentStatus.REQUIRES_ACTION, { failureReason: null });
  }

  /**
   * Reverse a completed/failed intent (compensation action).
   */
  async reverse(id: string, reason: string): Promise<PaymentIntentInfo> {
    return this.transition(id, PaymentIntentStatus.REVERSED, { failureReason: reason });
  }

  /**
   * Get stats for dashboard.
   */
  async getStats(organizationId?: string) {
    const where: Record<string, unknown> = {};
    if (organizationId) where.organizationId = organizationId;
    const intents = await db.paymentIntent.findMany({ where });
    const stats = {
      total: intents.length,
      created: 0, requiresAction: 0, processing: 0, settled: 0, completed: 0, failed: 0, reversed: 0,
      totalVolume: 0,
    };
    for (const i of intents) {
      switch (i.status) {
        case "CREATED": stats.created++; break;
        case "REQUIRES_ACTION": stats.requiresAction++; break;
        case "PROCESSING": stats.processing++; break;
        case "SETTLED": stats.settled++; break;
        case "COMPLETED": stats.completed++; stats.totalVolume += Number(i.amount); break;
        case "FAILED": stats.failed++; break;
        case "REVERSED": stats.reversed++; break;
      }
    }
    return stats;
  }
}

export const paymentIntentService = new PaymentIntentService();
export { PAYMENT_EVENTS };
