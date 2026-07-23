import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M8: Blockchain Extended Integration", () => {
  test("create wallet on each network", async () => {
    for (const network of ["stellar", "ethereum", "solana"]) {
      const res = await fetch(`${BASE}/blockchain/wallets`, {
        method: "POST", headers,
        body: JSON.stringify({ network, ownerId: `multi_${network}_${Date.now()}`, ownerType: "CUSTOMER" }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.data.network).toBe(network);
    }
  });

  test("wallet balance includes native currency", async () => {
    const wallet = await (await fetch(`${BASE}/blockchain/wallets`, {
      method: "POST", headers,
      body: JSON.stringify({ network: "stellar", ownerId: `native_${Date.now()}`, ownerType: "CUSTOMER" }),
    })).json();
    const res = await fetch(`${BASE}/blockchain/wallets/${wallet.data.id}`, { headers });
    const body = await res.json();
    const codes = body.data.balance.balances.map((b: { assetCode: string }) => b.assetCode);
    expect(codes).toContain("XLM");
  });

  test("mint on each network", async () => {
    for (const network of ["stellar", "ethereum", "solana"]) {
      const res = await fetch(`${BASE}/tokens/mint`, {
        method: "POST", headers,
        body: JSON.stringify({ tokenCode: "tUSD", amount: "100", recipientAddress: `addr_${network}`, network }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.data.status).toBe("CONFIRMED");
    }
  });

  test("burn on each network", async () => {
    for (const network of ["stellar", "ethereum", "solana"]) {
      const res = await fetch(`${BASE}/tokens/burn`, {
        method: "POST", headers,
        body: JSON.stringify({ tokenCode: "tUSD", amount: "50", sourceAddress: `addr_${network}`, network }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.data.status).toBe("CONFIRMED");
    }
  });

  test("settlement on each network", async () => {
    for (const network of ["stellar", "ethereum", "solana"]) {
      const res = await fetch(`${BASE}/blockchain/settlements`, {
        method: "POST", headers,
        body: JSON.stringify({ from: `from_${network}`, to: `to_${network}`, assetCode: "tUSD", amount: "100", network }),
      });
      expect(res.status).toBe(201);
    }
  });

  test("collateral lock on each network", async () => {
    for (const network of ["stellar", "ethereum", "solana"]) {
      const res = await fetch(`${BASE}/blockchain/collateral`, {
        method: "POST", headers,
        body: JSON.stringify({ providerId: `prov_${network}_${Date.now()}`, assetCode: "tUSD", amount: "5000", ratio: 0.9, network }),
      });
      expect(res.status).toBe(201);
    }
  });

  test("transactions include MINT, BURN, SETTLE types", async () => {
    // Generate some of each
    await fetch(`${BASE}/tokens/mint`, { method: "POST", headers, body: JSON.stringify({ tokenCode: "tGHS", amount: "100", recipientAddress: "GTYPE_TEST" }) });
    await fetch(`${BASE}/tokens/burn`, { method: "POST", headers, body: JSON.stringify({ tokenCode: "tGHS", amount: "50", sourceAddress: "GTYPE_TEST" }) });
    await fetch(`${BASE}/blockchain/settlements`, { method: "POST", headers, body: JSON.stringify({ from: "G1", to: "G2", assetCode: "tGHS", amount: "25" }) });

    const res = await fetch(`${BASE}/blockchain/transactions`, { headers });
    const body = await res.json();
    const types = body.data.map((t: { type: string }) => t.type);
    expect(types).toContain("MINT");
    expect(types).toContain("BURN");
    expect(types).toContain("SETTLE");
  });

  test("blockchain stats reflect activity", async () => {
    // Generate activity
    await fetch(`${BASE}/tokens/mint`, { method: "POST", headers, body: JSON.stringify({ tokenCode: "tGHS", amount: "100", recipientAddress: "GSTATS_TEST" }) });
    await fetch(`${BASE}/blockchain/wallets`, { method: "POST", headers, body: JSON.stringify({ network: "stellar", ownerId: `stats_${Date.now()}`, ownerType: "CUSTOMER" }) });

    const res = await fetch(`${BASE}/blockchain?stats=true`, { headers });
    const body = await res.json();
    expect(body.data.transactions).toBeGreaterThan(0);
    expect(body.data.wallets).toBeGreaterThan(0);
    expect(body.data.totalMinted).toBeGreaterThan(0);
  });

  test("assets include tGHS, tNGN, tUSD", async () => {
    const res = await fetch(`${BASE}/blockchain/assets`, { headers });
    const body = await res.json();
    const codes = body.data.map((a: { twinTokenCode: string }) => a.twinTokenCode);
    expect(codes).toContain("tGHS");
    expect(codes).toContain("tNGN");
    expect(codes).toContain("tUSD");
  });

  test("wallets can be listed without filters", async () => {
    const res = await fetch(`${BASE}/blockchain/wallets`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("transactions can be listed without filters", async () => {
    const res = await fetch(`${BASE}/blockchain/transactions`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("networks endpoint returns 3+ networks", async () => {
    const res = await fetch(`${BASE}/blockchain`, { headers });
    const body = await res.json();
    expect(body.data.networks.length).toBeGreaterThanOrEqual(3);
  });

  test("each network has native currency", async () => {
    const res = await fetch(`${BASE}/blockchain`, { headers });
    const body = await res.json();
    body.data.networks.forEach((n: { nativeCurrency: string }) => {
      expect(n.nativeCurrency).toBeTruthy();
    });
  });
});
