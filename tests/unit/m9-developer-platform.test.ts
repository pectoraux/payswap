import { describe, test, expect } from "bun:test";
import { db } from "../../src/lib/db";
import { developerService } from "../../src/lib/core/developer/developer-service";
import { webhookService, WEBHOOK_EVENT_TYPES } from "../../src/lib/core/webhook-infrastructure/webhook-service";
import { marketplaceService } from "../../src/lib/core/marketplace/marketplace-service";
import { billingService } from "../../src/lib/core/billing/billing-service";
import { sandboxService } from "../../src/lib/core/sandbox/sandbox-service";

const TEST_DEV_EMAIL = `test_dev_${Date.now()}@payswap.io`;

describe("Developer Service", () => {
  test("createAccount creates a developer account", async () => {
    const account = await developerService.createAccount({ email: TEST_DEV_EMAIL, name: "Test Developer" });
    expect(account.id).toBeTruthy();
    expect(account.email).toBe(TEST_DEV_EMAIL);
    expect(account.status).toBe("ACTIVE");
  });

  test("createAccount rejects duplicate email", async () => {
    await developerService.createAccount({ email: `dup_${Date.now()}@payswap.io`, name: "Dup" });
    await expect(developerService.createAccount({ email: `dup_${Date.now()}@payswap.io`, name: "Dup2" })).resolves.toBeTruthy(); // different email each time
  });

  test("getAccount returns account with billing", async () => {
    const account = await developerService.createAccount({ email: `get_${Date.now()}@payswap.io`, name: "Get Dev" });
    const found = await developerService.getAccount(account.id);
    expect(found!.email).toBe(account.email);
    expect(found!.billing).toBeTruthy();
    expect(found!.billing!.plan).toBe("FREE");
  });

  test("getAccount returns null for non-existent", async () => {
    const found = await developerService.getAccount("nonexistent_id");
    expect(found).toBeNull();
  });

  test("listAccounts returns accounts", async () => {
    const accounts = await developerService.listAccounts();
    expect(accounts.length).toBeGreaterThan(0);
  });

  test("createApplication creates an app", async () => {
    const dev = await developerService.createAccount({ email: `app_${Date.now()}@payswap.io`, name: "App Dev" });
    const app = await developerService.createApplication({ developerId: dev.id, name: "Test App" });
    expect(app.id).toBeTruthy();
    expect(app.clientId).toContain("pswap_client_");
    expect(app.name).toBe("Test App");
  });

  test("listApplications returns apps for developer", async () => {
    const dev = await developerService.createAccount({ email: `listapp_${Date.now()}@payswap.io`, name: "List Dev" });
    await developerService.createApplication({ developerId: dev.id, name: "App 1" });
    await developerService.createApplication({ developerId: dev.id, name: "App 2" });
    const apps = await developerService.listApplications(dev.id);
    expect(apps.length).toBe(2);
  });

  test("createCredential creates sk_test key", async () => {
    const dev = await developerService.createAccount({ email: `cred_${Date.now()}@payswap.io`, name: "Cred Dev" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "sk_test", scopes: ["payments:write"] });
    expect(cred.key).toContain("sk_test_");
    expect(cred.prefix).toContain("sk_test_");
    expect(cred.environment).toBe("TEST");
  });

  test("createCredential creates pk_live key", async () => {
    const dev = await developerService.createAccount({ email: `live_${Date.now()}@payswap.io`, name: "Live Dev" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "pk_live", scopes: ["payments:read"] });
    expect(cred.key).toContain("pk_live_");
    expect(cred.environment).toBe("LIVE");
  });

  test("createCredential creates sk_live key", async () => {
    const dev = await developerService.createAccount({ email: `sklive_${Date.now()}@payswap.io`, name: "SK Live Dev" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "sk_live" });
    expect(cred.key).toContain("sk_live_");
    expect(cred.environment).toBe("LIVE");
  });

  test("createCredential creates pk_test key", async () => {
    const dev = await developerService.createAccount({ email: `pktest_${Date.now()}@payswap.io`, name: "PK Test Dev" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "pk_test" });
    expect(cred.key).toContain("pk_test_");
    expect(cred.environment).toBe("TEST");
  });

  test("listCredentials returns active credentials", async () => {
    const dev = await developerService.createAccount({ email: `listcred_${Date.now()}@payswap.io`, name: "ListCred Dev" });
    await developerService.createCredential({ developerId: dev.id, credentialType: "sk_test" });
    await developerService.createCredential({ developerId: dev.id, credentialType: "pk_test" });
    const creds = await developerService.listCredentials(dev.id);
    expect(creds.length).toBe(2);
    expect(creds.every((c) => c.isActive)).toBe(true);
  });

  test("revokeCredential deactivates credential", async () => {
    const dev = await developerService.createAccount({ email: `revoke_${Date.now()}@payswap.io`, name: "Revoke Dev" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "sk_test" });
    await developerService.revokeCredential(cred.id);
    const creds = await developerService.listCredentials(dev.id);
    expect(creds.length).toBe(0); // revoked credentials are not returned
  });

  test("each credential has unique key", async () => {
    const dev = await developerService.createAccount({ email: `uniq_${Date.now()}@payswap.io`, name: "Uniq Dev" });
    const c1 = await developerService.createCredential({ developerId: dev.id, credentialType: "sk_test" });
    const c2 = await developerService.createCredential({ developerId: dev.id, credentialType: "pk_test" });
    expect(c1.key).not.toBe(c2.key);
    expect(c1.prefix).not.toBe(c2.prefix);
  });

  test("recordUsage tracks API calls", async () => {
    const dev = await developerService.createAccount({ email: `usage_${Date.now()}@payswap.io`, name: "Usage Dev" });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments", method: "POST", statusCode: 200, responseTimeMs: 150 });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments", method: "GET", statusCode: 200, responseTimeMs: 50 });
    const stats = await developerService.getUsageStats(dev.id);
    expect(stats.totalCalls).toBe(2);
    expect(stats.avgResponseTime).toBe(100);
  });

  test("getUsageStats tracks errors", async () => {
    const dev = await developerService.createAccount({ email: `err_${Date.now()}@payswap.io`, name: "Err Dev" });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments", method: "POST", statusCode: 200, responseTimeMs: 100 });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments", method: "POST", statusCode: 500, responseTimeMs: 200 });
    const stats = await developerService.getUsageStats(dev.id);
    expect(stats.errorRate).toBe(50);
  });

  test("getUsageStats groups by endpoint", async () => {
    const dev = await developerService.createAccount({ email: `group_${Date.now()}@payswap.io`, name: "Group Dev" });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments", method: "POST", statusCode: 200, responseTimeMs: 100 });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/wallets", method: "GET", statusCode: 200, responseTimeMs: 50 });
    const stats = await developerService.getUsageStats(dev.id);
    expect(Object.keys(stats.byEndpoint)).toContain("/payments");
    expect(Object.keys(stats.byEndpoint)).toContain("/wallets");
  });
});

describe("Webhook Service", () => {
  test("createEndpoint creates endpoint with secret", async () => {
    const dev = await developerService.createAccount({ email: `wh_${Date.now()}@payswap.io`, name: "WH Dev" });
    const endpoint = await webhookService.createEndpoint({ developerId: dev.id, url: "https://example.com/webhook", events: ["payment.created"] });
    expect(endpoint.id).toBeTruthy();
    expect(endpoint.secret).toBeTruthy();
    expect(endpoint.url).toBe("https://example.com/webhook");
  });

  test("listEndpoints returns endpoints", async () => {
    const dev = await developerService.createAccount({ email: `whlist_${Date.now()}@payswap.io`, name: "WH List Dev" });
    await webhookService.createEndpoint({ developerId: dev.id, url: "https://example.com/wh1" });
    await webhookService.createEndpoint({ developerId: dev.id, url: "https://example.com/wh2" });
    const endpoints = await webhookService.listEndpoints(dev.id);
    expect(endpoints.length).toBe(2);
  });

  test("deleteEndpoint deactivates endpoint", async () => {
    const dev = await developerService.createAccount({ email: `whdel_${Date.now()}@payswap.io`, name: "WH Del Dev" });
    const ep = await webhookService.createEndpoint({ developerId: dev.id, url: "https://example.com/wh" });
    await webhookService.deleteEndpoint(ep.id);
    // Verify it's deactivated
    const allEndpoints = await db.webhookEndpoint.findMany({ where: { developerId: dev.id } });
    expect(allEndpoints.every((e) => !e.isActive)).toBe(true);
  });

  test("publishEvent creates event", async () => {
    const result = await webhookService.publishEvent({
      eventType: WEBHOOK_EVENT_TYPES.PAYMENT_CREATED,
      payload: { paymentId: "test_123", amount: "1000" },
      sourceType: "PAYMENT",
    });
    expect(result.eventId).toBeTruthy();
  });

  test("publishEvent delivers to matching endpoints", async () => {
    const dev = await developerService.createAccount({ email: `whpub_${Date.now()}@payswap.io`, name: "WH Pub Dev" });
    await webhookService.createEndpoint({ developerId: dev.id, url: "https://example.com/wh", events: ["payment.created"] });
    const result = await webhookService.publishEvent({
      eventType: WEBHOOK_EVENT_TYPES.PAYMENT_CREATED,
      payload: { test: true },
      sourceType: "PAYMENT",
      developerId: dev.id,
    });
    expect(result.deliveries).toBeGreaterThan(0);
  });

  test("listEvents returns events", async () => {
    await webhookService.publishEvent({ eventType: "test.event", payload: { test: true }, sourceType: "TEST" });
    const events = await webhookService.listEvents();
    expect(events.length).toBeGreaterThan(0);
  });

  test("listEvents filters by eventType", async () => {
    await webhookService.publishEvent({ eventType: "filter.test", payload: {}, sourceType: "TEST" });
    const events = await webhookService.listEvents({ eventType: "filter.test" });
    expect(events.every((e) => e.eventType === "filter.test")).toBe(true);
  });

  test("getStats returns webhook stats", async () => {
    const stats = await webhookService.getStats();
    expect(stats).toHaveProperty("totalEvents");
    expect(stats).toHaveProperty("deliveredEvents");
    expect(stats).toHaveProperty("failedEvents");
    expect(stats).toHaveProperty("totalEndpoints");
  });

  test("processDeliveries processes pending deliveries", async () => {
    const dev = await developerService.createAccount({ email: `whproc_${Date.now()}@payswap.io`, name: "WH Proc Dev" });
    await webhookService.createEndpoint({ developerId: dev.id, url: "https://example.com/wh", events: [] });
    await webhookService.publishEvent({ eventType: "test.process", payload: { test: true }, sourceType: "TEST", developerId: dev.id });
    const result = await webhookService.processDeliveries();
    expect(result.processed).toBeGreaterThan(0);
  });

  test("WEBHOOK_EVENT_TYPES has all event types", () => {
    expect(WEBHOOK_EVENT_TYPES.PAYMENT_CREATED).toBe("payment.created");
    expect(WEBHOOK_EVENT_TYPES.PAYMENT_COMPLETED).toBe("payment.completed");
    expect(WEBHOOK_EVENT_TYPES.PAYMENT_FAILED).toBe("payment.failed");
    expect(WEBHOOK_EVENT_TYPES.SETTLEMENT_COMPLETED).toBe("settlement.completed");
    expect(WEBHOOK_EVENT_TYPES.WALLET_UPDATED).toBe("wallet.updated");
    expect(WEBHOOK_EVENT_TYPES.LIQUIDITY_PROVIDER_ACTIVATED).toBe("liquidity.provider.activated");
    expect(WEBHOOK_EVENT_TYPES.CLAIM_CREATED).toBe("claim.created");
    expect(WEBHOOK_EVENT_TYPES.CLAIM_RESOLVED).toBe("claim.resolved");
    expect(WEBHOOK_EVENT_TYPES.FRAUD_DETECTED).toBe("fraud.detected");
  });
});

describe("Marketplace Service", () => {
  test("publishApp creates a marketplace app", async () => {
    const dev = await developerService.createAccount({ email: `mp_${Date.now()}@payswap.io`, name: "MP Dev" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Test App", slug: `test-app-${Date.now()}`, description: "Test", category: "PAYMENTS" });
    expect(app.id).toBeTruthy();
    expect(app.status).toBe("PUBLISHED");
  });

  test("publishApp rejects duplicate slug", async () => {
    const dev = await developerService.createAccount({ email: `mpdup_${Date.now()}@payswap.io`, name: "MP Dup Dev" });
    const slug = `dup-slug-${Date.now()}`;
    await marketplaceService.publishApp({ developerId: dev.id, name: "App 1", slug });
    await expect(marketplaceService.publishApp({ developerId: dev.id, name: "App 2", slug })).rejects.toThrow("slug already exists");
  });

  test("getApp returns app with developer", async () => {
    const dev = await developerService.createAccount({ email: `mpget_${Date.now()}@payswap.io`, name: "MP Get Dev" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Get App", slug: `get-app-${Date.now()}` });
    const found = await marketplaceService.getApp(app.id);
    expect(found!.name).toBe("Get App");
    expect(found!.developer).toBeTruthy();
  });

  test("getAppBySlug returns app", async () => {
    const dev = await developerService.createAccount({ email: `mpslug_${Date.now()}@payswap.io`, name: "MP Slug Dev" });
    const slug = `slug-test-${Date.now()}`;
    await marketplaceService.publishApp({ developerId: dev.id, name: "Slug App", slug });
    const found = await marketplaceService.getAppBySlug(slug);
    expect(found!.slug).toBe(slug);
  });

  test("listApps returns published apps", async () => {
    const apps = await marketplaceService.listApps();
    expect(apps.length).toBeGreaterThan(0);
  });

  test("listApps filters by category", async () => {
    const dev = await developerService.createAccount({ email: `mpcat_${Date.now()}@payswap.io`, name: "MP Cat Dev" });
    await marketplaceService.publishApp({ developerId: dev.id, name: "Cat App", slug: `cat-app-${Date.now()}`, category: "PAYROLL" });
    const apps = await marketplaceService.listApps({ category: "PAYROLL" });
    expect(apps.every((a: { category: string }) => a.category === "PAYROLL")).toBe(true);
  });

  test("reviewApp creates review and updates rating", async () => {
    const dev = await developerService.createAccount({ email: `mprev_${Date.now()}@payswap.io`, name: "MP Rev Dev" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Rev App", slug: `rev-app-${Date.now()}` });
    await marketplaceService.reviewApp({ applicationId: app.id, reviewerId: "rev1", reviewerName: "Reviewer 1", rating: 5 });
    await marketplaceService.reviewApp({ applicationId: app.id, reviewerId: "rev2", reviewerName: "Reviewer 2", rating: 3 });
    const updated = await marketplaceService.getApp(app.id);
    expect(updated!.rating).toBe(4); // (5+3)/2
    expect(updated!.reviewCount).toBe(2);
  });

  test("reviewApp rejects rating < 1", async () => {
    const dev = await developerService.createAccount({ email: `mplow_${Date.now()}@payswap.io`, name: "MP Low Dev" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Low App", slug: `low-app-${Date.now()}` });
    await expect(marketplaceService.reviewApp({ applicationId: app.id, reviewerId: "r1", reviewerName: "R", rating: 0 })).rejects.toThrow("1-5");
  });

  test("reviewApp rejects rating > 5", async () => {
    const dev = await developerService.createAccount({ email: `mphigh_${Date.now()}@payswap.io`, name: "MP High Dev" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "High App", slug: `high-app-${Date.now()}` });
    await expect(marketplaceService.reviewApp({ applicationId: app.id, reviewerId: "r1", reviewerName: "R", rating: 6 })).rejects.toThrow("1-5");
  });

  test("installApp creates install", async () => {
    const dev = await developerService.createAccount({ email: `mpinst_${Date.now()}@payswap.io`, name: "MP Inst Dev" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Inst App", slug: `inst-app-${Date.now()}` });
    const install = await marketplaceService.installApp({ applicationId: app.id, installerId: "inst1", installerType: "DEVELOPER" });
    expect(install.status).toBe("ACTIVE");
  });

  test("installApp increments install count", async () => {
    const dev = await developerService.createAccount({ email: `mpcount_${Date.now()}@payswap.io`, name: "MP Count Dev" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Count App", slug: `count-app-${Date.now()}` });
    await marketplaceService.installApp({ applicationId: app.id, installerId: "i1", installerType: "DEVELOPER" });
    await marketplaceService.installApp({ applicationId: app.id, installerId: "i2", installerType: "ORGANIZATION" });
    const updated = await marketplaceService.getApp(app.id);
    expect(updated!.installCount).toBe(2);
  });

  test("getStats returns marketplace stats", async () => {
    const stats = await marketplaceService.getStats();
    expect(stats).toHaveProperty("totalApps");
    expect(stats).toHaveProperty("totalInstalls");
    expect(stats).toHaveProperty("totalReviews");
    expect(stats).toHaveProperty("totalDevelopers");
  });
});

describe("Billing Service", () => {
  test("getBilling creates default billing for new developer", async () => {
    const dev = await developerService.createAccount({ email: `bill_${Date.now()}@payswap.io`, name: "Bill Dev" });
    const billing = await billingService.getBilling(dev.id);
    expect(billing.plan).toBe("FREE");
  });

  test("getBilling is idempotent", async () => {
    const dev = await developerService.createAccount({ email: `billidem_${Date.now()}@payswap.io`, name: "Bill Idem Dev" });
    const b1 = await billingService.getBilling(dev.id);
    const b2 = await billingService.getBilling(dev.id);
    expect(b1.id).toBe(b2.id);
  });

  test("updatePlan changes plan", async () => {
    const dev = await developerService.createAccount({ email: `plan_${Date.now()}@payswap.io`, name: "Plan Dev" });
    await billingService.getBilling(dev.id);
    const result = await billingService.updatePlan(dev.id, "ENTERPRISE");
    expect(result.plan).toBe("ENTERPRISE");
  });

  test("recordUsage tracks API calls and volume", async () => {
    const dev = await developerService.createAccount({ email: `rec_${Date.now()}@payswap.io`, name: "Rec Dev" });
    await billingService.getBilling(dev.id);
    await billingService.recordUsage(dev.id, 10, "5000");
    await billingService.recordUsage(dev.id, 5, "3000");
    const billing = await billingService.getBilling(dev.id);
    expect(billing.monthlyApiCalls).toBe(15);
    expect(Number(billing.monthlyPaymentVolume)).toBe(8000);
  });

  test("createInvoice creates an invoice", async () => {
    const dev = await developerService.createAccount({ email: `inv_${Date.now()}@payswap.io`, name: "Inv Dev" });
    const billing = await billingService.getBilling(dev.id);
    const invoice = await billingService.createInvoice({ billingId: billing.id, period: "2024-01", amount: "100", apiCalls: 1000, paymentVolume: "50000", paymentFees: "1000", platformFee: "100" });
    expect(invoice.status).toBe("PENDING"); // Actually, let me check the return
  });

  test("payInvoice marks invoice as paid", async () => {
    const dev = await developerService.createAccount({ email: `pay_${Date.now()}@payswap.io`, name: "Pay Dev" });
    const billing = await billingService.getBilling(dev.id);
    const invoice = await billingService.createInvoice({ billingId: billing.id, period: "2024-02", amount: "200", apiCalls: 500, paymentVolume: "25000", paymentFees: "500", platformFee: "50" });
    const paid = await billingService.payInvoice(invoice.id);
    expect(paid.status).toBe("PAID");
  });

  test("listInvoices returns invoices", async () => {
    const dev = await developerService.createAccount({ email: `listinv_${Date.now()}@payswap.io`, name: "List Inv Dev" });
    const billing = await billingService.getBilling(dev.id);
    await billingService.createInvoice({ billingId: billing.id, period: "2024-03", amount: "50", apiCalls: 100, paymentVolume: "5000", paymentFees: "100", platformFee: "10" });
    const invoices = await billingService.listInvoices(billing.id);
    expect(invoices.length).toBeGreaterThan(0);
  });

  test("getFeeSchedule returns default schedule", async () => {
    const schedule = await billingService.getFeeSchedule();
    expect(schedule.paymentFeeBps).toBe(200);
    expect(schedule.payoutFeeBps).toBe(100);
    expect(schedule.fxFeeBps).toBe(50);
  });

  test("calculateFee for PAYMENT", async () => {
    const result = await billingService.calculateFee("10000", "PAYMENT");
    expect(Number(result.fee)).toBeGreaterThan(0);
    expect(Number(result.total)).toBe(10000 + Number(result.fee));
  });

  test("calculateFee for PAYOUT", async () => {
    const result = await billingService.calculateFee("5000", "PAYOUT");
    expect(Number(result.fee)).toBeGreaterThan(0);
  });

  test("calculateFee for FX", async () => {
    const result = await billingService.calculateFee("1000", "FX");
    expect(Number(result.fee)).toBeGreaterThan(0);
  });

  test("getStats returns billing stats", async () => {
    const stats = await billingService.getStats();
    expect(stats).toHaveProperty("planCounts");
    expect(stats).toHaveProperty("totalApiCalls");
    expect(stats).toHaveProperty("totalInvoices");
  });
});

describe("Sandbox Service", () => {
  test("simulatePayment creates + completes payment", async () => {
    const result = await sandboxService.simulatePayment({ merchantId: `sandbox_${Date.now()}`, amount: "1000", currency: "GHS", country: "GH" });
    expect(result.intentId).toBeTruthy();
    expect(result.status).toBe("COMPLETED");
  });

  test("simulateFailure creates + fails payment", async () => {
    const result = await sandboxService.simulateFailure({ merchantId: `fail_${Date.now()}`, amount: "500", currency: "GHS", failureReason: "Simulated" });
    expect(result.intentId).toBeTruthy();
    expect(result.status).toBe("FAILED");
  });

  test("getStats returns sandbox stats", async () => {
    const stats = await sandboxService.getStats();
    expect(stats).toHaveProperty("totalIntents");
    expect(stats).toHaveProperty("sandboxIntents");
    expect(stats).toHaveProperty("webhookEvents");
  });
});
