import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M9: Additional Coverage", () => {
  test("create 10 developers", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `batch_${i}_${Date.now()}@payswap.io`, name: `Batch Dev ${i}` }) });
      expect(res.status).toBe(201);
    }
  });

  test("create 10 webhook events", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await fetch(`${BASE}/webhooks/events`, { method: "POST", headers, body: JSON.stringify({ eventType: "payment.created", payload: { index: i }, sourceType: "PAYMENT" }) });
      expect(res.status).toBe(201);
    }
  });

  test("create 5 marketplace apps", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `batch_apps_${Date.now()}@payswap.io`, name: "Batch Apps" }) })).json();
    for (let i = 0; i < 5; i++) {
      const res = await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: `Batch App ${i}`, slug: `batch-app-${i}-${Date.now()}` }) });
      expect(res.status).toBe(201);
    }
  });

  test("sandbox stats reflect activity", async () => {
    await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "payment", merchantId: `stat_${Date.now()}`, amount: "100", currency: "GHS", country: "GH" }) });
    const res = await fetch(`${BASE}/dev-sandbox`, { headers });
    const body = await res.json();
    expect(body.data.totalIntents).toBeGreaterThan(0);
  });

  test("availability has settlement time", async () => {
    const res = await fetch(`${BASE}/availability?country=GH`, { headers });
    const body = await res.json();
    expect(body.data.settlementTime).toBeTruthy();
  });

  test("availability has liquidity status", async () => {
    const res = await fetch(`${BASE}/availability?country=GH`, { headers });
    const body = await res.json();
    expect(body.data.liquidity).toBeTruthy();
  });

  test("availability has compliance provider", async () => {
    const res = await fetch(`${BASE}/availability?country=GH`, { headers });
    const body = await res.json();
    expect(body.data.complianceProvider).toBeTruthy();
  });

  test("availability has identity provider", async () => {
    const res = await fetch(`${BASE}/availability?country=NG`, { headers });
    const body = await res.json();
    expect(body.data.identityProvider).toBeTruthy();
  });
});
