/**
 * Country Adapter Framework — Milestone 2 upgrade
 *
 * Configuration-driven country enablement.
 * Each country has a full CountryConfiguration with:
 * currency, timezone, bank rails, mobile money, card processors,
 * compliance/identity providers, settlement/liquidity/FX providers,
 * risk settings, supported products.
 *
 * Adapters for Ghana and Nigeria are implemented.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField, CountryCode } from "../../packages/shared";
import type { CountryConfiguration } from "../../packages/shared/m2";
import { auditService } from "../audit/audit-service";

// ============================================================================
// CONFIGURATION DEFINITIONS
// ============================================================================

export const GHANA_CONFIG: CountryConfiguration = {
  currency: "GHS",
  timezone: "Africa/Accra",
  bankRails: ["GIPSS", "ECOBANK", "STANBIC", "GCB"],
  mobileMoney: ["MTN_MOMO", "TELECEL_CASH", "AIRTELTIGO_MONEY"],
  cardProcessors: ["VISA", "MASTERCARD", "VERVE"],
  complianceProvider: "SMILE_IDENTITY",
  identityProvider: "GHANA_CARD",
  settlementProviders: ["BANK_TRANSFER", "MOBILE_MONEY", "TWIN_TOKEN_TGHS"],
  liquidityProviders: ["paystack", "flutterwave", "hubtel"],
  fxProviders: ["PAYSWAP_FX", "manual"],
  riskSettings: {
    maxTransactionLimit: "100000", // 10,000 GHS in pesewas
    dailyLimit: "500000",
    kycLevelRequired: 2,
    sanctionsScreening: true,
  },
  supportedProducts: ["PAYMENT", "PAYOUT", "CROSS_BORDER", "MOBILE_MONEY"],
};

export const NIGERIA_CONFIG: CountryConfiguration = {
  currency: "NGN",
  timezone: "Africa/Lagos",
  bankRails: ["NIBSS", "ZENITH", "GTBANK", "ACCESS", "FIRST_BANK"],
  mobileMoney: ["OPAY", "PALMPAY", "MONIEPOINT"],
  cardProcessors: ["VISA", "MASTERCARD", "VERVE"],
  complianceProvider: "YOUVERIFY",
  identityProvider: "NIN",
  settlementProviders: ["BANK_TRANSFER", "MOBILE_MONEY", "TWIN_TOKEN_TNGN"],
  liquidityProviders: ["paystack", "flutterwave", "kuda"],
  fxProviders: ["PAYSWAP_FX", "manual"],
  riskSettings: {
    maxTransactionLimit: "5000000", // 50,000 NGN in kobo
    dailyLimit: "20000000",
    kycLevelRequired: 2,
    sanctionsScreening: true,
  },
  supportedProducts: ["PAYMENT", "PAYOUT", "CROSS_BORDER", "MOBILE_MONEY"],
};

export const KENYA_CONFIG: CountryConfiguration = {
  currency: "KES",
  timezone: "Africa/Nairobi",
  bankRails: ["KBA", "EQUITY", "KCB", "COOPERATIVE"],
  mobileMoney: ["MPESA", "AIRTEL_MONEY", "TKASH"],
  cardProcessors: ["VISA", "MASTERCARD"],
  complianceProvider: "SMILE_IDENTITY",
  identityProvider: "KRA_PIN",
  settlementProviders: ["BANK_TRANSFER", "MPESA", "TWIN_TOKEN_TKES"],
  liquidityProviders: ["flutterwave", "cellulant"],
  fxProviders: ["PAYSWAP_FX"],
  riskSettings: {
    maxTransactionLimit: "500000",
    dailyLimit: "2000000",
    kycLevelRequired: 2,
    sanctionsScreening: true,
  },
  supportedProducts: ["PAYMENT", "PAYOUT", "MOBILE_MONEY"],
};

const COUNTRY_CONFIGS: Record<string, CountryConfiguration> = {
  [CountryCode.GH]: GHANA_CONFIG,
  [CountryCode.NG]: NIGERIA_CONFIG,
  [CountryCode.KE]: KENYA_CONFIG,
};

// ============================================================================
// COUNTRY ADAPTER SERVICE
// ============================================================================

export class CountryAdapterService {
  /**
   * Get the static configuration for a country (from code, not DB).
   */
  getStaticConfig(country: CountryCode): CountryConfiguration | null {
    return COUNTRY_CONFIGS[country] ?? null;
  }

  /**
   * Sync a country config to the database (enables it).
   */
  async enable(country: CountryCode, actorId?: string): Promise<void> {
    const config = this.getStaticConfig(country);
    if (!config) throw new Error(`No configuration defined for country: ${country}`);

    const existing = await db.countryConfig.findUnique({ where: { country } });
    if (existing) {
      await db.countryConfig.update({
        where: { country },
        data: {
          isActive: true,
          currency: config.currency,
          timezone: config.timezone,
          config: safeJsonStringify(config),
        },
      });
    } else {
      await db.countryConfig.create({
        data: {
          country,
          isActive: true,
          currency: config.currency,
          timezone: config.timezone,
          config: safeJsonStringify(config),
        },
      });
    }

    await auditService.log({
      actorId,
      action: "country.enabled",
      resource: "country_config",
      metadata: { country, currency: config.currency },
    });
  }

  async disable(country: CountryCode, actorId?: string): Promise<void> {
    await db.countryConfig.update({
      where: { country },
      data: { isActive: false },
    });
    await auditService.log({ actorId, action: "country.disabled", resource: "country_config", metadata: { country } });
  }

  async getConfig(country: CountryCode): Promise<CountryConfiguration | null> {
    const row = await db.countryConfig.findUnique({ where: { country } });
    if (!row || !row.isActive) return this.getStaticConfig(country);
    return {
      ...parseJsonField(row.config, {}),
      currency: row.currency,
      timezone: row.timezone,
    };
  }

  async listActiveCountries(): Promise<Array<{ country: string; config: CountryConfiguration }>> {
    const rows = await db.countryConfig.findMany({ where: { isActive: true } });
    return rows.map((r) => ({
      country: r.country,
      config: { ...parseJsonField(r.config, {}), currency: r.currency, timezone: r.timezone },
    }));
  }

  /**
   * Validate an identifier (phone, bank account, mobile money) for a country.
   */
  validateIdentifier(country: CountryCode, identifier: string, type: string): boolean {
    const config = this.getStaticConfig(country);
    if (!config) return false;

    if (type === "phone") {
      if (country === CountryCode.GH) return /^0\d{9}$/.test(identifier) || /^\+233\d{9}$/.test(identifier);
      if (country === CountryCode.NG) return /^0\d{10}$/.test(identifier) || /^\+234\d{10}$/.test(identifier);
      if (country === CountryCode.KE) return /^0\d{9}$/.test(identifier) || /^\+254\d{9}$/.test(identifier);
    }
    if (type === "bank_account") {
      return identifier.length >= 10 && identifier.length <= 20;
    }
    return true;
  }

  /**
   * Check if a product is supported in a country.
   */
  supportsProduct(country: CountryCode, product: string): boolean {
    const config = this.getStaticConfig(country);
    return config?.supportedProducts.includes(product) ?? false;
  }

  /**
   * Get compliance requirements for a country.
   */
  getComplianceRequirements(country: CountryCode) {
    const config = this.getStaticConfig(country);
    if (!config) return { kycLevel: 0, dailyLimit: "0", maxTransactionLimit: "0", sanctionsScreening: false };
    return {
      kycLevel: config.riskSettings.kycLevelRequired,
      dailyLimit: config.riskSettings.dailyLimit,
      maxTransactionLimit: config.riskSettings.maxTransactionLimit,
      sanctionsScreening: config.riskSettings.sanctionsScreening,
    };
  }
}

export const countryAdapterService = new CountryAdapterService();
export { COUNTRY_CONFIGS };
