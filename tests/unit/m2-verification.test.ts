import { describe, test, expect } from "bun:test";
import {
  PaystackVerificationProvider,
  FlutterwaveVerificationProvider,
  StripeVerificationProvider,
  ManualVerificationProvider,
  registerVerificationProvider,
  getVerificationProvider,
  listVerificationProviders,
} from "../../src/lib/core/verification/verification-service";
import { VerificationType } from "../../src/lib/packages/shared/m2";

const req = { liquidityProviderId: "test-lp-id", currency: "GHS", amount: "1000" };

describe("Liquidity Verification Providers", () => {
  test("all 4 mock providers are auto-registered", () => {
    const names = listVerificationProviders();
    expect(names).toContain("paystack");
    expect(names).toContain("flutterwave");
    expect(names).toContain("stripe");
    expect(names).toContain("manual");
    expect(names).toHaveLength(4);
  });

  test("Paystack verifies balance", async () => {
    const p = new PaystackVerificationProvider();
    const result = await p.verifyBalance(req);
    expect(result.providerName).toBe("paystack");
    expect(result.verificationType).toBe(VerificationType.BALANCE);
    expect(result.status).toBe("VERIFIED");
    expect(result.verifiedBalance).toBeTruthy();
  });

  test("Flutterwave verifies capacity", async () => {
    const p = new FlutterwaveVerificationProvider();
    const result = await p.verifyCapacity(req);
    expect(result.providerName).toBe("flutterwave");
    expect(result.verificationType).toBe(VerificationType.CAPACITY);
    expect(result.status).toBe("VERIFIED");
    expect(result.verifiedCapacity).toBeTruthy();
  });

  test("Stripe verifies status with high uptime", async () => {
    const p = new StripeVerificationProvider();
    const result = await p.verifyStatus(req);
    expect(result.providerName).toBe("stripe");
    expect(result.status).toBe("VERIFIED");
    expect(result.details.uptime).toBeGreaterThan(0.999);
  });

  test("Stripe verifies settlement with T+2", async () => {
    const p = new StripeVerificationProvider();
    const result = await p.verifySettlement({ ...req, reference: "ref_123" });
    expect(result.status).toBe("VERIFIED");
    expect(result.details.settlementTime).toBe("T+2");
  });

  test("Manual provider returns PENDING status", async () => {
    const p = new ManualVerificationProvider();
    const result = await p.verifyBalance(req);
    expect(result.providerName).toBe("manual");
    expect(result.status).toBe("PENDING");
  });

  test("registry throws for unregistered provider", () => {
    expect(() => getVerificationProvider("nonexistent")).toThrow();
  });

  test("registry allows custom provider registration", () => {
    const custom: { name: string; verifyBalance: () => Promise<unknown>; verifyCapacity: () => Promise<unknown>; verifyStatus: () => Promise<unknown>; verifySettlement: () => Promise<unknown> } = {
      name: "custom",
      verifyBalance: async () => ({ providerName: "custom", verificationType: VerificationType.BALANCE, status: "VERIFIED" as const, details: {} }),
      verifyCapacity: async () => ({ providerName: "custom", verificationType: VerificationType.CAPACITY, status: "VERIFIED" as const, details: {} }),
      verifyStatus: async () => ({ providerName: "custom", verificationType: VerificationType.STATUS, status: "VERIFIED" as const, details: {} }),
      verifySettlement: async () => ({ providerName: "custom", verificationType: VerificationType.SETTLEMENT, status: "VERIFIED" as const, details: {} }),
    };
    registerVerificationProvider(custom as unknown as PaystackVerificationProvider);
    expect(getVerificationProvider("custom")).toBe(custom as unknown as PaystackVerificationProvider);
  });

  test("Paystack capacity is capped for large amounts", async () => {
    const p = new PaystackVerificationProvider();
    const small = await p.verifyCapacity({ ...req, amount: "1000" });
    const large = await p.verifyCapacity({ ...req, amount: "5000000" });
    expect(small.verifiedCapacity).toBe("5000000");
    expect(large.verifiedCapacity).toBe("4000000");
  });
});
