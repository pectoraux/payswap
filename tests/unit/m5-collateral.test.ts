import { describe, test, expect } from "bun:test";
import {
  CommunityProviderType,
  CommunityActivationStatus,
  VerificationStatus,
  ReputationTier,
  ACTIVATION_LIFECYCLE,
} from "../../src/lib/packages/shared/m5";
import { collateralRiskEngine } from "../../src/lib/core/collateral-provider/collateral-risk-engine";
import { MockCollateralProvider, getCollateralProvider } from "../../src/lib/core/collateral-provider/reserve-collateral-provider";

describe("M5 Shared Types", () => {
  test("CommunityProviderType has all 5 types", () => {
    expect(CommunityProviderType.COMMUNITY).toBe("COMMUNITY");
    expect(CommunityProviderType.MERCHANT).toBe("MERCHANT");
    expect(CommunityProviderType.INSTITUTION).toBe("INSTITUTION");
    expect(CommunityProviderType.PARTNER).toBe("PARTNER");
    expect(CommunityProviderType.PAYSWAP).toBe("PAYSWAP");
  });

  test("CommunityActivationStatus has full lifecycle", () => {
    expect(ACTIVATION_LIFECYCLE).toHaveLength(6);
    expect(ACTIVATION_LIFECYCLE[0]).toBe(CommunityActivationStatus.REQUESTED);
    expect(ACTIVATION_LIFECYCLE[3]).toBe(CommunityActivationStatus.ACTIVE);
    expect(ACTIVATION_LIFECYCLE[5]).toBe(CommunityActivationStatus.DEACTIVATED);
  });

  test("VerificationStatus has 4 states", () => {
    expect(VerificationStatus.NONE).toBe("NONE");
    expect(VerificationStatus.PENDING).toBe("PENDING");
    expect(VerificationStatus.VERIFIED).toBe("VERIFIED");
    expect(VerificationStatus.REJECTED).toBe("REJECTED");
  });

  test("ReputationTier has 5 tiers", () => {
    expect(ReputationTier.NEW).toBe("NEW");
    expect(ReputationTier.BRONZE).toBe("BRONZE");
    expect(ReputationTier.SILVER).toBe("SILVER");
    expect(ReputationTier.GOLD).toBe("GOLD");
    expect(ReputationTier.PLATINUM).toBe("PLATINUM");
  });
});

describe("Collateral Risk Engine", () => {
  test("new provider gets minimum ratio", async () => {
    const ratio = await collateralRiskEngine.calculateRatio({
      reputationScore: 0,
      verificationStatus: "NONE",
      fraudScore: 0,
      settlementSuccessRate: 0,
      transactionHistoryCount: 0,
    });
    // New provider with 0 reputation and 0 history should get minimum
    expect(ratio).toBe(0.5);
  });

  test("trusted provider gets higher ratio", async () => {
    const ratio = await collateralRiskEngine.calculateRatio({
      reputationScore: 90,
      verificationStatus: "FULL",
      fraudScore: 0,
      settlementSuccessRate: 0.98,
      hasPspConnection: true,
      transactionHistoryCount: 200,
    });
    expect(ratio).toBeGreaterThan(0.85);
  });

  test("fraud decreases ratio", async () => {
    const clean = await collateralRiskEngine.calculateRatio({
      reputationScore: 70, verificationStatus: "FULL", fraudScore: 0, settlementSuccessRate: 0.95,
    });
    const fraud = await collateralRiskEngine.calculateRatio({
      reputationScore: 70, verificationStatus: "FULL", fraudScore: 80, settlementSuccessRate: 0.95,
    });
    expect(fraud).toBeLessThan(clean);
  });

  test("ratio is clamped to policy bounds [0.5, 0.95]", async () => {
    const veryTrusted = await collateralRiskEngine.calculateRatio({
      reputationScore: 100, verificationStatus: "ENHANCED", fraudScore: 0, settlementSuccessRate: 1.0, hasPspConnection: true, transactionHistoryCount: 1000,
    });
    expect(veryTrusted).toBeLessThanOrEqual(0.95);

    const veryRisky = await collateralRiskEngine.calculateRatio({
      reputationScore: 0, verificationStatus: "NONE", fraudScore: 100, settlementSuccessRate: 0,
    });
    expect(veryRisky).toBeGreaterThanOrEqual(0.5);
  });

  test("calculateCapacity returns collateral × ratio", async () => {
    const { capacity, ratio } = await collateralRiskEngine.calculateCapacity("1000", {
      reputationScore: 80, verificationStatus: "FULL", fraudScore: 0, settlementSuccessRate: 0.95,
    });
    expect(Number(capacity)).toBe(Math.floor(1000 * ratio));
    expect(Number(capacity)).toBeLessThan(1000);
    expect(Number(capacity)).toBeGreaterThan(500);
  });

  test("getActivePolicy returns or creates default policy", async () => {
    const policy = await collateralRiskEngine.getActivePolicy();
    expect(policy.minimumRatio).toBe(0.5);
    expect(policy.maximumRatio).toBe(0.95);
    expect(policy.defaultRatio).toBe(0.9);
    expect(policy.isActive).toBe(true);
  });
});

describe("Mock Collateral Provider", () => {
  test("is auto-registered", () => {
    expect(() => getCollateralProvider("mock")).not.toThrow();
    const provider = getCollateralProvider("mock");
    expect(provider.network).toBe("mock");
  });

  test("lockCollateral returns lock result", async () => {
    const provider = new MockCollateralProvider();
    const result = await provider.lockCollateral({
      providerId: "test_lock_1",
      amount: "1000",
      currency: "USD",
    });
    expect(result.providerId).toBe("test_lock_1");
    expect(result.lockedAmount).toBe("1000");
    expect(result.collateralRatio).toBe(0.9);
    expect(result.maxCapacity).toBe("900"); // 1000 * 0.9
    expect(result.transactionHash).toBeTruthy();
  });

  test("getLockedCollateral after lock", async () => {
    const provider = new MockCollateralProvider();
    await provider.lockCollateral({ providerId: "test_lock_2", amount: "500", currency: "GHS" });
    const locked = await provider.getLockedCollateral("test_lock_2");
    expect(locked.amount).toBe("500");
    expect(locked.currency).toBe("GHS");
  });

  test("releaseCollateral reduces locked amount", async () => {
    const provider = new MockCollateralProvider();
    await provider.lockCollateral({ providerId: "test_release", amount: "1000", currency: "USD" });
    const result = await provider.releaseCollateral({ providerId: "test_release", amount: "400", currency: "USD" });
    expect(result.released).toBe(true);
    expect(result.remainingLocked).toBe("600");
  });

  test("releaseCollateral deletes when fully released", async () => {
    const provider = new MockCollateralProvider();
    await provider.lockCollateral({ providerId: "test_full_release", amount: "500", currency: "USD" });
    const result = await provider.releaseCollateral({ providerId: "test_full_release", amount: "500", currency: "USD" });
    expect(result.released).toBe(true);
    expect(result.remainingLocked).toBe("0");
    const locked = await provider.getLockedCollateral("test_full_release");
    expect(locked.amount).toBe("0");
  });

  test("calculateAvailableCapacity", async () => {
    const provider = new MockCollateralProvider();
    const capacity = provider.calculateAvailableCapacity({ lockedCollateral: "2000", collateralRatio: 0.85 });
    expect(capacity).toBe("1700"); // 2000 * 0.85
  });

  test("verifyOwnership returns verified with balance", async () => {
    const provider = new MockCollateralProvider();
    const result = await provider.verifyOwnership({
      providerId: "test_verify",
      walletAddress: "0xabc123",
      tokenCode: "tGHS",
    });
    expect(result.verified).toBe(true);
    expect(Number(result.balance)).toBeGreaterThan(0);
  });

  test("rejects non-positive lock amount", async () => {
    const provider = new MockCollateralProvider();
    await expect(provider.lockCollateral({ providerId: "test_zero", amount: "0", currency: "USD" })).rejects.toThrow("Amount must be positive");
  });
});
