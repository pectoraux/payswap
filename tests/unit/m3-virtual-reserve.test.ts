import { describe, test, expect } from "bun:test";
import {
  ReserveSourceType,
  ReservationStatus,
  RoutePreference,
  ALL_RESERVE_SOURCE_TYPES,
} from "../../src/lib/packages/shared/m3";
import { virtualReserveNetworkService } from "../../src/lib/core/virtual-reserve/virtual-reserve-service";

describe("M3 Shared Types", () => {
  test("ReserveSourceType has all 6 source types", () => {
    expect(ALL_RESERVE_SOURCE_TYPES).toHaveLength(6);
    expect(ReserveSourceType.PAYSWAP_OWNED).toBe("PAYSWAP_OWNED");
    expect(ReserveSourceType.MERCHANT_CONTRIBUTED).toBe("MERCHANT_CONTRIBUTED");
    expect(ReserveSourceType.COMMUNITY_PROVIDER).toBe("COMMUNITY_PROVIDER");
    expect(ReserveSourceType.PARTNER_PSP).toBe("PARTNER_PSP");
    expect(ReserveSourceType.STABLECOIN).toBe("STABLECOIN");
    expect(ReserveSourceType.FUTURE_BLOCKCHAIN).toBe("FUTURE_BLOCKCHAIN");
  });

  test("ReservationStatus has all 6 states", () => {
    expect(ReservationStatus.CREATED).toBe("CREATED");
    expect(ReservationStatus.LOCKED).toBe("LOCKED");
    expect(ReservationStatus.USED).toBe("USED");
    expect(ReservationStatus.RELEASED).toBe("RELEASED");
    expect(ReservationStatus.EXPIRED).toBe("EXPIRED");
    expect(ReservationStatus.FAILED).toBe("FAILED");
  });

  test("RoutePreference has all 5 preferences", () => {
    expect(RoutePreference.CHEAPEST).toBe("CHEAPEST");
    expect(RoutePreference.FASTEST).toBe("FASTEST");
    expect(RoutePreference.MOST_RELIABLE).toBe("MOST_RELIABLE");
    expect(RoutePreference.LOWEST_RISK).toBe("LOWEST_RISK");
    expect(RoutePreference.BALANCED).toBe("BALANCED");
  });
});

describe("Virtual Reserve Network Service — scoring", () => {
  test("scoreReserve returns all 7 factors", () => {
    const reserve = {
      id: "test",
      sourceType: ReserveSourceType.PAYSWAP_OWNED,
      liquidityProviderId: null,
      merchantId: null,
      organizationId: null,
      currency: "GHS",
      availableBalance: "1000000",
      lockedBalance: "0",
      totalCapacity: "1000000",
      exposure: "0",
      maxExposure: "1000000",
      collateralRatio: 1.0,
      reputationScore: 90,
      riskScore: 10,
      complianceScore: 85,
      isActive: true,
      lastVerifiedAt: null,
    };
    const breakdown = virtualReserveNetworkService.scoreReserve(reserve, 1000, 1, RoutePreference.BALANCED);
    expect(breakdown).toHaveProperty("liquidityAvailability");
    expect(breakdown).toHaveProperty("providerReputation");
    expect(breakdown).toHaveProperty("settlementSpeed");
    expect(breakdown).toHaveProperty("cost");
    expect(breakdown).toHaveProperty("risk");
    expect(breakdown).toHaveProperty("fxefficiency");
    expect(breakdown).toHaveProperty("compliance");
    expect(breakdown).toHaveProperty("total");
    expect(breakdown.total).toBeGreaterThan(0);
    expect(breakdown.total).toBeLessThanOrEqual(100);
  });

  test("CHEAPEST preference favors low-cost sources", () => {
    const merchantReserve = {
      id: "m1", sourceType: ReserveSourceType.MERCHANT_CONTRIBUTED, liquidityProviderId: null, merchantId: null, organizationId: null,
      currency: "GHS", availableBalance: "100000", lockedBalance: "0", totalCapacity: "100000", exposure: "0", maxExposure: "90000",
      collateralRatio: 0.9, reputationScore: 80, riskScore: 15, complianceScore: 75, isActive: true, lastVerifiedAt: null,
    };
    const pspReserve = {
      id: "p1", sourceType: ReserveSourceType.PARTNER_PSP, liquidityProviderId: null, merchantId: null, organizationId: null,
      currency: "GHS", availableBalance: "100000", lockedBalance: "0", totalCapacity: "100000", exposure: "0", maxExposure: "90000",
      collateralRatio: 0.9, reputationScore: 80, riskScore: 15, complianceScore: 75, isActive: true, lastVerifiedAt: null,
    };
    const merchantScore = virtualReserveNetworkService.scoreReserve(merchantReserve, 1000, 1, RoutePreference.CHEAPEST);
    const pspScore = virtualReserveNetworkService.scoreReserve(pspReserve, 1000, 1, RoutePreference.CHEAPEST);
    // Merchant-contributed should score higher (cheaper) than partner PSP
    expect(merchantScore.cost).toBeGreaterThan(pspScore.cost);
  });

  test("LOWEST_RISK preference weights risk more heavily", () => {
    const lowRisk = {
      id: "lr", sourceType: ReserveSourceType.PAYSWAP_OWNED, liquidityProviderId: null, merchantId: null, organizationId: null,
      currency: "GHS", availableBalance: "100000", lockedBalance: "0", totalCapacity: "100000", exposure: "0", maxExposure: "100000",
      collateralRatio: 1.0, reputationScore: 95, riskScore: 5, complianceScore: 95, isActive: true, lastVerifiedAt: null,
    };
    const highRisk = {
      id: "hr", sourceType: ReserveSourceType.PARTNER_PSP, liquidityProviderId: null, merchantId: null, organizationId: null,
      currency: "GHS", availableBalance: "100000", lockedBalance: "0", totalCapacity: "100000", exposure: "0", maxExposure: "90000",
      collateralRatio: 0.9, reputationScore: 60, riskScore: 40, complianceScore: 60, isActive: true, lastVerifiedAt: null,
    };
    const lowScore = virtualReserveNetworkService.scoreReserve(lowRisk, 1000, 1, RoutePreference.LOWEST_RISK);
    const highScore = virtualReserveNetworkService.scoreReserve(highRisk, 1000, 1, RoutePreference.LOWEST_RISK);
    expect(lowScore.total).toBeGreaterThan(highScore.total);
  });
});
