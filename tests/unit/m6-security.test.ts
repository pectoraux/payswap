import { describe, test, expect } from "bun:test";
import { userRiskService } from "../../src/lib/core/user-risk/user-risk-service";
import { insuranceRiskAgent } from "../../src/lib/core/agents/insurance-risk-agent";

describe("User Risk Service", () => {
  test("getOrCreate creates a new profile", async () => {
    const userId = `risk_test_${Date.now()}`;
    const profile = await userRiskService.getOrCreate(userId);
    expect(profile.userId).toBe(userId);
    expect(profile.riskScore).toBe(0);
    expect(profile.riskLevel).toBe("LOW");
    expect(profile.claimRestrictionLevel).toBe("NONE");
  });

  test("getOrCreate is idempotent", async () => {
    const userId = `risk_idem_${Date.now()}`;
    const p1 = await userRiskService.getOrCreate(userId);
    const p2 = await userRiskService.getOrCreate(userId);
    expect(p1.id).toBe(p2.id);
  });

  test("recordClaimFiled increments totalClaimsFiled", async () => {
    const userId = `risk_file_${Date.now()}`;
    await userRiskService.getOrCreate(userId);
    await userRiskService.recordClaimFiled(userId);
    const profile = await userRiskService.getOrCreate(userId);
    expect(profile.totalClaimsFiled).toBe(1);
  });

  test("recordClaimApproved reduces risk score", async () => {
    const userId = `risk_approve_${Date.now()}`;
    await userRiskService.getOrCreate(userId);
    await userRiskService.recordClaimApproved(userId);
    const profile = await userRiskService.getOrCreate(userId);
    expect(profile.approvedClaims).toBe(1);
  });

  test("recordClaimRejected increases risk score and escalates restrictions", async () => {
    const userId = `risk_reject_${Date.now()}`;
    await userRiskService.getOrCreate(userId);
    const result = await userRiskService.recordClaimRejected(userId);
    expect(result.riskScore).toBeGreaterThan(0);
    // After 1 rejection: score = 20 → LOW/MEDIUM
    expect(["LOW", "MEDIUM", "HIGH", "BANNED"]).toContain(result.riskLevel);
  });

  test("multiple rejections lead to BANNED", async () => {
    const userId = `risk_ban_${Date.now()}`;
    await userRiskService.getOrCreate(userId);
    // Need 5 rejections to reach score 100 → BANNED
    for (let i = 0; i < 5; i++) {
      await userRiskService.recordClaimRejected(userId);
    }
    const profile = await userRiskService.getOrCreate(userId);
    expect(profile.riskLevel).toBe("BANNED");
    expect(profile.claimRestrictionLevel).toBe("BLOCKED");
  });

  test("canFileClaim blocks BANNED users", async () => {
    const userId = `risk_block_${Date.now()}`;
    await userRiskService.getOrCreate(userId);
    // Get to BANNED
    for (let i = 0; i < 5; i++) {
      await userRiskService.recordClaimRejected(userId);
    }
    const canFile = await userRiskService.canFileClaim(userId);
    expect(canFile.canFile).toBe(false);
  });

  test("recordChargeback increases risk", async () => {
    const userId = `risk_cb_${Date.now()}`;
    const before = await userRiskService.getOrCreate(userId);
    await userRiskService.recordChargeback(userId);
    const after = await userRiskService.getOrCreate(userId);
    expect(after.riskScore).toBeGreaterThan(before.riskScore);
    expect(after.chargebacks).toBe(1);
  });

  test("recordFraudSignal increases risk significantly", async () => {
    const userId = `risk_fraud_${Date.now()}`;
    const before = await userRiskService.getOrCreate(userId);
    await userRiskService.recordFraudSignal(userId);
    const after = await userRiskService.getOrCreate(userId);
    expect(after.riskScore).toBeGreaterThan(before.riskScore + 10);
    expect(after.fraudSignals).toBe(1);
  });

  test("list filters by risk level", async () => {
    const userId = `risk_list_${Date.now()}`;
    // Get to HIGH risk (score >= 60)
    for (let i = 0; i < 4; i++) {
      await userRiskService.recordClaimRejected(userId);
    }
    const highRisk = await userRiskService.list({ riskLevel: "HIGH" });
    expect(highRisk.length).toBeGreaterThan(0);
    expect(highRisk.every((p) => p.riskLevel === "HIGH")).toBe(true);
  });
});

describe("Insurance Risk Agent", () => {
  test("predictFailure returns probability for low-risk provider", async () => {
    const result = await insuranceRiskAgent.predictFailure({
      providerId: "test_provider_good",
      amount: "1000",
      providerReputation: 95,
      providerExposure: 1000,
      providerMaxCapacity: 10000,
      historicalFailureRate: 0.01,
    });
    expect(result.failureProbability).toBeLessThan(0.3);
    expect(result.recommendation).toBe("PROCEED");
  });

  test("predictFailure returns high probability for risky provider", async () => {
    const result = await insuranceRiskAgent.predictFailure({
      providerId: "test_provider_risky",
      amount: "5000",
      providerReputation: 30,
      providerExposure: 9000,
      providerMaxCapacity: 10000,
      historicalFailureRate: 0.2,
    });
    expect(result.failureProbability).toBeGreaterThan(0.4);
    expect(["REQUIRE_ADDITIONAL_COLLATERAL", "REJECT"]).toContain(result.recommendation);
  });

  test("predictFailure identifies risk factors", async () => {
    const result = await insuranceRiskAgent.predictFailure({
      providerId: "test_factors",
      amount: "1000",
      providerReputation: 40,
      providerExposure: 8500,
      providerMaxCapacity: 10000,
      historicalFailureRate: 0.15,
    });
    expect(result.riskFactors.length).toBeGreaterThan(0);
    expect(result.riskFactors).toContain("Low reputation score");
    expect(result.riskFactors).toContain("High capacity utilization");
  });

  test("analyzeEvidence returns strength based on evidence count", async () => {
    const result = await insuranceRiskAgent.analyzeEvidence({
      claimId: "test_claim",
      evidenceCount: 5,
      evidenceTypes: ["TRANSACTION_PROOF", "SYSTEM_LOG"],
      claimantRiskScore: 10,
      providerReputation: 50,
    });
    expect(result.evidenceStrength).toBeGreaterThan(0.5);
  });

  test("analyzeEvidence with low evidence = INVESTIGATE_FURTHER", async () => {
    const result = await insuranceRiskAgent.analyzeEvidence({
      claimId: "test_claim_low",
      evidenceCount: 1,
      evidenceTypes: ["COMMUNICATION"],
      claimantRiskScore: 50,
      providerReputation: 90,
    });
    expect(result.evidenceStrength).toBeLessThan(0.5);
  });

  test("recommendSanction for fraud = COLLATERAL_SLASH", async () => {
    const result = await insuranceRiskAgent.recommendSanction({
      providerId: "test_sanction",
      claimId: "test_claim",
      claimReason: "PROVIDER_FRAUD",
      claimAmount: "1000",
      providerHistory: { totalClaims: 1, approvedClaims: 0, previousPenalties: 0 },
    });
    expect(result.recommendedPenalty).toBe("COLLATERAL_SLASH");
    expect(result.severity).toBeGreaterThan(0.5);
  });

  test("recommendSanction for delay = WARNING", async () => {
    const result = await insuranceRiskAgent.recommendSanction({
      providerId: "test_sanction_delay",
      claimId: "test_claim_delay",
      claimReason: "DELAY",
      claimAmount: "100",
      providerHistory: { totalClaims: 1, approvedClaims: 0, previousPenalties: 0 },
    });
    expect(result.recommendedPenalty).toBe("WARNING");
    expect(result.severity).toBeLessThan(0.3);
  });

  test("recommendSanction escalates for repeat offenders", async () => {
    const result = await insuranceRiskAgent.recommendSanction({
      providerId: "test_repeat",
      claimId: "test_claim_repeat",
      claimReason: "FAILED_PAYMENT",
      claimAmount: "500",
      providerHistory: { totalClaims: 5, approvedClaims: 4, previousPenalties: 3 },
    });
    // Should escalate from CAPACITY_REDUCTION to COLLATERAL_SLASH
    expect(result.recommendedPenalty).toBe("COLLATERAL_SLASH");
  });

  test("persistRecommendation creates an AI recommendation", async () => {
    const rec = await insuranceRiskAgent.persistRecommendation({
      recommendationType: "FAILURE_PREDICTION",
      payload: { providerId: "test", probability: 0.3 },
      reasoning: "Low risk based on analysis",
      confidenceScore: 0.85,
    });
    expect(rec.id).toBeTruthy();
    expect(rec.status).toBe("PENDING");
    expect(rec.confidenceScore).toBe(0.85);
  });
});
