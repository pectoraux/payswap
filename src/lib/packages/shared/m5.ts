/**
 * @payswap/shared — Milestone 5 extensions
 * Community providers, collateral, reputation, marketplace
 */

// ============================================================================
// COMMUNITY PROVIDER
// ============================================================================

export enum CommunityProviderType {
  COMMUNITY = "COMMUNITY",
  MERCHANT = "MERCHANT",
  INSTITUTION = "INSTITUTION",
  PARTNER = "PARTNER",
  PAYSWAP = "PAYSWAP",
}

export enum CommunityActivationStatus {
  REQUESTED = "REQUESTED",
  VERIFICATION = "VERIFICATION",
  COLLATERAL_REQUIRED = "COLLATERAL_REQUIRED",
  ACTIVE = "ACTIVE",
  SUSPENDED = "SUSPENDED",
  DEACTIVATED = "DEACTIVATED",
}

export const ACTIVATION_LIFECYCLE: CommunityActivationStatus[] = [
  CommunityActivationStatus.REQUESTED,
  CommunityActivationStatus.VERIFICATION,
  CommunityActivationStatus.COLLATERAL_REQUIRED,
  CommunityActivationStatus.ACTIVE,
  CommunityActivationStatus.SUSPENDED,
  CommunityActivationStatus.DEACTIVATED,
];

export enum VerificationStatus {
  NONE = "NONE",
  PENDING = "PENDING",
  VERIFIED = "VERIFIED",
  REJECTED = "REJECTED",
}

export interface CommunityProviderInfo {
  id: string;
  organizationId: string | null;
  country: string;
  communityName: string;
  operatingRegion: string;
  providerType: CommunityProviderType;
  activationStatus: CommunityActivationStatus;
  verificationLevel: string;
  liquidityProviderId: string | null;
  walletId: string | null;
  lockedCollateral: string;
  collateralRatio: number;
  maxCapacity: string;
  currentExposure: string;
  transactionsFacilitated: number;
  totalVolume: string;
  rewardsEarned: string;
  activatedAt: string | null;
  createdAt: string;
}

// ============================================================================
// COLLATERAL
// ============================================================================

export interface CollateralLockResult {
  providerId: string;
  lockedAmount: string;
  collateralRatio: number;
  maxCapacity: string;
  transactionHash: string | null;
}

export interface CollateralPolicyInfo {
  id: string;
  name: string;
  minimumRatio: number;
  maximumRatio: number;
  defaultRatio: number;
  riskFactors: Record<string, unknown>;
  isActive: boolean;
  effectiveDate: string;
}

// ============================================================================
// SETTLEMENT ACCOUNT (PSP connected)
// ============================================================================

export interface SettlementAccountInfo {
  id: string;
  communityProviderId: string | null;
  provider: string;
  accountReference: string;
  currency: string;
  country: string;
  verificationStatus: VerificationStatus;
  availableBalance: string;
  lastVerifiedAt: string | null;
  isActive: boolean;
}

// ============================================================================
// REPUTATION
// ============================================================================

export enum ReputationTier {
  NEW = "NEW",
  BRONZE = "BRONZE",
  SILVER = "SILVER",
  GOLD = "GOLD",
  PLATINUM = "PLATINUM",
}

export interface ReputationScoreInfo {
  id: string;
  entityType: string;
  entityId: string;
  transactionSuccess: number;
  fraudHistory: number;
  settlementSpeed: number;
  chargebackRate: number;
  disputeRate: number;
  verificationLevel: number;
  liquidityReliability: number;
  overallScore: number;
  tier: ReputationTier;
  transactionCount: number;
  lastUpdated: string;
}

// ============================================================================
// MARKETPLACE
// ============================================================================

export interface CountryNetworkInfo {
  country: string;
  currency: string;
  activationStatus: string; // ACTIVE | PARTIALLY_ACTIVE | PENDING | INACTIVE
  providers: number;
  merchants: number;
  totalLiquidity: string;
  liquidityNeeded: string;
  liquidityAvailable: string;
  communities: number;
}

// ============================================================================
// CONTRIBUTION REWARD
// ============================================================================

export interface ContributionRewardInfo {
  id: string;
  contributionId: string | null;
  communityProviderId: string | null;
  merchantId: string | null;
  feesEarned: string;
  routingRewards: string;
  capacityGenerated: string;
  periodStart: string;
  periodEnd: string;
  status: string;
}
