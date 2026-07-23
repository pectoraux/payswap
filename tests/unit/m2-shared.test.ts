import { describe, test, expect } from "bun:test";
import {
  LiquidityProviderStatus,
  LP_LIFECYCLE,
  ReserveSource,
  RiskLevel,
  MerchantStatus,
  MerchantVerificationLevel,
  SimulationStatus,
  VerificationType,
} from "../../src/lib/packages/shared/m2";

describe("M2 Shared Types", () => {
  test("LiquidityProviderStatus has all lifecycle states", () => {
    expect(LiquidityProviderStatus.PENDING).toBe("PENDING");
    expect(LiquidityProviderStatus.KYB).toBe("KYB");
    expect(LiquidityProviderStatus.VERIFIED).toBe("VERIFIED");
    expect(LiquidityProviderStatus.ACTIVE).toBe("ACTIVE");
    expect(LiquidityProviderStatus.SUSPENDED).toBe("SUSPENDED");
    expect(LiquidityProviderStatus.OFFBOARDED).toBe("OFFBOARDED");
  });

  test("LP_LIFECYCLE has 6 stages in order", () => {
    expect(LP_LIFECYCLE).toHaveLength(6);
    expect(LP_LIFECYCLE[0]).toBe(LiquidityProviderStatus.PENDING);
    expect(LP_LIFECYCLE[5]).toBe(LiquidityProviderStatus.OFFBOARDED);
  });

  test("ReserveSource has all 5 sources", () => {
    expect(ReserveSource.PAYSWAP).toBe("PAYSWAP");
    expect(ReserveSource.LIQUIDITY_PROVIDER).toBe("LIQUIDITY_PROVIDER");
    expect(ReserveSource.APPLICATION).toBe("APPLICATION");
    expect(ReserveSource.STABLECOIN).toBe("STABLECOIN");
    expect(ReserveSource.PARTNER_PSP).toBe("PARTNER_PSP");
  });

  test("RiskLevel has 3 levels", () => {
    expect(RiskLevel.LOW).toBe("LOW");
    expect(RiskLevel.MEDIUM).toBe("MEDIUM");
    expect(RiskLevel.HIGH).toBe("HIGH");
  });

  test("MerchantStatus has all states", () => {
    expect(MerchantStatus.PENDING).toBe("PENDING");
    expect(MerchantStatus.UNDER_REVIEW).toBe("UNDER_REVIEW");
    expect(MerchantStatus.ACTIVE).toBe("ACTIVE");
    expect(MerchantStatus.SUSPENDED).toBe("SUSPENDED");
    expect(MerchantStatus.REJECTED).toBe("REJECTED");
  });

  test("MerchantVerificationLevel has 4 levels", () => {
    expect(MerchantVerificationLevel.NONE).toBe("NONE");
    expect(MerchantVerificationLevel.BASIC).toBe("BASIC");
    expect(MerchantVerificationLevel.FULL).toBe("FULL");
    expect(MerchantVerificationLevel.ENHANCED).toBe("ENHANCED");
  });

  test("SimulationStatus has 3 states", () => {
    expect(SimulationStatus.RUNNING).toBe("RUNNING");
    expect(SimulationStatus.COMPLETED).toBe("COMPLETED");
    expect(SimulationStatus.FAILED).toBe("FAILED");
  });

  test("VerificationType has 4 types", () => {
    expect(VerificationType.BALANCE).toBe("BALANCE");
    expect(VerificationType.CAPACITY).toBe("CAPACITY");
    expect(VerificationType.STATUS).toBe("STATUS");
    expect(VerificationType.SETTLEMENT).toBe("SETTLEMENT");
  });
});
