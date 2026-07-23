import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M7: Payment Rails API", () => {
  test("GET /payment-rails returns all 6 providers", async () => {
    const res = await fetch(`${BASE}/payment-rails`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBe(6);
  });

  test("GET /payment-rails?country=GH&currency=GHS filters by country", async () => {
    const res = await fetch(`${BASE}/payment-rails?country=GH&currency=GHS`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(3);
    expect(body.data.every((p: { countries: string[] }) => p.countries.includes("GH"))).toBe(true);
  });

  test("GET /payment-rails/:name returns provider details", async () => {
    const res = await fetch(`${BASE}/payment-rails/paystack`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.name).toBe("paystack");
    expect(body.data.displayName).toBe("Paystack");
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/payment-rails`);
    expect(res.status).toBe(401);
  });
});

describe("M7: Checkout Sessions API", () => {
  test("POST /checkout/sessions creates a session", async () => {
    const res = await fetch(`${BASE}/checkout/sessions`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `test_${Date.now()}`, amount: "1000", currency: "GHS", country: "GH", description: "Test checkout" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("CREATED");
    expect(body.data.amount).toBe("1000");
  });

  test("POST /checkout/sessions is idempotent", async () => {
    const key = `idem_${Date.now()}`;
    const body = JSON.stringify({ merchantId: "idem_test", amount: "500", currency: "GHS", country: "GH", idempotencyKey: key });
    const r1 = await fetch(`${BASE}/checkout/sessions`, { method: "POST", headers, body });
    const r2 = await fetch(`${BASE}/checkout/sessions`, { method: "POST", headers, body });
    const s1 = await r1.json();
    const s2 = await r2.json();
    expect(s1.data.id).toBe(s2.data.id);
  });

  test("GET /checkout/sessions lists sessions", async () => {
    const res = await fetch(`${BASE}/checkout/sessions`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /checkout/sessions/:id returns a session", async () => {
    const list = await (await fetch(`${BASE}/checkout/sessions`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/checkout/sessions/${id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(id);
  });

  test("POST /checkout/sessions/:id/pay processes payment", async () => {
    // Create fresh session
    const session = await (await fetch(`${BASE}/checkout/sessions`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `pay_test_${Date.now()}`, amount: "500", currency: "GHS", country: "GH" }),
    })).json();
    // Pay
    const res = await fetch(`${BASE}/checkout/sessions/${session.data.id}/pay`, {
      method: "POST", headers,
      body: JSON.stringify({ paymentMethod: "mobile_money_mtn" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("PAID");
    expect(body.data.paymentIntentId).toBeTruthy();
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/checkout/sessions`);
    expect(res.status).toBe(401);
  });
});

describe("M7: Payment Links API", () => {
  test("POST /payment-links creates a link", async () => {
    const res = await fetch(`${BASE}/payment-links`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `link_${Date.now()}`, name: "Test Link", amount: "1000", currency: "GHS", country: "GH", description: "Reusable link" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.name).toBe("Test Link");
    expect(body.data.isReusable).toBe(true);
  });

  test("GET /payment-links lists links", async () => {
    const res = await fetch(`${BASE}/payment-links`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /payment-links/:id returns a link", async () => {
    const list = await (await fetch(`${BASE}/payment-links`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/payment-links/${id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(id);
  });
});

describe("M7: Deposits API", () => {
  test("POST /deposits creates a deposit intent", async () => {
    const res = await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: "test_user", walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "1000", currency: "GHS", country: "GH", paymentMethod: "mobile_money_mtn" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("PENDING");
  });

  test("POST /deposits/:id/confirm completes deposit + mints twin tokens", async () => {
    const deposit = await (await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: "test_user", walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "500", currency: "GHS", country: "GH" }),
    })).json();
    const res = await fetch(`${BASE}/deposits/${deposit.data.id}/confirm`, {
      method: "POST", headers,
      body: JSON.stringify({ providerReference: "ref_test" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("COMPLETED");
    expect(body.data.tokenCode).toBe("tGHS");
  });

  test("GET /deposits lists deposits", async () => {
    const res = await fetch(`${BASE}/deposits`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("POST /deposits is idempotent", async () => {
    const key = `dep_idem_${Date.now()}`;
    const body = JSON.stringify({ userId: "idem_user", walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "200", currency: "GHS", country: "GH", idempotencyKey: key });
    const r1 = await fetch(`${BASE}/deposits`, { method: "POST", headers, body });
    const r2 = await fetch(`${BASE}/deposits`, { method: "POST", headers, body });
    const d1 = await r1.json();
    const d2 = await r2.json();
    expect(d1.data.id).toBe(d2.data.id);
  });
});

describe("M7: Withdrawals API", () => {
  test("POST /withdrawals creates a withdrawal intent", async () => {
    // Credit wallet first via deposit
    await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: "wd_user", walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "5000", currency: "GHS", country: "GH" }),
    }).then((r) => r.json()).then((d) => fetch(`${BASE}/deposits/${d.data.id}/confirm`, { method: "POST", headers, body: JSON.stringify({ providerReference: "ref" }) }));

    const res = await fetch(`${BASE}/withdrawals`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: "wd_user", walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "500", currency: "GHS", country: "GH", payoutMethod: "mobile_money", recipientAccount: "0241234567" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("PENDING");
  });

  test("POST /withdrawals/:id/execute processes payout", async () => {
    // Credit + create withdrawal
    await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: "wd_exec", walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "3000", currency: "GHS", country: "GH" }),
    }).then((r) => r.json()).then((d) => fetch(`${BASE}/deposits/${d.data.id}/confirm`, { method: "POST", headers, body: JSON.stringify({ providerReference: "ref" }) }));

    const withdrawal = await (await fetch(`${BASE}/withdrawals`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: "wd_exec", walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "500", currency: "GHS", country: "GH", payoutMethod: "mobile_money", recipientAccount: "0241234567" }),
    })).json();

    const res = await fetch(`${BASE}/withdrawals/${withdrawal.data.id}/execute`, { method: "POST", headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("COMPLETED");
  });

  test("GET /withdrawals lists withdrawals", async () => {
    const res = await fetch(`${BASE}/withdrawals`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});

describe("M7: Refunds API", () => {
  test("POST /refunds creates a refund", async () => {
    const res = await fetch(`${BASE}/refunds`, {
      method: "POST", headers,
      body: JSON.stringify({ amount: "200", currency: "GHS", reason: "Customer request" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("PENDING");
  });

  test("GET /refunds lists refunds", async () => {
    const res = await fetch(`${BASE}/refunds`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("POST /refunds/:id/process processes refund", async () => {
    // Create a checkout + pay first to have a provider
    const session = await (await fetch(`${BASE}/checkout/sessions`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `refund_${Date.now()}`, amount: "1000", currency: "GHS", country: "GH" }),
    })).json();
    await fetch(`${BASE}/checkout/sessions/${session.data.id}/pay`, { method: "POST", headers, body: JSON.stringify({ paymentMethod: "mobile_money_mtn" }) });

    // Create refund for that session
    const refund = await (await fetch(`${BASE}/refunds`, {
      method: "POST", headers,
      body: JSON.stringify({ amount: "1000", currency: "GHS", checkoutSessionId: session.data.id, reason: "Test refund" }),
    })).json();

    const res = await fetch(`${BASE}/refunds/${refund.data.id}/process`, { method: "POST", headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("COMPLETED");
  });
});

describe("M7: Full Payment Flow Integration", () => {
  test("complete checkout → pay → refund lifecycle", async () => {
    // 1. Create checkout session
    const session = await (await fetch(`${BASE}/checkout/sessions`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `flow_${Date.now()}`, amount: "2000", currency: "GHS", country: "GH", description: "Full flow test" }),
    })).json();
    expect(session.data.status).toBe("CREATED");

    // 2. Pay
    const payResult = await (await fetch(`${BASE}/checkout/sessions/${session.data.id}/pay`, {
      method: "POST", headers,
      body: JSON.stringify({ paymentMethod: "mobile_money_mtn" }),
    })).json();
    expect(payResult.data.status).toBe("PAID");

    // 3. Create + process refund
    const refund = await (await fetch(`${BASE}/refunds`, {
      method: "POST", headers,
      body: JSON.stringify({ amount: "2000", currency: "GHS", checkoutSessionId: session.data.id, reason: "Full refund" }),
    })).json();

    const refundResult = await (await fetch(`${BASE}/refunds/${refund.data.id}/process`, { method: "POST", headers })).json();
    expect(refundResult.data.status).toBe("COMPLETED");

    // 4. Verify session is REFUNDED
    const finalSession = await (await fetch(`${BASE}/checkout/sessions/${session.data.id}`, { headers })).json();
    expect(finalSession.data.status).toBe("REFUNDED");
  });

  test("complete deposit → withdrawal lifecycle", async () => {
    // 1. Deposit
    const deposit = await (await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: `flow2_${Date.now()}`, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "5000", currency: "GHS", country: "GH" }),
    })).json();
    const confirmResult = await (await fetch(`${BASE}/deposits/${deposit.data.id}/confirm`, {
      method: "POST", headers,
      body: JSON.stringify({ providerReference: "ref" }),
    })).json();
    expect(confirmResult.data.status).toBe("COMPLETED");
    expect(confirmResult.data.tokenCode).toBe("tGHS");

    // 2. Withdraw
    const withdrawal = await (await fetch(`${BASE}/withdrawals`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: deposit.data.userId, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "1000", currency: "GHS", country: "GH", payoutMethod: "mobile_money", recipientAccount: "0241234567" }),
    })).json();
    expect(withdrawal.data.status).toBe("PENDING");

    const execResult = await (await fetch(`${BASE}/withdrawals/${withdrawal.data.id}/execute`, { method: "POST", headers })).json();
    expect(execResult.data.status).toBe("COMPLETED");
  });
});
