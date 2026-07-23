import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M2: Reserves API", () => {
  test("GET /reserves returns seeded reserves", async () => {
    const res = await fetch(`${BASE}/reserves`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(6);
  });

  test("GET /reserves?currency=GHS filters by currency", async () => {
    const res = await fetch(`${BASE}/reserves?currency=GHS`, { headers });
    const body = await res.json();
    expect(body.data.every((r: { currency: string }) => r.currency === "GHS")).toBe(true);
  });

  test("POST /reserves/select runs routing engine", async () => {
    const res = await fetch(`${BASE}/reserves/select`, {
      method: "POST",
      headers,
      body: JSON.stringify({ currency: "GHS", amount: "1000" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.selected).toBeTruthy();
    expect(body.data.explanation).toContain("Selected");
    expect(body.data.scoring.length).toBeGreaterThan(0);
  });

  test("routing explanation includes all dimensions", async () => {
    const res = await fetch(`${BASE}/reserves/select`, {
      method: "POST",
      headers,
      body: JSON.stringify({ currency: "GHS", amount: "1000" }),
    });
    const body = await res.json();
    expect(body.data.explanation).toContain("Risk");
    expect(body.data.explanation).toContain("Liquidity");
    expect(body.data.explanation).toContain("Cost");
    expect(body.data.explanation).toContain("Latency");
    expect(body.data.explanation).toContain("Reputation");
  });

  test("routing prioritizes risk", async () => {
    const res = await fetch(`${BASE}/reserves/select`, {
      method: "POST",
      headers,
      body: JSON.stringify({ currency: "GHS", amount: "1000", prioritize: "RISK" }),
    });
    const body = await res.json();
    expect(body.data.selected.riskLevel).toBe("LOW");
  });

  test("routing returns null for impossible amount", async () => {
    const res = await fetch(`${BASE}/reserves/select`, {
      method: "POST",
      headers,
      body: JSON.stringify({ currency: "GHS", amount: "99999999999" }),
    });
    const body = await res.json();
    expect(body.data.selected).toBeNull();
  });
});
