import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M9: Developer Edge Cases", () => {
  test("create developer with website", async () => {
    const res = await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `web_${Date.now()}@payswap.io`, name: "Web Dev" }) });
    expect(res.status).toBe(201);
  });

  test("get non-existent developer returns 404", async () => {
    const res = await fetch(`${BASE}/developers/nonexistent_id`, { headers });
    expect(res.status).toBe(404);
  });

  test("list credentials for developer", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `listc_${Date.now()}@payswap.io`, name: "ListC" }) })).json();
    await fetch(`${BASE}/developers/credentials`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, credentialType: "sk_test" }) });
    await fetch(`${BASE}/developers/credentials`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, credentialType: "pk_test" }) });
    const res = await fetch(`${BASE}/developers/credentials?developerId=${dev.data.id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBe(2);
  });

  test("list applications for developer", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `listapp2_${Date.now()}@payswap.io`, name: "ListApp2" }) })).json();
    await fetch(`${BASE}/developers/applications`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "App A" }) });
    await fetch(`${BASE}/developers/applications`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "App B" }) });
    const res = await fetch(`${BASE}/developers/applications?developerId=${dev.data.id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBe(2);
  });

  test("credential with scopes array", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `scopes2_${Date.now()}@payswap.io`, name: "Scopes2" }) })).json();
    const res = await fetch(`${BASE}/developers/credentials`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, credentialType: "sk_test", scopes: ["payments:write", "wallets:read", "refunds:write", "payouts:write"] }) });
    expect(res.status).toBe(201);
  });
});

describe("M9: Webhook Edge Cases", () => {
  test("create endpoint with multiple events", async () => {
    const res = await fetch(`${BASE}/webhooks/endpoints`, { method: "POST", headers, body: JSON.stringify({ url: `https://example.com/multi_${Date.now()}`, events: ["payment.created", "payment.completed", "payment.failed", "settlement.completed"] }) });
    expect(res.status).toBe(201);
  });

  test("create endpoint with empty events (receives all)", async () => {
    const res = await fetch(`${BASE}/webhooks/endpoints`, { method: "POST", headers, body: JSON.stringify({ url: `https://example.com/all_${Date.now()}` }) });
    expect(res.status).toBe(201);
  });

  test("list deliveries for endpoint", async () => {
    const res = await fetch(`${BASE}/webhooks/deliveries`, { headers });
    expect(res.status).toBe(200);
    expect(Array.isArray((await res.json()).data)).toBe(true);
  });

  test("publish event with sourceId", async () => {
    const res = await fetch(`${BASE}/webhooks/events`, { method: "POST", headers, body: JSON.stringify({ eventType: "payment.created", payload: { id: "pi_123" }, sourceType: "PAYMENT", sourceId: "pi_123" }) });
    expect(res.status).toBe(201);
  });

  test("filter events by status", async () => {
    const res = await fetch(`${BASE}/webhooks/events?status=PENDING`, { headers });
    expect(res.status).toBe(200);
  });

  test("filter events by eventType", async () => {
    const res = await fetch(`${BASE}/webhooks/events?eventType=payment.created`, { headers });
    expect(res.status).toBe(200);
  });
});

describe("M9: Marketplace Edge Cases", () => {
  test("get non-existent app returns 404", async () => {
    const res = await fetch(`${BASE}/marketplace/nonexistent_id`, { headers });
    expect(res.status).toBe(404);
  });

  test("list apps filtered by category", async () => {
    for (const cat of ["PAYMENTS", "REMITTANCE", "PAYROLL"]) {
      const res = await fetch(`${BASE}/marketplace?category=${cat}`, { headers });
      expect(res.status).toBe(200);
    }
  });

  test("publish app with documentation URL", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `doc_${Date.now()}@payswap.io`, name: "Doc" }) })).json();
    const res = await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "Doc App", slug: `doc-${Date.now()}`, documentationUrl: "https://docs.example.com" }) });
    expect(res.status).toBe(201);
  });

  test("publish app with website URL", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `site_${Date.now()}@payswap.io`, name: "Site" }) })).json();
    const res = await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "Site App", slug: `site-${Date.now()}`, websiteUrl: "https://example.com" }) });
    expect(res.status).toBe(201);
  });

  test("publish app with icon URL", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `icon_${Date.now()}@payswap.io`, name: "Icon" }) })).json();
    const res = await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "Icon App", slug: `icon-${Date.now()}`, iconUrl: "https://example.com/icon.png" }) });
    expect(res.status).toBe(201);
  });

  test("review with title and body", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `revtb_${Date.now()}@payswap.io`, name: "RevTB" }) })).json();
    const app = await (await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "TB App", slug: `tb-${Date.now()}` }) })).json();
    const res = await fetch(`${BASE}/marketplace/${app.data.id}?action=review`, { method: "POST", headers, body: JSON.stringify({ reviewerId: "r1", reviewerName: "R1", rating: 4, title: "Good app", body: "Works well" }) });
    expect(res.status).toBe(201);
  });

  test("install then check install count", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `icount_${Date.now()}@payswap.io`, name: "ICount" }) })).json();
    const app = await (await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "IC App", slug: `ic-${Date.now()}` }) })).json();
    await fetch(`${BASE}/marketplace/${app.data.id}?action=install`, { method: "POST", headers, body: JSON.stringify({ installerId: "i1", installerType: "DEVELOPER" }) });
    await fetch(`${BASE}/marketplace/${app.data.id}?action=install`, { method: "POST", headers, body: JSON.stringify({ installerId: "i2", installerType: "DEVELOPER" }) });
    const updated = await (await fetch(`${BASE}/marketplace/${app.data.id}`, { headers })).json();
    expect(updated.data.installCount).toBe(2);
  });
});

describe("M9: Billing Edge Cases", () => {
  test("get billing for new developer creates default", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `bnew_${Date.now()}@payswap.io`, name: "BNew" }) })).json();
    const res = await fetch(`${BASE}/billing?developerId=${dev.data.id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.plan).toBe("FREE");
  });

  test("calculate fee for large amount", async () => {
    const res = await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "calculate_fee", feeAmount: "1000000000", feeType: "PAYMENT" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Number(body.data.fee)).toBeGreaterThan(0);
  });

  test("create + pay invoice", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `invpay_${Date.now()}@payswap.io`, name: "InvPay" }) })).json();
    const billing = await (await fetch(`${BASE}/billing?developerId=${dev.data.id}`, { headers })).json();
    const invoice = await (await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "create_invoice", billingId: billing.data.id, period: "2024-06", amount: "150", apiCalls: 5000, paymentVolume: "250000", paymentFees: "5000", platformFee: "500" }) })).json();
    const paid = await (await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "pay_invoice", invoiceId: invoice.data.id }) })).json();
    expect(paid.data.status).toBe("PAID");
  });
});

describe("M9: Availability Edge Cases", () => {
  test("GET /availability returns multiple countries", async () => {
    const res = await fetch(`${BASE}/availability`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(3);
  });

  test("each country has payment methods", async () => {
    const res = await fetch(`${BASE}/availability`, { headers });
    const body = await res.json();
    body.data.forEach((c: { paymentMethods: string[] }) => {
      expect(c.paymentMethods.length).toBeGreaterThan(0);
    });
  });

  test("each country has currency", async () => {
    const res = await fetch(`${BASE}/availability`, { headers });
    const body = await res.json();
    body.data.forEach((c: { currency: string }) => {
      expect(c.currency).toBeTruthy();
    });
  });

  test("GH has mobile money methods", async () => {
    const res = await fetch(`${BASE}/availability?country=GH`, { headers });
    const body = await res.json();
    expect(body.data.paymentMethods).toContain("MTN_MOMO");
    expect(body.data.paymentMethods).toContain("TELECEL_CASH");
  });

  test("NG has bank rails", async () => {
    const res = await fetch(`${BASE}/availability?country=NG`, { headers });
    const body = await res.json();
    expect(body.data.paymentMethods).toContain("NIBSS");
  });

  test("KE has M-PESA", async () => {
    const res = await fetch(`${BASE}/availability?country=KE`, { headers });
    const body = await res.json();
    expect(body.data.paymentMethods).toContain("MPESA");
  });
});

describe("M9: Customer Edge Cases", () => {
  test("create customer with name only", async () => {
    const res = await fetch(`${BASE}/customers`, { method: "POST", headers, body: JSON.stringify({ name: "Name Only" }) });
    expect(res.status).toBe(201);
  });

  test("create customer with email and phone", async () => {
    const res = await fetch(`${BASE}/customers`, { method: "POST", headers, body: JSON.stringify({ email: `both_${Date.now()}@test.com`, phone: "+233241234567", name: "Both" }) });
    expect(res.status).toBe(201);
  });

  test("create customer with complex metadata", async () => {
    const res = await fetch(`${BASE}/customers`, { method: "POST", headers, body: JSON.stringify({ email: `complex_${Date.now()}@test.com`, metadata: { source: "api", tags: ["vip", "early-adopter"], customFields: { company: "TestCorp", plan: "enterprise" } } }) });
    expect(res.status).toBe(201);
  });
});

describe("M9: Sandbox Edge Cases", () => {
  test("simulate large payment", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "payment", merchantId: `large_${Date.now()}`, amount: "10000000", currency: "GHS", country: "GH" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("COMPLETED");
  });

  test("simulate small payment", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "payment", merchantId: `small_${Date.now()}`, amount: "1", currency: "GHS", country: "GH" }) });
    expect(res.status).toBe(201);
  });

  test("simulate failure without reason", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "failure", merchantId: `noreason_${Date.now()}`, amount: "100", currency: "GHS" }) });
    expect(res.status).toBe(201);
  });

  test("simulate cross-currency payment", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "payment", merchantId: `cross_${Date.now()}`, amount: "5000", currency: "NGN", country: "NG" }) });
    expect(res.status).toBe(201);
  });
});
