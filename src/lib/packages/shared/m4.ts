/**
 * @payswap/shared — Milestone 4 extensions
 * Ledger, wallets, twin tokens, payment intents, settlement, reconciliation
 */

// ============================================================================
// LEDGER
// ============================================================================

export enum LedgerAccountType {
  ASSET = "ASSET",
  LIABILITY = "LIABILITY",
  EQUITY = "EQUITY",
  REVENUE = "REVENUE",
  EXPENSE = "EXPENSE",
}

export enum EntryType {
  DEBIT = "DEBIT",
  CREDIT = "CREDIT",
}

export enum LedgerTransactionStatus {
  POSTED = "POSTED",
  PENDING = "PENDING",
  REVERSED = "REVERSED",
}

export interface LedgerEntryInfo {
  id: string;
  transactionId: string;
  accountId: string;
  entryType: EntryType;
  amount: string;
  currency: string;
  createdAt: string;
}

export interface LedgerTransactionInfo {
  id: string;
  reference: string;
  description: string;
  currency: string;
  status: LedgerTransactionStatus;
  entries: LedgerEntryInfo[];
  metadata: Record<string, unknown>;
  reversedBy: string | null;
  reverses: string | null;
  createdAt: string;
  postedAt: string | null;
}

// ============================================================================
// WALLETS
// ============================================================================

export enum WalletOwnerType {
  CUSTOMER = "CUSTOMER",
  MERCHANT = "MERCHANT",
  LIQUIDITY_PROVIDER = "LIQUIDITY_PROVIDER",
  RESERVE = "RESERVE",
  TREASURY = "TREASURY",
}

export enum AssetType {
  FIAT = "FIAT",
  TWIN_TOKEN = "TWIN_TOKEN",
  STABLECOIN = "STABLECOIN",
}

export interface WalletBalanceInfo {
  id: string;
  walletId: string;
  currency: string;
  assetType: string;
  available: string;
  pending: string;
  locked: string;
}

export interface WalletInfo {
  id: string;
  ownerId: string;
  ownerType: WalletOwnerType;
  label: string;
  isActive: boolean;
  balances: WalletBalanceInfo[];
  createdAt: string;
}

// ============================================================================
// TWIN TOKENS
// ============================================================================

export interface TwinTokenInfo {
  id: string;
  code: string; // tGHS, tNGN, tKES, tUSD, tEUR
  name: string;
  symbol: string;
  fiatBacking: string;
  decimals: number;
  totalSupply: string;
  circulatingSupply: string;
  isActive: boolean;
}

// ============================================================================
// PAYMENT INTENTS
// ============================================================================

export enum PaymentIntentType {
  PAYMENT = "PAYMENT",
  TRANSFER = "TRANSFER",
  WITHDRAWAL = "WITHDRAWAL",
  DEPOSIT = "DEPOSIT",
}

export enum PaymentIntentStatus {
  CREATED = "CREATED",
  REQUIRES_ACTION = "REQUIRES_ACTION",
  PROCESSING = "PROCESSING",
  SETTLED = "SETTLED",
  COMPLETED = "COMPLETED",
  FAILED = "FAILED",
  REVERSED = "REVERSED",
}

export const PAYMENT_INTENT_LIFECYCLE: PaymentIntentStatus[] = [
  PaymentIntentStatus.CREATED,
  PaymentIntentStatus.REQUIRES_ACTION,
  PaymentIntentStatus.PROCESSING,
  PaymentIntentStatus.SETTLED,
  PaymentIntentStatus.COMPLETED,
];

export interface PaymentIntentInfo {
  id: string;
  type: PaymentIntentType;
  status: PaymentIntentStatus;
  senderWalletId: string | null;
  recipientWalletId: string | null;
  merchantId: string | null;
  organizationId: string | null;
  amount: string;
  currency: string;
  destinationCurrency: string | null;
  destinationAmount: string | null;
  fxRate: string | null;
  settlementRouteId: string | null;
  virtualReserveId: string | null;
  reservationId: string | null;
  providerName: string | null;
  idempotencyKey: string | null;
  clientSecret: string | null;
  metadata: Record<string, unknown>;
  failureReason: string | null;
  createdAt: string;
  requiresActionAt: string | null;
  processingAt: string | null;
  settledAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
  reversedAt: string | null;
}

// ============================================================================
// SETTLEMENT
// ============================================================================

export enum SettlementStatus {
  PENDING = "PENDING",
  PROCESSING = "PROCESSING",
  SETTLED = "SETTLED",
  FAILED = "FAILED",
  REVERSED = "REVERSED",
}

export interface SettlementInfo {
  id: string;
  paymentIntentId: string;
  status: SettlementStatus;
  virtualReserveId: string | null;
  providerName: string | null;
  providerReference: string | null;
  amount: string;
  currency: string;
  steps: SettlementStep[];
  metadata: Record<string, unknown>;
  failureReason: string | null;
  createdAt: string;
  settledAt: string | null;
}

export interface SettlementStep {
  step: number;
  name: string;
  status: "SUCCESS" | "PENDING" | "FAILED";
  timestamp: string;
  details?: Record<string, unknown>;
}

// ============================================================================
// RECONCILIATION
// ============================================================================

export enum ReconciliationStatus {
  MATCHED = "MATCHED",
  MISMATCHED = "MISMATCHED",
  MISSING = "MISSING",
  DUPLICATE = "DUPLICATE",
}

export interface ReconciliationResult {
  id: string;
  settlementId: string | null;
  providerReference: string | null;
  providerName: string;
  status: ReconciliationStatus;
  expectedAmount: string | null;
  actualAmount: string | null;
  discrepancies: Record<string, unknown>;
  reconciledAt: string | null;
}

// ============================================================================
// EXECUTION PROVIDERS
// ============================================================================

export interface PaymentExecutionRequest {
  amount: string;
  currency: string;
  destination: string;
  reference: string;
  metadata?: Record<string, unknown>;
}

export interface PaymentExecutionResult {
  providerName: string;
  providerReference: string;
  status: "PENDING" | "PROCESSING" | "SUCCEEDED" | "FAILED";
  amount: string;
  currency: string;
  details: Record<string, unknown>;
}

export interface PayoutExecutionRequest {
  amount: string;
  currency: string;
  recipient: string;
  recipientType: "bank_account" | "mobile_money" | "wallet";
  reference: string;
  metadata?: Record<string, unknown>;
}

export interface PayoutExecutionResult {
  providerName: string;
  providerReference: string;
  status: "PENDING" | "PROCESSING" | "SUCCEEDED" | "FAILED";
  amount: string;
  currency: string;
  details: Record<string, unknown>;
}
