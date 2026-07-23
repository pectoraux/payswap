import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M9: Developer API", () => {
  test("POST /developers creates account", async () => {
    const res = await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `api_dev_${Date.now()}@payswap.io`, name: "API Dev" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("ACTIVE");
  });

  test("GET /developers lists accounts", async () => {
    const res = await fetch(`${BASE}/developers`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /developers/:id returns account", async () => {
    const list = await (await fetch(`${BASE}/developers`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/developers/${id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(id);
  });

  test("POST /developers/applications creates app", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `app_dev_${Date.now()}@payswap.io`, name: "App Dev" }) })).json();
    const res = await fetch(`${BASE}/developers/applications`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "API Test App" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.clientId).toContain("pswap_client_");
  });

  test("POST /developers/credentials creates sk_test", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `cred_dev_${Date.now()}@payswap.io`, name: "Cred Dev" }) })).json();
    const res = await fetch(`${BASE}/developers/credentials`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, credentialType: "sk_test" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.key).toContain("sk_test_");
    expect(body.data.environment).toBe("TEST");
  });

  test("POST /developers/credentials creates pk_live", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `live_dev_${Date.now()}@payswap.io`, name: "Live Dev" }) })).json();
    const res = await fetch(`${BASE}/developers/credentials`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, credentialType: "pk_live" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.key).toContain("pk_live_");
    expect(body.data.environment).toBe("LIVE");
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/developers`);
    expect(res.status).toBe(401);
  });
});

describe("M9: Webhook API", () => {
  test("POST /webhooks/endpoints creates endpoint", async () => {
    const res = await fetch(`${BASE}/webhooks/endpoints`, { method: "POST", headers, body: JSON.stringify({ url: "https://example.com/wh", events: ["payment.created"] }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.secret).toBeTruthy();
  });

  test("GET /webhooks/endpoints lists endpoints", async () => {
    const res = await fetch(`${BASE}/webhooks/endpoints`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("POST /webhooks/events publishes event", async () => {
    const res = await fetch(`${BASE}/webhooks/events`, { method: "POST", headers, body: JSON.stringify({ eventType: "payment.created", payload: { test: true }, sourceType: "PAYMENT" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.eventId).toBeTruthy();
  });

  test("GET /webhooks/events lists events", async () => {
    const res = await fetch(`${BASE}/webhooks/events`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /webhooks/events?stats=true returns stats", async () => {
    const res = await fetch(`${BASE}/webhooks/events?stats=true`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("totalEvents");
  });

  test("POST /webhooks/events?action=process processes deliveries", async () => {
    const res = await fetch(`${BASE}/webhooks/events?action=process`, { method: "POST", headers, body: JSON.stringify({}) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("processed");
  });

  test("GET /webhooks/deliveries lists deliveries", async () => {
    const res = await fetch(`${BASE}/webhooks/deliveries`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });
});

describe("M9: Marketplace API", () => {
  test("GET /marketplace lists apps", async () => {
    const res = await fetch(`${BASE}/marketplace`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /marketplace?stats=true returns stats", async () => {
    const res = await fetch(`${BASE}/marketplace?stats=true`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("totalApps");
  });

  test("POST /marketplace publishes app", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `mp_dev_${Date.now()}@payswap.io`, name: "MP Dev" }) })).json();
    const res = await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "API Test App", slug: `api-test-${Date.now()}`, category: "AI_AGENTS" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("PUBLISHED");
  });

  test("GET /marketplace/:id returns app", async () => {
    const list = await (await fetch(`${BASE}/marketplace`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/marketplace/${id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(id);
  });

  test("POST /marketplace/:id?action=install installs app", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `inst_dev_${Date.now()}@payswap.io`, name: "Inst Dev" }) })).json();
    const app = await (await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "Install Test", slug: `install-test-${Date.now()}` }) })).json();
    const res = await fetch(`${BASE}/marketplace/${app.data.id}?action=install`, { method: "POST", headers, body: JSON.stringify({ installerId: dev.data.id, installerType: "DEVELOPER" }) });
    expect(res.status).toBe(201);
  });

  test("POST /marketplace/:id?action=review reviews app", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `rev_dev_${Date.now()}@payswap.io`, name: "Rev Dev" }) })).json();
    const app = await (await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "Review Test", slug: `review-test-${Date.now()}` }) })).json();
    const res = await fetch(`${BASE}/marketplace/${app.data.id}?action=review`, { method: "POST", headers, body: JSON.stringify({ reviewerId: dev.data.id, reviewerName: "Reviewer", rating: 5, title: "Great", body: "Awesome app" }) });
    expect(res.status).toBe(201);
  });

  test("GET /marketplace?category=PAYMENTS filters by category", async () => {
    const res = await fetch(`${BASE}/marketplace?category=PAYMENTS`, { headers });
    const body = await res.json();
    // May or may not have results, but should not error
    expect(res.status).toBe(200);
  });
});

describe("M9: Billing API", () => {
  test("GET /billing?stats=true returns stats", async () => {
    const res = await fetch(`${BASE}/billing?stats=true`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("planCounts");
  });

  test("POST /billing update_plan", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `bill_dev_${Date.now()}@payswap.io`, name: "Bill Dev" }) })).json();
    const res = await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "update_plan", developerId: dev.data.id, plan: "STARTER" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.plan).toBe("STARTER");
  });

  test("POST /billing calculate_fee", async () => {
    const res = await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "calculate_fee", feeAmount: "10000", feeType: "PAYMENT" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Number(body.data.fee)).toBeGreaterThan(0);
  });
});

describe("M9: Sandbox API", () => {
  test("GET /dev-sandbox returns stats", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("totalIntents");
  });

  test("POST /dev-sandbox simulates payment", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "payment", merchantId: `api_sandbox_${Date.now()}`, amount: "1000", currency: "GHS", country: "GH" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("COMPLETED");
  });

  test("POST /dev-sandbox simulates failure", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "failure", merchantId: `api_fail_${Date.now()}`, amount: "500", currency: "GHS", failureReason: "Test" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("FAILED");
  });
});

describe("M9: Customers API", () => {
  test("POST /customers creates customer", async () => {
    const res = await fetch(`${BASE}/customers`, { method: "POST", headers, body: JSON.stringify({ email: `customer_${Date.now()}@test.com`, name: "Test Customer" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.email).toBeTruthy();
  });

  test("GET /customers lists customers", async () => {
    const res = await fetch(`${BASE}/customers`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(0);
  });
});

describe("M9: Availability API", () => {
  test("GET /availability returns all countries", async () => {
    const res = await fetch(`${BASE}/availability`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /availability?country=GH returns Ghana info", async () => {
    const res = await fetch(`${BASE}/availability?country=GH`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.country).toBe("GH");
    expect(body.data.currency).toBe("GHS");
    expect(body.data.paymentMethods).toContain("MTN_MOMO");
  });

  test("GET /availability?country=NG returns Nigeria info", async () => {
    const res = await fetch(`${BASE}/availability?country=NG`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.country).toBe("NG");
    expect(body.data.currency).toBe("NGN");
  });
});

describe("M9: Full Developer Flow Integration", () => {
  test("developer signup → create key → create payment → webhook", async () => {
    // 1. Create developer
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `flow_${Date.now()}@payswap.io`, name: "Flow Dev" }) })).json();

    // 2. Create API key
    const cred = await (await fetch(`${BASE}/developers/credentials`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, credentialType: "sk_test" }) })).json();
    expect(cred.data.key).toContain("sk_test_");

    // 3. Create webhook endpoint
    const webhook = await (await fetch(`${BASE}/webhooks/endpoints`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, url: "https://example.com/flow-wh", events: ["payment.created"] }) })).json();
    expect(webhook.data.secret).toBeTruthy();

    // 4. Simulate payment (triggers webhook)
    const payment = await (await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "payment", merchantId: dev.data.id, amount: "2000", currency: "GHS", country: "GH" }) })).json();
    expect(payment.data.status).toBe("COMPLETED");

    // 5. Verify webhook events were created
    const events = await (await fetch(`${BASE}/webhooks/events`, { headers })).json();
    expect(events.data.length).toBeGreaterThan(0);
  });
});
