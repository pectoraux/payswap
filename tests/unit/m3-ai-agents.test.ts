import { describe, test, expect } from "bun:test";
import { AgentType } from "../../src/lib/packages/shared/m3";
import {
  LiquidityAgent,
  TreasuryAgent,
  RoutingAgent,
  RiskAgent,
  getAgent,
  registerAgent,
  aiRecommendationService,
} from "../../src/lib/core/agents/agent-service";

describe("AI Agents", () => {
  test("LiquidityAgent recommends reserve selection", async () => {
    const agent = new LiquidityAgent();
    const rec = await agent.recommendReserveSelection({ currency: "GHS", amount: "10000" });
    expect(rec.sourceType).toBe("MERCHANT_CONTRIBUTED");
    expect(rec.estimatedSavings).toBeTruthy();
    expect(rec.reasoning).toContain("GHS");
  });

  test("TreasuryAgent recommends treasury action", async () => {
    const agent = new TreasuryAgent();
    const rec = await agent.recommendTreasuryAction({ currency: "NGN" });
    expect(rec.action).toBe("REBALANCE");
    expect(rec.currency).toBe("NGN");
    expect(rec.reasoning).toBeTruthy();
  });

  test("RoutingAgent recommends route optimization", async () => {
    const agent = new RoutingAgent();
    const rec = await agent.recommendRouteOptimization({ origin: "GH", destination: "NG" });
    expect(rec.currentRoute).toContain("GH");
    expect(rec.suggestedRoute).toContain("MERCHANT_RESERVE");
    expect(rec.estimatedImprovement).toContain("%");
  });

  test("RiskAgent assesses risk based on amount", async () => {
    const agent = new RiskAgent();
    const low = await agent.assessRisk({ entityId: "test", amount: "1000" });
    const high = await agent.assessRisk({ entityId: "test", amount: "2000000" });
    expect(low.severity).toBe("LOW");
    expect(high.severity).toBe("CRITICAL");
  });

  test("RiskAgent severity scales with amount", async () => {
    const agent = new RiskAgent();
    const low = await agent.assessRisk({ entityId: "e1", amount: "1000" });
    const medium = await agent.assessRisk({ entityId: "e1", amount: "20000" });
    const high = await agent.assessRisk({ entityId: "e1", amount: "200000" });
    const critical = await agent.assessRisk({ entityId: "e1", amount: "2000000" });
    const severityOrder = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
    expect(severityOrder.indexOf(medium.severity)).toBeGreaterThan(severityOrder.indexOf(low.severity));
    expect(severityOrder.indexOf(high.severity)).toBeGreaterThan(severityOrder.indexOf(medium.severity));
    expect(severityOrder.indexOf(critical.severity)).toBeGreaterThan(severityOrder.indexOf(high.severity));
  });

  test("all 4 agents are auto-registered", () => {
    expect(() => getAgent(AgentType.LIQUIDITY)).not.toThrow();
    expect(() => getAgent(AgentType.TREASURY)).not.toThrow();
    expect(() => getAgent(AgentType.ROUTING)).not.toThrow();
    expect(() => getAgent(AgentType.RISK)).not.toThrow();
  });

  test("getAgent throws for unregistered agent", () => {
    expect(() => getAgent("NONEXISTENT" as AgentType)).toThrow();
  });

  test("agents are advisory only — do not execute directly", () => {
    // Agents return recommendations, not execution results
    const liquidityAgent = new LiquidityAgent();
    expect(liquidityAgent.type).toBe(AgentType.LIQUIDITY);
    // The interface only has recommendReserveSelection, no execute method
    expect(liquidityAgent).not.toHaveProperty("execute");
  });
});

describe("AI Recommendation Service", () => {
  test("creates a recommendation with reasoning and confidence", async () => {
    const rec = await aiRecommendationService.create({
      agentType: AgentType.LIQUIDITY,
      recommendationType: "RESERVE_SELECTION",
      payload: { virtualReserveId: "test", sourceType: "STABLECOIN" },
      reasoning: "Stablecoin reserve is cheapest for this route",
      confidenceScore: 0.92,
    });
    expect(rec.id).toBeTruthy();
    expect(rec.status).toBe("PENDING");
    expect(rec.confidenceScore).toBe(0.92);
    expect(rec.reasoning).toContain("Stablecoin");
  });

  test("rejects confidence score outside [0,1]", async () => {
    await expect(aiRecommendationService.create({
      agentType: AgentType.RISK,
      recommendationType: "TEST",
      payload: {},
      reasoning: "test",
      confidenceScore: 1.5,
    })).rejects.toThrow("Confidence must be 0-1");
  });

  test("approves a recommendation", async () => {
    const rec = await aiRecommendationService.create({
      agentType: AgentType.ROUTING,
      recommendationType: "ROUTE_OPTIMIZATION",
      payload: {},
      reasoning: "test",
      confidenceScore: 0.8,
    });
    const approved = await aiRecommendationService.approve(rec.id);
    expect(approved.status).toBe("APPROVED");
  });

  test("rejects a recommendation", async () => {
    const rec = await aiRecommendationService.create({
      agentType: AgentType.RISK,
      recommendationType: "RISK_ALERT",
      payload: {},
      reasoning: "test",
      confidenceScore: 0.6,
    });
    const rejected = await aiRecommendationService.reject(rec.id, "Too risky");
    expect(rejected.status).toBe("REJECTED");
  });

  test("marks recommendation as executed", async () => {
    const rec = await aiRecommendationService.create({
      agentType: AgentType.TREASURY,
      recommendationType: "REBALANCE",
      payload: {},
      reasoning: "test",
      confidenceScore: 0.9,
    });
    await aiRecommendationService.approve(rec.id);
    const executed = await aiRecommendationService.markExecuted(rec.id);
    expect(executed.status).toBe("EXECUTED");
  });

  test("lists recommendations by agent type", async () => {
    await aiRecommendationService.create({
      agentType: AgentType.LIQUIDITY,
      recommendationType: "TEST",
      payload: {},
      reasoning: "filter test",
      confidenceScore: 0.7,
    });
    const recs = await aiRecommendationService.list({ agentType: AgentType.LIQUIDITY });
    expect(recs.length).toBeGreaterThan(0);
    expect(recs.every((r) => r.agentType === AgentType.LIQUIDITY)).toBe(true);
  });
});
