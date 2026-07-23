/**
 * NetworkExpansionAgent — AI agent for network growth
 *
 * Identifies underserved regions, analyzes transaction demand,
 * recommends activation opportunities, finds liquidity providers,
 * suggests collateral requirements.
 *
 * AI remains advisory only. Flow: Recommendation → Human/Admin Approval → Execution
 */

import { AgentType, type AgentRecommendation } from "../../packages/shared/m3";
import { aiRecommendationService } from "../agents/agent-service";
import { networkMarketplaceService } from "../marketplace/network-marketplace-service";
import { db } from "../../db";

export interface ExpansionRecommendation {
  country: string;
  region: string;
  demand: string; // "HIGH" | "MEDIUM" | "LOW"
  currentLiquidity: string;
  recommendedCapacity: string;
  recommendedProviders: number;
  estimatedCollateral: string;
  reasoning: string;
  confidenceScore: number;
}

export class NetworkExpansionAgent {
  readonly type = AgentType.ROUTING;

  /**
   * Analyze the network and generate expansion recommendations.
   */
  async analyze(): Promise<ExpansionRecommendation[]> {
    const stats = await networkMarketplaceService.getNetworkStats();
    const recommendations: ExpansionRecommendation[] = [];

    for (const country of stats.countries) {
      const needed = Number(country.liquidityNeeded);
      const current = Number(country.totalLiquidity);

      if (country.activationStatus !== "ACTIVE" || needed > 0) {
        const demand = needed > 500000 ? "HIGH" : needed > 100000 ? "MEDIUM" : "LOW";
        const recommendedProviders = Math.max(1, Math.ceil(needed / 100000));
        const recommendedCapacity = String(needed);
        const estimatedCollateral = String(Math.ceil(needed / 0.9)); // at 90% ratio

        recommendations.push({
          country: country.country,
          region: "All regions",
          demand,
          currentLiquidity: country.totalLiquidity,
          recommendedCapacity,
          recommendedProviders,
          estimatedCollateral,
          reasoning: `${country.country} is ${country.activationStatus} with ${country.providers} providers and ${country.liquidityAvailable} ${country.currency} available. Liquidity needed: ${country.liquidityNeeded} ${country.currency}. Recommend ${recommendedProviders} community providers with ${estimatedCollateral} ${country.currency} collateral (at 90% ratio) to unlock ${recommendedCapacity} capacity.`,
          confidenceScore: demand === "HIGH" ? 0.9 : demand === "MEDIUM" ? 0.75 : 0.6,
        });
      }
    }

    return recommendations;
  }

  /**
   * Generate a recommendation and persist it as an AI recommendation.
   */
  async recommend(): Promise<AgentRecommendation> {
    const recs = await this.analyze();
    const top = recs[0];

    if (!top) {
      return aiRecommendationService.create({
        agentType: AgentType.ROUTING,
        recommendationType: "NETWORK_EXPANSION",
        payload: { message: "No expansion opportunities found — network is well-covered." },
        reasoning: "All countries are active with sufficient liquidity.",
        confidenceScore: 0.5,
      });
    }

    return aiRecommendationService.create({
      agentType: AgentType.ROUTING,
      recommendationType: "NETWORK_EXPANSION",
      payload: {
        country: top.country,
        demand: top.demand,
        currentLiquidity: top.currentLiquidity,
        recommendedCapacity: top.recommendedCapacity,
        recommendedProviders: top.recommendedProviders,
        estimatedCollateral: top.estimatedCollateral,
      },
      reasoning: top.reasoning,
      confidenceScore: top.confidenceScore,
    });
  }

  /**
   * Find underserved regions within a country.
   */
  async findUnderservedRegions(country: string): Promise<{ region: string; providers: number; recommended: boolean }[]> {
    const providers = await db.communityProvider.findMany({ where: { country } });
    const regions = ["Greater Accra", "Ashanti", "Western", "Eastern", "Northern"]; // mock regions
    return regions.map((region) => {
      const count = providers.filter((p) => p.operatingRegion === region).length;
      return { region, providers: count, recommended: count < 2 };
    });
  }
}

export const networkExpansionAgent = new NetworkExpansionAgent();
