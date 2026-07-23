import { describe, test, expect } from "bun:test";
import {
  countryAdapterService,
  GHANA_CONFIG,
  NIGERIA_CONFIG,
  KENYA_CONFIG,
} from "../../src/lib/core/country/country-adapter-service";
import { CountryCode } from "../../src/lib/packages/shared";

describe("Country Adapter Framework", () => {
  test("Ghana config has correct currency and timezone", () => {
    expect(GHANA_CONFIG.currency).toBe("GHS");
    expect(GHANA_CONFIG.timezone).toBe("Africa/Accra");
  });

  test("Nigeria config has correct currency and timezone", () => {
    expect(NIGERIA_CONFIG.currency).toBe("NGN");
    expect(NIGERIA_CONFIG.timezone).toBe("Africa/Lagos");
  });

  test("Kenya config has correct currency and timezone", () => {
    expect(KENYA_CONFIG.currency).toBe("KES");
    expect(KENYA_CONFIG.timezone).toBe("Africa/Nairobi");
  });

  test("Ghana has mobile money providers", () => {
    expect(GHANA_CONFIG.mobileMoney).toContain("MTN_MOMO");
    expect(GHANA_CONFIG.mobileMoney).toContain("TELECEL_CASH");
    expect(GHANA_CONFIG.mobileMoney.length).toBeGreaterThan(0);
  });

  test("Nigeria has mobile money providers", () => {
    expect(NIGERIA_CONFIG.mobileMoney).toContain("OPAY");
    expect(NIGERIA_CONFIG.mobileMoney).toContain("PALMPAY");
  });

  test("Ghana has compliance and identity providers", () => {
    expect(GHANA_CONFIG.complianceProvider).toBe("SMILE_IDENTITY");
    expect(GHANA_CONFIG.identityProvider).toBe("GHANA_CARD");
  });

  test("Nigeria has NIN identity provider", () => {
    expect(NIGERIA_CONFIG.identityProvider).toBe("NIN");
    expect(NIGERIA_CONFIG.complianceProvider).toBe("YOUVERIFY");
  });

  test("risk settings include limits and KYC level", () => {
    expect(GHANA_CONFIG.riskSettings.kycLevelRequired).toBe(2);
    expect(GHANA_CONFIG.riskSettings.sanctionsScreening).toBe(true);
    expect(Number(GHANA_CONFIG.riskSettings.maxTransactionLimit)).toBeGreaterThan(0);
  });

  test("supported products include PAYMENT and PAYOUT", () => {
    expect(GHANA_CONFIG.supportedProducts).toContain("PAYMENT");
    expect(GHANA_CONFIG.supportedProducts).toContain("CROSS_BORDER");
    expect(NIGERIA_CONFIG.supportedProducts).toContain("PAYOUT");
  });

  test("getStaticConfig returns config for known countries", () => {
    expect(countryAdapterService.getStaticConfig(CountryCode.GH)).toBe(GHANA_CONFIG);
    expect(countryAdapterService.getStaticConfig(CountryCode.NG)).toBe(NIGERIA_CONFIG);
    expect(countryAdapterService.getStaticConfig(CountryCode.KE)).toBe(KENYA_CONFIG);
  });

  test("validateIdentifier validates Ghana phone numbers", () => {
    expect(countryAdapterService.validateIdentifier(CountryCode.GH, "0241234567", "phone")).toBe(true);
    expect(countryAdapterService.validateIdentifier(CountryCode.GH, "+233241234567", "phone")).toBe(true);
    expect(countryAdapterService.validateIdentifier(CountryCode.GH, "123", "phone")).toBe(false);
  });

  test("validateIdentifier validates Nigeria phone numbers", () => {
    expect(countryAdapterService.validateIdentifier(CountryCode.NG, "08012345678", "phone")).toBe(true);
    expect(countryAdapterService.validateIdentifier(CountryCode.NG, "+2348012345678", "phone")).toBe(true);
    expect(countryAdapterService.validateIdentifier(CountryCode.NG, "123", "phone")).toBe(false);
  });

  test("validateIdentifier validates bank account numbers", () => {
    expect(countryAdapterService.validateIdentifier(CountryCode.GH, "1234567890", "bank_account")).toBe(true);
    expect(countryAdapterService.validateIdentifier(CountryCode.GH, "123", "bank_account")).toBe(false);
  });

  test("supportsProduct checks product availability", () => {
    expect(countryAdapterService.supportsProduct(CountryCode.GH, "PAYMENT")).toBe(true);
    expect(countryAdapterService.supportsProduct(CountryCode.GH, "WALLET")).toBe(false);
  });

  test("getComplianceRequirements returns limits", () => {
    const req = countryAdapterService.getComplianceRequirements(CountryCode.GH);
    expect(req.kycLevel).toBe(2);
    expect(req.sanctionsScreening).toBe(true);
    expect(Number(req.dailyLimit)).toBeGreaterThan(0);
  });

  test("Kenya config has M-PESA", () => {
    expect(KENYA_CONFIG.mobileMoney).toContain("MPESA");
  });
});
