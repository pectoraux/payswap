/**
 * @payswap/shared — Shared types, enums, and utilities
 *
 * This module provides the foundational types used across the PaySwap platform.
 * Future milestones extend these without breaking changes.
 */

// ============================================================================
// ROLES
// ============================================================================

export enum UserRole {
  ADMIN = "ADMIN",
  MERCHANT = "MERCHANT",
  CUSTOMER = "CUSTOMER",
  DEVELOPER = "DEVELOPER",
  LIQUIDITY_PROVIDER = "LIQUIDITY_PROVIDER",
}

export const ALL_USER_ROLES = Object.values(UserRole);

// ============================================================================
// ORGANIZATION
// ============================================================================

export enum OrganizationType {
  MERCHANT = "MERCHANT",
  PLATFORM = "PLATFORM",
  LIQUIDITY_PROVIDER = "LIQUIDITY_PROVIDER",
}

export const ALL_ORGANIZATION_TYPES = Object.values(OrganizationType);

// ============================================================================
// API KEYS
// ============================================================================

export enum ApiKeyEnvironment {
  LIVE = "LIVE",
  TEST = "TEST",
}

// ============================================================================
// INTENT — foundation for all financial actions
// ============================================================================

export enum IntentType {
  PAYMENT = "PAYMENT",
  PAYOUT = "PAYOUT",
  SETTLEMENT = "SETTLEMENT",
  CONVERSION = "CONVERSION",
}

export enum IntentStatus {
  CREATED = "CREATED",
  PROCESSING = "PROCESSING",
  COMPLETED = "COMPLETED",
  FAILED = "FAILED",
  REVERSED = "REVERSED",
}

export interface IntentMetadata {
  [key: string]: unknown;
}

// ============================================================================
// BLOCKCHAIN — abstraction layer (no contracts deployed yet)
// ============================================================================

export enum BlockchainNetwork {
  STELLAR = "STELLAR",
  ETHEREUM = "ETHEREUM",
}

export const ALL_BLOCKCHAIN_NETWORKS = Object.values(BlockchainNetwork);

// ============================================================================
// ASSETS / CURRENCIES — Twin Token preparation (no tokens minted yet)
// ============================================================================

export enum FiatCurrency {
  GHS = "GHS",
  NGN = "NGN",
  KES = "KES",
  USD = "USD",
  EUR = "EUR",
  GBP = "GBP",
}

export const SUPPORTED_FIAT = Object.values(FiatCurrency);

export enum AssetType {
  FIAT = "FIAT",
  STABLECOIN = "STABLECOIN",
  TWIN_TOKEN = "TWIN_TOKEN",
  NATIVE = "NATIVE",
}

export interface Asset {
  code: string;
  type: AssetType;
  network?: BlockchainNetwork;
  decimals: number;
}

export interface SettlementAsset {
  sourceAsset: Asset;
  settlementAsset: Asset;
  network: BlockchainNetwork;
}

// ============================================================================
// COUNTRY — adapter foundation
// ============================================================================

export enum CountryCode {
  GH = "GH",
  NG = "NG",
  KE = "KE",
  US = "US",
  GB = "GB",
  EU = "EU",
}

export const SUPPORTED_COUNTRIES = Object.values(CountryCode);

// ============================================================================
// API RESPONSE SHAPES
// ============================================================================

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    requestId: string;
    timestamp: string;
  };
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  meta?: {
    requestId: string;
    timestamp: string;
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// ============================================================================
// UTILITY
// ============================================================================

export function parseJsonField<T = unknown>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value ?? {});
  } catch {
    return "{}";
  }
}

export function generateRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
