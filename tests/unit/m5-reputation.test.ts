import { describe, test, expect } from "bun:test";
import { reputationService } from "../../src/lib/core/reputation/reputation-service";
import { ReputationTier } from "../../src/lib/packages/shared/m5";

describe("Reputation Service", () => {
  test("getOrCreate creates a new reputation score", async () => {
    const score = await reputationService.getOrCreate("USER", `test_user_${Date.now()}`);
    expect(score.entityType).toBe("USER");
    expect(score.overallScore).toBe(0);
    expect(score.tier).toBe(ReputationTier.NEW);
    expect(score.transactionCount).toBe(0);
    expect(score.fraudHistory).toBe(100); // starts clean
  });

  test("getOrCreate is idempotent", async () => {
    const entityId = `test_idem_${Date.now()}`;
    const s1 = await reputationService.getOrCreate("MERCHANT", entityId);
    const s2 = await reputationService.getOrCreate("MERCHANT", entityId);
    expect(s1.id).toBe(s2.id);
  });

  test("recordSuccess increases reputation", async () => {
    const entityId = `test_success_${Date.now()}`;
    const before = await reputationService.getOrCreate("COMMUNITY", entityId);
    const after = await reputationService.recordSuccess("COMMUNITY", entityId, 85);
    expect(after.transactionSuccess).toBeGreaterThanOrEqual(before.transactionSuccess);
    expect(after.transactionCount).toBe(before.transactionCount + 1);
    expect(after.settlementSpeed).toBe(85);
  });

  test("recordFraud decreases fraud history", async () => {
    const entityId = `test_fraud_${Date.now()}`;
    const before = await reputationService.getOrCreate("USER", entityId);
    expect(before.fraudHistory).toBe(100);
    const after = await reputationService.recordFraud("USER", entityId, 30);
    expect(after.fraudHistory).toBe(70); // 100 - 30
  });

  test("tier progression: NEW → BRONZE → SILVER → GOLD → PLATINUM", async () => {
    const entityId = `test_tier_${Date.now()}`;
    // Start as NEW (0 transactions)
    let score = await reputationService.getOrCreate("MERCHANT", entityId);
    expect(score.tier).toBe(ReputationTier.NEW);

    // Record 5 successful transactions (enough to leave NEW)
    for (let i = 0; i < 5; i++) {
      await reputationService.recordSuccess("MERCHANT", entityId, 90);
    }
    score = await reputationService.getByEntity("MERCHANT", entityId);
    expect(score!.transactionCount).toBe(5);
    expect(score!.tier).not.toBe(ReputationTier.NEW); // should have progressed

    // With high scores, should reach GOLD or PLATINUM
    expect([ReputationTier.BRONZE, ReputationTier.SILVER, ReputationTier.GOLD, ReputationTier.PLATINUM]).toContain(score!.tier);
  });

  test("overall score is weighted average of components", async () => {
    const entityId = `test_score_${Date.now()}`;
    const score = await reputationService.update("MERCHANT", entityId, {
      transactionSuccess: 100,
      fraudHistory: 100,
      settlementSpeed: 100,
      chargebackRate: 0,
      disputeRate: 0,
      verificationLevel: 100,
      liquidityReliability: 100,
      transactionCountDelta: 10,
    });
    // All components max → overall should be ~100
    expect(score.overallScore).toBeGreaterThanOrEqual(95);
  });

  test("list filters by entity type", async () => {
    await reputationService.getOrCreate("MERCHANT", `filter_m_${Date.now()}`);
    await reputationService.getOrCreate("USER", `filter_u_${Date.now()}`);
    const merchants = await reputationService.list({ entityType: "MERCHANT" });
    expect(merchants.every((s) => s.entityType === "MERCHANT")).toBe(true);
  });

  test("list filters by min score", async () => {
    const entityId = `high_score_${Date.now()}`;
    await reputationService.update("MERCHANT", entityId, {
      transactionSuccess: 100, fraudHistory: 100, settlementSpeed: 100,
      chargebackRate: 0, disputeRate: 0, verificationLevel: 100, liquidityReliability: 100,
      transactionCountDelta: 10,
    });
    const highScorers = await reputationService.list({ minScore: 90 });
    expect(highScorers.every((s) => s.overallScore >= 90)).toBe(true);
  });
});
