import { describe, test, expect } from "bun:test";
import { developerService } from "../../src/lib/core/developer/developer-service";
import { webhookService, WEBHOOK_EVENT_TYPES } from "../../src/lib/core/webhook-infrastructure/webhook-service";
import { marketplaceService } from "../../src/lib/core/marketplace/marketplace-service";
import { billingService } from "../../src/lib/core/billing/billing-service";
import { sandboxService } from "../../src/lib/core/sandbox/sandbox-service";

describe("Developer Credential Types", () => {
  test("sk_test has TEST environment", async () => {
    const dev = await developerService.createAccount({ email: `skt_${Date.now()}@payswap.io`, name: "SKT" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "sk_test" });
    expect(cred.environment).toBe("TEST");
  });

  test("sk_live has LIVE environment", async () => {
    const dev = await developerService.createAccount({ email: `skl_${Date.now()}@payswap.io`, name: "SKL" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "sk_live" });
    expect(cred.environment).toBe("LIVE");
  });

  test("pk_test has TEST environment", async () => {
    const dev = await developerService.createAccount({ email: `pkt_${Date.now()}@payswap.io`, name: "PKT" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "pk_test" });
    expect(cred.environment).toBe("TEST");
  });

  test("pk_live has LIVE environment", async () => {
    const dev = await developerService.createAccount({ email: `pkl_${Date.now()}@payswap.io`, name: "PKL" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "pk_live" });
    expect(cred.environment).toBe("LIVE");
  });

  test("credential prefix matches type", async () => {
    const dev = await developerService.createAccount({ email: `prefix_${Date.now()}@payswap.io`, name: "Prefix" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "sk_test" });
    expect(cred.prefix.startsWith("sk_test_")).toBe(true);
  });

  test("credential with scopes", async () => {
    const dev = await developerService.createAccount({ email: `scopes_${Date.now()}@payswap.io`, name: "Scopes" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "sk_test", scopes: ["payments:write", "wallets:read", "refunds:write"] });
    expect(cred.id).toBeTruthy();
  });

  test("credential with expiration", async () => {
    const dev = await developerService.createAccount({ email: `exp_${Date.now()}@payswap.io`, name: "Exp" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "sk_test", expiresAt: new Date(Date.now() + 86400000) });
    expect(cred.id).toBeTruthy();
  });

  test("revoke makes credential inactive", async () => {
    const dev = await developerService.createAccount({ email: `revoketest_${Date.now()}@payswap.io`, name: "Revoke" });
    const cred = await developerService.createCredential({ developerId: dev.id, credentialType: "sk_test" });
    await developerService.revokeCredential(cred.id);
    const creds = await developerService.listCredentials(dev.id);
    expect(creds.find((c) => c.id === cred.id)).toBeUndefined();
  });
});

describe("Developer Application Lifecycle", () => {
  test("createApplication with WEB type", async () => {
    const dev = await developerService.createAccount({ email: `web_${Date.now()}@payswap.io`, name: "Web" });
    const app = await developerService.createApplication({ developerId: dev.id, name: "Web App", appType: "WEB" });
    expect(app.name).toBe("Web App");
  });

  test("createApplication with MOBILE type", async () => {
    const dev = await developerService.createAccount({ email: `mobile_${Date.now()}@payswap.io`, name: "Mobile" });
    const app = await developerService.createApplication({ developerId: dev.id, name: "Mobile App", appType: "MOBILE" });
    expect(app.name).toBe("Mobile App");
  });

  test("createApplication with SERVER type", async () => {
    const dev = await developerService.createAccount({ email: `server_${Date.now()}@payswap.io`, name: "Server" });
    const app = await developerService.createApplication({ developerId: dev.id, name: "Server App", appType: "SERVER" });
    expect(app.name).toBe("Server App");
  });

  test("createApplication with AI_AGENT type", async () => {
    const dev = await developerService.createAccount({ email: `ai_${Date.now()}@payswap.io`, name: "AI" });
    const app = await developerService.createApplication({ developerId: dev.id, name: "AI Agent", appType: "AI_AGENT" });
    expect(app.name).toBe("AI Agent");
  });

  test("createApplication with webhook URL", async () => {
    const dev = await developerService.createAccount({ email: `appwh_${Date.now()}@payswap.io`, name: "AppWH" });
    const app = await developerService.createApplication({ developerId: dev.id, name: "App WH", webhookUrl: "https://example.com/wh" });
    expect(app.clientId).toBeTruthy();
  });

  test("getApplication returns null for non-existent", async () => {
    const app = await developerService.getApplication("nonexistent");
    expect(app).toBeNull();
  });

  test("clientId is unique", async () => {
    const dev = await developerService.createAccount({ email: `uniqid_${Date.now()}@payswap.io`, name: "UniqID" });
    const app1 = await developerService.createApplication({ developerId: dev.id, name: "App 1" });
    const app2 = await developerService.createApplication({ developerId: dev.id, name: "App 2" });
    expect(app1.clientId).not.toBe(app2.clientId);
  });
});

describe("Webhook Event Types", () => {
  test("payment.created event", async () => {
    const result = await webhookService.publishEvent({ eventType: "payment.created", payload: { id: "test" }, sourceType: "PAYMENT" });
    expect(result.eventId).toBeTruthy();
  });

  test("payment.completed event", async () => {
    const result = await webhookService.publishEvent({ eventType: "payment.completed", payload: { id: "test" }, sourceType: "PAYMENT" });
    expect(result.eventId).toBeTruthy();
  });

  test("payment.failed event", async () => {
    const result = await webhookService.publishEvent({ eventType: "payment.failed", payload: { id: "test" }, sourceType: "PAYMENT" });
    expect(result.eventId).toBeTruthy();
  });

  test("settlement.completed event", async () => {
    const result = await webhookService.publishEvent({ eventType: "settlement.completed", payload: { id: "test" }, sourceType: "SETTLEMENT" });
    expect(result.eventId).toBeTruthy();
  });

  test("wallet.updated event", async () => {
    const result = await webhookService.publishEvent({ eventType: "wallet.updated", payload: { id: "test" }, sourceType: "WALLET" });
    expect(result.eventId).toBeTruthy();
  });

  test("liquidity.provider.activated event", async () => {
    const result = await webhookService.publishEvent({ eventType: "liquidity.provider.activated", payload: { id: "test" }, sourceType: "LIQUIDITY" });
    expect(result.eventId).toBeTruthy();
  });

  test("claim.created event", async () => {
    const result = await webhookService.publishEvent({ eventType: "claim.created", payload: { id: "test" }, sourceType: "CLAIM" });
    expect(result.eventId).toBeTruthy();
  });

  test("claim.resolved event", async () => {
    const result = await webhookService.publishEvent({ eventType: "claim.resolved", payload: { id: "test" }, sourceType: "CLAIM" });
    expect(result.eventId).toBeTruthy();
  });

  test("fraud.detected event", async () => {
    const result = await webhookService.publishEvent({ eventType: "fraud.detected", payload: { id: "test" }, sourceType: "FRAUD" });
    expect(result.eventId).toBeTruthy();
  });
});

describe("Marketplace Categories", () => {
  test("PAYMENTS category", async () => {
    const dev = await developerService.createAccount({ email: `catpay_${Date.now()}@payswap.io`, name: "CatPay" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Pay App", slug: `pay-${Date.now()}`, category: "PAYMENTS" });
    expect(app.id).toBeTruthy();
  });

  test("REMITTANCE category", async () => {
    const dev = await developerService.createAccount({ email: `catrem_${Date.now()}@payswap.io`, name: "CatRem" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Rem App", slug: `rem-${Date.now()}`, category: "REMITTANCE" });
    expect(app.id).toBeTruthy();
  });

  test("PAYROLL category", async () => {
    const dev = await developerService.createAccount({ email: `catpr_${Date.now()}@payswap.io`, name: "CatPR" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "PR App", slug: `pr-${Date.now()}`, category: "PAYROLL" });
    expect(app.id).toBeTruthy();
  });

  test("LENDING category", async () => {
    const dev = await developerService.createAccount({ email: `catlend_${Date.now()}@payswap.io`, name: "CatLend" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Lend App", slug: `lend-${Date.now()}`, category: "LENDING" });
    expect(app.id).toBeTruthy();
  });

  test("MERCHANT_TOOLS category", async () => {
    const dev = await developerService.createAccount({ email: `catmt_${Date.now()}@payswap.io`, name: "CatMT" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "MT App", slug: `mt-${Date.now()}`, category: "MERCHANT_TOOLS" });
    expect(app.id).toBeTruthy();
  });

  test("COMMUNITY_FINANCE category", async () => {
    const dev = await developerService.createAccount({ email: `catcf_${Date.now()}@payswap.io`, name: "CatCF" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "CF App", slug: `cf-${Date.now()}`, category: "COMMUNITY_FINANCE" });
    expect(app.id).toBeTruthy();
  });

  test("AI_AGENTS category", async () => {
    const dev = await developerService.createAccount({ email: `catai_${Date.now()}@payswap.io`, name: "CatAI" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "AI App", slug: `ai-${Date.now()}`, category: "AI_AGENTS" });
    expect(app.id).toBeTruthy();
  });
});

describe("Marketplace Pricing Models", () => {
  test("FREE pricing", async () => {
    const dev = await developerService.createAccount({ email: `free_${Date.now()}@payswap.io`, name: "Free" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Free App", slug: `free-${Date.now()}`, pricingModel: "FREE" });
    expect(app.id).toBeTruthy();
  });

  test("FREEMIUM pricing", async () => {
    const dev = await developerService.createAccount({ email: `freemium_${Date.now()}@payswap.io`, name: "Freemium" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Freemium App", slug: `freemium-${Date.now()}`, pricingModel: "FREEMIUM" });
    expect(app.id).toBeTruthy();
  });

  test("PAID pricing", async () => {
    const dev = await developerService.createAccount({ email: `paid_${Date.now()}@payswap.io`, name: "Paid" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "Paid App", slug: `paid-${Date.now()}`, pricingModel: "PAID", priceAmount: "29", priceCurrency: "USD" });
    expect(app.id).toBeTruthy();
  });

  test("REVENUE_SHARE pricing", async () => {
    const dev = await developerService.createAccount({ email: `revshare_${Date.now()}@payswap.io`, name: "RevShare" });
    const app = await marketplaceService.publishApp({ developerId: dev.id, name: "RevShare App", slug: `revshare-${Date.now()}`, pricingModel: "REVENUE_SHARE" });
    expect(app.id).toBeTruthy();
  });
});

describe("Billing Plans", () => {
  test("FREE plan", async () => {
    const dev = await developerService.createAccount({ email: `bf_${Date.now()}@payswap.io`, name: "BF" });
    await billingService.getBilling(dev.id);
    const result = await billingService.updatePlan(dev.id, "FREE");
    expect(result.plan).toBe("FREE");
  });

  test("STARTER plan", async () => {
    const dev = await developerService.createAccount({ email: `bs_${Date.now()}@payswap.io`, name: "BS" });
    await billingService.getBilling(dev.id);
    const result = await billingService.updatePlan(dev.id, "STARTER");
    expect(result.plan).toBe("STARTER");
  });

  test("GROWTH plan", async () => {
    const dev = await developerService.createAccount({ email: `bg_${Date.now()}@payswap.io`, name: "BG" });
    await billingService.getBilling(dev.id);
    const result = await billingService.updatePlan(dev.id, "GROWTH");
    expect(result.plan).toBe("GROWTH");
  });

  test("ENTERPRISE plan", async () => {
    const dev = await developerService.createAccount({ email: `be_${Date.now()}@payswap.io`, name: "BE" });
    await billingService.getBilling(dev.id);
    const result = await billingService.updatePlan(dev.id, "ENTERPRISE");
    expect(result.plan).toBe("ENTERPRISE");
  });
});

describe("Fee Calculations", () => {
  test("payment fee for 1000", async () => {
    const result = await billingService.calculateFee("1000", "PAYMENT");
    expect(Number(result.fee)).toBe(20); // 2% = 20
  });

  test("payment fee for 10000", async () => {
    const result = await billingService.calculateFee("10000", "PAYMENT");
    expect(Number(result.fee)).toBe(200); // 2% = 200
  });

  test("payout fee for 5000", async () => {
    const result = await billingService.calculateFee("5000", "PAYOUT");
    expect(Number(result.fee)).toBe(50); // 1% = 50
  });

  test("FX fee for 1000", async () => {
    const result = await billingService.calculateFee("1000", "FX");
    expect(Number(result.fee)).toBe(5); // 0.5% = 5
  });

  test("total = amount + fee", async () => {
    const result = await billingService.calculateFee("1000", "PAYMENT");
    expect(Number(result.total)).toBe(1020);
  });
});

describe("Sandbox Simulations", () => {
  test("simulate payment with webhook", async () => {
    const result = await sandboxService.simulatePayment({ merchantId: `sim1_${Date.now()}`, amount: "500", currency: "GHS", country: "GH" });
    expect(result.status).toBe("COMPLETED");
  });

  test("simulate payment in NGN", async () => {
    const result = await sandboxService.simulatePayment({ merchantId: `sim2_${Date.now()}`, amount: "10000", currency: "NGN", country: "NG" });
    expect(result.status).toBe("COMPLETED");
  });

  test("simulate failure with reason", async () => {
    const result = await sandboxService.simulateFailure({ merchantId: `sim3_${Date.now()}`, amount: "300", currency: "GHS", failureReason: "Insufficient funds" });
    expect(result.status).toBe("FAILED");
  });

  test("simulate failure without reason", async () => {
    const result = await sandboxService.simulateFailure({ merchantId: `sim4_${Date.now()}`, amount: "200", currency: "GHS" });
    expect(result.status).toBe("FAILED");
  });
});

describe("Usage Tracking", () => {
  test("recordUsage for multiple endpoints", async () => {
    const dev = await developerService.createAccount({ email: `multi_usage_${Date.now()}@payswap.io`, name: "MultiUsage" });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments", method: "POST", statusCode: 200, responseTimeMs: 100 });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/wallets", method: "GET", statusCode: 200, responseTimeMs: 50 });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/refunds", method: "POST", statusCode: 201, responseTimeMs: 200 });
    const stats = await developerService.getUsageStats(dev.id);
    expect(stats.totalCalls).toBe(3);
    expect(Object.keys(stats.byEndpoint).length).toBe(3);
  });

  test("recordUsage tracks 500 errors", async () => {
    const dev = await developerService.createAccount({ email: `err500_${Date.now()}@payswap.io`, name: "Err500" });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments", method: "POST", statusCode: 500, responseTimeMs: 5000 });
    const stats = await developerService.getUsageStats(dev.id);
    expect(stats.errorRate).toBe(100);
  });

  test("recordUsage tracks 404 errors", async () => {
    const dev = await developerService.createAccount({ email: `err404_${Date.now()}@payswap.io`, name: "Err404" });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments/123", method: "GET", statusCode: 404, responseTimeMs: 20 });
    const stats = await developerService.getUsageStats(dev.id);
    expect(stats.errorRate).toBe(100);
  });

  test("recordUsage tracks mixed success/error", async () => {
    const dev = await developerService.createAccount({ email: `mixed_${Date.now()}@payswap.io`, name: "Mixed" });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments", method: "POST", statusCode: 200, responseTimeMs: 100 });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments", method: "POST", statusCode: 200, responseTimeMs: 100 });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments", method: "POST", statusCode: 500, responseTimeMs: 200 });
    await developerService.recordUsage({ developerId: dev.id, endpoint: "/payments", method: "POST", statusCode: 400, responseTimeMs: 50 });
    const stats = await developerService.getUsageStats(dev.id);
    expect(stats.errorRate).toBe(50);
  });
});
