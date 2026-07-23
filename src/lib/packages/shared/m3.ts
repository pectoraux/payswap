/**
 * @payswap/shared — Milestone 3 extensions
 * Virtual Reserve Network, collateral, reservations, graph, AI agents
 */

// ============================================================================
// RESERVE SOURCE TYPES (M3 expanded)
// ============================================================================

export enum ReserveSourceType {
  PAYSWAP_OWNED = "PAYSWAP_OWNED",
  MERCHANT_CONTRIBUTED = "MERCHANT_CONTRIBUTED",
  COMMUNITY_PROVIDER = "COMMUNITY_PROVIDER",
  PARTNER_PSP = "PARTNER_PSP",
  STABLECOIN = "STABLECOIN",
  FUTURE_BLOCKCHAIN = "FUTURE_BLOCKCHAIN",
}

export const ALL_RESERVE_SOURCE_TYPES = Object.values(ReserveSourceType);

// ============================================================================
// LIQUIDITY RESERVATION
// ============================================================================

export enum ReservationStatus {
  CREATED = "CREATED",
  LOCKED = "LOCKED",
  USED = "USED",
  RELEASED = "RELEASED",
  EXPIRED = "EXPIRED",
  FAILED = "FAILED",
}

export interface LiquidityReservationInfo {
  id: string;
  intentId: string | null;
  virtualReserveId: string;
  amount: string;
  currency: string;
  status: ReservationStatus;
  expiresAt: string;
  lockedAt: string | null;
  usedAt: string | null;
  releasedAt: string | null;
  failedAt: string | null;
  failureReason: string | null;
  createdAt: string;
}

// ============================================================================
// ROUTE PREFERENCES
// ============================================================================

export enum RoutePreference {
  CHEAPEST = "CHEAPEST",
  FASTEST = "FASTEST",
  MOST_RELIABLE = "MOST_RELIABLE",
  LOWEST_RISK = "LOWEST_RISK",
  BALANCED = "BALANCED",
}

// ============================================================================
// VIRTUAL RESERVE
// ============================================================================

export interface VirtualReserveInfo {
  id: string;
  sourceType: ReserveSourceType;
  liquidityProviderId: string | null;
  merchantId: string | null;
  organizationId: string | null;
  currency: string;
  availableBalance: string;
  lockedBalance: string;
  totalCapacity: string;
  exposure: string;
  maxExposure: string;
  collateralRatio: number;
  reputationScore: number;
  riskScore: number;
  complianceScore: number;
  isActive: boolean;
  lastVerifiedAt: string | null;
}

// ============================================================================
// RESERVE CONTRIBUTION (merchant)
// ============================================================================

export enum ContributionStatus {
  ACTIVE = "ACTIVE",
  PAUSED = "PAUSED",
  WITHDRAWN = "WITHDRAWN",
}

export interface ReserveContributionInfo {
  id: string;
  merchantId: string;
  currency: string;
  percentage: number;
  lockedAmount: string;
  availableAmount: string;
  status: ContributionStatus;
  rewardsEarned: string;
  routingFeesEarned: string;
}

// ============================================================================
// COLLATERAL POSITION
// ============================================================================

export interface CollateralPositionInfo {
  id: string;
  liquidityProviderId: string | null;
  merchantId: string | null;
  currency: string;
  collateralAmount: string;
  maxExposure: string;
  collateralRatio: number;
  currentExposure: string;
  status: string;
  reputationScore: number;
  verificationStatus: string;
  fraudScore: number;
  settlementSuccessRate: number;
}

// ============================================================================
// ROUTE SCORING (7-factor)
// ============================================================================

export interface RouteScoreBreakdown {
  liquidityAvailability: number; // 0-100
  providerReputation: number; // 0-100
  settlementSpeed: number; // 0-100
  cost: number; // 0-100 (higher = cheaper)
  risk: number; // 0-100 (higher = safer)
  fxefficiency: number; // 0-100
  compliance: number; // 0-100
  total: number; // weighted 0-100
}

export interface ScoredRoute {
  virtualReserveId: string;
  sourceType: ReserveSourceType;
  currency: string;
  availableBalance: string;
  score: number;
  breakdown: RouteScoreBreakdown;
}

// ============================================================================
// SETTLEMENT NETWORK GRAPH
// ============================================================================

export enum NodeType {
  COUNTRY = "COUNTRY",
  RESERVE = "RESERVE",
  PROVIDER = "PROVIDER",
  MERCHANT = "MERCHANT",
  PSP = "PSP",
}

export interface GraphNode {
  id: string;
  type: NodeType;
  label: string;
  currency?: string;
  capacity?: string;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  currency: string;
  provider: string;
  costBps: number;
  latencyMs: number;
  reliabilityScore: number;
  fxRate: string;
  maxCapacity: string;
}

export interface GraphPath {
  hops: GraphEdge[];
  totalCostBps: number;
  totalLatencyMs: number;
  avgReliability: number;
  estimatedFees: string;
  explanation: string;
}

// ============================================================================
// AI AGENTS (advisory only)
// ============================================================================

export enum AgentType {
  LIQUIDITY = "LIQUIDITY",
  TREASURY = "TREASURY",
  ROUTING = "ROUTING",
  RISK = "RISK",
}

export interface AgentRecommendation {
  id: string;
  agentType: AgentType;
  recommendationType: string;
  payload: Record<string, unknown>;
  reasoning: string;
  confidenceScore: number; // 0-1
  status: "PENDING" | "APPROVED" | "REJECTED" | "EXECUTED";
  intentId: string | null;
  virtualReserveId: string | null;
  createdAt: string;
}

// ============================================================================
// NETWORK HEALTH
// ============================================================================

export interface NetworkHealth {
  totalCapacity: string;
  totalAvailable: string;
  totalLocked: string;
  totalExposure: string;
  activeReserves: number;
  activeProviders: number;
  merchantContributions: number;
  countriesUnlocked: string[];
  failedRoutes24h: number;
  utilizationRate: number; // 0-1
  status: "HEALTHY" | "DEGRADED" | "CRITICAL";
}
