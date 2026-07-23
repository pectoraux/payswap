/**
 * Sandbox Financial Simulation
 *
 * Simulates a full cross-border payment flow:
 * Merchant in Ghana → Customer in Nigeria → Payment → FX → Settlement →
 * Provider payout → Ledger → Reconciliation → Completed
 *
 * Generates a complete event timeline with timestamps.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField, CountryCode } from "../../packages/shared";
import { SimulationStatus, type SimulationEvent, type SimulationResult } from "../../packages/shared/m2";
import { crossBorderRoutingService } from "../routing/cross-border-routing-service";
import { countryAdapterService } from "../country/country-adapter-service";
import { reserveOrchestrationService } from "../reserve/reserve-orchestration-service";
import { getEventBus } from "../events/event-bus";
import { auditService } from "../audit/audit-service";

export interface SimulationRequest {
  merchantId?: string;
  originCountry: CountryCode;
  destinationCountry: CountryCode;
  amount: string;
  currency: string;
}

function event(step: number, stage: string, actor: string, action: string, details: Record<string, unknown>, status: "SUCCESS" | "PENDING" | "FAILED" = "SUCCESS", offsetMs = 0): SimulationEvent {
  return {
    step,
    timestamp: new Date(Date.now() + offsetMs).toISOString(),
    stage,
    actor,
    action,
    status,
    details,
  };
}

export class SandboxSimulationService {
  async run(request: SimulationRequest): Promise<SimulationResult> {
    const { originCountry, destinationCountry, amount, currency, merchantId } = request;

    // Create simulation record
    const sim = await db.simulation.create({
      data: {
        merchantId: merchantId ?? null,
        scenario: `${originCountry}_TO_${destinationCountry}_PAYMENT`,
        originCountry,
        destinationCountry,
        amount,
        currency,
        status: SimulationStatus.RUNNING,
        eventTimeline: safeJsonStringify([]),
      },
    });

    const timeline: SimulationEvent[] = [];
    let step = 0;
    let offset = 0;

    try {
      // 1. Validate country configs
      const originConfig = countryAdapterService.getStaticConfig(originCountry);
      const destConfig = countryAdapterService.getStaticConfig(destinationCountry);
      if (!originConfig || !destConfig) throw new Error("Country not configured");

      timeline.push(event(++step, "VALIDATION", "country_adapter", "validate_origin", { country: originCountry, currency: originConfig.currency }, "SUCCESS", offset));
      offset += 100;
      timeline.push(event(++step, "VALIDATION", "country_adapter", "validate_destination", { country: destinationCountry, currency: destConfig.currency }, "SUCCESS", offset));
      offset += 100;

      // 2. Merchant initiates payment
      timeline.push(event(++step, "PAYMENT_INITIATION", "merchant", "create_payment_intent", { amount, currency, origin: originCountry }, "SUCCESS", offset));
      offset += 500;

      // 3. Customer pays
      timeline.push(event(++step, "PAYMENT_COLLECTION", "customer", "pay", { method: destConfig.mobileMoney[0] ?? "bank_transfer", amount, currency }, "SUCCESS", offset));
      offset += 2000;

      // 4. Route the cross-border payment
      const route = await crossBorderRoutingService.route({
        originCountry,
        destinationCountry,
        sourceCurrency: currency,
        destinationCurrency: destConfig.currency,
        amount,
      });

      timeline.push(event(++step, "ROUTING", "routing_engine", "generate_route", {
        quoteId: route.quoteId,
        providerChain: route.providerChain,
        estimatedFees: route.estimatedFees,
        fxRate: route.fxRate,
      }, "SUCCESS", offset));
      offset += 300;

      // 5. FX conversion
      timeline.push(event(++step, "FX", "fx_engine", "convert_currency", {
        from: currency,
        to: destConfig.currency,
        rate: route.fxRate,
        amount,
        converted: String(Math.round(Number(amount) * Number(route.fxRate))),
      }, "SUCCESS", offset));
      offset += 500;

      // 6. Reserve lock
      const destAmount = String(Math.round(Number(amount) * Number(route.fxRate)));
      const reserveSelection = await reserveOrchestrationService.selectReserve({
        currency: destConfig.currency,
        amount: destAmount,
      });
      if (reserveSelection.selected) {
        await reserveOrchestrationService.lockBalance(reserveSelection.selected.id, destAmount);
        timeline.push(event(++step, "RESERVE", "reserve_orchestrator", "lock_balance", {
          reserve: reserveSelection.selected.source,
          reserveId: reserveSelection.selected.id,
          amount: destAmount,
          currency: destConfig.currency,
        }, "SUCCESS", offset));
      } else {
        timeline.push(event(++step, "RESERVE", "reserve_orchestrator", "no_reserve_available", { currency: destConfig.currency, amount: destAmount }, "FAILED", offset));
      }
      offset += 200;

      // 7. Settlement
      timeline.push(event(++step, "SETTLEMENT", "settlement_engine", "create_settlement", {
        provider: route.providerChain[2] ?? "PAYSWAP",
        amount: destAmount,
        currency: destConfig.currency,
      }, "SUCCESS", offset));
      offset += 1500;

      // 8. Provider payout
      timeline.push(event(++step, "PAYOUT", "liquidity_provider", "initiate_payout", {
        provider: route.providerChain[0] ?? "paystack",
        destination: destinationCountry,
        method: destConfig.mobileMoney[0] ?? "bank_transfer",
        amount: destAmount,
      }, "SUCCESS", offset));
      offset += 3000;

      // 9. Ledger entry
      timeline.push(event(++step, "LEDGER", "ledger_service", "record_entry", {
        debit: { account: "merchant_wallet", amount, currency },
        credit: { account: "customer_payout", amount: destAmount, currency: destConfig.currency },
        balanced: true,
      }, "SUCCESS", offset));
      offset += 100;

      // 10. Reconciliation
      timeline.push(event(++step, "RECONCILIATION", "reconciliation_engine", "reconcile", {
        matched: true,
        discrepancies: 0,
        source: "ledger",
        destination: "provider_record",
      }, "SUCCESS", offset));
      offset += 200;

      // 11. Reserve settle (release locked funds)
      if (reserveSelection.selected) {
        await reserveOrchestrationService.settleBalance(reserveSelection.selected.id, destAmount);
        timeline.push(event(++step, "RESERVE", "reserve_orchestrator", "settle_balance", {
          reserve: reserveSelection.selected.source,
          amount: destAmount,
        }, "SUCCESS", offset));
      }
      offset += 100;

      // 12. Completed
      timeline.push(event(++step, "COMPLETION", "system", "simulation_completed", {
        totalSteps: step,
        totalFees: route.estimatedFees,
        totalTimeMs: offset,
        status: "COMPLETED",
      }, "SUCCESS", offset));

      const result = {
        status: SimulationStatus.COMPLETED,
        route,
        totalFees: route.estimatedFees,
        totalTimeMs: offset,
        totalSteps: step,
      };

      const updated = await db.simulation.update({
        where: { id: sim.id },
        data: {
          status: SimulationStatus.COMPLETED,
          eventTimeline: safeJsonStringify(timeline),
          result: safeJsonStringify(result),
          completedAt: new Date(),
        },
      });

      const bus = getEventBus();
      await bus.publish("simulation.completed", { simulationId: sim.id, scenario: updated.scenario });
      await auditService.log({ action: "simulation.completed", resource: "simulation", metadata: { simulationId: sim.id, scenario: updated.scenario } });

      return {
        id: updated.id,
        scenario: updated.scenario,
        originCountry: updated.originCountry,
        destinationCountry: updated.destinationCountry,
        amount: updated.amount,
        currency: updated.currency,
        status: SimulationStatus.COMPLETED,
        eventTimeline: timeline,
        result: result as unknown as Record<string, unknown>,
      };
    } catch (err) {
      timeline.push(event(++step, "ERROR", "system", "simulation_failed", { error: err instanceof Error ? err.message : "Unknown" }, "FAILED", offset));

      await db.simulation.update({
        where: { id: sim.id },
        data: {
          status: SimulationStatus.FAILED,
          eventTimeline: safeJsonStringify(timeline),
          result: safeJsonStringify({ error: err instanceof Error ? err.message : "Unknown" }),
          completedAt: new Date(),
        },
      });

      return {
        id: sim.id,
        scenario: sim.scenario,
        originCountry,
        destinationCountry,
        amount,
        currency,
        status: SimulationStatus.FAILED,
        eventTimeline: timeline,
        result: { error: err instanceof Error ? err.message : "Unknown" },
      };
    }
  }

  async getById(id: string): Promise<SimulationResult | null> {
    const row = await db.simulation.findUnique({ where: { id } });
    if (!row) return null;
    return {
      id: row.id,
      scenario: row.scenario,
      originCountry: row.originCountry,
      destinationCountry: row.destinationCountry,
      amount: row.amount,
      currency: row.currency,
      status: row.status as SimulationStatus,
      eventTimeline: parseJsonField(row.eventTimeline, []),
      result: parseJsonField(row.result, {}),
    };
  }

  async list(limit = 20): Promise<SimulationResult[]> {
    const rows = await db.simulation.findMany({ orderBy: { createdAt: "desc" }, take: limit });
    return rows.map((r) => ({
      id: r.id,
      scenario: r.scenario,
      originCountry: r.originCountry,
      destinationCountry: r.destinationCountry,
      amount: r.amount,
      currency: r.currency,
      status: r.status as SimulationStatus,
      eventTimeline: parseJsonField(r.eventTimeline, []),
      result: parseJsonField(r.result, {}),
    }));
  }
}

export const sandboxSimulationService = new SandboxSimulationService();
