/**
 * DepositService — fiat deposit flow
 *
 * Flow: Customer pays → Provider confirms → Deposit Intent created →
 *       Ledger records → Mint tGHS → Credit wallet → Completed
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { paymentRailRouter } from "./rail-router";
import { walletService } from "../wallet/wallet-service";
import { twinTokenService } from "../twin-token/twin-token-service";
import { ledgerService } from "../ledger/ledger-service";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const DEPOSIT_EVENTS = {
  DEPOSIT_CREATED: "deposit.created",
  DEPOSIT_CONFIRMED: "deposit.confirmed",
  DEPOSIT_COMPLETED: "deposit.completed",
  DEPOSIT_FAILED: "deposit.failed",
} as const;

export interface CreateDepositInput {
  userId: string;
  walletId: string;
  amount: string;
  currency: string;
  country: string;
  paymentMethod?: string;
  providerName?: string;
  idempotencyKey?: string;
}

export class DepositService {
  async create(input: CreateDepositInput) {
    // Idempotency
    if (input.idempotencyKey) {
      const existing = await db.depositIntent.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (existing) return existing;
    }

    // Route to provider
    const route = input.providerName
      ? { selectedProvider: { name: input.providerName } as never, estimatedFee: "0", estimatedTimeMins: 0, alternatives: [], reasoning: "User-specified" }
      : await paymentRailRouter.route({ country: input.country, currency: input.currency, amount: input.amount, paymentMethod: input.paymentMethod });

    const providerName = (route.selectedProvider as { name: string }).name;

    const deposit = await db.depositIntent.create({
      data: {
        userId: input.userId,
        walletId: input.walletId,
        amount: input.amount,
        currency: input.currency,
        country: input.country,
        providerId: providerName,
        paymentMethod: input.paymentMethod ?? null,
        status: "PENDING",
        idempotencyKey: input.idempotencyKey ?? null,
        metadata: safeJsonStringify({ route: (route as { reasoning?: string }).reasoning ?? "" }),
      },
    });

    const bus = getEventBus();
    await bus.publish(DEPOSIT_EVENTS.DEPOSIT_CREATED, { depositId: deposit.id, amount: input.amount, currency: input.currency }, { depositId: deposit.id });

    return deposit;
  }

  /**
   * Confirm a deposit (provider has received the payment).
   * Mints Twin Tokens and credits the wallet.
   */
  async confirm(depositId: string, providerReference: string) {
    const deposit = await db.depositIntent.findUnique({ where: { id: depositId } });
    if (!deposit) throw new Error("Deposit not found");
    if (deposit.status !== "PENDING") throw new Error(`Deposit not pending: ${deposit.status}`);

    await db.depositIntent.update({
      where: { id: depositId },
      data: { status: "CONFIRMED", confirmedAt: new Date(), providerReference },
    });

    const bus = getEventBus();
    await bus.publish(DEPOSIT_EVENTS.DEPOSIT_CONFIRMED, { depositId }, { depositId });

    // Mint Twin Tokens
    const mintResult = await twinTokenService.deposit({
      walletId: deposit.walletId,
      fiatCurrency: deposit.currency,
      amount: deposit.amount,
      reference: `deposit_${depositId}`,
    });

    await db.depositIntent.update({
      where: { id: depositId },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        twinTokenCode: mintResult.tokenCode,
        mintReference: `deposit_${depositId}`,
      },
    });

    await auditService.log({ action: "deposit.completed", resource: "deposit_intent", metadata: { depositId, amount: deposit.amount, currency: deposit.currency, tokenCode: mintResult.tokenCode } });
    await bus.publish(DEPOSIT_EVENTS.DEPOSIT_COMPLETED, { depositId, tokenCode: mintResult.tokenCode }, { depositId });

    return { depositId, status: "COMPLETED", tokenCode: mintResult.tokenCode };
  }

  async fail(depositId: string, reason: string) {
    const updated = await db.depositIntent.update({
      where: { id: depositId },
      data: { status: "FAILED", failedAt: new Date(), failureReason: reason },
    });
    const bus = getEventBus();
    await bus.publish(DEPOSIT_EVENTS.DEPOSIT_FAILED, { depositId, reason }, { depositId });
    return updated;
  }

  async getById(id: string) {
    return db.depositIntent.findUnique({ where: { id } });
  }

  async list(filters?: { userId?: string; status?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.userId) where.userId = filters.userId;
    if (filters?.status) where.status = filters.status;
    return db.depositIntent.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }
}

export const depositService = new DepositService();
export { DEPOSIT_EVENTS };
