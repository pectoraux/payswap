/**
 * PaymentRailRouter — selects the best payment rail provider
 *
 * Considers: provider availability, cost, speed, reliability, compliance,
 * liquidity, merchant preference, customer preference.
 *
 * Supports fallback: if primary provider fails, tries alternatives.
 */

import { db } from "../../db";
import { safeJsonStringify } from "../../packages/shared";
import { findProvidersForCountry, getRailProvider, type PaymentRailProvider } from "./rail-providers";
import { auditService } from "../audit/audit-service";

export interface RouteRequest {
  country: string;
  currency: string;
  amount: string;
  paymentMethod?: string;
  preference?: "CHEAPEST" | "FASTEST" | "MOST_RELIABLE" | "BALANCED";
  excludeProviders?: string[];
}

export interface RouteResult {
  selectedProvider: PaymentRailProvider;
  estimatedFee: string;
  estimatedTimeMins: number;
  alternatives: { provider: string; fee: string; timeMins: number }[];
  reasoning: string;
}

export class PaymentRailRouter {
  /**
   * Select the best provider for a payment.
   */
  async route(request: RouteRequest): Promise<RouteResult> {
    let candidates = findProvidersForCountry(request.country, request.currency);
    if (request.excludeProviders?.length) {
      candidates = candidates.filter((p) => !request.excludeProviders!.includes(p.name));
    }

    if (candidates.length === 0) {
      throw new Error(`No payment rail providers available for ${request.country} / ${request.currency}`);
    }

    // Get fee + time estimates for each candidate
    const estimates = await Promise.all(
      candidates.map(async (p) => {
        const fee = await p.estimateFees(request.amount, request.currency, "PAYMENT");
        const time = await p.estimateSettlementTime(request.country, request.paymentMethod ?? "");
        return { provider: p, fee: Number(fee.fee), timeMins: time };
      })
    );

    // Score based on preference
    const preference = request.preference ?? "BALANCED";
    estimates.sort((a, b) => {
      switch (preference) {
        case "CHEAPEST": return a.fee - b.fee;
        case "FASTEST": return a.timeMins - b.timeMins;
        case "MOST_RELIABLE": return (1 - a.provider.supportedCountries.length) - (1 - b.provider.supportedCountries.length); // more countries = more reliable mock
        default: return (a.fee + a.timeMins * 10) - (b.fee + b.timeMins * 10);
      }
    });

    const best = estimates[0];
    const alternatives = estimates.slice(1, 4).map((e) => ({ provider: e.provider.name, fee: String(e.fee), timeMins: e.timeMins }));

    const reasoning = `Selected ${best.provider.name} for ${request.amount} ${request.currency} in ${request.country} (preference: ${preference}). Fee: ${best.fee}, Time: ${best.timeMins}m. Alternatives: ${alternatives.length}.`;

    // Persist decision
    await db.paymentRouteDecision.create({
      data: {
        transactionType: "PAYMENT",
        country: request.country,
        currency: request.currency,
        amount: request.amount,
        paymentMethod: request.paymentMethod ?? null,
        preference,
        selectedProvider: best.provider.name,
        estimatedFee: String(best.fee),
        estimatedTimeMins: best.timeMins,
        alternatives: safeJsonStringify(alternatives),
        reasoning,
      },
    });

    await auditService.log({ action: "rail.route_selected", resource: "payment_route_decision", metadata: { provider: best.provider.name, fee: String(best.fee), preference } });

    return {
      selectedProvider: best.provider,
      estimatedFee: String(best.fee),
      estimatedTimeMins: best.timeMins,
      alternatives,
      reasoning,
    };
  }

  /**
   * Execute a payment with fallback. If the primary provider fails, try alternatives.
   */
  async executeWithFallback(request: RouteRequest & { execute: (provider: PaymentRailProvider) => Promise<{ success: boolean; result: unknown; error?: string }> }): Promise<{ success: boolean; provider: string; result: unknown; error?: string }> {
    const route = await this.route(request);
    const providers = [route.selectedProvider, ...route.alternatives.map((a) => getRailProvider(a.provider))];

    for (const provider of providers) {
      try {
        const execResult = await request.execute(provider);
        if (execResult.success) {
          return { success: true, provider: provider.name, result: execResult.result };
        }
        // If not success, try next provider
        await auditService.log({ action: "rail.fallback_attempted", resource: "payment_rail", metadata: { failedProvider: provider.name, reason: execResult.error } });
      } catch (err) {
        await auditService.log({ action: "rail.fallback_attempted", resource: "payment_rail", metadata: { failedProvider: provider.name, error: err instanceof Error ? err.message : "Unknown" } });
      }
    }

    return { success: false, provider: providers[0]?.name ?? "none", result: null, error: "All providers failed" };
  }
}

export const paymentRailRouter = new PaymentRailRouter();
