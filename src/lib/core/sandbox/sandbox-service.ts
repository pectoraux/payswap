/**
 * SandboxService — developer simulation environment
 *
 * Features: simulated payments, failures, fraud scenarios, webhook testing, blockchain simulation
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { paymentIntentService } from "../payment-intent/payment-intent-service";
import { webhookService, WEBHOOK_EVENT_TYPES } from "../webhook-infrastructure/webhook-service";
import { auditService } from "../audit/audit-service";

export class SandboxService {
  /**
   * Simulate a payment from start to finish.
   */
  async simulatePayment(input: { merchantId: string; amount: string; currency: string; country: string }): Promise<{ intentId: string; status: string; webhookDelivered: boolean }> {
    const intent = await paymentIntentService.create({
      type: "PAYMENT",
      merchantId: input.merchantId,
      amount: input.amount,
      currency: input.currency,
      metadata: { sandbox: true, country: input.country },
    });

    // Auto-complete the intent
    const completed = await paymentIntentService.transition(intent.id, "COMPLETED" as never);

    // Fire webhooks
    const webhookResult = await webhookService.publishEvent({
      eventType: WEBHOOK_EVENT_TYPES.PAYMENT_CREATED,
      payload: { intentId: intent.id, amount: input.amount, currency: input.currency, sandbox: true },
      sourceType: "PAYMENT",
      sourceId: intent.id,
    });

    await webhookService.publishEvent({
      eventType: WEBHOOK_EVENT_TYPES.PAYMENT_COMPLETED,
      payload: { intentId: intent.id, amount: input.amount, currency: input.currency, sandbox: true },
      sourceType: "PAYMENT",
      sourceId: intent.id,
    });

    await auditService.log({ action: "sandbox.payment_simulated", resource: "payment_intent", metadata: { intentId: intent.id, amount: input.amount } });
    return { intentId: intent.id, status: "COMPLETED", webhookDelivered: webhookResult.deliveries > 0 };
  }

  /**
   * Simulate a payment failure.
   */
  async simulateFailure(input: { merchantId: string; amount: string; currency: string; failureReason?: string }): Promise<{ intentId: string; status: string }> {
    const intent = await paymentIntentService.create({
      type: "PAYMENT",
      merchantId: input.merchantId,
      amount: input.amount,
      currency: input.currency,
      metadata: { sandbox: true, simulatedFailure: true },
    });

    const failed = await paymentIntentService.transition(intent.id, "FAILED" as never, { failureReason: input.failureReason ?? "Simulated failure" });

    await webhookService.publishEvent({
      eventType: WEBHOOK_EVENT_TYPES.PAYMENT_FAILED,
      payload: { intentId: intent.id, reason: input.failureReason ?? "Simulated failure", sandbox: true },
      sourceType: "PAYMENT",
      sourceId: intent.id,
    });

    await auditService.log({ action: "sandbox.failure_simulated", resource: "payment_intent", metadata: { intentId: intent.id, reason: input.failureReason } });
    return { intentId: intent.id, status: "FAILED" };
  }

  /**
   * Trigger webhook delivery for testing.
   */
  async replayWebhook(eventId: string): Promise<{ eventId: string; deliveries: number }> {
    const event = await db.webhookEvent.findUnique({ where: { id: eventId } });
    if (!event) throw new Error("Event not found");

    // Reset event to PENDING and create new deliveries
    await db.webhookEvent.update({ where: { id: eventId }, data: { status: "PENDING" } });

    // Find all active endpoints for this developer/org
    const endpoints = await db.webhookEndpoint.findMany({ where: { isActive: true } });
    for (const endpoint of endpoints) {
      await db.webhookDelivery.create({ data: { eventId, endpointId: endpoint.id, status: "PENDING" } });
    }

    return { eventId, deliveries: endpoints.length };
  }

  /**
   * Get sandbox stats.
   */
  async getStats() {
    const totalIntents = await db.paymentIntent.count();
    const sandboxIntents = await db.paymentIntent.count({
      where: { metadata: { contains: "sandbox" } },
    });
    const webhookEvents = await db.webhookEvent.count();
    return { totalIntents, sandboxIntents, webhookEvents };
  }
}

export const sandboxService = new SandboxService();
