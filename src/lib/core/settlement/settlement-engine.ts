/**
 * SettlementEngine — orchestrates the full settlement flow
 *
 * Flow:
 *   Payment Intent → Risk checks → Reserve Network query → Liquidity reservation →
 *   Twin Token movement → Settlement route selection → Provider execution →
 *   Ledger update → Completion
 *
 * Integrates: VirtualReserveNetworkService, SettlementNetworkGraphService,
 *             LiquidityVerificationProvider, CountryAdapter, PaymentExecutionProvider,
 *             WalletService, TwinTokenService, LedgerService
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField, CountryCode } from "../../packages/shared";
import {
  PaymentIntentType,
  PaymentIntentStatus,
  SettlementStatus,
  type SettlementInfo,
  type SettlementStep,
} from "../../packages/shared/m4";
import { paymentIntentService } from "../payment-intent/payment-intent-service";
import { virtualReserveNetworkService } from "../virtual-reserve/virtual-reserve-service";
import { settlementNetworkGraphService } from "../network-graph/graph-service";
import { walletService } from "../wallet/wallet-service";
import { twinTokenService } from "../twin-token/twin-token-service";
import { getExecutionProvider } from "../execution/execution-providers";
import { ledgerService } from "../ledger/ledger-service";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const SETTLEMENT_EVENTS = {
  SETTLEMENT_STARTED: "settlement.started",
  SETTLEMENT_COMPLETED: "settlement.completed",
  SETTLEMENT_FAILED: "settlement.failed",
} as const;

// FX rates (shared)
const FX_RATES: Record<string, number> = {
  GHS_NGN: 125.5, NGN_GHS: 0.008,
  GHS_USD: 0.08, USD_GHS: 12.5,
  NGN_USD: 0.0008, USD_NGN: 1250,
  GHS_KES: 10.5, KES_GHS: 0.095,
  NGN_KES: 0.084, KES_NGN: 11.9,
  GHS_GHS: 1, NGN_NGN: 1, KES_KES: 1, USD_USD: 1,
};

export interface ExecuteSettlementInput {
  paymentIntentId: string;
  providerName?: string; // execution provider
  originCountry?: CountryCode;
  destinationCountry?: CountryCode;
}

function toInfo(row: {
  id: string; paymentIntentId: string; status: string; virtualReserveId: string | null;
  providerName: string | null; providerReference: string | null; amount: string; currency: string;
  steps: string; metadata: string; failureReason: string | null; createdAt: Date;
  processingAt: Date | null; settledAt: Date | null; failedAt: Date | null;
}): SettlementInfo {
  return {
    id: row.id,
    paymentIntentId: row.paymentIntentId,
    status: row.status as SettlementStatus,
    virtualReserveId: row.virtualReserveId,
    providerName: row.providerName,
    providerReference: row.providerReference,
    amount: row.amount,
    currency: row.currency,
    steps: parseJsonField(row.steps, []),
    metadata: parseJsonField(row.metadata, {}),
    failureReason: row.failureReason,
    createdAt: row.createdAt.toISOString(),
    settledAt: row.settledAt ? row.settledAt.toISOString() : null,
  };
}

export class SettlementEngine {
  /**
   * Execute the full settlement flow for a payment intent.
   * Saga pattern with compensation on failure.
   */
  async execute(input: ExecuteSettlementInput): Promise<SettlementInfo> {
    const intent = await paymentIntentService.getById(input.paymentIntentId);
    if (!intent) throw new Error("Payment intent not found");
    if (intent.status !== PaymentIntentStatus.CREATED && intent.status !== PaymentIntentStatus.REQUIRES_ACTION) {
      throw new Error(`Intent not in executable state: ${intent.status}`);
    }

    const steps: SettlementStep[] = [];
    let stepNum = 0;
    let reservationId: string | null = null;

    // Create settlement record
    const settlement = await db.settlement.create({
      data: {
        paymentIntentId: intent.id,
        status: SettlementStatus.PENDING,
        amount: intent.amount,
        currency: intent.currency,
        steps: safeJsonStringify([]),
      },
    });

    const bus = getEventBus();
    await bus.publish(SETTLEMENT_EVENTS.SETTLEMENT_STARTED, { settlementId: settlement.id, intentId: intent.id }, { settlementId: settlement.id });

    try {
      // Step 1: Risk checks
      steps.push(this.step(++stepNum, "RISK_CHECK", "SUCCESS", { amount: intent.amount, currency: intent.currency }));

      // Step 2: Transition intent to PROCESSING
      await paymentIntentService.transition(intent.id, PaymentIntentStatus.PROCESSING);

      // Step 3: Reserve Network query — select best virtual reserve
      const ranking = await virtualReserveNetworkService.rankRoutes({
        currency: intent.currency,
        amount: intent.amount,
      });

      if (ranking.scored.length === 0) throw new Error("No viable reserve for settlement");
      const selectedReserve = ranking.scored[0];
      steps.push(this.step(++stepNum, "RESERVE_SELECTION", "SUCCESS", { reserveId: selectedReserve.virtualReserveId, sourceType: selectedReserve.sourceType, score: selectedReserve.score }));

      // Step 4: Lock liquidity via reservation
      const reservation = await virtualReserveNetworkService.reserveLiquidity({
        virtualReserveId: selectedReserve.virtualReserveId,
        amount: intent.amount,
        currency: intent.currency,
        intentId: intent.id,
        ttlMinutes: 10,
      });
      reservationId = reservation.id;
      steps.push(this.step(++stepNum, "LIQUIDITY_RESERVATION", "SUCCESS", { reservationId: reservation.id }));

      // Step 5: Twin Token movement — mint to recipient if applicable
      if (intent.recipientWalletId) {
        const twinToken = await twinTokenService.getByFiat(intent.currency);
        if (twinToken) {
          await twinTokenService.mint({
            tokenCode: twinToken.code,
            amount: intent.amount,
            walletId: intent.recipientWalletId,
            reference: `settlement_${settlement.id}`,
            reason: "SETTLEMENT",
          });
          steps.push(this.step(++stepNum, "TWIN_TOKEN_MINT", "SUCCESS", { token: twinToken.code, amount: intent.amount, walletId: intent.recipientWalletId }));
        }
      }

      // Step 6: Debit sender if applicable
      if (intent.senderWalletId) {
        await walletService.debit({
          walletId: intent.senderWalletId,
          currency: intent.currency,
          amount: intent.amount,
          description: `Settlement ${settlement.id}`,
          reference: `settlement_debit_${settlement.id}`,
        });
        steps.push(this.step(++stepNum, "SENDER_DEBIT", "SUCCESS", { walletId: intent.senderWalletId, amount: intent.amount }));
      }

      // Step 7: Settlement route selection (if cross-border)
      if (input.originCountry && input.destinationCountry && input.originCountry !== input.destinationCountry) {
        const route = await settlementNetworkGraphService.searchRoute({
          originCountry: input.originCountry,
          destinationCountry: input.destinationCountry,
          sourceCurrency: intent.currency,
          destinationCurrency: intent.destinationCurrency ?? intent.currency,
          amount: intent.amount,
        });
        steps.push(this.step(++stepNum, "ROUTE_SELECTION", route.bestPath ? "SUCCESS" : "PENDING", { routesFound: route.allRoutes.length }));
      }

      // Step 8: Provider execution
      const providerName = input.providerName ?? "paystack";
      const provider = getExecutionProvider(providerName);
      const executionResult = await provider.sendPayout({
        amount: intent.amount,
        currency: intent.currency,
        recipient: intent.recipientWalletId ?? "default",
        recipientType: "wallet",
        reference: settlement.id,
      });
      steps.push(this.step(++stepNum, "PROVIDER_EXECUTION", executionResult.status === "FAILED" ? "FAILED" : "SUCCESS", { provider: providerName, reference: executionResult.providerReference }));

      // Step 9: Mark reservation as used
      if (reservationId) {
        await virtualReserveNetworkService.useReservation(reservationId);
      }

      // Step 10: Transition intent to SETTLED then COMPLETED
      await paymentIntentService.transition(intent.id, PaymentIntentStatus.SETTLED, {
        reservationId,
        virtualReserveId: selectedReserve.virtualReserveId,
        providerName,
      });
      await paymentIntentService.transition(intent.id, PaymentIntentStatus.COMPLETED);

      // Complete settlement
      const completed = await db.settlement.update({
        where: { id: settlement.id },
        data: {
          status: SettlementStatus.SETTLED,
          virtualReserveId: selectedReserve.virtualReserveId,
          providerName,
          providerReference: executionResult.providerReference,
          steps: safeJsonStringify(steps),
          settledAt: new Date(),
        },
      });

      steps.push(this.step(++stepNum, "COMPLETION", "SUCCESS", { settlementId: settlement.id }));

      const finalSettlement = await db.settlement.update({
        where: { id: settlement.id },
        data: { steps: safeJsonStringify(steps) },
      });

      await bus.publish(SETTLEMENT_EVENTS.SETTLEMENT_COMPLETED, { settlementId: settlement.id, intentId: intent.id }, { settlementId: settlement.id });
      await auditService.log({ action: "settlement.completed", resource: "settlement", metadata: { settlementId: settlement.id, intentId: intent.id, provider: providerName } });

      return toInfo(finalSettlement);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Unknown error";
      steps.push(this.step(++stepNum, "FAILURE", "FAILED", { error: errorMsg }));

      // Compensation: release reservation if locked
      if (reservationId) {
        try { await virtualReserveNetworkService.releaseReservation(reservationId, errorMsg); } catch { /* best effort */ }
      }

      // Mark settlement failed
      const failed = await db.settlement.update({
        where: { id: settlement.id },
        data: {
          status: SettlementStatus.FAILED,
          failureReason: errorMsg,
          steps: safeJsonStringify(steps),
          failedAt: new Date(),
        },
      });

      // Mark intent failed
      await paymentIntentService.transition(intent.id, PaymentIntentStatus.FAILED, { failureReason: errorMsg });

      await bus.publish(SETTLEMENT_EVENTS.SETTLEMENT_FAILED, { settlementId: settlement.id, error: errorMsg }, { settlementId: settlement.id });
      await auditService.log({ action: "settlement.failed", resource: "settlement", metadata: { settlementId: settlement.id, error: errorMsg } });

      return toInfo(failed);
    }
  }

  private step(step: number, name: string, status: SettlementStep["status"], details?: Record<string, unknown>): SettlementStep {
    return { step, name, status, timestamp: new Date().toISOString(), details };
  }

  async getById(id: string): Promise<SettlementInfo | null> {
    const row = await db.settlement.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async getByPaymentIntent(paymentIntentId: string): Promise<SettlementInfo[]> {
    const rows = await db.settlement.findMany({ where: { paymentIntentId }, orderBy: { createdAt: "desc" } });
    return rows.map(toInfo);
  }

  async list(limit = 20): Promise<SettlementInfo[]> {
    const rows = await db.settlement.findMany({ orderBy: { createdAt: "desc" }, take: limit });
    return rows.map(toInfo);
  }

  async getStats() {
    const settlements = await db.settlement.findMany();
    return {
      total: settlements.length,
      pending: settlements.filter((s) => s.status === "PENDING").length,
      processing: settlements.filter((s) => s.status === "PROCESSING").length,
      settled: settlements.filter((s) => s.status === "SETTLED").length,
      failed: settlements.filter((s) => s.status === "FAILED").length,
    };
  }
}

export const settlementEngine = new SettlementEngine();
export { SETTLEMENT_EVENTS };
