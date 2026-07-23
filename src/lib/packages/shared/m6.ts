/**
 * @payswap/shared — Milestone 6 extensions
 * Cryptoeconomic security: escrow, exposure, guarantees, fraud, slashing, insurance
 */

// ============================================================================
// ESCROW
// ============================================================================

export enum EscrowStatus {
  DEPOSITED = "DEPOSITED",
  ACTIVE = "ACTIVE",
  FROZEN = "FROZEN",
  RELEASING = "RELEASING",
  RELEASED = "RELEASED",
  SLASHED = "SLASHED",
}

export interface CollateralEscrowInfo {
  id: string;
  providerId: string;
  providerType: string;
  currency: string;
  operationalCollateral: string;
  insuranceCollateral: string;
  totalCollateral: string;
  collateralRatio: number;
  maxCapacity: string;
  status: EscrowStatus;
  network: string;
  escrowAddress: string | null;
  lockedAt: string;
  releasedAt: string | null;
}

// ============================================================================
// EXPOSURE
// ============================================================================

export interface ProviderExposureInfo {
  id: string;
  providerId: string;
  currency: string;
  currentExposure: string;
  pendingSettlements: number;
  lockedLiquidity: string;
  availableCapacity: string;
  maxExposure: string;
  timeWeightedExposure: string;
  peakExposure: string;
  peakExposureAt: string | null;
  lastUpdated: string;
}

// ============================================================================
// GUARANTEE
// ============================================================================

export enum GuaranteeStatus {
  PENDING = "PENDING",
  GUARANTEED = "GUARANTEED",
  SETTLED = "SETTLED",
  CLAIMABLE = "CLAIMABLE",
  COMPENSATED = "COMPENSATED",
  EXPIRED = "EXPIRED",
}

export interface SettlementGuaranteeInfo {
  id: string;
  paymentIntentId: string | null;
  providerId: string;
  escrowId: string;
  amount: string;
  currency: string;
  status: GuaranteeStatus;
  reservedAmount: string;
  guaranteedAt: string | null;
  settledAt: string | null;
  claimableAt: string | null;
  compensatedAt: string | null;
  expiresAt: string | null;
  fraudIncidentId: string | null;
  compensationClaimId: string | null;
}

// ============================================================================
// FRAUD
// ============================================================================

export enum FraudType {
  PROVIDER_DISAPPEARED = "PROVIDER_DISAPPEARED",
  SETTLEMENT_TIMEOUT = "SETTLEMENT_TIMEOUT",
  DOUBLE_SPEND = "DOUBLE_SPEND",
  FAKE_LIQUIDITY = "FAKE_LIQUIDITY",
  FORGED_VERIFICATION = "FORGED_VERIFICATION",
  REPEATED_FAILURES = "REPEATED_FAILURES",
  MANUAL_ACTION = "MANUAL_ACTION",
  AI_DETECTED = "AI_DETECTED",
}

export enum FraudSeverity {
  LOW = "LOW",
  MEDIUM = "MEDIUM",
  HIGH = "HIGH",
  CRITICAL = "CRITICAL",
}

export interface FraudIncidentInfo {
  id: string;
  providerId: string;
  fraudType: FraudType;
  severity: FraudSeverity;
  confidence: number;
  description: string;
  status: string;
  affectedUsers: number;
  estimatedLoss: string;
  recommendedAction: string;
  detectedBy: string;
  detectedAt: string;
  resolvedAt: string | null;
}

// ============================================================================
// SLASHING
// ============================================================================

export enum SlashingAction {
  WARNING = "WARNING",
  CAPACITY_REDUCTION = "CAPACITY_REDUCTION",
  COLLATERAL_FREEZE = "COLLATERAL_FREEZE",
  PARTIAL_SLASH = "PARTIAL_SLASH",
  FULL_SLASH = "FULL_SLASH",
  REMOVAL = "REMOVAL",
  BAN = "BAN",
}

export interface SlashingEventInfo {
  id: string;
  providerId: string;
  escrowId: string | null;
  fraudIncidentId: string | null;
  action: SlashingAction;
  slashPercentage: number;
  slashedAmount: string;
  reason: string;
  status: string;
  executedBy: string;
  executedAt: string;
}

// ============================================================================
// COMPENSATION CLAIM
// ============================================================================

export enum ClaimStatus {
  PENDING = "PENDING",
  APPROVED = "APPROVED",
  PAID = "PAID",
  REJECTED = "REJECTED",
}

export enum CompensationSource {
  PROVIDER_COLLATERAL = "PROVIDER_COLLATERAL",
  INSURANCE_POOL = "INSURANCE_POOL",
  EMERGENCY_RESERVE = "EMERGENCY_RESERVE",
}

export interface CompensationClaimInfo {
  id: string;
  fraudIncidentId: string | null;
  providerId: string;
  affectedUserId: string;
  amount: string;
  currency: string;
  status: ClaimStatus;
  sourceType: CompensationSource;
  sourceAmount: string;
  insuranceAmount: string;
  evidenceHash: string | null;
  ledgerReference: string | null;
  blockchainTx: string | null;
  paidAt: string | null;
}

// ============================================================================
// INSURANCE POOL
// ============================================================================

export interface InsurancePoolInfo {
  id: string;
  currency: string;
  totalBalance: string;
  reservedBalance: string;
  availableBalance: string;
  minThreshold: string;
  targetBalance: string;
  isActive: boolean;
}

// ============================================================================
// APPEAL
// ============================================================================

export enum AppealStatus {
  OPEN = "OPEN",
  UNDER_REVIEW = "UNDER_REVIEW",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
  EXECUTED = "EXECUTED",
}

export interface AppealInfo {
  id: string;
  providerId: string;
  slashingEventId: string | null;
  escrowId: string | null;
  reason: string;
  status: AppealStatus;
  reviewedBy: string | null;
  reviewNotes: string | null;
  resolution: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

// ============================================================================
// RISK SNAPSHOT
// ============================================================================

export interface RiskSnapshotInfo {
  id: string;
  providerId: string;
  reputationRisk: number;
  settlementRisk: number;
  collateralUtilization: number;
  fraudRisk: number;
  chargebackRisk: number;
  disputeRisk: number;
  appealRisk: number;
  liquidityRisk: number;
  pspRisk: number;
  networkRisk: number;
  overallRisk: number;
  recommendedAction: string;
  snapshotAt: string;
}

// ============================================================================
// EVIDENCE PACKAGE
// ============================================================================

export interface EvidencePackage {
  incidentId: string;
  affectedTransactions: string[];
  evidenceHash: string;
  auditLogIds: string[];
  ledgerReferences: string[];
  compensationProof: string;
  blockchainTxPlaceholder: string | null;
}
