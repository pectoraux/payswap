/**
 * NetworkMarketplaceService — discover countries, liquidity needs, and opportunities
 *
 * Example:
 *   Nigeria: PARTIALLY_ACTIVE, needed $500k, available $120k, providers 15, merchants 230
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField, CountryCode } from "../../packages/shared";
import type { CountryNetworkInfo } from "../../packages/shared/m5";
import { countryAdapterService } from "../country/country-adapter-service";

export class NetworkMarketplaceService {
  /**
   * Get the network status of all countries.
   */
  async getCountries(): Promise<CountryNetworkInfo[]> {
    const configs = await db.countryConfig.findMany();
    const providers = await db.communityProvider.groupBy({
      by: ["country"],
      _count: { id: true },
      where: { activationStatus: "ACTIVE" },
    });
    const merchants = await db.merchant.groupBy({
      by: ["country"],
      _count: { id: true },
    });

    // Get total liquidity per country (from virtual reserves)
    const reserves = await db.virtualReserve.findMany();

    const result: CountryNetworkInfo[] = [];
    const allCountryCodes = [CountryCode.GH, CountryCode.NG, CountryCode.KE];

    for (const code of allCountryCodes) {
      const config = configs.find((c) => c.country === code);
      const isActive = config?.isActive ?? false;
      const providerCount = providers.find((p) => p.country === code)?._count.id ?? 0;
      const merchantCount = merchants.find((m) => m.country === code)?._count.id ?? 0;

      // Calculate liquidity for this country's currency
      const currency = code === CountryCode.GH ? "GHS" : code === CountryCode.NG ? "NGN" : "KES";
      const countryReserves = reserves.filter((r) => r.currency === currency);
      const totalLiquidity = countryReserves.reduce((sum, r) => sum + Number(r.availableBalance), 0);

      // Determine status
      let status = "INACTIVE";
      if (isActive && providerCount > 0 && totalLiquidity > 0) status = "ACTIVE";
      else if (isActive || providerCount > 0 || totalLiquidity > 0) status = "PARTIALLY_ACTIVE";
      else if (config) status = "PENDING";

      // Liquidity needs (mock heuristic: target 10x current or 500k minimum)
      const target = Math.max(500000, totalLiquidity * 2);
      const needed = Math.max(0, target - totalLiquidity);

      result.push({
        country: code,
        currency,
        activationStatus: status,
        providers: providerCount,
        merchants: merchantCount,
        totalLiquidity: String(totalLiquidity),
        liquidityNeeded: String(needed),
        liquidityAvailable: String(totalLiquidity),
        communities: providerCount,
      });
    }

    return result;
  }

  /**
   * Get detailed info for a specific country.
   */
  async getCountry(country: string): Promise<CountryNetworkInfo & { providers: { id: string; communityName: string; status: string; capacity: string }[]; opportunities: string[] }> {
    const countries = await this.getCountries();
    const info = countries.find((c) => c.country === country);
    if (!info) throw new Error(`Country not found: ${country}`);

    const providers = await db.communityProvider.findMany({
      where: { country },
      orderBy: { createdAt: "desc" },
    });

    const opportunities: string[] = [];
    if (Number(info.liquidityNeeded) > 0) {
      opportunities.push(`Liquidity needed: ${info.liquidityNeeded} ${info.currency}`);
    }
    if (info.providers < 5) {
      opportunities.push(`Community providers needed (current: ${info.providers}, target: 5+)`);
    }
    if (info.activationStatus !== "ACTIVE") {
      opportunities.push("Country is not fully active — activation opportunity");
    }

    return {
      ...info,
      providers: providers.map((p) => ({
        id: p.id,
        communityName: p.communityName,
        status: p.activationStatus,
        capacity: p.maxCapacity,
      })),
      opportunities,
    };
  }

  /**
   * Apply to activate a community in a country.
   */
  async applyCommunity(input: {
    country: string;
    communityName: string;
    operatingRegion: string;
    organizationId?: string;
  }): Promise<{ applicationId: string; country: string; status: string }> {
    // This delegates to CommunityProviderService.apply
    const { communityProviderService } = await import("../community/community-provider-service");
    const provider = await communityProviderService.apply({
      organizationId: input.organizationId,
      country: input.country,
      communityName: input.communityName,
      operatingRegion: input.operatingRegion,
    });

    return {
      applicationId: provider.id,
      country: input.country,
      status: provider.activationStatus,
    };
  }

  /**
   * Get network-wide stats.
   */
  async getNetworkStats() {
    const countries = await this.getCountries();
    const activeCountries = countries.filter((c) => c.activationStatus === "ACTIVE").length;
    const totalLiquidity = countries.reduce((sum, c) => sum + Number(c.totalLiquidity), 0);
    const totalProviders = countries.reduce((sum, c) => sum + c.providers, 0);
    const totalMerchants = countries.reduce((sum, c) => sum + c.merchants, 0);
    const totalNeeded = countries.reduce((sum, c) => sum + Number(c.liquidityNeeded), 0);

    return {
      totalCountries: countries.length,
      activeCountries,
      partiallyActiveCountries: countries.filter((c) => c.activationStatus === "PARTIALLY_ACTIVE").length,
      pendingCountries: countries.filter((c) => c.activationStatus === "PENDING").length,
      totalProviders,
      totalMerchants,
      totalLiquidity: String(totalLiquidity),
      totalLiquidityNeeded: String(totalNeeded),
      countries,
    };
  }
}

export const networkMarketplaceService = new NetworkMarketplaceService();
