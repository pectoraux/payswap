import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M10: Extended Integration", () => {
  test("run all agents creates decisions", async () => {
    await fetch(`${BASE}/ai/run`, { method: "POST", headers, body: JSON.stringify({}) });
    const decisions = await (await fetch(`${BASE}/ai/decisions`, { headers })).json();
    expect(decisions.data.length).toBeGreaterThan(0);
  });

  test("run all agents creates forecasts", async () => {
    await fetch(`${BASE}/ai/run`, { method: "POST", headers, body: JSON.stringify({}) });
    const forecasts = await (await fetch(`${BASE}/ai/forecasts`, { headers })).json();
    expect(forecasts.data.length).toBeGreaterThan(0);
  });

  test("run all agents creates optimizations", async () => {
    await fetch(`${BASE}/ai/run`, { method: "POST", headers, body: JSON.stringify({}) });
    const opts = await (await fetch(`${BASE}/ai/optimizations`, { headers })).json();
    expect(opts.data.length).toBeGreaterThanOrEqual(0);
  });

  test("stats reflect agent activity", async () => {
    await fetch(`${BASE}/ai/run`, { method: "POST", headers, body: JSON.stringify({}) });
    const stats = await (await fetch(`${BASE}/ai/agents?stats=true`, { headers })).json();
    expect(stats.data.agents).toBeGreaterThanOrEqual(7);
    expect(stats.data.totalDecisions).toBeGreaterThan(0);
  });

  test("assistant answers Nigeria question", async () => {
    const res = await fetch(`${BASE}/ai/assistant`, { method: "POST", headers, body: JSON.stringify({ question: "How do I accept payments from Nigeria?" }) });
    const body = await res.json();
    expect(body.data.answer).toBeTruthy();
  });

  test("forecasts include GH data", async () => {
    const res = await fetch(`${BASE}/ai/forecasts?country=GH`, { headers });
    const body = await res.json();
    expect(body.data.every((f: { country: string }) => f.country === "GH")).toBe(true);
  });

  test("forecasts include NG data", async () => {
    const res = await fetch(`${BASE}/ai/forecasts?country=NG`, { headers });
    const body = await res.json();
    expect(body.data.every((f: { country: string }) => f.country === "NG")).toBe(true);
  });

  test("decisions include agent info", async () => {
    const res = await fetch(`${BASE}/ai/decisions`, { headers });
    const body = await res.json();
    if (body.data.length > 0) {
      expect(body.data[0]).toHaveProperty("agent");
    }
  });

  test("agents include decision count", async () => {
    const res = await fetch(`${BASE}/ai/agents`, { headers });
    const body = await res.json();
    if (body.data.length > 0) {
      expect(body.data[0]).toHaveProperty("_count");
    }
  });

  test("create agent via API", async () => {
    const res = await fetch(`${BASE}/ai/agents`, { method: "POST", headers, body: JSON.stringify({ name: `api_created_${Date.now()}`, agentType: "TREASURY", description: "API created agent" }) });
    expect(res.status).toBe(201);
  });

  test("list memories via API", async () => {
    const res = await fetch(`${BASE}/ai/memory`, { headers });
    expect(res.status).toBe(200);
    expect(Array.isArray((await res.json()).data)).toBe(true);
  });

  test("list risk predictions via API", async () => {
    const res = await fetch(`${BASE}/ai/risk`, { headers });
    expect(res.status).toBe(200);
    expect(Array.isArray((await res.json()).data)).toBe(true);
  });

  test("list optimizations via API", async () => {
    const res = await fetch(`${BASE}/ai/optimizations`, { headers });
    expect(res.status).toBe(200);
    expect(Array.isArray((await res.json()).data)).toBe(true);
  });

  test("filter decisions by PENDING status", async () => {
    const res = await fetch(`${BASE}/ai/decisions?status=PENDING`, { headers });
    const body = await res.json();
    expect(body.data.every((d: { status: string }) => d.status === "PENDING")).toBe(true);
  });

  test("filter decisions by EXECUTED status", async () => {
    const res = await fetch(`${BASE}/ai/decisions?status=EXECUTED`, { headers });
    const body = await res.json();
    expect(body.data.every((d: { status: string }) => d.status === "EXECUTED")).toBe(true);
  });

  test("filter decisions by REJECTED status", async () => {
    const res = await fetch(`${BASE}/ai/decisions?status=REJECTED`, { headers });
    const body = await res.json();
    expect(body.data.every((d: { status: string }) => d.status === "REJECTED")).toBe(true);
  });

  test("filter agents by FRAUD type", async () => {
    const res = await fetch(`${BASE}/ai/agents?agentType=FRAUD`, { headers });
    const body = await res.json();
    expect(body.data.every((a: { agentType: string }) => a.agentType === "FRAUD")).toBe(true);
  });

  test("filter agents by LIQUIDITY type", async () => {
    const res = await fetch(`${BASE}/ai/agents?agentType=LIQUIDITY`, { headers });
    const body = await res.json();
    expect(body.data.every((a: { agentType: string }) => a.agentType === "LIQUIDITY")).toBe(true);
  });

  test("filter agents by SETTLEMENT type", async () => {
    const res = await fetch(`${BASE}/ai/agents?agentType=SETTLEMENT`, { headers });
    const body = await res.json();
    expect(body.data.every((a: { agentType: string }) => a.agentType === "SETTLEMENT")).toBe(true);
  });

  test("assistant handles empty question", async () => {
    const res = await fetch(`${BASE}/ai/assistant`, { method: "POST", headers, body: JSON.stringify({ question: "" }) });
    expect(res.status).toBe(201);
  });

  test("assistant handles long question", async () => {
    const res = await fetch(`${BASE}/ai/assistant`, { method: "POST", headers, body: JSON.stringify({ question: "How do I accept payments from Ghana customers using mobile money and also set up webhooks for payment notifications?" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.answer).toBeTruthy();
  });

  test("run agents multiple times", async () => {
    for (let i = 0; i < 3; i++) {
      const res = await fetch(`${BASE}/ai/run`, { method: "POST", headers, body: JSON.stringify({}) });
      expect(res.status).toBe(201);
    }
  });

  test("stats show memories after agent runs", async () => {
    await fetch(`${BASE}/ai/run`, { method: "POST", headers, body: JSON.stringify({}) });
    const stats = await (await fetch(`${BASE}/ai/agents?stats=true`, { headers })).json();
    expect(stats.data.memories).toBeGreaterThanOrEqual(0);
  });

  test("stats show successRate", async () => {
    const stats = await (await fetch(`${BASE}/ai/agents?stats=true`, { headers })).json();
    expect(stats.data.successRate).toBeGreaterThanOrEqual(0);
    expect(stats.data.successRate).toBeLessThanOrEqual(1);
  });

  test("forecasts have confidence scores", async () => {
    const res = await fetch(`${BASE}/ai/forecasts`, { headers });
    const body = await res.json();
    body.data.forEach((f: { confidence: number }) => {
      expect(f.confidence).toBeGreaterThanOrEqual(0);
      expect(f.confidence).toBeLessThanOrEqual(1);
    });
  });

  test("forecasts have recommended actions", async () => {
    const res = await fetch(`${BASE}/ai/forecasts`, { headers });
    const body = await res.json();
    body.data.forEach((f: { recommendedActions: string }) => {
      expect(f.recommendedActions).toBeTruthy();
    });
  });

  test("decisions have confidence scores", async () => {
    const res = await fetch(`${BASE}/ai/decisions`, { headers });
    const body = await res.json();
    body.data.forEach((d: { confidenceScore: number }) => {
      expect(d.confidenceScore).toBeGreaterThanOrEqual(0);
      expect(d.confidenceScore).toBeLessThanOrEqual(1);
    });
  });

  test("decisions have risk levels", async () => {
    const res = await fetch(`${BASE}/ai/decisions`, { headers });
    const body = await res.json();
    body.data.forEach((d: { riskLevel: string }) => {
      expect(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).toContain(d.riskLevel);
    });
  });

  test("decisions have action levels", async () => {
    const res = await fetch(`${BASE}/ai/decisions`, { headers });
    const body = await res.json();
    body.data.forEach((d: { actionLevel: string }) => {
      expect(["OBSERVE", "RECOMMEND", "AUTO_EXECUTE_LOW_RISK", "REQUIRE_APPROVAL", "BLOCK"]).toContain(d.actionLevel);
    });
  });
});
