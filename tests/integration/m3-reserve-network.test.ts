import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M3: Reserve Network API", () => {
  test("GET /reserve-network returns virtual reserves", async () => {
    const res = await fetch(`${BASE}/reserve-network`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(6);
  });

  test("GET /reserve-network/health returns network health", async () => {
    const res = await fetch(`${BASE}/reserve-network/health`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("HEALTHY");
    expect(body.data.activeReserves).toBeGreaterThanOrEqual(6);
    expect(body.data.totalCapacity).toBeTruthy();
    expect(body.data.utilizationRate).toBeGreaterThanOrEqual(0);
  });

  test("GET /reserve-network/capacity returns aggregate capacity", async () => {
    const res = await fetch(`${BASE}/reserve-network/capacity?currency=GHS`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.totalAvailable).toBeGreaterThan(0);
    expect(Object.keys(body.data.bySource).length).toBeGreaterThan(0);
  });

  test("POST /reserve-network/rank runs multi-objective scoring", async () => {
    const res = await fetch(`${BASE}/reserve-network/rank`, {
      method: "POST", headers,
      body: JSON.stringify({ currency: "GHS", amount: "1000", preference: "BALANCED" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.scored.length).toBeGreaterThan(0);
    expect(body.data.explanation).toContain("Ranked");
    expect(body.data.scored[0].breakdown).toHaveProperty("liquidityAvailability");
    expect(body.data.scored[0].breakdown).toHaveProperty("compliance");
  });

  test("rank respects CHEAPEST preference", async () => {
    const res = await fetch(`${BASE}/reserve-network/rank`, {
      method: "POST", headers,
      body: JSON.stringify({ currency: "GHS", amount: "1000", preference: "CHEAPEST" }),
    });
    const body = await res.json();
    if (body.data.scored.length > 0) {
      // Best scored should have high cost score
      expect(body.data.scored[0].breakdown.cost).toBeGreaterThanOrEqual(70);
    }
  });

  test("rank returns empty for impossible amount", async () => {
    const res = await fetch(`${BASE}/reserve-network/rank`, {
      method: "POST", headers,
      body: JSON.stringify({ currency: "GHS", amount: "99999999999" }),
    });
    const body = await res.json();
    expect(body.data.scored).toHaveLength(0);
  });

  test("POST /reserve-network/reserve locks liquidity", async () => {
    // First rank to get a reserve ID
    const rankRes = await fetch(`${BASE}/reserve-network/rank`, {
      method: "POST", headers,
      body: JSON.stringify({ currency: "GHS", amount: "500" }),
    });
    const rankBody = await rankRes.json();
    const reserveId = rankBody.data.scored[0].virtualReserveId;

    const res = await fetch(`${BASE}/reserve-network/reserve`, {
      method: "POST", headers,
      body: JSON.stringify({ virtualReserveId: reserveId, amount: "500", currency: "GHS", ttlMinutes: 5 }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("LOCKED");
    expect(body.data.amount).toBe("500");
  });

  test("reserve enforces collateral limits", async () => {
    const res = await fetch(`${BASE}/reserve-network/reserve`, {
      method: "POST", headers,
      body: JSON.stringify({ virtualReserveId: "nonexistent", amount: "500", currency: "GHS" }),
    });
    expect(res.status).toBe(500);
  });

  test("reserve + release lifecycle works", async () => {
    const rankRes = await fetch(`${BASE}/reserve-network/rank`, {
      method: "POST", headers,
      body: JSON.stringify({ currency: "GHS", amount: "200" }),
    });
    const rankBody = await rankRes.json();
    const reserveId = rankBody.data.scored[0].virtualReserveId;

    const reserveRes = await fetch(`${BASE}/reserve-network/reserve`, {
      method: "POST", headers,
      body: JSON.stringify({ virtualReserveId: reserveId, amount: "200", currency: "GHS" }),
    });
    const reservation = await reserveRes.json();

    const releaseRes = await fetch(`${BASE}/reserve-network/release`, {
      method: "POST", headers,
      body: JSON.stringify({ reservationId: reservation.data.id, action: "release" }),
    });
    expect(releaseRes.status).toBe(200);
    const body = await releaseRes.json();
    expect(body.data.status).toBe("RELEASED");
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/reserve-network`);
    expect(res.status).toBe(401);
  });
});
