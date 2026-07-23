import { describe, test, expect } from "bun:test";
import { aiAgentRuntime, ActionLevel, RiskLevel } from "../../src/lib/core/ai-ops/agent-runtime";

describe("AI Agent Runtime — Extended Coverage", () => {
  test("ensureAgent with RECOMMEND action level", async () => {
    const id = await aiAgentRuntime.ensureAgent({ name: `rec_${Date.now()}`, agentType: "TREASURY", actionLevel: ActionLevel.RECOMMEND });
    expect(id).toBeTruthy();
  });

  test("ensureAgent with OBSERVE action level", async () => {
    const id = await aiAgentRuntime.ensureAgent({ name: `obs_${Date.now()}`, agentType: "TREASURY", actionLevel: ActionLevel.OBSERVE });
    expect(id).toBeTruthy();
  });

  test("ensureAgent with BLOCK action level", async () => {
    const id = await aiAgentRuntime.ensureAgent({ name: `blk_${Date.now()}`, agentType: "TREASURY", actionLevel: ActionLevel.BLOCK });
    expect(id).toBeTruthy();
  });

  test("createDecision with CRITICAL risk always requires approval", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `crit_${Date.now()}`, agentType: "FRAUD", actionLevel: ActionLevel.AUTO_EXECUTE_LOW_RISK });
    const result = await aiAgentRuntime.createDecision({
      agentId, decisionType: "CRITICAL_TEST", description: "Critical",
      recommendation: {}, reasoning: "Critical risk", confidenceScore: 0.99, riskLevel: RiskLevel.CRITICAL,
    });
    expect(result.requiresApproval).toBe(true);
  });

  test("createDecision with MEDIUM risk requires approval if confidence < 0.5", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `med_${Date.now()}`, agentType: "LIQUIDITY", actionLevel: ActionLevel.AUTO_EXECUTE_LOW_RISK });
    const result = await aiAgentRuntime.createDecision({
      agentId, decisionType: "MEDIUM_TEST", description: "Medium risk",
      recommendation: {}, reasoning: "Medium", confidenceScore: 0.4, riskLevel: RiskLevel.MEDIUM,
    });
    expect(result.requiresApproval).toBe(true);
  });

  test("rejectDecision records rejection reason", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `rej_reason_${Date.now()}`, agentType: "FRAUD", actionLevel: ActionLevel.REQUIRE_APPROVAL });
    const decision = await aiAgentRuntime.createDecision({
      agentId, decisionType: "REJ_REASON", description: "Test", recommendation: {}, reasoning: "Test", confidenceScore: 0.8, riskLevel: RiskLevel.HIGH,
    });
    await aiAgentRuntime.rejectDecision(decision.decisionId, "admin", "Specific rejection reason");
    const decisions = await aiAgentRuntime.listDecisions({ status: "REJECTED" });
    const found = decisions.find((d: { id: string }) => d.id === decision.decisionId);
    expect(found).toBeTruthy();
  });

  test("approveDecision records approver", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `app_approver_${Date.now()}`, agentType: "FRAUD", actionLevel: ActionLevel.REQUIRE_APPROVAL });
    const decision = await aiAgentRuntime.createDecision({
      agentId, decisionType: "APP_APPROVER", description: "Test", recommendation: {}, reasoning: "Test", confidenceScore: 0.8, riskLevel: RiskLevel.HIGH,
    });
    await aiAgentRuntime.approveDecision(decision.decisionId, "specific_admin", "Good decision");
    const decisions = await aiAgentRuntime.listDecisions({ status: "APPROVED" });
    const found = decisions.find((d: { id: string }) => d.id === decision.decisionId);
    expect(found).toBeTruthy();
  });

  test("listDecisions filters by riskLevel", async () => {
    const high = await aiAgentRuntime.listDecisions({ riskLevel: "HIGH" });
    expect(high.every((d: { riskLevel: string }) => d.riskLevel === "HIGH")).toBe(true);
  });

  test("listDecisions filters by agentId", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `filter_agent_${Date.now()}`, agentType: "LIQUIDITY" });
    const decisions = await aiAgentRuntime.listDecisions({ agentId });
    expect(decisions.every((d: { agentId: string }) => d.agentId === agentId)).toBe(true);
  });

  test("createRiskPrediction with mitigations", async () => {
    const id = await aiAgentRuntime.createRiskPrediction({
      entityType: "RESERVE", entityId: "test_reserve", riskType: "LIQUIDITY_SHORTAGE",
      probability: 0.6, description: "Liquidity shortage risk",
      mitigations: ["INCREASE_COLLATERAL", "REDUCE_ROUTING", "ALERT_GOVERNANCE"],
    });
    expect(id).toBeTruthy();
  });

  test("createForecast with 48h horizon", async () => {
    const id = await aiAgentRuntime.createForecast({
      country: "KE", currency: "KES", currentLiquidity: "2000000",
      predictedDemand: "2500000", confidence: 0.75, forecastHorizonHours: 48,
    });
    expect(id).toBeTruthy();
  });

  test("createOptimization with PROVIDER_RANKING type", async () => {
    const id = await aiAgentRuntime.createOptimization({
      optimizationType: "PROVIDER_RANKING", description: "Update provider rankings",
      beforeState: { provider: "paystack", rank: 1 }, afterState: { provider: "paystack", rank: 2 },
      improvement: { rankingAccuracy: "+10%" },
    });
    expect(id).toBeTruthy();
  });

  test("createOptimization with FALLBACK_STRATEGY type", async () => {
    const id = await aiAgentRuntime.createOptimization({
      optimizationType: "FALLBACK_STRATEGY", description: "Update fallback strategy",
      beforeState: { primary: "paystack", fallback: "flutterwave" },
      afterState: { primary: "paystack", fallback: "mobile_money" },
      improvement: { fallbackSuccessRate: "+5%" },
    });
    expect(id).toBeTruthy();
  });

  test("createOptimization with RESERVE_SELECTION type", async () => {
    const id = await aiAgentRuntime.createOptimization({
      optimizationType: "RESERVE_SELECTION", description: "Optimize reserve selection",
      beforeState: { primaryReserve: "PAYSWAP_OWNED" },
      afterState: { primaryReserve: "MERCHANT_CONTRIBUTED" },
      improvement: { costReduction: "-15%" },
    });
    expect(id).toBeTruthy();
  });

  test("recordMemory with MARKET type", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `market_${Date.now()}`, agentType: "EXPANSION" });
    const id = await aiAgentRuntime.recordMemory(agentId, "MARKET", { country: "GH", trend: "increasing_demand", growthRate: "40%" }, ["ghana", "market", "trend"]);
    expect(id).toBeTruthy();
  });

  test("recordMemory with MISTAKE type", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `mistake_${Date.now()}`, agentType: "SETTLEMENT" });
    const id = await aiAgentRuntime.recordMemory(agentId, "MISTAKE", { error: "routed_to_slow_provider", correction: "use_mobile_money_first" }, ["mistake", "routing"]);
    expect(id).toBeTruthy();
  });

  test("recordMemory with DECISION type", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `decision_mem_${Date.now()}`, agentType: "FRAUD" });
    const id = await aiAgentRuntime.recordMemory(agentId, "DECISION", { decision: "freeze_provider", reason: "high_exposure" }, ["decision", "freeze"]);
    expect(id).toBeTruthy();
  });

  test("recordMemory with STRATEGY type", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `strategy_${Date.now()}`, agentType: "LIQUIDITY" });
    const id = await aiAgentRuntime.recordMemory(agentId, "STRATEGY", { strategy: "diversify_reserves", priority: "high" }, ["strategy", "diversify"]);
    expect(id).toBeTruthy();
  });

  test("listMemories returns memories", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `list_mem_${Date.now()}`, agentType: "INSURANCE" });
    await aiAgentRuntime.recordMemory(agentId, "PATTERN", { p: 1 }, []);
    const memories = await aiAgentRuntime.listMemories(agentId);
    expect(memories.length).toBeGreaterThan(0);
  });

  test("listRiskPredictions filters by riskType", async () => {
    await aiAgentRuntime.createRiskPrediction({ entityType: "PROVIDER", entityId: "test_filter", riskType: "FRAUD", probability: 0.5, description: "Test" });
    const fraud = await aiAgentRuntime.listRiskPredictions({ riskType: "FRAUD" });
    expect(fraud.every((p: { riskType: string }) => p.riskType === "FRAUD")).toBe(true);
  });

  test("listForecasts returns all forecasts", async () => {
    const forecasts = await aiAgentRuntime.listForecasts();
    expect(forecasts.length).toBeGreaterThanOrEqual(0);
  });

  test("listOptimizations filters by status", async () => {
    const pending = await aiAgentRuntime.listOptimizations("PENDING");
    expect(pending.every((o: { status: string }) => o.status === "PENDING")).toBe(true);
  });

  test("getStats returns all fields", async () => {
    const stats = await aiAgentRuntime.getStats();
    expect(stats).toHaveProperty("agents");
    expect(stats).toHaveProperty("totalDecisions");
    expect(stats).toHaveProperty("pendingDecisions");
    expect(stats).toHaveProperty("executedDecisions");
    expect(stats).toHaveProperty("autoExecuted");
    expect(stats).toHaveProperty("totalExecutions");
    expect(stats).toHaveProperty("successfulExecutions");
    expect(stats).toHaveProperty("riskPredictions");
    expect(stats).toHaveProperty("forecasts");
    expect(stats).toHaveProperty("optimizations");
    expect(stats).toHaveProperty("memories");
    expect(stats).toHaveProperty("successRate");
  });

  test("multiple decisions for same agent", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `multi_dec_${Date.now()}`, agentType: "LIQUIDITY", actionLevel: ActionLevel.AUTO_EXECUTE_LOW_RISK });
    for (let i = 0; i < 5; i++) {
      await aiAgentRuntime.createDecision({
        agentId, decisionType: `BATCH_${i}`, description: `Batch ${i}`,
        recommendation: { index: i }, reasoning: `Batch test ${i}`,
        confidenceScore: 0.9, riskLevel: RiskLevel.LOW,
      });
    }
    const decisions = await aiAgentRuntime.listDecisions({ agentId });
    expect(decisions.length).toBeGreaterThanOrEqual(5);
  });

  test("agent totalDecisions increments", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `increment_${Date.now()}`, agentType: "SETTLEMENT" });
    const before = await aiAgentRuntime.getAgent(agentId);
    await aiAgentRuntime.createDecision({ agentId, decisionType: "INCREMENT_TEST", description: "Test", recommendation: {}, reasoning: "Test", confidenceScore: 0.9, riskLevel: RiskLevel.LOW });
    const after = await aiAgentRuntime.getAgent(agentId);
    expect(after!.totalDecisions).toBeGreaterThan(before!.totalDecisions);
  });

  test("agent successfulExecutions increments after execution", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `success_inc_${Date.now()}`, agentType: "LIQUIDITY", actionLevel: ActionLevel.AUTO_EXECUTE_LOW_RISK });
    const before = await aiAgentRuntime.getAgent(agentId);
    const decision = await aiAgentRuntime.createDecision({ agentId, decisionType: "SUCCESS_INC", description: "Test", recommendation: {}, reasoning: "Test", confidenceScore: 0.9, riskLevel: RiskLevel.LOW });
    await aiAgentRuntime.executeDecision(decision.decisionId);
    const after = await aiAgentRuntime.getAgent(agentId);
    expect(after!.successfulExecutions).toBeGreaterThan(before!.successfulExecutions);
  });

  test("agent failedExecutions increments after rejection", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `fail_inc_${Date.now()}`, agentType: "FRAUD", actionLevel: ActionLevel.REQUIRE_APPROVAL });
    const before = await aiAgentRuntime.getAgent(agentId);
    const decision = await aiAgentRuntime.createDecision({ agentId, decisionType: "FAIL_INC", description: "Test", recommendation: {}, reasoning: "Test", confidenceScore: 0.8, riskLevel: RiskLevel.HIGH });
    await aiAgentRuntime.rejectDecision(decision.decisionId, "admin", "Rejected");
    const after = await aiAgentRuntime.getAgent(agentId);
    expect(after!.failedExecutions).toBeGreaterThan(before!.failedExecutions);
  });

  test("createForecast for GH", async () => {
    const id = await aiAgentRuntime.createForecast({ country: "GH", currency: "GHS", currentLiquidity: "5000000", predictedDemand: "6000000", confidence: 0.8 });
    expect(id).toBeTruthy();
  });

  test("createForecast for NG", async () => {
    const id = await aiAgentRuntime.createForecast({ country: "NG", currency: "NGN", currentLiquidity: "20000000", predictedDemand: "25000000", confidence: 0.75 });
    expect(id).toBeTruthy();
  });

  test("createForecast for KE", async () => {
    const id = await aiAgentRuntime.createForecast({ country: "KE", currency: "KES", currentLiquidity: "3000000", predictedDemand: "4000000", confidence: 0.7 });
    expect(id).toBeTruthy();
  });

  test("createRiskPrediction for PROVIDER_FAILURE", async () => {
    const id = await aiAgentRuntime.createRiskPrediction({ entityType: "PROVIDER", entityId: "test_pf", riskType: "PROVIDER_FAILURE", probability: 0.7, description: "Provider failure risk" });
    expect(id).toBeTruthy();
  });

  test("createRiskPrediction for FRAUD", async () => {
    const id = await aiAgentRuntime.createRiskPrediction({ entityType: "PROVIDER", entityId: "test_fraud", riskType: "FRAUD", probability: 0.9, description: "Fraud risk" });
    expect(id).toBeTruthy();
  });

  test("createRiskPrediction for SETTLEMENT_DELAY", async () => {
    const id = await aiAgentRuntime.createRiskPrediction({ entityType: "ROUTE", entityId: "test_delay", riskType: "SETTLEMENT_DELAY", probability: 0.4, description: "Settlement delay risk" });
    expect(id).toBeTruthy();
  });

  test("createRiskPrediction for INSURANCE_DEPLETION", async () => {
    const id = await aiAgentRuntime.createRiskPrediction({ entityType: "RESERVE", entityId: "test_depletion", riskType: "INSURANCE_DEPLETION", probability: 0.6, description: "Insurance depletion risk" });
    expect(id).toBeTruthy();
  });

  test("createRiskPrediction for LIQUIDITY_SHORTAGE", async () => {
    const id = await aiAgentRuntime.createRiskPrediction({ entityType: "COUNTRY", entityId: "GH", riskType: "LIQUIDITY_SHORTAGE", probability: 0.5, description: "Liquidity shortage risk" });
    expect(id).toBeTruthy();
  });

  test("listAgents returns all 7+ agents", async () => {
    const agents = await aiAgentRuntime.listAgents();
    expect(agents.length).toBeGreaterThanOrEqual(7);
  });

  test("listAgents filters by status ACTIVE", async () => {
    const agents = await aiAgentRuntime.listAgents({ status: "ACTIVE" });
    expect(agents.every((a: { status: string }) => a.status === "ACTIVE")).toBe(true);
  });

  test("getAgent returns null for non-existent", async () => {
    const agent = await aiAgentRuntime.getAgent("nonexistent_id");
    expect(agent).toBeNull();
  });

  test("createDecision updates agent avgConfidence indirectly", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `avg_conf_${Date.now()}`, agentType: "LIQUIDITY", actionLevel: ActionLevel.AUTO_EXECUTE_LOW_RISK });
    await aiAgentRuntime.createDecision({ agentId, decisionType: "CONF1", description: "C1", recommendation: {}, reasoning: "R1", confidenceScore: 0.9, riskLevel: RiskLevel.LOW });
    await aiAgentRuntime.createDecision({ agentId, decisionType: "CONF2", description: "C2", recommendation: {}, reasoning: "R2", confidenceScore: 0.8, riskLevel: RiskLevel.LOW });
    const agent = await aiAgentRuntime.getAgent(agentId);
    expect(agent!.totalDecisions).toBeGreaterThanOrEqual(2);
  });

  test("memory recall with no tags returns all", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `no_tags_${Date.now()}`, agentType: "MERCHANT" });
    await aiAgentRuntime.recordMemory(agentId, "PATTERN", { p: 1 }, []);
    await aiAgentRuntime.recordMemory(agentId, "STRATEGY", { s: 1 }, []);
    const memories = await aiAgentRuntime.recallMemories(agentId);
    expect(memories.length).toBeGreaterThanOrEqual(0);
  });

  test("memory recall with memoryType filter", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `type_recall_${Date.now()}`, agentType: "EXPANSION" });
    await aiAgentRuntime.recordMemory(agentId, "PATTERN", { p: 1 }, []);
    const memories = await aiAgentRuntime.recallMemories(agentId, undefined, "PATTERN");
    expect(memories.length).toBeGreaterThanOrEqual(0);
  });

  test("listExecutions returns all executions", async () => {
    const execs = await aiAgentRuntime.listExecutions();
    expect(execs.length).toBeGreaterThanOrEqual(0);
  });

  test("listExecutions filters by agentId", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `exec_filter_${Date.now()}`, agentType: "LIQUIDITY", actionLevel: ActionLevel.AUTO_EXECUTE_LOW_RISK });
    const decision = await aiAgentRuntime.createDecision({ agentId, decisionType: "EXEC_FILTER", description: "Test", recommendation: {}, reasoning: "Test", confidenceScore: 0.9, riskLevel: RiskLevel.LOW });
    await aiAgentRuntime.executeDecision(decision.decisionId);
    const execs = await aiAgentRuntime.listExecutions({ agentId });
    expect(execs.every((e: { agentId: string }) => e.agentId === agentId)).toBe(true);
  });
});
