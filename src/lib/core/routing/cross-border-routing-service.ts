/**
 * Cross-Border Routing Engine
 *
 * Given origin, destination, currency, amount — generates:
 * best path, estimated fees, FX, provider chain, reserve chain,
 * settlement path, expected completion time, fallback paths.
 *
 * Integrates with: ReserveOrchestration, CountryAdapter, LiquidityProvider
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField, CountryCode } from "../../packages/shared";
import type { RoutingPlan, RoutingHop } from "../../packages/shared/m2";
import { countryAdapterService } from "../country/country-adapter-service";
import { reserveOrchestrationService } from "../reserve/reserve-orchestration-service";
import { liquidityProviderService } from "../liquidity/liquidity-provider-service";

export interface RoutingRequest {
  originCountry: CountryCode;
  destinationCountry: CountryCode;
  sourceCurrency: string;
  destinationCurrency: string;
  amount: string;
  prioritize?: "RISK" | "LIQUIDITY" | "COST" | "LATENCY" | "REPUTATION";
}

// Mock FX rates (base units). In production, FX engine provides these.
const FX_RATES: Record<string, number> = {
  "GHS_NGN": 125.5,
  "NGN_GHS": 0.008,
  "GHS_USD": 0.08,
  "USD_GHS": 12.5,
  "NGN_USD": 0.0008,
  "USD_NGN": 1250,
  "GHS_KES": 10.5,
  "KES_GHS": 0.095,
  "NGN_KES": 0.084,
  "KES_NGN": 11.9,
  "USD_USD": 1,
  "GHS_GHS": 1,
  "NGN_NGN": 1,
  "KES_KES": 1,
};

export class CrossBorderRoutingService {
  async route(request: RoutingRequest): Promise<RoutingPlan & { quoteId: string }> {
    const {
      originCountry,
      destinationCountry,
      sourceCurrency,
      destinationCurrency,
      amount,
      prioritize,
    } = request;

    // 1. Get country configs
    const originConfig = countryAdapterService.getStaticConfig(originCountry);
    const destConfig = countryAdapterService.getStaticConfig(destinationCountry);
    if (!originConfig) throw new Error(`No config for origin: ${originCountry}`);
    if (!destConfig) throw new Error(`No config for destination: ${destinationCountry}`);

    // 2. Determine FX rate
    const fxKey = `${sourceCurrency}_${destinationCurrency}`;
    const fxRate = FX_RATES[fxKey] ?? 1;
    const destinationAmount = String(Math.round(Number(amount) * fxRate));

    // 3. Pick a liquidity provider (prefer one that supports both countries)
    const allProviders = await liquidityProviderService.list({ status: "ACTIVE" as never });
    const provider = allProviders.find((p) => {
      const caps = p.capabilities;
      return caps.countries?.includes(originCountry) && caps.countries?.includes(destinationCountry);
    }) ?? allProviders[0];

    // 4. Select reserve for destination currency
    const reserveSelection = await reserveOrchestrationService.selectReserve({
      currency: destinationCurrency,
      amount: destinationAmount,
      prioritize,
    });

    // 5. Build routing hops
    const hops: RoutingHop[] = [];
    let step = 1;
    let runningFee = 0;
    let totalLatency = 0;

    // Hop 1: Payment collection at origin
    const paymentFee = Math.round(Number(amount) * 0.015); // 1.5%
    runningFee += paymentFee;
    hops.push({
      step: step++,
      type: "PAYMENT",
      provider: provider?.name ?? "payswap-collect",
      reserve: "origin-collection",
      currency: sourceCurrency,
      amount,
      fee: String(paymentFee),
      latencyMs: 2000,
    });
    totalLatency += 2000;

    // Hop 2: FX conversion
    const fxFee = Math.round(Number(amount) * 0.005); // 0.5%
    runningFee += fxFee;
    hops.push({
      step: step++,
      type: "FX",
      provider: "PAYSWAP_FX",
      reserve: "fx-pool",
      currency: `${sourceCurrency}→${destinationCurrency}`,
      amount: destinationAmount,
      fee: String(fxFee),
      latencyMs: 500,
    });
    totalLatency += 500;

    // Hop 3: Settlement via reserve
    const settlementFee = Number(reserveSelection.selected?.costBps ?? 10) * Number(destinationAmount) / 10000;
    runningFee += settlementFee;
    hops.push({
      step: step++,
      type: "SETTLEMENT",
      provider: reserveSelection.selected?.source ?? "PAYSWAP",
      reserve: reserveSelection.selected?.id ?? "default",
      currency: destinationCurrency,
      amount: destinationAmount,
      fee: String(Math.round(settlementFee)),
      latencyMs: reserveSelection.selected?.latencyMs ?? 1000,
    });
    totalLatency += reserveSelection.selected?.latencyMs ?? 1000;

    // Hop 4: Payout at destination
    const payoutFee = Math.round(Number(destinationAmount) * 0.01); // 1%
    runningFee += payoutFee;
    hops.push({
      step: step++,
      type: "PAYOUT",
      provider: destConfig.mobileMoney[0] ?? destConfig.bankRails[0] ?? "bank_transfer",
      reserve: reserveSelection.selected?.id ?? "default",
      currency: destinationCurrency,
      amount: destinationAmount,
      fee: String(payoutFee),
      latencyMs: 3000,
    });
    totalLatency += 3000;

    // 5b. Compute completion time (minutes, min 1)
    const estimatedCompletionTimeMins = Math.max(1, Math.round(totalLatency / 60000));

    // 6. Build fallback paths (alternative reserves)
    const fallbackPaths: RoutingHop[][] = reserveSelection.alternatives.slice(0, 2).map((altReserve) => {
      return hops.map((h) => {
        if (h.type === "SETTLEMENT") {
          return { ...h, provider: altReserve.source, reserve: altReserve.id, latencyMs: altReserve.latencyMs };
        }
        return h;
      });
    });

    // 7. Generate explanation
    const explanation = [
      `Route: ${originCountry} → ${destinationCountry} (${sourceCurrency} → ${destinationCurrency}).`,
      `Amount: ${amount} ${sourceCurrency} → ${destinationAmount} ${destinationCurrency} at FX ${fxRate}.`,
      `Provider chain: ${hops.map((h) => h.provider).join(" → ")}.`,
      `Reserve: ${reserveSelection.selected?.source ?? "none"} (${reserveSelection.selected?.id.slice(-8) ?? "n/a"}).`,
      `Total fees: ${Math.round(runningFee)} (${(runningFee / Number(amount) * 100).toFixed(2)}%).`,
      `Estimated completion: ${estimatedCompletionTimeMins} mins.`,
      reserveSelection.explanation,
    ].join(" ");

    // 8. Persist quote
    const quote = await db.crossBorderQuote.create({
      data: {
        originCountry,
        destinationCountry,
        sourceCurrency,
        destinationCurrency,
        amount,
        routingPlan: safeJsonStringify({ bestPath: hops, providerChain: hops.map((h) => h.provider), reserveChain: [reserveSelection.selected?.id ?? "none"], settlementPath: ["collection", "fx", "reserve", "payout"] }),
        estimatedFees: String(Math.round(runningFee)),
        fxRate: String(fxRate),
        estimatedCompletion: safeJsonStringify({ minutes: estimatedCompletionTimeMins, fallbackPaths: fallbackPaths.length }),
        status: "QUOTE",
        liquidityProviderId: provider?.id ?? null,
      },
    });

    return {
      quoteId: quote.id,
      bestPath: hops,
      providerChain: hops.map((h) => h.provider),
      reserveChain: [reserveSelection.selected?.id ?? "none"],
      settlementPath: ["collection", "fx", "reserve", "payout"],
      estimatedFees: String(Math.round(runningFee)),
      fxRate: String(fxRate),
      estimatedCompletionTimeMins: estimatedCompletionTimeMins,
      fallbackPaths,
      explanation,
    };
  }

  async getQuote(id: string) {
    const row = await db.crossBorderQuote.findUnique({ where: { id } });
    if (!row) return null;
    return {
      id: row.id,
      originCountry: row.originCountry,
      destinationCountry: row.destinationCountry,
      sourceCurrency: row.sourceCurrency,
      destinationCurrency: row.destinationCurrency,
      amount: row.amount,
      routingPlan: parseJsonField(row.routingPlan, {}),
      estimatedFees: row.estimatedFees,
      fxRate: row.fxRate,
      estimatedCompletion: parseJsonField(row.estimatedCompletion, {}),
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listQuotes(limit = 20) {
    const rows = await db.crossBorderQuote.findMany({ orderBy: { createdAt: "desc" }, take: limit });
    return rows.map((r) => ({
      id: r.id,
      originCountry: r.originCountry,
      destinationCountry: r.destinationCountry,
      amount: r.amount,
      fxRate: r.fxRate,
      estimatedFees: r.estimatedFees,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}

export const crossBorderRoutingService = new CrossBorderRoutingService();
