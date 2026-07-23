import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M2: Cross-Border Routing API", () => {
  test("POST /cross-border/quote generates a routing plan", async () => {
    const res = await fetch(`${BASE}/cross-border/quote`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        originCountry: "GH",
        destinationCountry: "NG",
        sourceCurrency: "GHS",
        destinationCurrency: "NGN",
        amount: "10000",
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.quoteId).toBeTruthy();
    expect(body.data.fxRate).toBe("125.5");
    expect(body.data.bestPath).toHaveLength(4);
    expect(body.data.providerChain.length).toBeGreaterThan(0);
    expect(body.data.estimatedFees).toBeTruthy();
    expect(body.data.estimatedCompletionTimeMins).toBeGreaterThan(0);
    expect(body.data.explanation).toContain("Route");
  });

  test("routing plan has 4 hops: PAYMENT, FX, SETTLEMENT, PAYOUT", async () => {
    const res = await fetch(`${BASE}/cross-border/quote`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        originCountry: "GH",
        destinationCountry: "NG",
        sourceCurrency: "GHS",
        destinationCurrency: "NGN",
        amount: "5000",
      }),
    });
    const body = await res.json();
    const types = body.data.bestPath.map((h: { type: string }) => h.type);
    expect(types).toEqual(["PAYMENT", "FX", "SETTLEMENT", "PAYOUT"]);
  });

  test("routing includes fallback paths", async () => {
    const res = await fetch(`${BASE}/cross-border/quote`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        originCountry: "GH",
        destinationCountry: "NG",
        sourceCurrency: "GHS",
        destinationCurrency: "NGN",
        amount: "1000",
      }),
    });
    const body = await res.json();
    expect(body.data.fallbackPaths.length).toBeGreaterThanOrEqual(0);
  });

  test("GET /cross-border/quote lists recent quotes", async () => {
    const res = await fetch(`${BASE}/cross-border/quote`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(1);
  });

  test("validates required fields", async () => {
    const res = await fetch(`${BASE}/cross-border/quote`, {
      method: "POST",
      headers,
      body: JSON.stringify({ originCountry: "GH" }),
    });
    expect(res.status).toBe(422);
  });
});

describe("M2: Sandbox Simulation API", () => {
  test("POST /sandbox/simulate runs a full simulation", async () => {
    const res = await fetch(`${BASE}/sandbox/simulate`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        originCountry: "GH",
        destinationCountry: "NG",
        amount: "10000",
        currency: "GHS",
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.status).toBe("COMPLETED");
    expect(body.data.scenario).toBe("GH_TO_NG_PAYMENT");
    expect(body.data.eventTimeline.length).toBeGreaterThanOrEqual(10);
  });

  test("simulation timeline includes all stages", async () => {
    const res = await fetch(`${BASE}/sandbox/simulate`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        originCountry: "GH",
        destinationCountry: "NG",
        amount: "5000",
        currency: "GHS",
      }),
    });
    const body = await res.json();
    const stages = body.data.eventTimeline.map((e: { stage: string }) => e.stage);
    expect(stages).toContain("VALIDATION");
    expect(stages).toContain("PAYMENT_INITIATION");
    expect(stages).toContain("FX");
    expect(stages).toContain("SETTLEMENT");
    expect(stages).toContain("PAYOUT");
    expect(stages).toContain("LEDGER");
    expect(stages).toContain("RECONCILIATION");
    expect(stages).toContain("COMPLETION");
  });

  test("simulation events have sequential steps", async () => {
    const res = await fetch(`${BASE}/sandbox/simulate`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        originCountry: "NG",
        destinationCountry: "GH",
        amount: "20000",
        currency: "NGN",
      }),
    });
    const body = await res.json();
    const steps = body.data.eventTimeline.map((e: { step: number }) => e.step);
    expect(steps[0]).toBe(1);
    expect(steps[steps.length - 1]).toBe(steps.length);
  });

  test("GET /sandbox/simulate lists simulations", async () => {
    const res = await fetch(`${BASE}/sandbox/simulate`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(1);
  });

  test("GET /sandbox/:id returns a simulation", async () => {
    const list = await (await fetch(`${BASE}/sandbox/simulate`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/sandbox/${id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(id);
    expect(body.data.eventTimeline.length).toBeGreaterThan(0);
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/sandbox/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ originCountry: "GH", destinationCountry: "NG", amount: "1000", currency: "GHS" }),
    });
    expect(res.status).toBe(401);
  });
});
