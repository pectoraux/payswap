/**
 * PaySwap Provider Interfaces — foundation for all external integrations.
 *
 * Core principle: PaySwap Core → Provider Interface → Implementation
 * Never hard-code Stripe, Paystack, Stellar, or banks.
 */

import { BlockchainNetwork, Asset, CountryCode } from "../../packages/shared";
import {
  BlockchainProvider,
  SettlementRequest,
  SettlementResult,
  TransactionStatus,
} from "../../packages/blockchain";

// ============================================================================
// PAYMENT PROVIDER (Stripe, Paystack, Flutterwave, etc.)
// ============================================================================

export interface PaymentIntentRequest {
  amount: number; // base units
  currency: string;
  country: CountryCode;
  customerId?: string;
  metadata?: Record<string, unknown>;
}

export interface PaymentIntentResult {
  providerIntentId: string;
  status: "REQUIRES_ACTION" | "PROCESSING" | "SUCCEEDED" | "FAILED";
  clientSecret?: string;
  nextAction?: Record<string, unknown>;
}

export interface PaymentProvider {
  readonly name: string;
  readonly supportedCountries: CountryCode[];

  createPaymentIntent(request: PaymentIntentRequest): Promise<PaymentIntentResult>;
  confirmPaymentIntent(providerIntentId: string): Promise<PaymentIntentResult>;
  getPaymentStatus(providerIntentId: string): Promise<PaymentIntentResult>;
  processWebhook(payload: unknown, signature?: string): Promise<{ event: string; data: unknown }>;
}

// ============================================================================
// LIQUIDITY PROVIDER (FX, treasury, market makers)
// ============================================================================

export interface LiquidityQuoteRequest {
  sourceAsset: Asset;
  destinationAsset: Asset;
  amount: string;
}

export interface LiquidityQuote {
  quoteId: string;
  sourceAsset: Asset;
  destinationAsset: Asset;
  sourceAmount: string;
  destinationAmount: string;
  rate: string;
  expiresAt: string;
}

export interface LiquidityProvider {
  readonly name: string;

  getQuote(request: LiquidityQuoteRequest): Promise<LiquidityQuote>;
  executeQuote(quoteId: string): Promise<{ status: "PENDING" | "COMPLETED" | "FAILED"; reference: string }>;
}

// ============================================================================
// COUNTRY ADAPTER (regulatory + payment-method orchestration per country)
// ============================================================================

export interface CountryAdapter {
  readonly country: CountryCode;
  readonly currency: string;
  readonly supportedPaymentMethods: string[];

  /** Validate a local identifier (phone, bank account, mobile money) */
  validateIdentifier(identifier: string, type: string): boolean;

  /** Resolve the preferred settlement asset for this country */
  getDefaultSettlementAsset(): Asset;

  /** Regulatory / compliance checks (KYC level, limits) — stub for now */
  getComplianceRequirements(): { kycLevel: number; dailyLimit: number };
}

// Re-export blockchain interfaces for convenience
export type {
  BlockchainProvider,
  SettlementRequest,
  SettlementResult,
  TransactionStatus,
};

// ============================================================================
// PROVIDER REGISTRIES
// ============================================================================

const paymentProviders = new Map<string, PaymentProvider>();
const liquidityProviders = new Map<string, LiquidityProvider>();
const countryAdapters = new Map<CountryCode, CountryAdapter>();

export function registerPaymentProvider(provider: PaymentProvider): void {
  paymentProviders.set(provider.name, provider);
}

export function getPaymentProvider(name: string): PaymentProvider {
  const p = paymentProviders.get(name);
  if (!p) throw new Error(`Payment provider not registered: ${name}`);
  return p;
}

export function registerLiquidityProvider(provider: LiquidityProvider): void {
  liquidityProviders.set(provider.name, provider);
}

export function getLiquidityProvider(name: string): LiquidityProvider {
  const p = liquidityProviders.get(name);
  if (!p) throw new Error(`Liquidity provider not registered: ${name}`);
  return p;
}

export function registerCountryAdapter(adapter: CountryAdapter): void {
  countryAdapters.set(adapter.country, adapter);
}

export function getCountryAdapter(country: CountryCode): CountryAdapter {
  const a = countryAdapters.get(country);
  if (!a) throw new Error(`Country adapter not registered: ${country}`);
  return a;
}

export function listRegisteredCountries(): CountryCode[] {
  return Array.from(countryAdapters.keys());
}

export function listRegisteredPaymentProviders(): string[] {
  return Array.from(paymentProviders.keys());
}
