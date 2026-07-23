import { describe, test, expect } from "bun:test";
import {
  registerPaymentProvider,
  getPaymentProvider,
  registerLiquidityProvider,
  getLiquidityProvider,
  registerCountryAdapter,
  getCountryAdapter,
  listRegisteredCountries,
} from "../../src/lib/core/providers";
import { CountryCode } from "../../src/lib/packages/shared";

describe("Provider Registry", () => {
  test("registers and retrieves a payment provider", () => {
    const mock = {
      name: "MockPay",
      supportedCountries: [CountryCode.GH] as const,
      async createPaymentIntent() {
        return { providerIntentId: "pi_1", status: "REQUIRES_ACTION" };
      },
      async confirmPaymentIntent() {
        return { providerIntentId: "pi_1", status: "SUCCEEDED" };
      },
      async getPaymentStatus() {
        return { providerIntentId: "pi_1", status: "SUCCEEDED" };
      },
      async processWebhook() {
        return { event: "test", data: {} };
      },
    };

    registerPaymentProvider(mock);
    expect(getPaymentProvider("MockPay")).toBe(mock);
  });

  test("throws when retrieving unregistered payment provider", () => {
    expect(() => getPaymentProvider("NonExistent")).toThrow(
      "Payment provider not registered: NonExistent"
    );
  });

  test("registers and retrieves a liquidity provider", () => {
    const mock = {
      name: "MockLiquidity",
      async getQuote() {
        return {
          quoteId: "q_1",
          sourceAsset: { code: "GHS", type: "FIAT", decimals: 2 },
          destinationAsset: { code: "USD", type: "FIAT", decimals: 2 },
          sourceAmount: "100",
          destinationAmount: "8",
          rate: "0.08",
          expiresAt: new Date().toISOString(),
        };
      },
      async executeQuote() {
        return { status: "COMPLETED" as const, reference: "ref_1" };
      },
    };

    registerLiquidityProvider(mock);
    expect(getLiquidityProvider("MockLiquidity")).toBe(mock);
  });

  test("registers and retrieves a country adapter", () => {
    const mock = {
      country: CountryCode.GH,
      currency: "GHS",
      supportedPaymentMethods: ["mobile_money", "card"],
      validateIdentifier: () => true,
      getDefaultSettlementAsset: () => ({
        code: "tGHS",
        type: "TWIN_TOKEN" as const,
        network: "STELLAR" as const,
        decimals: 2,
      }),
      getComplianceRequirements: () => ({ kycLevel: 1, dailyLimit: 10000 }),
    };

    registerCountryAdapter(mock);
    expect(getCountryAdapter(CountryCode.GH)).toBe(mock);
    expect(listRegisteredCountries()).toContain(CountryCode.GH);
  });

  test("throws when retrieving unregistered country adapter", () => {
    expect(() => getCountryAdapter(CountryCode.US)).toThrow();
  });
});
