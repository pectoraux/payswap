import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M4: Wallets API", () => {
  test("GET /wallets returns seeded wallets", async () => {
    const res = await fetch(`${BASE}/wallets`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(2);
    const types = body.data.map((w: { ownerType: string }) => w.ownerType);
    expect(types).toContain("MERCHANT");
    expect(types).toContain("CUSTOMER");
  });

  test("POST /wallets creates a new wallet", async () => {
    const res = await fetch(`${BASE}/wallets`, {
      method: "POST", headers,
      body: JSON.stringify({ ownerId: "test_api_owner", ownerType: "CUSTOMER", label: "Test" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.ownerType).toBe("CUSTOMER");
    expect(body.data.label).toBe("Test");
  });

  test("GET /wallets/:id returns wallet with balances", async () => {
    const list = await (await fetch(`${BASE}/wallets`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/wallets/${id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(id);
    expect(Array.isArray(body.data.balances)).toBe(true);
  });

  test("POST /wallets/:id/balances credits a wallet", async () => {
    const list = await (await fetch(`${BASE}/wallets`, { headers })).json();
    const wallet = list.data.find((w: { ownerType: string }) => w.ownerType === "MERCHANT");
    const res = await fetch(`${BASE}/wallets/${wallet.id}/balances`, {
      method: "POST", headers,
      body: JSON.stringify({ action: "credit", currency: "GHS", amount: "500", reference: `api_credit_${Date.now()}` }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Number(body.data.available)).toBeGreaterThanOrEqual(500);
  });

  test("GET /wallets/:id/balances returns all balances", async () => {
    const list = await (await fetch(`${BASE}/wallets`, { headers })).json();
    const wallet = list.data.find((w: { ownerType: string }) => w.ownerType === "MERCHANT");
    const res = await fetch(`${BASE}/wallets/${wallet.id}/balances`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /wallets/:id/transactions returns history", async () => {
    const list = await (await fetch(`${BASE}/wallets`, { headers })).json();
    const wallet = list.data.find((w: { ownerType: string }) => w.ownerType === "MERCHANT");
    const res = await fetch(`${BASE}/wallets/${wallet.id}/transactions`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/wallets`);
    expect(res.status).toBe(401);
  });
});

describe("M4: Twin Tokens API", () => {
  test("GET /twin-tokens returns all 5 tokens", async () => {
    const res = await fetch(`${BASE}/twin-tokens`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBe(5);
    const codes = body.data.map((t: { code: string }) => t.code);
    expect(codes).toContain("tGHS");
    expect(codes).toContain("tUSD");
  });

  test("GET /twin-tokens?stats=true returns supply stats", async () => {
    const res = await fetch(`${BASE}/twin-tokens?stats=true`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBe(5);
    body.data.forEach((t: { totalSupply: string; circulatingSupply: string; burned: string }) => {
      expect(Number(t.totalSupply)).toBeGreaterThanOrEqual(0);
      expect(Number(t.circulatingSupply)).toBeGreaterThanOrEqual(0);
      expect(Number(t.burned)).toBeGreaterThanOrEqual(0);
    });
  });

  test("POST /twin-tokens deposit mints tokens", async () => {
    const wallets = await (await fetch(`${BASE}/wallets`, { headers })).json();
    const wallet = wallets.data.find((w: { ownerType: string }) => w.ownerType === "CUSTOMER");
    const res = await fetch(`${BASE}/twin-tokens`, {
      method: "POST", headers,
      body: JSON.stringify({ action: "deposit", walletId: wallet.id, currency: "GHS", amount: "1000", reference: `api_dep_${Date.now()}` }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.tokenCode).toBe("tGHS");
    expect(body.data.newSupply).toBeTruthy();
  });
});

describe("M4: Payment Intents API", () => {
  test("POST /payment-intents creates an intent", async () => {
    const wallets = await (await fetch(`${BASE}/wallets`, { headers })).json();
    const merchant = wallets.data.find((w: { ownerType: string }) => w.ownerType === "MERCHANT");
    const res = await fetch(`${BASE}/payment-intents`, {
      method: "POST", headers,
      body: JSON.stringify({
        type: "PAYMENT",
        recipientWalletId: merchant.id,
        amount: "500",
        currency: "GHS",
        idempotencyKey: `test_api_intent_${Date.now()}`,
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("CREATED");
    expect(body.data.amount).toBe("500");
    expect(body.data.clientSecret).toBeTruthy();
  });

  test("POST /payment-intents is idempotent via idempotencyKey", async () => {
    const key = `idem_test_${Date.now()}`;
    const wallets = await (await fetch(`${BASE}/wallets`, { headers })).json();
    const merchant = wallets.data.find((w: { ownerType: string }) => w.ownerType === "MERCHANT");
    const body1 = JSON.stringify({ type: "PAYMENT", recipientWalletId: merchant.id, amount: "100", currency: "GHS", idempotencyKey: key });
    const res1 = await fetch(`${BASE}/payment-intents`, { method: "POST", headers, body: body1 });
    const res2 = await fetch(`${BASE}/payment-intents`, { method: "POST", headers, body: body1 });
    const intent1 = await res1.json();
    const intent2 = await res2.json();
    expect(intent1.data.id).toBe(intent2.data.id);
  });

  test("GET /payment-intents lists intents", async () => {
    const res = await fetch(`${BASE}/payment-intents`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(1);
  });

  test("GET /payment-intents/:id returns an intent", async () => {
    const list = await (await fetch(`${BASE}/payment-intents`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/payment-intents/${id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(id);
  });

  test("POST /payment-intents/:id/settle executes settlement", async () => {
    const wallets = await (await fetch(`${BASE}/wallets`, { headers })).json();
    const merchant = wallets.data.find((w: { ownerType: string }) => w.ownerType === "MERCHANT");
    const intent = await (await fetch(`${BASE}/payment-intents`, {
      method: "POST", headers,
      body: JSON.stringify({ type: "PAYMENT", recipientWalletId: merchant.id, amount: "100", currency: "GHS", idempotencyKey: `settle_${Date.now()}` }),
    })).json();

    const res = await fetch(`${BASE}/payment-intents/${intent.data.id}/settle`, {
      method: "POST", headers,
      body: JSON.stringify({ providerName: "paystack" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("SETTLED");
    expect(body.data.steps.length).toBeGreaterThan(0);
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/payment-intents`);
    expect(res.status).toBe(401);
  });
});

describe("M4: Transfers API", () => {
  test("POST /transfers executes wallet-to-wallet transfer", async () => {
    const wallets = await (await fetch(`${BASE}/wallets`, { headers })).json();
    const customer = wallets.data.find((w: { ownerType: string }) => w.ownerType === "CUSTOMER");
    const merchant = wallets.data.find((w: { ownerType: string }) => w.ownerType === "MERCHANT");
    // Credit customer first
    await fetch(`${BASE}/wallets/${customer.id}/balances`, {
      method: "POST", headers,
      body: JSON.stringify({ action: "credit", currency: "GHS", amount: "2000", reference: `xfer_setup_${Date.now()}` }),
    });
    const res = await fetch(`${BASE}/transfers`, {
      method: "POST", headers,
      body: JSON.stringify({
        senderWalletId: customer.id,
        recipientWalletId: merchant.id,
        amount: "300",
        currency: "GHS",
        idempotencyKey: `xfer_${Date.now()}`,
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("COMPLETED");
  });
});

describe("M4: Ledger API", () => {
  test("GET /ledger lists transactions", async () => {
    const res = await fetch(`${BASE}/ledger`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("GET /ledger?verify=true verifies integrity", async () => {
    const res = await fetch(`${BASE}/ledger?verify=true`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.balanced).toBe(true);
  });
});

describe("M4: Settlements API", () => {
  test("GET /settlements lists settlements", async () => {
    const res = await fetch(`${BASE}/settlements`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /settlements?stats=true returns stats", async () => {
    const res = await fetch(`${BASE}/settlements?stats=true`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("total");
    expect(body.data).toHaveProperty("settled");
  });
});

describe("M4: Reconciliation API", () => {
  test("GET /reconciliation lists records", async () => {
    const res = await fetch(`${BASE}/reconciliation`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("GET /reconciliation?stats=true returns stats", async () => {
    const res = await fetch(`${BASE}/reconciliation?stats=true`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("total");
  });

  test("POST /reconciliation runs a sweep", async () => {
    const res = await fetch(`${BASE}/reconciliation`, {
      method: "POST", headers,
      body: JSON.stringify({ sweep: true }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("total");
    expect(body.data).toHaveProperty("matched");
  });
});
