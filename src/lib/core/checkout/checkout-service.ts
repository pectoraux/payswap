/**
 * CheckoutService — Stripe-like merchant checkout
 *
 * Features: hosted checkout, payment links, embedded checkout, redirect flow, webhooks
 * Lifecycle: CREATED → OPENED → PAYMENT_PENDING → PAID → FAILED → EXPIRED → REFUNDED
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { paymentRailRouter } from "../payment-rail/rail-router";
import { getRailProvider } from "../payment-rail/rail-providers";
import { paymentIntentService } from "../payment-intent/payment-intent-service";
import { walletService } from "../wallet/wallet-service";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const CHECKOUT_EVENTS = {
  SESSION_CREATED: "checkout.session_created",
  SESSION_OPENED: "checkout.session_opened",
  SESSION_PAID: "checkout.session_paid",
  SESSION_FAILED: "checkout.session_failed",
  SESSION_EXPIRED: "checkout.session_expired",
} as const;

export interface CreateCheckoutInput {
  merchantId: string;
  organizationId?: string;
  amount: string;
  currency: string;
  country: string;
  description?: string;
  customerEmail?: string;
  customerReference?: string;
  allowedMethods?: string[];
  successUrl?: string;
  cancelUrl?: string;
  idempotencyKey?: string;
}

export class CheckoutService {
  async createSession(input: CreateCheckoutInput) {
    if (input.idempotencyKey) {
      const existing = await db.checkoutSession.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (existing) return existing;
    }

    const session = await db.checkoutSession.create({
      data: {
        merchantId: input.merchantId,
        organizationId: input.organizationId ?? null,
        amount: input.amount,
        currency: input.currency,
        country: input.country,
        description: input.description ?? "",
        customerEmail: input.customerEmail ?? null,
        customerReference: input.customerReference ?? null,
        allowedMethods: safeJsonStringify(input.allowedMethods ?? []),
        successUrl: input.successUrl ?? null,
        cancelUrl: input.cancelUrl ?? null,
        status: "CREATED",
        idempotencyKey: input.idempotencyKey ?? null,
      },
    });

    const bus = getEventBus();
    await bus.publish(CHECKOUT_EVENTS.SESSION_CREATED, { sessionId: session.id, amount: input.amount }, { sessionId: session.id });
    await auditService.log({ action: "checkout.session_created", resource: "checkout_session", metadata: { sessionId: session.id, merchantId: input.merchantId, amount: input.amount } });

    return session;
  }

  async getSession(id: string) {
    return db.checkoutSession.findUnique({ where: { id } });
  }

  async listSessions(filters?: { merchantId?: string; status?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.merchantId) where.merchantId = filters.merchantId;
    if (filters?.status) where.status = filters.status;
    return db.checkoutSession.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }

  /**
   * Open a checkout session (customer starts checkout).
   */
  async openSession(id: string) {
    const updated = await db.checkoutSession.update({ where: { id }, data: { status: "OPENED" } });
    const bus = getEventBus();
    await bus.publish(CHECKOUT_EVENTS.SESSION_OPENED, { sessionId: id }, { sessionId: id });
    return updated;
  }

  /**
   * Process payment for a checkout session.
   */
  async processPayment(id: string, paymentMethod: string, providerName?: string) {
    const session = await db.checkoutSession.findUnique({ where: { id } });
    if (!session) throw new Error("Session not found");
    if (session.status !== "OPENED" && session.status !== "CREATED") throw new Error(`Session not in payable state: ${session.status}`);

    await db.checkoutSession.update({ where: { id }, data: { status: "PAYMENT_PENDING" } });

    try {
      // Route to provider
      const route = providerName
        ? { selectedProvider: { name: providerName } as never, estimatedFee: "0", estimatedTimeMins: 0, alternatives: [], reasoning: "User-specified" }
        : await paymentRailRouter.route({ country: session.country, currency: session.currency, amount: session.amount, paymentMethod });

      const providerNameResolved = (route.selectedProvider as { name: string }).name;
      const provider = getRailProvider(providerNameResolved);

      // Create payment via provider
      const paymentResult = await provider.createPayment({
        amount: session.amount,
        currency: session.currency,
        country: session.country,
        paymentMethod,
        customerReference: session.customerReference ?? undefined,
        customerEmail: session.customerEmail ?? undefined,
        description: session.description,
        reference: `checkout_${id}`,
      });

      // Record rail transaction — look up DB provider by name
      const dbProvider = await db.paymentRailProvider.findUnique({ where: { name: providerNameResolved } });
      await db.paymentRailTransaction.create({
        data: {
          providerId: dbProvider?.id ?? providerNameResolved,
          providerType: provider.providerType,
          checkoutSessionId: id,
          providerReference: paymentResult.providerReference,
          type: "PAYMENT",
          amount: session.amount,
          currency: session.currency,
          status: paymentResult.status === "SUCCESS" ? "SUCCESS" : "PROCESSING",
          fee: paymentResult.fee,
          responseData: safeJsonStringify({ ...paymentResult.details, authorizationUrl: paymentResult.authorizationUrl }),
        },
      });

      // For mock: auto-confirm
      if (paymentResult.status === "PROCESSING") {
        const confirmed = await provider.confirmPayment(paymentResult.providerReference);
        if (confirmed.status === "SUCCESS") {
          // Create payment intent
          const intent = await paymentIntentService.create({
            type: "PAYMENT",
            merchantId: session.merchantId,
            organizationId: session.organizationId ?? undefined,
            amount: session.amount,
            currency: session.currency,
            metadata: { checkoutSessionId: id, provider: providerNameResolved, method: paymentMethod },
          });

          // Mark session as paid
          await db.checkoutSession.update({
            where: { id },
            data: { status: "PAID", paidAt: new Date(), paymentIntentId: intent.id },
          });

          const bus = getEventBus();
          await bus.publish(CHECKOUT_EVENTS.SESSION_PAID, { sessionId: id, intentId: intent.id }, { sessionId: id });
          await auditService.log({ action: "checkout.session_paid", resource: "checkout_session", metadata: { sessionId: id, intentId: intent.id, provider: providerNameResolved } });

          return { sessionId: id, status: "PAID", paymentIntentId: intent.id, authorizationUrl: paymentResult.authorizationUrl };
        }
      }

      return { sessionId: id, status: "PAYMENT_PENDING", authorizationUrl: paymentResult.authorizationUrl };
    } catch (err) {
      await db.checkoutSession.update({ where: { id }, data: { status: "FAILED" } });
      const bus = getEventBus();
      await bus.publish(CHECKOUT_EVENTS.SESSION_FAILED, { sessionId: id, error: err instanceof Error ? err.message : "Unknown" }, { sessionId: id });
      throw err;
    }
  }

  /**
   * Create a reusable payment link.
   */
  async createPaymentLink(input: {
    merchantId: string;
    organizationId?: string;
    name: string;
    amount: string;
    currency: string;
    country: string;
    description?: string;
    successUrl?: string;
    cancelUrl?: string;
    allowedMethods?: string[];
  }) {
    const link = await db.paymentLink.create({
      data: {
        merchantId: input.merchantId,
        organizationId: input.organizationId ?? null,
        name: input.name,
        amount: input.amount,
        currency: input.currency,
        country: input.country,
        description: input.description ?? "",
        successUrl: input.successUrl ?? null,
        cancelUrl: input.cancelUrl ?? null,
        allowedMethods: safeJsonStringify(input.allowedMethods ?? []),
      },
    });

    await auditService.log({ action: "payment_link.created", resource: "payment_link", metadata: { linkId: link.id, merchantId: input.merchantId } });
    return link;
  }

  async getPaymentLink(id: string) {
    return db.paymentLink.findUnique({ where: { id } });
  }

  async listPaymentLinks(merchantId?: string) {
    const where = merchantId ? { merchantId } : {};
    return db.paymentLink.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }

  /**
   * Expire a checkout session.
   */
  async expireSession(id: string) {
    const updated = await db.checkoutSession.update({ where: { id }, data: { status: "EXPIRED", expiredAt: new Date() } });
    const bus = getEventBus();
    await bus.publish(CHECKOUT_EVENTS.SESSION_EXPIRED, { sessionId: id }, { sessionId: id });
    return updated;
  }
}

export const checkoutService = new CheckoutService();
export { CHECKOUT_EVENTS };
