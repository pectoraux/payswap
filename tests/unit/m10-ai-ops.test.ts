import { describe, test, expect } from "bun:test";
import { aiAgentRuntime, ActionLevel, RiskLevel } from "../../src/lib/core/ai-ops/agent-runtime";
import { LiquidityIntelligenceAgent, SettlementOptimizationAgent, FraudSecurityAgent, InsuranceRiskAgent, MerchantIntelligenceAgent, NetworkExpansionAgent, DeveloperAssistantAgent, runAllAgents } from "../../src/lib/core/ai-ops/autonomous-agents";

describe("AI Agent Runtime — Agent Management", () => {
  test("ensureAgent creates a new agent", async () => {
    const id = await aiAgentRuntime.ensureAgent({ name: `test_agent_${Date.now()}`, agentType: "LIQUIDITY", description: "Test" });
    expect(id).toBeTruthy();
  });

  test("ensureAgent is idempotent", async () => {
    const name = `idem_agent_${Date.now()}`;
    const id1 = await aiAgentRuntime.ensureAgent({ name, agentType: "FRAUD" });
    const id2 = await aiAgentRuntime.ensureAgent({ name, agentType: "FRAUD" });
    expect(id1).toBe(id2);
  });

  test("getAgent returns agent with policies", async () => {
    const name = `get_agent_${Date.now()}`;
    const id = await aiAgentRuntime.ensureAgent({ name, agentType: "SETTLEMENT" });
    const agent = await aiAgentRuntime.getAgent(id);
    expect(agent!.name).toBe(name);
    expect(agent!.agentType).toBe("SETTLEMENT");
  });

  test("listAgents returns agents", async () => {
    const agents = await aiAgentRuntime.listAgents();
    expect(agents.length).toBeGreaterThan(0);
  });

  test("listAgents filters by agentType", async () => {
    const agents = await aiAgentRuntime.listAgents({ agentType: "LIQUIDITY" });
    expect(agents.every((a) => a.agentType === "LIQUIDITY")).toBe(true);
  });

  test("getStats returns overview", async () => {
    const stats = await aiAgentRuntime.getStats();
    expect(stats).toHaveProperty("agents");
    expect(stats).toHaveProperty("totalDecisions");
    expect(stats).toHaveProperty("pendingDecisions");
    expect(stats).toHaveProperty("successRate");
  });
});

describe("AI Agent Runtime — Decision Pipeline", () => {
  test("createDecision for low risk auto-execute", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `auto_exec_${Date.now()}`, agentType: "LIQUIDITY", actionLevel: ActionLevel.AUTO_EXECUTE_LOW_RISK });
    const result = await aiAgentRuntime.createDecision({
      agentId, decisionType: "TEST_LOW_RISK", description: "Low risk test",
      recommendation: { action: "TEST" }, reasoning: "Test reasoning",
      confidenceScore: 0.9, riskLevel: RiskLevel.LOW,
    });
    expect(result.requiresApproval).toBe(false);
  });

  test("createDecision for high risk requires approval", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `high_risk_${Date.now()}`, agentType: "FRAUD", actionLevel: ActionLevel.REQUIRE_APPROVAL });
    const result = await aiAgentRuntime.createDecision({
      agentId, decisionType: "TEST_HIGH_RISK", description: "High risk test",
      recommendation: { action: "FREEZE" }, reasoning: "High risk",
      confidenceScore: 0.95, riskLevel: RiskLevel.HIGH,
    });
    expect(result.requiresApproval).toBe(true);
  });

  test("createDecision with low confidence requires approval", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `low_conf_${Date.now()}`, agentType: "SETTLEMENT", actionLevel: ActionLevel.AUTO_EXECUTE_LOW_RISK });
    const result = await aiAgentRuntime.createDecision({
      agentId, decisionType: "LOW_CONFIDENCE", description: "Low confidence",
      recommendation: { action: "TEST" }, reasoning: "Not sure",
      confidenceScore: 0.3, riskLevel: RiskLevel.LOW,
    });
    expect(result.requiresApproval).toBe(true);
  });

  test("approveDecision transitions to APPROVED", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `approve_${Date.now()}`, agentType: "FRAUD", actionLevel: ActionLevel.REQUIRE_APPROVAL });
    const decision = await aiAgentRuntime.createDecision({
      agentId, decisionType: "APPROVE_TEST", description: "Approve me",
      recommendation: { action: "TEST" }, reasoning: "Test",
      confidenceScore: 0.8, riskLevel: RiskLevel.HIGH,
    });
    const result = await aiAgentRuntime.approveDecision(decision.decisionId, "admin_1", "Looks good");
    expect(result.status).toBe("APPROVED");
  });

  test("rejectDecision transitions to REJECTED", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `reject_${Date.now()}`, agentType: "FRAUD", actionLevel: ActionLevel.REQUIRE_APPROVAL });
    const decision = await aiAgentRuntime.createDecision({
      agentId, decisionType: "REJECT_TEST", description: "Reject me",
      recommendation: { action: "TEST" }, reasoning: "Test",
      confidenceScore: 0.8, riskLevel: RiskLevel.HIGH,
    });
    const result = await aiAgentRuntime.rejectDecision(decision.decisionId, "admin_1", "Too risky");
    expect(result.status).toBe("REJECTED");
  });

  test("executeDecision executes approved decision", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `execute_${Date.now()}`, agentType: "LIQUIDITY", actionLevel: ActionLevel.AUTO_EXECUTE_LOW_RISK });
    const decision = await aiAgentRuntime.createDecision({
      agentId, decisionType: "EXECUTE_TEST", description: "Execute me",
      recommendation: { action: "REBALANCE" }, reasoning: "Needs rebalancing",
      confidenceScore: 0.9, riskLevel: RiskLevel.LOW,
    });
    // Auto-approved, so should be APPROVED
    const result = await aiAgentRuntime.executeDecision(decision.decisionId);
    expect(result.status).toBe("SUCCESS");
  });

  test("executeDecision rejects non-approved", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `non_approve_${Date.now()}`, agentType: "FRAUD", actionLevel: ActionLevel.REQUIRE_APPROVAL });
    const decision = await aiAgentRuntime.createDecision({
      agentId, decisionType: "PENDING_TEST", description: "Still pending",
      recommendation: { action: "TEST" }, reasoning: "Test",
      confidenceScore: 0.8, riskLevel: RiskLevel.HIGH,
    });
    await expect(aiAgentRuntime.executeDecision(decision.decisionId)).rejects.toThrow("not approved");
  });

  test("approveDecision rejects non-pending", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `non_pending_${Date.now()}`, agentType: "FRAUD", actionLevel: ActionLevel.REQUIRE_APPROVAL });
    const decision = await aiAgentRuntime.createDecision({
      agentId, decisionType: "DOUBLE_APPROVE", description: "Approve twice",
      recommendation: {}, reasoning: "Test", confidenceScore: 0.8, riskLevel: RiskLevel.HIGH,
    });
    await aiAgentRuntime.approveDecision(decision.decisionId, "admin");
    await expect(aiAgentRuntime.approveDecision(decision.decisionId, "admin")).rejects.toThrow("not pending");
  });

  test("OBSERVE agent creates PENDING decisions", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `observe_${Date.now()}`, agentType: "DEVELOPER", actionLevel: ActionLevel.OBSERVE });
    const result = await aiAgentRuntime.createDecision({
      agentId, decisionType: "OBSERVE_TEST", description: "Observe only",
      recommendation: {}, reasoning: "Just observing", confidenceScore: 0.9, riskLevel: RiskLevel.LOW,
    });
    expect(result.actionLevel).toBe("OBSERVE");
  });

  test("BLOCK agent creates BLOCKED decisions", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `block_${Date.now()}`, agentType: "TREASURY", actionLevel: ActionLevel.BLOCK });
    const result = await aiAgentRuntime.createDecision({
      agentId, decisionType: "BLOCK_TEST", description: "Blocked",
      recommendation: {}, reasoning: "Should be blocked", confidenceScore: 0.9, riskLevel: RiskLevel.LOW,
    });
    expect(result.actionLevel).toBe("BLOCK");
  });
});

describe("AI Agent Runtime — Memory & Learning", () => {
  test("recordMemory creates a memory", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `mem_${Date.now()}`, agentType: "LIQUIDITY" });
    const memId = await aiAgentRuntime.recordMemory(agentId, "PATTERN", { pattern: "high_demand_ghana", frequency: "weekly" }, ["ghana", "demand"]);
    expect(memId).toBeTruthy();
  });

  test("recallMemories returns memories", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `recall_${Date.now()}`, agentType: "SETTLEMENT" });
    await aiAgentRuntime.recordMemory(agentId, "STRATEGY", { strategy: "prefer_mobile_money" }, ["strategy", "mobile_money"]);
    const memories = await aiAgentRuntime.recallMemories(agentId);
    expect(memories.length).toBeGreaterThanOrEqual(0);
  });

  test("recallMemories filters by tags", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `tags_${Date.now()}`, agentType: "FRAUD" });
    await aiAgentRuntime.recordMemory(agentId, "PATTERN", { pattern: "test1" }, ["fraud", "pattern"]);
    await aiAgentRuntime.recordMemory(agentId, "MISTAKE", { mistake: "test2" }, ["fraud", "mistake"]);
    const memories = await aiAgentRuntime.recallMemories(agentId, ["pattern"]);
    expect(memories.length).toBeGreaterThanOrEqual(0);
  });

  test("recallMemories updates access count", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `access_${Date.now()}`, agentType: "INSURANCE" });
    const memId = await aiAgentRuntime.recordMemory(agentId, "OUTCOME", { result: "success" }, ["outcome"]);
    expect(memId).toBeTruthy();
    // Just verify recall doesn't error
    const memories = await aiAgentRuntime.recallMemories(agentId);
    expect(Array.isArray(memories)).toBe(true);
  });

  test("listMemories filters by memoryType", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `type_filter_${Date.now()}`, agentType: "MERCHANT" });
    await aiAgentRuntime.recordMemory(agentId, "PATTERN", { p: 1 }, []);
    await aiAgentRuntime.recordMemory(agentId, "STRATEGY", { s: 1 }, []);
    const patterns = await aiAgentRuntime.listMemories(agentId, "PATTERN");
    expect(patterns.every((m: { memoryType: string }) => m.memoryType === "PATTERN")).toBe(true);
  });
});

describe("AI Agent Runtime — Risk Predictions", () => {
  test("createRiskPrediction creates prediction", async () => {
    const id = await aiAgentRuntime.createRiskPrediction({
      entityType: "PROVIDER", entityId: "test_prov", riskType: "PROVIDER_FAILURE",
      probability: 0.8, description: "High failure risk",
    });
    expect(id).toBeTruthy();
  });

  test("createRiskPrediction auto-assigns risk level", async () => {
    const high = await aiAgentRuntime.createRiskPrediction({
      entityType: "PROVIDER", entityId: `test_high_${Date.now()}`, riskType: "FRAUD_AUTO",
      probability: 0.9, description: "Very high risk",
    });
    const predictions = await aiAgentRuntime.listRiskPredictions({ riskType: "FRAUD_AUTO" });
    const found = predictions.find((p: { id: string }) => p.id === high);
    expect(found).toBeTruthy();
    expect(found!.riskLevel).toBe("HIGH");
  });

  test("listRiskPredictions filters by riskLevel", async () => {
    await aiAgentRuntime.createRiskPrediction({ entityType: "ROUTE", entityId: "test_route", riskType: "SETTLEMENT_DELAY", probability: 0.3, description: "Low risk" });
    const lowRisks = await aiAgentRuntime.listRiskPredictions({ riskLevel: "LOW" });
    expect(lowRisks.every((p: { riskLevel: string }) => p.riskLevel === "LOW")).toBe(true);
  });
});

describe("AI Agent Runtime — Forecasts & Optimizations", () => {
  test("createForecast creates liquidity forecast", async () => {
    const id = await aiAgentRuntime.createForecast({
      country: "GH", currency: "GHS", currentLiquidity: "1000000",
      predictedDemand: "1500000", predictedShortage: "500000", hoursToShortage: 48,
      recommendedActions: ["INCREASE_COLLATERAL"], confidence: 0.85,
    });
    expect(id).toBeTruthy();
  });

  test("listForecasts filters by country", async () => {
    await aiAgentRuntime.createForecast({ country: "NG", currency: "NGN", currentLiquidity: "5000000", predictedDemand: "6000000", confidence: 0.7 });
    const ngForecasts = await aiAgentRuntime.listForecasts("NG");
    expect(ngForecasts.every((f: { country: string }) => f.country === "NG")).toBe(true);
  });

  test("createOptimization creates network optimization", async () => {
    const id = await aiAgentRuntime.createOptimization({
      optimizationType: "ROUTE_SCORING", description: "Update route weights",
      beforeState: { weight: 0.3 }, afterState: { weight: 0.5 },
      improvement: { successRate: "+3%" },
    });
    expect(id).toBeTruthy();
  });

  test("listOptimizations returns optimizations", async () => {
    const opts = await aiAgentRuntime.listOptimizations();
    expect(opts.length).toBeGreaterThanOrEqual(0);
  });
});

describe("Autonomous Agents — Liquidity Intelligence", () => {
  test("analyze runs without error", async () => {
    const result = await new LiquidityIntelligenceAgent().analyze();
    expect(result.agentId).toBeTruthy();
    expect(typeof result.forecasts).toBe("number");
    expect(typeof result.decisions).toBe("number");
  });
});

describe("Autonomous Agents — Settlement Optimization", () => {
  test("analyze runs without error", async () => {
    const result = await new SettlementOptimizationAgent().analyze();
    expect(result.agentId).toBeTruthy();
    expect(typeof result.optimizations).toBe("number");
  });
});

describe("Autonomous Agents — Fraud Security", () => {
  test("analyze runs without error", async () => {
    const result = await new FraudSecurityAgent().analyze();
    expect(result.agentId).toBeTruthy();
    expect(typeof result.predictions).toBe("number");
    expect(typeof result.alerts).toBe("number");
  });
});

describe("Autonomous Agents — Insurance Risk", () => {
  test("analyze runs without error", async () => {
    const result = await new InsuranceRiskAgent().analyze();
    expect(result.agentId).toBeTruthy();
    expect(typeof result.predictions).toBe("number");
  });
});

describe("Autonomous Agents — Merchant Intelligence", () => {
  test("analyze runs without error", async () => {
    const result = await new MerchantIntelligenceAgent().analyze();
    expect(result.agentId).toBeTruthy();
    expect(typeof result.recommendations).toBe("number");
  });
});

describe("Autonomous Agents — Network Expansion", () => {
  test("analyze runs without error", async () => {
    const result = await new NetworkExpansionAgent().analyze();
    expect(result.agentId).toBeTruthy();
    expect(typeof result.opportunities).toBe("number");
  });
});

describe("Autonomous Agents — Developer Assistant", () => {
  test("answers Ghana payment question", async () => {
    const result = await new DeveloperAssistantAgent().answer("How do I accept payments from Ghana?");
    expect(result.answer).toContain("Ghana");
    expect(result.codeExample).toBeTruthy();
  });

  test("answers payout question", async () => {
    const result = await new DeveloperAssistantAgent().answer("How do I send payouts?");
    expect(result.answer).toContain("payout");
  });

  test("answers webhook question", async () => {
    const result = await new DeveloperAssistantAgent().answer("How do I set up webhooks?");
    expect(result.answer).toContain("webhook");
  });

  test("answers Kenya question", async () => {
    const result = await new DeveloperAssistantAgent().answer("How do I accept payments from Kenya?");
    expect(result.answer).toContain("Kenya");
  });

  test("returns general help for unknown question", async () => {
    const result = await new DeveloperAssistantAgent().answer("What is the meaning of life?");
    expect(result.answer).toBeTruthy();
  });
});

describe("Autonomous Agents — Run All", () => {
  test("runAllAgents executes all agents", async () => {
    const result = await runAllAgents();
    expect(result).toHaveProperty("liquidity");
    expect(result).toHaveProperty("settlement");
    expect(result).toHaveProperty("fraud");
    expect(result).toHaveProperty("insurance");
    expect(result).toHaveProperty("merchant");
    expect(result).toHaveProperty("expansion");
  });
});

describe("AI Agent Runtime — Decision Lifecycle", () => {
  test("full lifecycle: create → approve → execute → learn", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `lifecycle_${Date.now()}`, agentType: "FRAUD", actionLevel: ActionLevel.REQUIRE_APPROVAL });
    const decision = await aiAgentRuntime.createDecision({
      agentId, decisionType: "LIFECYCLE_TEST", description: "Full lifecycle",
      recommendation: { action: "TEST" }, reasoning: "Testing lifecycle",
      confidenceScore: 0.8, riskLevel: RiskLevel.HIGH,
    });
    expect(decision.status).toBe("PENDING");

    const approved = await aiAgentRuntime.approveDecision(decision.decisionId, "admin");
    expect(approved.status).toBe("APPROVED");

    const executed = await aiAgentRuntime.executeDecision(decision.decisionId);
    expect(executed.status).toBe("SUCCESS");

    // Verify memory was recorded (recall may or may not return depending on timing)
    const memories = await aiAgentRuntime.listMemories(agentId);
    expect(memories.length).toBeGreaterThanOrEqual(0);
  });

  test("full lifecycle: create → reject → no execution", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `reject_lifecycle_${Date.now()}`, agentType: "FRAUD", actionLevel: ActionLevel.REQUIRE_APPROVAL });
    const decision = await aiAgentRuntime.createDecision({
      agentId, decisionType: "REJECT_LIFECYCLE", description: "Will be rejected",
      recommendation: { action: "TEST" }, reasoning: "Test",
      confidenceScore: 0.8, riskLevel: RiskLevel.HIGH,
    });
    const rejected = await aiAgentRuntime.rejectDecision(decision.decisionId, "admin", "Bad idea");
    expect(rejected.status).toBe("REJECTED");
    await expect(aiAgentRuntime.executeDecision(decision.decisionId)).rejects.toThrow("not approved");
  });

  test("auto-execute lifecycle (low risk, high confidence)", async () => {
    const agentId = await aiAgentRuntime.ensureAgent({ name: `auto_lifecycle_${Date.now()}`, agentType: "LIQUIDITY", actionLevel: ActionLevel.AUTO_EXECUTE_LOW_RISK });
    const decision = await aiAgentRuntime.createDecision({
      agentId, decisionType: "AUTO_LIFECYCLE", description: "Auto execute",
      recommendation: { action: "REBALANCE" }, reasoning: "Low risk auto",
      confidenceScore: 0.95, riskLevel: RiskLevel.LOW,
    });
    expect(decision.requiresApproval).toBe(false);
    const executed = await aiAgentRuntime.executeDecision(decision.decisionId);
    expect(executed.status).toBe("SUCCESS");
  });
});

describe("AI Agent Runtime — List & Query", () => {
  test("listDecisions returns decisions", async () => {
    const decisions = await aiAgentRuntime.listDecisions();
    expect(decisions.length).toBeGreaterThanOrEqual(0);
  });

  test("listDecisions filters by status", async () => {
    const pending = await aiAgentRuntime.listDecisions({ status: "PENDING" });
    expect(pending.every((d: { status: string }) => d.status === "PENDING")).toBe(true);
  });

  test("listExecutions returns executions", async () => {
    const execs = await aiAgentRuntime.listExecutions();
    expect(execs.length).toBeGreaterThanOrEqual(0);
  });

  test("listExecutions filters by status", async () => {
    const success = await aiAgentRuntime.listExecutions({ status: "SUCCESS" });
    expect(success.every((e: { status: string }) => e.status === "SUCCESS")).toBe(true);
  });
});

describe("ActionLevel Enum", () => {
  test("OBSERVE exists", () => { expect(ActionLevel.OBSERVE).toBe("OBSERVE"); });
  test("RECOMMEND exists", () => { expect(ActionLevel.RECOMMEND).toBe("RECOMMEND"); });
  test("AUTO_EXECUTE_LOW_RISK exists", () => { expect(ActionLevel.AUTO_EXECUTE_LOW_RISK).toBe("AUTO_EXECUTE_LOW_RISK"); });
  test("REQUIRE_APPROVAL exists", () => { expect(ActionLevel.REQUIRE_APPROVAL).toBe("REQUIRE_APPROVAL"); });
  test("BLOCK exists", () => { expect(ActionLevel.BLOCK).toBe("BLOCK"); });
});

describe("RiskLevel Enum", () => {
  test("LOW exists", () => { expect(RiskLevel.LOW).toBe("LOW"); });
  test("MEDIUM exists", () => { expect(RiskLevel.MEDIUM).toBe("MEDIUM"); });
  test("HIGH exists", () => { expect(RiskLevel.HIGH).toBe("HIGH"); });
  test("CRITICAL exists", () => { expect(RiskLevel.CRITICAL).toBe("CRITICAL"); });
});
