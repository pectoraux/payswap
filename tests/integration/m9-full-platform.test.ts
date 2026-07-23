import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M9: Full Platform Integration", () => {
  test("developer creates app, publishes to marketplace, gets installed", async () => {
    // 1. Create developer
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `full_${Date.now()}@payswap.io`, name: "Full Dev" }) })).json();

    // 2. Create API key
    const cred = await (await fetch(`${BASE}/developers/credentials`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, credentialType: "sk_test" }) })).json();
    expect(cred.data.key).toContain("sk_test_");

    // 3. Create application
    const app = await (await fetch(`${BASE}/developers/applications`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "Full App" }) })).json();
    expect(app.data.clientId).toBeTruthy();

    // 4. Publish to marketplace
    const mpApp = await (await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "Full MP App", slug: `full-mp-${Date.now()}`, category: "PAYMENTS" }) })).json();
    expect(mpApp.data.status).toBe("PUBLISHED");

    // 5. Install
    const install = await (await fetch(`${BASE}/marketplace/${mpApp.data.id}?action=install`, { method: "POST", headers, body: JSON.stringify({ installerId: "installer_1", installerType: "DEVELOPER" }) })).json();
    expect(install.data.status).toBe("ACTIVE");

    // 6. Review
    const review = await (await fetch(`${BASE}/marketplace/${mpApp.data.id}?action=review`, { method: "POST", headers, body: JSON.stringify({ reviewerId: "reviewer_1", reviewerName: "Reviewer", rating: 5 }) })).json();
    expect(review.data.rating).toBe(5);
  });

  test("webhook flow: create endpoint → publish event → process", async () => {
    // 1. Create endpoint
    const ep = await (await fetch(`${BASE}/webhooks/endpoints`, { method: "POST", headers, body: JSON.stringify({ url: `https://example.com/flow2_${Date.now()}`, events: ["payment.completed"] }) })).json();

    // 2. Publish event
    const event = await (await fetch(`${BASE}/webhooks/events`, { method: "POST", headers, body: JSON.stringify({ eventType: "payment.completed", payload: { id: "pi_flow2" }, sourceType: "PAYMENT" }) })).json();

    // 3. Process deliveries
    const process = await (await fetch(`${BASE}/webhooks/events?action=process`, { method: "POST", headers, body: JSON.stringify({}) })).json();
    expect(process.data.processed).toBeGreaterThanOrEqual(0);

    // 4. Check stats
    const stats = await (await fetch(`${BASE}/webhooks/events?stats=true`, { headers })).json();
    expect(stats.data.totalEvents).toBeGreaterThan(0);
  });

  test("billing flow: create developer → upgrade plan → create invoice → pay", async () => {
    // 1. Create developer
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `billflow_${Date.now()}@payswap.io`, name: "BillFlow" }) })).json();

    // 2. Get billing (creates default)
    const billing = await (await fetch(`${BASE}/billing?developerId=${dev.data.id}`, { headers })).json();
    expect(billing.data.plan).toBe("FREE");

    // 3. Upgrade plan
    const upgraded = await (await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "update_plan", developerId: dev.data.id, plan: "GROWTH" }) })).json();
    expect(upgraded.data.plan).toBe("GROWTH");

    // 4. Create invoice
    const invoice = await (await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "create_invoice", billingId: billing.data.id, period: "2024-07", amount: "99", apiCalls: 10000, paymentVolume: "500000", paymentFees: "10000", platformFee: "99" }) })).json();

    // 5. Pay invoice
    const paid = await (await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "pay_invoice", invoiceId: invoice.data.id }) })).json();
    expect(paid.data.status).toBe("PAID");
  });

  test("sandbox flow: simulate payment + failure", async () => {
    // Simulate payment
    const payment = await (await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "payment", merchantId: `sbox_${Date.now()}`, amount: "1000", currency: "GHS", country: "GH" }) })).json();
    expect(payment.data.status).toBe("COMPLETED");

    // Simulate failure
    const failure = await (await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "failure", merchantId: `sbox_fail_${Date.now()}`, amount: "500", currency: "GHS" }) })).json();
    expect(failure.data.status).toBe("FAILED");

    // Check stats
    const stats = await (await fetch(`${BASE}/dev-sandbox`, { headers })).json();
    expect(stats.data.totalIntents).toBeGreaterThan(0);
  });

  test("availability flow: check all countries", async () => {
    const all = await (await fetch(`${BASE}/availability`, { headers })).json();
    expect(all.data.length).toBeGreaterThanOrEqual(3);

    for (const country of ["GH", "NG", "KE"]) {
      const info = await (await fetch(`${BASE}/availability?country=${country}`, { headers })).json();
      expect(info.data.paymentMethods.length).toBeGreaterThan(0);
    }
  });
});

describe("M9: API Authentication", () => {
  test("all new endpoints require authentication", async () => {
    const endpoints = ["/developers", "/webhooks/endpoints", "/webhooks/events", "/marketplace", "/billing", "/dev-sandbox", "/customers", "/availability"];
    for (const ep of endpoints) {
      const res = await fetch(`${BASE}${ep}`);
      expect(res.status).toBe(401);
    }
  });
});

describe("M9: Marketplace Stats", () => {
  test("stats include all fields", async () => {
    const res = await fetch(`${BASE}/marketplace?stats=true`, { headers });
    const body = await res.json();
    expect(body.data).toHaveProperty("totalApps");
    expect(body.data).toHaveProperty("totalInstalls");
    expect(body.data).toHaveProperty("totalReviews");
    expect(body.data).toHaveProperty("totalDevelopers");
  });
});

describe("M9: Webhook Stats", () => {
  test("stats include all fields", async () => {
    const res = await fetch(`${BASE}/webhooks/events?stats=true`, { headers });
    const body = await res.json();
    expect(body.data).toHaveProperty("totalEvents");
    expect(body.data).toHaveProperty("deliveredEvents");
    expect(body.data).toHaveProperty("failedEvents");
    expect(body.data).toHaveProperty("totalEndpoints");
    expect(body.data).toHaveProperty("deliveryRate");
  });
});

describe("M9: Billing Stats", () => {
  test("stats include all fields", async () => {
    const res = await fetch(`${BASE}/billing?stats=true`, { headers });
    const body = await res.json();
    expect(body.data).toHaveProperty("planCounts");
    expect(body.data).toHaveProperty("totalApiCalls");
    expect(body.data).toHaveProperty("totalInvoices");
    expect(body.data).toHaveProperty("paidInvoices");
  });
});
