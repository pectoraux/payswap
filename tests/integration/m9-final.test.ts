import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M9: Final Coverage", () => {
  test("developer billing is created with account", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `auto_bill_${Date.now()}@payswap.io`, name: "AutoBill" }) })).json();
    const billing = await (await fetch(`${BASE}/billing?developerId=${dev.data.id}`, { headers })).json();
    expect(billing.data.plan).toBe("FREE");
    expect(billing.data.billingCycle).toBe("MONTHLY");
  });

  test("fee schedule has correct rates", async () => {
    const res = await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "calculate_fee", feeAmount: "1000", feeType: "PAYMENT" }) });
    const body = await res.json();
    expect(Number(body.data.fee)).toBe(20); // 2% of 1000
  });

  test("multiple webhook endpoints for same developer", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `multi_wh_${Date.now()}@payswap.io`, name: "MultiWH" }) })).json();
    await fetch(`${BASE}/webhooks/endpoints`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, url: "https://example.com/wh1" }) });
    await fetch(`${BASE}/webhooks/endpoints`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, url: "https://example.com/wh2" }) });
    const res = await fetch(`${BASE}/webhooks/endpoints?developerId=${dev.data.id}`, { headers });
    const body = await res.json();
    expect(body.data.length).toBe(2);
  });

  test("marketplace app has developer info", async () => {
    const res = await fetch(`${BASE}/marketplace`, { headers });
    const body = await res.json();
    if (body.data.length > 0) {
      expect(body.data[0]).toHaveProperty("name");
      expect(body.data[0]).toHaveProperty("category");
      expect(body.data[0]).toHaveProperty("installCount");
    }
  });

  test("developer credentials have correct prefix format", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `prefix_check_${Date.now()}@payswap.io`, name: "PrefixCheck" }) })).json();
    const sk = await (await fetch(`${BASE}/developers/credentials`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, credentialType: "sk_test" }) })).json();
    expect(sk.data.prefix).toMatch(/^sk_test_/);
    const pk = await (await fetch(`${BASE}/developers/credentials`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, credentialType: "pk_live" }) })).json();
    expect(pk.data.prefix).toMatch(/^pk_live_/);
  });

  test("sandbox creates payment intent on simulation", async () => {
    const result = await (await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "payment", merchantId: `intent_${Date.now()}`, amount: "777", currency: "GHS", country: "GH" }) })).json();
    expect(result.data.intentId).toBeTruthy();
  });

  test("sandbox failure creates payment intent", async () => {
    const result = await (await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "failure", merchantId: `fail_intent_${Date.now()}`, amount: "333", currency: "GHS" }) })).json();
    expect(result.data.intentId).toBeTruthy();
  });

  test("webhook process handles zero pending", async () => {
    const res = await fetch(`${BASE}/webhooks/events?action=process`, { method: "POST", headers, body: JSON.stringify({}) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("processed");
    expect(body.data).toHaveProperty("delivered");
    expect(body.data).toHaveProperty("failed");
  });

  test("availability for unknown country", async () => {
    const res = await fetch(`${BASE}/availability?country=ZZ`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.available).toBe(false);
  });

  test("customer list returns array", async () => {
    const res = await fetch(`${BASE}/customers`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });
});
