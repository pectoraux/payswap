/**
 * WithdrawalService — fiat withdrawal flow
 *
 * Flow: User requests → Burn tGHS → Rail router selects provider →
 *       Provider payout → Ledger reconciliation → Completed
 */

import { db } from "../../db";
import { safeJsonStringify } from "../../packages/shared";
import { paymentRailRouter } from "./rail-router";
import { getRailProvider } from "./rail-providers";
import { twinTokenService } from "../twin-token/twin-token-service";
import { ledgerService } from "../ledger/ledger-service";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const WITHDRAWAL_EVENTS = {
  WITHDRAWAL_CREATED: "withdrawal.created",
  WITHDRAWAL_PROCESSING: "withdrawal.processing",
  WITHDRAWAL_COMPLETED: "withdrawal.completed",
  WITHDRAWAL_FAILED: "withdrawal.failed",
} as const;

export interface CreateWithdrawalInput {
  userId: string;
  walletId: string;
  amount: string;
  currency: string;
  country: string;
  payoutMethod: string;
  recipientAccount: string;
  recipientName?: string;
  providerName?: string;
  idempotencyKey?: string;
}

export class WithdrawalService {
  async create(input: CreateWithdrawalInput) {
    if (input.idempotencyKey) {
      const existing = await db.withdrawalIntent.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (existing) return existing;
    }

    // Burn Twin Tokens first
    const burnResult = await twinTokenService.withdraw({
      walletId: input.walletId,
      fiatCurrency: input.currency,
      amount: input.amount,
      reference: `withdrawal_${Date.now()}`,
    });

    // Route to provider
    const route = input.providerName
      ? { selectedProvider: { name: input.providerName } as never, estimatedFee: "0", estimatedTimeMins: 0, alternatives: [], reasoning: "User-specified" }
      : await paymentRailRouter.route({ country: input.country, currency: input.currency, amount: input.amount, preference: "CHEAPEST" });

    const providerName = (route.selectedProvider as { name: string }).name;

    const withdrawal = await db.withdrawalIntent.create({
      data: {
        userId: input.userId,
        walletId: input.walletId,
        amount: input.amount,
        currency: input.currency,
        country: input.country,
        payoutMethod: input.payoutMethod,
        recipientAccount: input.recipientAccount,
        recipientName: input.recipientName ?? null,
        providerId: providerName,
        status: "PENDING",
        twinTokenCode: burnResult.tokenCode,
        burnReference: `withdrawal_${Date.now()}`,
        idempotencyKey: input.idempotencyKey ?? null,
        metadata: safeJsonStringify({ route: (route as { reasoning?: string }).reasoning ?? "" }),
      },
    });

    const bus = getEventBus();
    await bus.publish(WITHDRAWAL_EVENTS.WITHDRAWAL_CREATED, { withdrawalId: withdrawal.id, amount: input.amount }, { withdrawalId: withdrawal.id });

    return withdrawal;
  }

  /**
   * Execute the payout via the provider.
   */
  async execute(withdrawalId: string) {
    const withdrawal = await db.withdrawalIntent.findUnique({ where: { id: withdrawalId } });
    if (!withdrawal) throw new Error("Withdrawal not found");
    if (withdrawal.status !== "PENDING") throw new Error(`Withdrawal not pending: ${withdrawal.status}`);

    await db.withdrawalIntent.update({ where: { id: withdrawalId }, data: { status: "PROCESSING", processingAt: new Date() } });

    const bus = getEventBus();
    await bus.publish(WITHDRAWAL_EVENTS.WITHDRAWAL_PROCESSING, { withdrawalId }, { withdrawalId });

    try {
      const provider = getRailProvider(withdrawal.providerId!);
      const result = await provider.createPayout({
        amount: withdrawal.amount,
        currency: withdrawal.currency,
        country: withdrawal.country,
        payoutMethod: withdrawal.payoutMethod,
        recipientAccount: withdrawal.recipientAccount,
        recipientName: withdrawal.recipientName ?? undefined,
        reference: withdrawalId,
      });

      // Record rail transaction — look up DB provider by name
      const dbProvider = await db.paymentRailProvider.findUnique({ where: { name: withdrawal.providerId! } });
      await db.paymentRailTransaction.create({
        data: {
          providerId: dbProvider?.id ?? withdrawal.providerId!,
          providerType: provider.providerType,
          withdrawalIntentId: withdrawalId,
          providerReference: result.providerReference,
          type: "PAYOUT",
          amount: withdrawal.amount,
          currency: withdrawal.currency,
          status: result.status === "SUCCESS" ? "SUCCESS" : "PROCESSING",
          fee: result.fee,
          completedAt: result.status === "SUCCESS" ? new Date() : null,
          responseData: safeJsonStringify(result.details),
        },
      });

      if (result.status === "SUCCESS" || result.status === "PROCESSING") {
        await db.withdrawalIntent.update({
          where: { id: withdrawalId },
          data: {
            status: "COMPLETED",
            completedAt: new Date(),
            providerReference: result.providerReference,
          },
        });

        await auditService.log({ action: "withdrawal.completed", resource: "withdrawal_intent", metadata: { withdrawalId, provider: withdrawal.providerId, amount: withdrawal.amount } });
        await bus.publish(WITHDRAWAL_EVENTS.WITHDRAWAL_COMPLETED, { withdrawalId, providerReference: result.providerReference }, { withdrawalId });

        return { withdrawalId, status: "COMPLETED", providerReference: result.providerReference };
      } else {
        throw new Error("Provider returned failed status");
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Unknown";
      await db.withdrawalIntent.update({
        where: { id: withdrawalId },
        data: { status: "FAILED", failedAt: new Date(), failureReason: reason },
      });
      await bus.publish(WITHDRAWAL_EVENTS.WITHDRAWAL_FAILED, { withdrawalId, reason }, { withdrawalId });
      throw err;
    }
  }

  async getById(id: string) {
    return db.withdrawalIntent.findUnique({ where: { id } });
  }

  async list(filters?: { userId?: string; status?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.userId) where.userId = filters.userId;
    if (filters?.status) where.status = filters.status;
    return db.withdrawalIntent.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }
}

export const withdrawalService = new WithdrawalService();
export { WITHDRAWAL_EVENTS };
