import { describe, test, expect } from "bun:test";
import {
  UserRole,
  OrganizationType,
  ApiKeyEnvironment,
  IntentType,
  IntentStatus,
  BlockchainNetwork,
  FiatCurrency,
  AssetType,
  CountryCode,
  ALL_USER_ROLES,
  ALL_ORGANIZATION_TYPES,
  parseJsonField,
  safeJsonStringify,
  generateRequestId,
} from "../../src/lib/packages/shared";

describe("Shared Types & Utilities", () => {
  test("UserRole enum has all expected roles", () => {
    expect(ALL_USER_ROLES).toContain(UserRole.ADMIN);
    expect(ALL_USER_ROLES).toContain(UserRole.MERCHANT);
    expect(ALL_USER_ROLES).toContain(UserRole.CUSTOMER);
    expect(ALL_USER_ROLES).toContain(UserRole.DEVELOPER);
    expect(ALL_USER_ROLES).toContain(UserRole.LIQUIDITY_PROVIDER);
    expect(ALL_USER_ROLES).toHaveLength(5);
  });

  test("OrganizationType enum", () => {
    expect(ALL_ORGANIZATION_TYPES).toContain(OrganizationType.MERCHANT);
    expect(ALL_ORGANIZATION_TYPES).toContain(OrganizationType.PLATFORM);
    expect(ALL_ORGANIZATION_TYPES).toContain(OrganizationType.LIQUIDITY_PROVIDER);
  });

  test("ApiKeyEnvironment enum", () => {
    expect(ApiKeyEnvironment.LIVE).toBe("LIVE");
    expect(ApiKeyEnvironment.TEST).toBe("TEST");
  });

  test("IntentType enum", () => {
    expect(IntentType.PAYMENT).toBe("PAYMENT");
    expect(IntentType.PAYOUT).toBe("PAYOUT");
    expect(IntentType.SETTLEMENT).toBe("SETTLEMENT");
    expect(IntentType.CONVERSION).toBe("CONVERSION");
  });

  test("IntentStatus lifecycle values", () => {
    expect(IntentStatus.CREATED).toBe("CREATED");
    expect(IntentStatus.PROCESSING).toBe("PROCESSING");
    expect(IntentStatus.COMPLETED).toBe("COMPLETED");
    expect(IntentStatus.FAILED).toBe("FAILED");
    expect(IntentStatus.REVERSED).toBe("REVERSED");
  });

  test("BlockchainNetwork enum", () => {
    expect(BlockchainNetwork.STELLAR).toBe("STELLAR");
    expect(BlockchainNetwork.ETHEREUM).toBe("ETHEREUM");
  });

  test("FiatCurrency includes African currencies", () => {
    expect(FiatCurrency.GHS).toBe("GHS");
    expect(FiatCurrency.NGN).toBe("NGN");
    expect(FiatCurrency.KES).toBe("KES");
  });

  test("AssetType enum", () => {
    expect(AssetType.FIAT).toBe("FIAT");
    expect(AssetType.TWIN_TOKEN).toBe("TWIN_TOKEN");
  });

  test("CountryCode enum", () => {
    expect(CountryCode.GH).toBe("GH");
    expect(CountryCode.NG).toBe("NG");
    expect(CountryCode.KE).toBe("KE");
  });

  test("parseJsonField parses valid JSON", () => {
    expect(parseJsonField('{"a":1}', null)).toEqual({ a: 1 });
  });

  test("parseJsonField returns fallback for invalid JSON", () => {
    expect(parseJsonField("not json", { default: true })).toEqual({ default: true });
  });

  test("parseJsonField returns fallback for null", () => {
    expect(parseJsonField(null, "fallback")).toBe("fallback");
  });

  test("safeJsonStringify handles objects", () => {
    expect(safeJsonStringify({ a: 1 })).toBe('{"a":1}');
  });

  test("safeJsonStringify handles null/undefined", () => {
    expect(safeJsonStringify(null)).toBe("{}");
    expect(safeJsonStringify(undefined)).toBe("{}");
  });

  test("generateRequestId returns unique req_ prefixed ids", () => {
    const a = generateRequestId();
    const b = generateRequestId();
    expect(a).toMatch(/^req_/);
    expect(b).toMatch(/^req_/);
    expect(a).not.toBe(b);
  });
});
