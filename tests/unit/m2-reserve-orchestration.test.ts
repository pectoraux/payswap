import { describe, test, expect } from "bun:test";
import { db } from "../../src/lib/db";
import { reserveOrchestrationService } from "../../src/lib/core/reserve/reserve-orchestration-service";
import { ReserveSource, RiskLevel } from "../../src/lib/packages/shared/m2";

// Use a test reserve created in sandbox DB
async function ensureTestReserves() {
  const existing = await db.reserve.findMany({ where: { currency: "TEST" } });
  if (existing.length === 0) {
    await reserveOrchestrationService.create({ source: ReserveSource.PAYSWAP, currency: "TEST", availableBalance: "1000000", riskLevel: RiskLevel.LOW, latencyMs: 500, reputationScore: 95, costBps: 5 });
    await reserveOrchestrationService.create({ source: ReserveSource.STABLECOIN, currency: "TEST", availableBalance: "500000", riskLevel: RiskLevel.LOW, latencyMs: 1000, reputationScore: 90, costBps: 10 });
    await reserveOrchestrationService.create({ source: ReserveSource.PARTNER_PSP, currency: "TEST", availableBalance: "200000", riskLevel: RiskLevel.MEDIUM, latencyMs: 2000, reputationScore: 70, costBps: 25 });
  }
}

describe("Reserve Orchestration Engine", () => {
  test("creates a reserve", async () => {
    const reserve = await reserveOrchestrationService.create({
      source: ReserveSource.APPLICATION,
      currency: "TESTCREATE",
      availableBalance: "1000",
      riskLevel: RiskLevel.LOW,
    });
    expect(reserve.source).toBe(ReserveSource.APPLICATION);
    expect(reserve.currency).toBe("TESTCREATE");
    expect(reserve.availableBalance).toBe("1000");
  });

  test("lists reserves by currency", async () => {
    await ensureTestReserves();
    const reserves = await reserveOrchestrationService.getByCurrency("TEST");
    expect(reserves.length).toBeGreaterThanOrEqual(3);
  });

  test("selectReserve returns a selection with explanation", async () => {
    await ensureTestReserves();
    const selection = await reserveOrchestrationService.selectReserve({
      currency: "TEST",
      amount: "1000",
    });
    expect(selection.selected).toBeTruthy();
    expect(selection.explanation).toContain("Selected");
    expect(selection.scoring.length).toBeGreaterThan(0);
  });

  test("selectReserve prefers LOW risk reserve", async () => {
    await ensureTestReserves();
    const selection = await reserveOrchestrationService.selectReserve({
      currency: "TEST",
      amount: "1000",
      prioritize: "RISK",
    });
    expect(selection.selected).toBeTruthy();
    expect(selection.selected!.riskLevel).toBe(RiskLevel.LOW);
  });

  test("selectReserve returns null when insufficient balance", async () => {
    await ensureTestReserves();
    const selection = await reserveOrchestrationService.selectReserve({
      currency: "TEST",
      amount: "999999999", // more than any reserve
    });
    expect(selection.selected).toBeNull();
    expect(selection.explanation).toContain("No reserve has sufficient");
  });

  test("selectReserve prioritizes cost when requested", async () => {
    await ensureTestReserves();
    const selection = await reserveOrchestrationService.selectReserve({
      currency: "TEST",
      amount: "1000",
      prioritize: "COST",
    });
    expect(selection.selected).toBeTruthy();
    // PAYSWAP reserve has lowest cost (5 bps)
    expect(selection.selected!.costBps).toBeLessThanOrEqual(10);
  });

  test("lockBalance reduces available and increases locked", async () => {
    await ensureTestReserves();
    const reserves = await reserveOrchestrationService.getByCurrency("TEST");
    const target = reserves[0];
    const before = Number(target.availableBalance);
    const updated = await reserveOrchestrationService.lockBalance(target.id, "100");
    expect(Number(updated.availableBalance)).toBe(before - 100);
    expect(Number(updated.lockedBalance)).toBeGreaterThanOrEqual(100);
  });

  test("lockBalance throws on insufficient balance", async () => {
    await ensureTestReserves();
    const reserves = await reserveOrchestrationService.getByCurrency("TEST");
    const target = reserves[0];
    await expect(reserveOrchestrationService.lockBalance(target.id, "999999999")).rejects.toThrow("Insufficient");
  });

  test("getOverview returns aggregate stats", async () => {
    await ensureTestReserves();
    const overview = await reserveOrchestrationService.getOverview();
    expect(overview.totalReserves).toBeGreaterThan(0);
    expect(overview.activeReserves).toBeGreaterThan(0);
    expect(Object.keys(overview.bySource).length).toBeGreaterThan(0);
  });

  test("scoring breakdown includes all 5 dimensions", async () => {
    await ensureTestReserves();
    const selection = await reserveOrchestrationService.selectReserve({
      currency: "TEST",
      amount: "1000",
    });
    const top = selection.scoring[0];
    expect(top.breakdown).toHaveProperty("risk");
    expect(top.breakdown).toHaveProperty("liquidity");
    expect(top.breakdown).toHaveProperty("cost");
    expect(top.breakdown).toHaveProperty("latency");
    expect(top.breakdown).toHaveProperty("reputation");
  });
});
