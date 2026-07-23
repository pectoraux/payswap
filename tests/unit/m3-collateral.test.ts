import { describe, test, expect } from "bun:test";
import { collateralManagementService } from "../../src/lib/core/collateral/collateral-service";

describe("Collateral Management Service", () => {
  test("calculateDynamicRatio returns 1.0 for untrusted provider", () => {
    const ratio = collateralManagementService.calculateDynamicRatio({
      reputationScore: 0,
      verificationStatus: "NONE",
      fraudScore: 0,
      settlementSuccessRate: 0,
    });
    expect(ratio).toBe(1.0); // 100% collateral required
  });

  test("calculateDynamicRatio reduces ratio for high reputation", () => {
    const ratio = collateralManagementService.calculateDynamicRatio({
      reputationScore: 90,
      verificationStatus: "FULL",
      fraudScore: 0,
      settlementSuccessRate: 0.97,
      hasPspConnection: true,
      transactionHistoryCount: 150,
    });
    // Should be well below 1.0
    expect(ratio).toBeLessThan(0.7);
  });

  test("calculateDynamicRatio increases ratio for high fraud", () => {
    const ratio = collateralManagementService.calculateDynamicRatio({
      reputationScore: 80,
      verificationStatus: "FULL",
      fraudScore: 80,
      settlementSuccessRate: 0.95,
    });
    // High fraud should push ratio up
    expect(ratio).toBeGreaterThan(0.8);
  });

  test("calculateDynamicRatio is clamped to [0.5, 1.0]", () => {
    const veryTrusted = collateralManagementService.calculateDynamicRatio({
      reputationScore: 100,
      verificationStatus: "ENHANCED",
      fraudScore: 0,
      settlementSuccessRate: 1.0,
      hasPspConnection: true,
      transactionHistoryCount: 1000,
    });
    expect(veryTrusted).toBeGreaterThanOrEqual(0.5);
    expect(veryTrusted).toBeLessThanOrEqual(1.0);

    const veryRisky = collateralManagementService.calculateDynamicRatio({
      reputationScore: 0,
      verificationStatus: "NONE",
      fraudScore: 100,
      settlementSuccessRate: 0,
    });
    expect(veryRisky).toBeGreaterThanOrEqual(0.5);
    expect(veryRisky).toBeLessThanOrEqual(1.0);
  });

  test("verification status affects ratio", () => {
    const none = collateralManagementService.calculateDynamicRatio({
      reputationScore: 60, verificationStatus: "NONE", fraudScore: 0, settlementSuccessRate: 0.9,
    });
    const basic = collateralManagementService.calculateDynamicRatio({
      reputationScore: 60, verificationStatus: "BASIC", fraudScore: 0, settlementSuccessRate: 0.9,
    });
    const full = collateralManagementService.calculateDynamicRatio({
      reputationScore: 60, verificationStatus: "FULL", fraudScore: 0, settlementSuccessRate: 0.9,
    });
    const enhanced = collateralManagementService.calculateDynamicRatio({
      reputationScore: 60, verificationStatus: "ENHANCED", fraudScore: 0, settlementSuccessRate: 0.9,
    });
    expect(none).toBeGreaterThan(basic);
    expect(basic).toBeGreaterThan(full);
    expect(full).toBeGreaterThan(enhanced);
  });

  test("settlement success rate affects ratio", () => {
    const lowSuccess = collateralManagementService.calculateDynamicRatio({
      reputationScore: 70, verificationStatus: "FULL", fraudScore: 0, settlementSuccessRate: 0.85,
    });
    const highSuccess = collateralManagementService.calculateDynamicRatio({
      reputationScore: 70, verificationStatus: "FULL", fraudScore: 0, settlementSuccessRate: 0.98,
    });
    expect(highSuccess).toBeLessThan(lowSuccess);
  });

  test("PSP connection reduces ratio", () => {
    const withoutPsp = collateralManagementService.calculateDynamicRatio({
      reputationScore: 70, verificationStatus: "FULL", fraudScore: 0, settlementSuccessRate: 0.95,
    });
    const withPsp = collateralManagementService.calculateDynamicRatio({
      reputationScore: 70, verificationStatus: "FULL", fraudScore: 0, settlementSuccessRate: 0.95, hasPspConnection: true,
    });
    expect(withPsp).toBeLessThan(withoutPsp);
  });

  test("transaction history reduces ratio", () => {
    const newProvider = collateralManagementService.calculateDynamicRatio({
      reputationScore: 70, verificationStatus: "FULL", fraudScore: 0, settlementSuccessRate: 0.95, transactionHistoryCount: 0,
    });
    const seasonedProvider = collateralManagementService.calculateDynamicRatio({
      reputationScore: 70, verificationStatus: "FULL", fraudScore: 0, settlementSuccessRate: 0.95, transactionHistoryCount: 200,
    });
    expect(seasonedProvider).toBeLessThan(newProvider);
  });
});
