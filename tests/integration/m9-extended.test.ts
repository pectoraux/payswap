import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M9: Developer Credential Types", () => {
  for (const type of ["pk_test", "pk_live", "sk_test", "sk_live"]) {
    test(`POST /developers/credentials creates ${type}`, async () => {
      const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `cred_${type}_${Date.now()}@payswap.io`, name: `${type} Dev` }) })).json();
      const res = await fetch(`${BASE}/developers/credentials`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, credentialType: type }) });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.data.key).toContain(`${type}_`);
    });
  }
});

describe("M9: Webhook Event Publishing", () => {
  for (const eventType of ["payment.created", "payment.completed", "payment.failed", "settlement.completed", "wallet.updated", "fraud.detected"]) {
    test(`publish ${eventType}`, async () => {
      const res = await fetch(`${BASE}/webhooks/events`, { method: "POST", headers, body: JSON.stringify({ eventType, payload: { test: true }, sourceType: "TEST" }) });
      expect(res.status).toBe(201);
    });
  }
});

describe("M9: Marketplace Categories", () => {
  for (const category of ["PAYMENTS", "REMITTANCE", "PAYROLL", "LENDING", "MERCHANT_TOOLS", "COMMUNITY_FINANCE", "AI_AGENTS"]) {
    test(`publish app in ${category}`, async () => {
      const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `cat_${category}_${Date.now()}@payswap.io`, name: `${category} Dev` }) })).json();
      const res = await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: `${category} App`, slug: `${category.toLowerCase()}-${Date.now()}`, category }) });
      expect(res.status).toBe(201);
    });
  }
});

describe("M9: Billing Plans", () => {
  for (const plan of ["FREE", "STARTER", "GROWTH", "ENTERPRISE"]) {
    test(`update to ${plan} plan`, async () => {
      const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `plan_${plan}_${Date.now()}@payswap.io`, name: `${plan} Dev` }) })).json();
      const res = await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "update_plan", developerId: dev.data.id, plan }) });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.plan).toBe(plan);
    });
  }
});

describe("M9: Fee Calculations", () => {
  test("payment fee for 100 = 2", async () => {
    const res = await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "calculate_fee", feeAmount: "100", feeType: "PAYMENT" }) });
    const body = await res.json();
    expect(Number(body.data.fee)).toBe(2);
  });

  test("payment fee for 100000 = 2000", async () => {
    const res = await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "calculate_fee", feeAmount: "100000", feeType: "PAYMENT" }) });
    const body = await res.json();
    expect(Number(body.data.fee)).toBe(2000);
  });

  test("payout fee for 10000 = 100", async () => {
    const res = await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "calculate_fee", feeAmount: "10000", feeType: "PAYOUT" }) });
    const body = await res.json();
    expect(Number(body.data.fee)).toBe(100);
  });

  test("FX fee for 1000 = 5", async () => {
    const res = await fetch(`${BASE}/billing`, { method: "POST", headers, body: JSON.stringify({ action: "calculate_fee", feeAmount: "1000", feeType: "FX" }) });
    const body = await res.json();
    expect(Number(body.data.fee)).toBe(5);
  });
});

describe("M9: Availability API", () => {
  for (const country of ["GH", "NG", "KE"]) {
    test(`GET /availability?country=${country} returns info`, async () => {
      const res = await fetch(`${BASE}/availability?country=${country}`, { headers });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.country).toBe(country);
      expect(body.data.paymentMethods.length).toBeGreaterThan(0);
    });
  }
});

describe("M9: Customers API", () => {
  test("create customer with email", async () => {
    const res = await fetch(`${BASE}/customers`, { method: "POST", headers, body: JSON.stringify({ email: `cust_${Date.now()}@test.com`, name: "Customer" }) });
    expect(res.status).toBe(201);
  });

  test("create customer with phone", async () => {
    const res = await fetch(`${BASE}/customers`, { method: "POST", headers, body: JSON.stringify({ phone: "+233241234567", name: "Phone Customer" }) });
    expect(res.status).toBe(201);
  });

  test("create customer with metadata", async () => {
    const res = await fetch(`${BASE}/customers`, { method: "POST", headers, body: JSON.stringify({ email: `meta_${Date.now()}@test.com`, metadata: { source: "api", campaign: "launch" } }) });
    expect(res.status).toBe(201);
  });
});

describe("M9: Webhook Delivery Flow", () => {
  test("publish event → process deliveries", async () => {
    // Create endpoint
    const ep = await (await fetch(`${BASE}/webhooks/endpoints`, { method: "POST", headers, body: JSON.stringify({ url: `https://example.com/delivery_${Date.now()}`, events: [] }) })).json();
    expect(ep.data.id).toBeTruthy();

    // Publish event
    const event = await (await fetch(`${BASE}/webhooks/events`, { method: "POST", headers, body: JSON.stringify({ eventType: "payment.created", payload: { test: "delivery" }, sourceType: "PAYMENT" }) })).json();
    expect(event.data.eventId).toBeTruthy();

    // Process deliveries
    const process = await (await fetch(`${BASE}/webhooks/events?action=process`, { method: "POST", headers, body: JSON.stringify({}) })).json();
    expect(process.data.processed).toBeGreaterThanOrEqual(0);
  });
});

describe("M9: Developer App Types", () => {
  for (const appType of ["WEB", "MOBILE", "SERVER", "PLUGIN", "AI_AGENT"]) {
    test(`create ${appType} application`, async () => {
      const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `apptype_${appType}_${Date.now()}@payswap.io`, name: `${appType} Dev` }) })).json();
      const res = await fetch(`${BASE}/developers/applications`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: `${appType} App`, appType }) });
      expect(res.status).toBe(201);
    });
  }
});

describe("M9: Sandbox Simulations", () => {
  test("simulate GHS payment", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "payment", merchantId: `sim_ghs_${Date.now()}`, amount: "1000", currency: "GHS", country: "GH" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("COMPLETED");
  });

  test("simulate NGN payment", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "payment", merchantId: `sim_ngn_${Date.now()}`, amount: "5000", currency: "NGN", country: "NG" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("COMPLETED");
  });

  test("simulate KES payment", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "payment", merchantId: `sim_kes_${Date.now()}`, amount: "2000", currency: "KES", country: "KE" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("COMPLETED");
  });

  test("simulate failure with custom reason", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { method: "POST", headers, body: JSON.stringify({ action: "failure", merchantId: `sim_fail_${Date.now()}`, amount: "500", currency: "GHS", failureReason: "Network timeout" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("FAILED");
  });

  test("get sandbox stats", async () => {
    const res = await fetch(`${BASE}/dev-sandbox`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("totalIntents");
  });
});

describe("M9: Marketplace Reviews", () => {
  test("review with 5 stars", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `rev5_${Date.now()}@payswap.io`, name: "Rev5" }) })).json();
    const app = await (await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "5 Star App", slug: `5star-${Date.now()}` }) })).json();
    const res = await fetch(`${BASE}/marketplace/${app.data.id}?action=review`, { method: "POST", headers, body: JSON.stringify({ reviewerId: "r1", reviewerName: "R1", rating: 5 }) });
    expect(res.status).toBe(201);
  });

  test("review with 1 star", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `rev1_${Date.now()}@payswap.io`, name: "Rev1" }) })).json();
    const app = await (await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "1 Star App", slug: `1star-${Date.now()}` }) })).json();
    const res = await fetch(`${BASE}/marketplace/${app.data.id}?action=review`, { method: "POST", headers, body: JSON.stringify({ reviewerId: "r1", reviewerName: "R1", rating: 1 }) });
    expect(res.status).toBe(201);
  });

  test("review with 3 stars", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `rev3_${Date.now()}@payswap.io`, name: "Rev3" }) })).json();
    const app = await (await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "3 Star App", slug: `3star-${Date.now()}` }) })).json();
    const res = await fetch(`${BASE}/marketplace/${app.data.id}?action=review`, { method: "POST", headers, body: JSON.stringify({ reviewerId: "r1", reviewerName: "R1", rating: 3 }) });
    expect(res.status).toBe(201);
  });
});

describe("M9: Marketplace Installs", () => {
  test("install as DEVELOPER", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `inst_d_${Date.now()}@payswap.io`, name: "InstD" }) })).json();
    const app = await (await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "Inst App", slug: `inst-d-${Date.now()}` }) })).json();
    const res = await fetch(`${BASE}/marketplace/${app.data.id}?action=install`, { method: "POST", headers, body: JSON.stringify({ installerId: dev.data.id, installerType: "DEVELOPER" }) });
    expect(res.status).toBe(201);
  });

  test("install as ORGANIZATION", async () => {
    const dev = await (await fetch(`${BASE}/developers`, { method: "POST", headers, body: JSON.stringify({ email: `inst_o_${Date.now()}@payswap.io`, name: "InstO" }) })).json();
    const app = await (await fetch(`${BASE}/marketplace`, { method: "POST", headers, body: JSON.stringify({ developerId: dev.data.id, name: "Inst Org App", slug: `inst-o-${Date.now()}` }) })).json();
    const res = await fetch(`${BASE}/marketplace/${app.data.id}?action=install`, { method: "POST", headers, body: JSON.stringify({ installerId: "org_123", installerType: "ORGANIZATION" }) });
    expect(res.status).toBe(201);
  });
});
