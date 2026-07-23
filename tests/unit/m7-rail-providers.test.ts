import { describe, test, expect } from "bun:test";
import {
  PaystackRailProvider,
  FlutterwaveRailProvider,
  MobileMoneyRailProvider,
  BankRailProvider,
  StripeRailProvider,
  PayPalRailProvider,
  getRailProvider,
  listRailProviders,
  findProvidersForCountry,
  registerRailProvider,
} from "../../src/lib/core/payment-rail/rail-providers";

describe("Payment Rail Providers", () => {
  test("all 6 providers are auto-registered", () => {
    const providers = listRailProviders();
    expect(providers.length).toBe(6);
    const names = providers.map((p) => p.name);
    expect(names).toContain("paystack");
    expect(names).toContain("flutterwave");
    expect(names).toContain("mobile_money");
    expect(names).toContain("bank");
    expect(names).toContain("stripe");
    expect(names).toContain("paypal");
  });

  test("getRailProvider returns correct provider", () => {
    const p = getRailProvider("paystack");
    expect(p.name).toBe("paystack");
    expect(p.displayName).toBe("Paystack");
  });

  test("getRailProvider throws for unknown", () => {
    expect(() => getRailProvider("unknown_provider")).toThrow();
  });

  test("findProvidersForCountry returns matching providers", () => {
    const ghProviders = findProvidersForCountry("GH", "GHS");
    expect(ghProviders.length).toBeGreaterThanOrEqual(3);
    expect(ghProviders.some((p) => p.name === "paystack")).toBe(true);
    expect(ghProviders.some((p) => p.name === "flutterwave")).toBe(true);
    expect(ghProviders.some((p) => p.name === "mobile_money")).toBe(true);
  });

  test("findProvidersForCountry returns empty for unsupported country", () => {
    const providers = findProvidersForCountry("XX", "XXX");
    expect(providers.length).toBe(0);
  });

  test("registerRailProvider adds a custom provider", () => {
    const custom = new (class extends PaystackRailProvider {
      readonly name = "custom_provider";
      readonly displayName = "Custom Provider";
    })();
    registerRailProvider(custom);
    expect(getRailProvider("custom_provider")).toBe(custom);
  });
});

describe("Paystack Rail Provider", () => {
  const provider = new PaystackRailProvider();

  test("createPayment returns processing result with authorization URL", async () => {
    const result = await provider.createPayment({ amount: "1000", currency: "GHS", country: "GH", paymentMethod: "card", reference: "test_1" });
    expect(result.providerName).toBe("paystack");
    expect(result.status).toBe("PROCESSING");
    expect(result.authorizationUrl).toBeTruthy();
    expect(Number(result.fee)).toBeGreaterThan(0);
  });

  test("confirmPayment returns success", async () => {
    const result = await provider.confirmPayment("ref_123");
    expect(result.status).toBe("SUCCESS");
  });

  test("refundPayment returns success", async () => {
    const result = await provider.refundPayment("ref_123", "500");
    expect(result.status).toBe("SUCCESS");
    expect(result.amount).toBe("500");
  });

  test("createPayout returns processing with fee", async () => {
    const result = await provider.createPayout({ amount: "1000", currency: "GHS", country: "GH", payoutMethod: "bank_transfer", recipientAccount: "123456", reference: "test_2" });
    expect(result.status).toBe("PROCESSING");
    expect(Number(result.fee)).toBeGreaterThan(0);
  });

  test("getBalance returns available balance", async () => {
    const result = await provider.getBalance("GHS");
    expect(Number(result.available)).toBeGreaterThan(0);
  });

  test("verifyAccount returns verified", async () => {
    const result = await provider.verifyAccount("1234567890");
    expect(result.verified).toBe(true);
    expect(result.accountName).toBeTruthy();
  });

  test("estimateFees returns fee + total", async () => {
    const result = await provider.estimateFees("1000", "GHS", "PAYMENT");
    expect(Number(result.fee)).toBeGreaterThan(0);
    expect(Number(result.total)).toBe(1000 + Number(result.fee));
  });

  test("estimateSettlementTime returns minutes", async () => {
    const result = await provider.estimateSettlementTime("NG", "card");
    expect(result).toBeGreaterThan(0);
  });

  test("supportedCountries includes GH, NG, KE", () => {
    expect(provider.supportedCountries).toContain("GH");
    expect(provider.supportedCountries).toContain("NG");
    expect(provider.supportedCountries).toContain("KE");
  });
});

describe("Flutterwave Rail Provider", () => {
  const provider = new FlutterwaveRailProvider();

  test("createPayment returns processing", async () => {
    const result = await provider.createPayment({ amount: "2000", currency: "NGN", country: "NG", paymentMethod: "bank_transfer", reference: "test_flw" });
    expect(result.providerName).toBe("flutterwave");
    expect(result.status).toBe("PROCESSING");
  });

  test("estimateFees is cheaper than Paystack for payments", async () => {
    const flwFee = await provider.estimateFees("10000", "GHS", "PAYMENT");
    const pskProvider = new PaystackRailProvider();
    const pskFee = await pskProvider.estimateFees("10000", "GHS", "PAYMENT");
    expect(Number(flwFee.fee)).toBeLessThan(Number(pskFee.fee));
  });

  test("createPayout returns processing", async () => {
    const result = await provider.createPayout({ amount: "500", currency: "NGN", country: "NG", payoutMethod: "bank_transfer", recipientAccount: "123", reference: "test" });
    expect(result.status).toBe("PROCESSING");
  });

  test("verifyAccount returns verified", async () => {
    const result = await provider.verifyAccount("123");
    expect(result.verified).toBe(true);
  });
});

describe("Mobile Money Rail Provider", () => {
  const provider = new MobileMoneyRailProvider();

  test("createPayment returns processing", async () => {
    const result = await provider.createPayment({ amount: "500", currency: "GHS", country: "GH", paymentMethod: "mobile_money_mtn", reference: "test_momo" });
    expect(result.providerName).toBe("mobile_money");
    expect(result.status).toBe("PROCESSING");
  });

  test("createPayout returns success immediately (mobile money is instant)", async () => {
    const result = await provider.createPayout({ amount: "300", currency: "GHS", country: "GH", payoutMethod: "mobile_money", recipientAccount: "0241234567", reference: "test" });
    expect(result.status).toBe("SUCCESS");
  });

  test("estimateSettlementTime is fast (2 mins)", async () => {
    const result = await provider.estimateSettlementTime("GH", "mobile_money_mtn");
    expect(result).toBe(2);
  });

  test("supportedMethods includes MTN", () => {
    expect(provider.supportedMethods).toContain("mobile_money_mtn");
  });
});

describe("Bank Rail Provider", () => {
  const provider = new BankRailProvider();

  test("createPayment returns pending (bank transfer requires confirmation)", async () => {
    const result = await provider.createPayment({ amount: "5000", currency: "GHS", country: "GH", paymentMethod: "bank_transfer", reference: "test_bank" });
    expect(result.status).toBe("PENDING");
  });

  test("estimateFees has fixed fee", async () => {
    const result = await provider.estimateFees("1000", "GHS", "PAYMENT");
    expect(result.fee).toBe("100");
  });

  test("estimateSettlementTime is slow (60 mins)", async () => {
    const result = await provider.estimateSettlementTime("GH", "bank_transfer");
    expect(result).toBe(60);
  });

  test("supports global currencies", () => {
    expect(provider.supportedCurrencies).toContain("USD");
    expect(provider.supportedCurrencies).toContain("GBP");
  });
});

describe("Stripe Rail Provider", () => {
  const provider = new StripeRailProvider();

  test("createPayment returns processing with auth URL", async () => {
    const result = await provider.createPayment({ amount: "100", currency: "USD", country: "US", paymentMethod: "card_visa", reference: "test_stripe" });
    expect(result.status).toBe("PROCESSING");
    expect(result.authorizationUrl).toContain("stripe.com");
  });

  test("estimateFees includes percentage + fixed", async () => {
    const result = await provider.estimateFees("1000", "USD", "PAYMENT");
    // 2.9% + 30 = 29 + 30 = 59
    expect(Number(result.fee)).toBe(59);
  });

  test("supports card methods", () => {
    expect(provider.supportedMethods).toContain("card_visa");
    expect(provider.supportedMethods).toContain("card_mastercard");
  });

  test("does not support African countries", () => {
    expect(provider.supportedCountries).not.toContain("GH");
    expect(provider.supportedCountries).not.toContain("NG");
  });
});

describe("PayPal Rail Provider", () => {
  const provider = new PayPalRailProvider();

  test("createPayment returns processing", async () => {
    const result = await provider.createPayment({ amount: "50", currency: "USD", country: "US", paymentMethod: "paypal", reference: "test_pp" });
    expect(result.status).toBe("PROCESSING");
    expect(result.authorizationUrl).toContain("paypal.com");
  });

  test("estimateFees is 3.4% + 30", async () => {
    const result = await provider.estimateFees("1000", "USD", "PAYMENT");
    // 3.4% + 30 = 34 + 30 = 64
    expect(Number(result.fee)).toBe(64);
  });

  test("providerType is WALLET", () => {
    expect(provider.providerType).toBe("WALLET");
  });
});

describe("Payment Rail Router", () => {
  test("routes to cheapest provider", async () => {
    const { paymentRailRouter } = await import("../../src/lib/core/payment-rail/rail-router");
    const result = await paymentRailRouter.route({
      country: "GH", currency: "GHS", amount: "10000", preference: "CHEAPEST",
    });
    expect(result.selectedProvider).toBeTruthy();
    expect(result.alternatives.length).toBeGreaterThan(0);
    expect(result.reasoning).toContain("CHEAPEST");
  });

  test("routes to fastest provider", async () => {
    const { paymentRailRouter } = await import("../../src/lib/core/payment-rail/rail-router");
    const result = await paymentRailRouter.route({
      country: "GH", currency: "GHS", amount: "1000", preference: "FASTEST",
    });
    // Mobile money should be fastest (2 mins)
    expect(result.estimatedTimeMins).toBeLessThanOrEqual(15);
  });

  test("throws when no providers available", async () => {
    const { paymentRailRouter } = await import("../../src/lib/core/payment-rail/rail-router");
    await expect(paymentRailRouter.route({
      country: "XX", currency: "XXX", amount: "1000",
    })).rejects.toThrow("No payment rail providers available");
  });

  test("excludes specified providers", async () => {
    const { paymentRailRouter } = await import("../../src/lib/core/payment-rail/rail-router");
    const result = await paymentRailRouter.route({
      country: "GH", currency: "GHS", amount: "1000", excludeProviders: ["paystack", "flutterwave"],
    });
    expect(result.selectedProvider.name).not.toBe("paystack");
    expect(result.selectedProvider.name).not.toBe("flutterwave");
  });

  test("persists route decision", async () => {
    const { paymentRailRouter } = await import("../../src/lib/core/payment-rail/rail-router");
    const { db } = await import("../../src/lib/db");
    await paymentRailRouter.route({ country: "GH", currency: "GHS", amount: "500" });
    const decisions = await db.paymentRouteDecision.findMany({ take: 1, orderBy: { createdAt: "desc" } });
    expect(decisions.length).toBeGreaterThan(0);
  });
});
