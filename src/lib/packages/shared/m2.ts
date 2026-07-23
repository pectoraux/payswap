/**
 * @payswap/shared — Milestone 2 extensions
 * Liquidity providers, reserves, merchants, countries, routing, simulation
 */

// ============================================================================
// LIQUIDITY PROVIDER
// ============================================================================

export enum LiquidityProviderStatus {
  PENDING = "PENDING",
  KYB = "KYB",
  VERIFIED = "VERIFIED",
  ACTIVE = "ACTIVE",
  SUSPENDED = "SUSPENDED",
  OFFBOARDED = "OFFBOARDED",
}

export const LP_LIFECYCLE: LiquidityProviderStatus[] = [
  LiquidityProviderStatus.PENDING,
  LiquidityProviderStatus.KYB,
  LiquidityProviderStatus.VERIFIED,
  LiquidityProviderStatus.ACTIVE,
  LiquidityProviderStatus.SUSPENDED,
  LiquidityProviderStatus.OFFBOARDED,
];

export interface ProviderCapabilities {
  countries: string[];
  currencies: string[];
  payoutMethods: string[];
  pspConnections: string[];
  bankingPartners: string[];
  operatingHours: { days: string[]; start: string; end: string; timezone: string };
}

export interface ProviderFees {
  percentageBps: number; // basis points
  fixedFee: string; // base units
  description?: string;
}

export interface ProviderPerformanceMetrics {
  latencyMs: number;
  successRate: number; // 0-1
  uptime: number; // 0-1
  avgSettlementTimeMins: number;
}

export interface LiquidityProviderProfile {
  id: string;
  name: string;
  code: string;
  status: LiquidityProviderStatus;
  capabilities: ProviderCapabilities;
  fees: ProviderFees;
  spreads: Record<string, number>;
  maxExposure: string;
  collateralRatio: string;
  reputationScore: number;
  performanceMetrics: ProviderPerformanceMetrics;
  verifiedBacking: Record<string, unknown>;
}

// ============================================================================
// RESERVE
// ============================================================================

export enum ReserveSource {
  PAYSWAP = "PAYSWAP",
  LIQUIDITY_PROVIDER = "LIQUIDITY_PROVIDER",
  APPLICATION = "APPLICATION",
  STABLECOIN = "STABLECOIN",
  PARTNER_PSP = "PARTNER_PSP",
}

export enum RiskLevel {
  LOW = "LOW",
  MEDIUM = "MEDIUM",
  HIGH = "HIGH",
}

export interface ReserveInfo {
  id: string;
  source: ReserveSource;
  liquidityProviderId: string | null;
  currency: string;
  availableBalance: string;
  lockedBalance: string;
  totalBalance: string;
  riskLevel: RiskLevel;
  latencyMs: number;
  reputationScore: number;
  costBps: number;
  isActive: boolean;
  lastVerifiedAt: string | null;
}

// ============================================================================
// MERCHANT
// ============================================================================

export enum MerchantStatus {
  PENDING = "PENDING",
  UNDER_REVIEW = "UNDER_REVIEW",
  ACTIVE = "ACTIVE",
  SUSPENDED = "SUSPENDED",
  REJECTED = "REJECTED",
}

export enum MerchantVerificationLevel {
  NONE = "NONE",
  BASIC = "BASIC",
  FULL = "FULL",
  ENHANCED = "ENHANCED",
}

export interface MerchantProfile {
  id: string;
  organizationId: string;
  status: MerchantStatus;
  verificationLevel: MerchantVerificationLevel;
  businessName: string;
  businessType: string | null;
  registrationNumber: string | null;
  taxId: string | null;
  country: string;
  settlementPreferences: Record<string, unknown>;
  fxPreferences: Record<string, unknown>;
  reservePreferences: Record<string, unknown>;
  webhookUrl: string | null;
  totalVolume: string;
  totalTransactions: number;
  createdAt: string;
}

// ============================================================================
// COUNTRY ADAPTER
// ============================================================================

export interface CountryConfiguration {
  currency: string;
  timezone: string;
  bankRails: string[];
  mobileMoney: string[];
  cardProcessors: string[];
  complianceProvider: string;
  identityProvider: string;
  settlementProviders: string[];
  liquidityProviders: string[];
  fxProviders: string[];
  riskSettings: {
    maxTransactionLimit: string;
    dailyLimit: string;
    kycLevelRequired: number;
    sanctionsScreening: boolean;
  };
  supportedProducts: string[];
}

// ============================================================================
// CROSS-BORDER ROUTING
// ============================================================================

export interface RoutingPlan {
  bestPath: RoutingHop[];
  providerChain: string[];
  reserveChain: string[];
  settlementPath: string[];
  estimatedFees: string;
  fxRate: string;
  estimatedCompletionTimeMins: number;
  fallbackPaths: RoutingHop[][];
  explanation: string;
}

export interface RoutingHop {
  step: number;
  type: "PAYMENT" | "FX" | "SETTLEMENT" | "PAYOUT";
  provider: string;
  reserve: string;
  currency: string;
  amount: string;
  fee: string;
  latencyMs: number;
}

// ============================================================================
// SIMULATION
// ============================================================================

export enum SimulationStatus {
  RUNNING = "RUNNING",
  COMPLETED = "COMPLETED",
  FAILED = "FAILED",
}

export interface SimulationEvent {
  step: number;
  timestamp: string;
  stage: string;
  actor: string;
  action: string;
  status: "SUCCESS" | "PENDING" | "FAILED";
  details: Record<string, unknown>;
}

export interface SimulationResult {
  id: string;
  scenario: string;
  originCountry: string;
  destinationCountry: string;
  amount: string;
  currency: string;
  status: SimulationStatus;
  eventTimeline: SimulationEvent[];
  result: Record<string, unknown>;
}

// ============================================================================
// LIQUIDITY VERIFICATION
// ============================================================================

export enum VerificationType {
  BALANCE = "BALANCE",
  CAPACITY = "CAPACITY",
  STATUS = "STATUS",
  SETTLEMENT = "SETTLEMENT",
}

export interface VerificationResult {
  providerName: string;
  verificationType: VerificationType;
  status: "PENDING" | "VERIFIED" | "FAILED";
  verifiedBalance?: string;
  verifiedCapacity?: string;
  details: Record<string, unknown>;
}
