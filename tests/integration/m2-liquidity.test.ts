import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M2: Liquidity Providers API", () => {
  test("GET /liquidity-providers returns seeded providers", async () => {
    const res = await fetch(`${BASE}/liquidity-providers`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.length).toBeGreaterThanOrEqual(2);
    const names = body.data.map((p: { name: string }) => p.name);
    expect(names).toContain("Paystack");
    expect(names).toContain("Flutterwave");
  });

  test("GET /liquidity-providers/:id returns a provider", async () => {
    const list = await (await fetch(`${BASE}/liquidity-providers`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/liquidity-providers/${id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(id);
    expect(body.data.status).toBe("ACTIVE");
  });

  test("GET /liquidity-providers/:id/health returns health", async () => {
    const list = await (await fetch(`${BASE}/liquidity-providers`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/liquidity-providers/${id}/health`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.isHealthy).toBe(true);
  });

  test("GET /liquidity-providers/:id/dashboard returns dashboard", async () => {
    const list = await (await fetch(`${BASE}/liquidity-providers`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/liquidity-providers/${id}/dashboard`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.provider).toBeTruthy();
    expect(body.data.health).toBeTruthy();
    expect(body.data.reserves).toBeTruthy();
  });

  test("POST /liquidity-providers/:id/verify runs a verification", async () => {
    const list = await (await fetch(`${BASE}/liquidity-providers`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/liquidity-providers/${id}/verify`, {
      method: "POST",
      headers,
      body: JSON.stringify({ providerName: "paystack", verificationType: "BALANCE", currency: "GHS" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("VERIFIED");
    expect(body.data.verifiedBalance).toBeTruthy();
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/liquidity-providers`);
    expect(res.status).toBe(401);
  });
});
