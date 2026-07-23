/**
 * @payswap/sdk — Milestone 2 expansion
 *
 * Supports: payments, transfers, payouts, wallets, balance, webhooks,
 * cross-border quotes, reserve status, liquidity estimation, merchant onboarding.
 */

import { ApiResponse } from "../shared";

export interface PaySwapConfig {
  apiKey: string;
  baseUrl?: string;
  environment?: "LIVE" | "TEST";
}

export class PaySwapClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(config: PaySwapConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl ?? "/api/v1";
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.apiKey}`,
      ...(options.headers as Record<string, string>),
    };
    const res = await fetch(url, { ...options, headers });
    return (await res.json()) as ApiResponse<T>;
  }

  // === Existing (M1) ===
  intents = {
    create: (data: unknown) => this.request("/intents", { method: "POST", body: JSON.stringify(data) }),
    list: () => this.request("/intents"),
    get: (id: string) => this.request(`/intents/${id}`),
  };

  organizations = {
    list: () => this.request("/organizations"),
    get: (id: string) => this.request(`/organizations/${id}`),
  };

  apiKeys = {
    list: () => this.request("/api-keys"),
    create: (data: unknown) => this.request("/api-keys", { method: "POST", body: JSON.stringify(data) }),
  };

  health = { check: () => this.request("/health") };

  // === M2: Merchants ===
  merchants = {
    list: (status?: string) => this.request(`/merchants${status ? `?status=${status}` : ""}`),
    get: (id: string) => this.request(`/merchants/${id}`),
    onboard: (data: unknown) => this.request("/merchants", { method: "POST", body: JSON.stringify(data) }),
    verify: (id: string, level: string) => this.request(`/merchants/${id}`, { method: "PATCH", body: JSON.stringify({ action: "verify", verificationLevel: level }) }),
    suspend: (id: string, reason: string) => this.request(`/merchants/${id}`, { method: "PATCH", body: JSON.stringify({ action: "suspend", reason }) }),
    updatePreferences: (id: string, prefs: Record<string, unknown>) => this.request(`/merchants/${id}`, { method: "PATCH", body: JSON.stringify({ action: "update_preferences", ...prefs }) }),
  };

  // === M2: Liquidity Providers ===
  liquidityProviders = {
    list: (status?: string) => this.request(`/liquidity-providers${status ? `?status=${status}` : ""}`),
    get: (id: string) => this.request(`/liquidity-providers/${id}`),
    create: (data: unknown) => this.request("/liquidity-providers", { method: "POST", body: JSON.stringify(data) }),
    dashboard: (id: string) => this.request(`/liquidity-providers/${id}/dashboard`),
    health: (id: string) => this.request(`/liquidity-providers/${id}/health`),
    verify: (id: string, data: { verificationType: string; providerName?: string; currency?: string; amount?: string }) => this.request(`/liquidity-providers/${id}/verify`, { method: "POST", body: JSON.stringify(data) }),
  };

  // === M2: Reserves ===
  reserves = {
    list: (currency?: string) => this.request(`/reserves${currency ? `?currency=${currency}` : ""}`),
    create: (data: unknown) => this.request("/reserves", { method: "POST", body: JSON.stringify(data) }),
    select: (data: { currency: string; amount: string; prioritize?: string }) => this.request("/reserves/select", { method: "POST", body: JSON.stringify(data) }),
  };

  // === M2: Countries ===
  countries = {
    list: () => this.request("/countries"),
    enable: (country: string) => this.request("/countries", { method: "POST", body: JSON.stringify({ country, action: "enable" }) }),
  };

  // === M2: Cross-Border Quotes ===
  quotes = {
    create: (data: unknown) => this.request("/cross-border/quote", { method: "POST", body: JSON.stringify(data) }),
    list: () => this.request("/cross-border/quote"),
  };

  // === M2: Sandbox Simulation ===
  sandbox = {
    simulate: (data: unknown) => this.request("/sandbox/simulate", { method: "POST", body: JSON.stringify(data) }),
    list: () => this.request("/sandbox/simulate"),
    get: (id: string) => this.request(`/sandbox/${id}`),
  };

  // === M3: Virtual Reserve Network ===
  reserveNetwork = {
    health: () => this.request("/reserve-network/health"),
    capacity: (currency: string) => this.request(`/reserve-network/capacity?currency=${currency}`),
    list: () => this.request("/reserve-network"),
    rank: (data: { currency: string; amount: string; preference?: string; fxRate?: number }) => this.request("/reserve-network/rank", { method: "POST", body: JSON.stringify(data) }),
    reserve: (data: { virtualReserveId: string; amount: string; currency: string; intentId?: string; ttlMinutes?: number }) => this.request("/reserve-network/reserve", { method: "POST", body: JSON.stringify(data) }),
    release: (data: { reservationId: string; action?: "release" | "use" | "fail"; reason?: string }) => this.request("/reserve-network/release", { method: "POST", body: JSON.stringify(data) }),
    getReservation: (id: string) => this.request(`/reserve-network/reservations/${id}`),
  };

  merchant = {
    reserveContribution: (data: { merchantId: string; currency: string; percentage: number; amount: string }) => this.request("/merchant-reserves/contribute", { method: "POST", body: JSON.stringify(data) }),
    listContributions: () => this.request("/merchant-reserves"),
    getContribution: (id: string) => this.request(`/merchant-reserves/${id}`),
    contributionOverview: () => this.request("/merchant-reserves?overview=true"),
  };

  settlementNetwork = {
    graph: () => this.request("/settlement-network/graph"),
    searchRoute: (data: { originCountry: string; destinationCountry: string; sourceCurrency: string; destinationCurrency: string; amount: string; preference?: string }) => this.request("/settlement-network/routes", { method: "POST", body: JSON.stringify(data) }),
  };

  ai = {
    listRecommendations: (agentType?: string) => this.request(`/ai-recommendations${agentType ? `?agentType=${agentType}` : ""}`),
    createRecommendation: (data: Record<string, unknown>) => this.request("/ai-recommendations", { method: "POST", body: JSON.stringify(data) }),
  };

  // === M4: Payment Network Core ===
  paymentIntents = {
    create: (data: { type: string; amount: string; currency: string; senderWalletId?: string; recipientWalletId?: string; merchantId?: string; idempotencyKey?: string; metadata?: Record<string, unknown> }) => this.request("/payment-intents", { method: "POST", body: JSON.stringify(data) }),
    list: (status?: string) => this.request(`/payment-intents${status ? `?status=${status}` : ""}`),
    get: (id: string) => this.request(`/payment-intents/${id}`),
    settle: (id: string, data: { providerName?: string; originCountry?: string; destinationCountry?: string }) => this.request(`/payment-intents/${id}/settle`, { method: "POST", body: JSON.stringify(data) }),
  };

  wallets = {
    list: () => this.request("/wallets"),
    get: (id: string) => this.request(`/wallets/${id}`),
    create: (data: { ownerId: string; ownerType: string; label?: string }) => this.request("/wallets", { method: "POST", body: JSON.stringify(data) }),
    balances: (id: string) => this.request(`/wallets/${id}/balances`),
    transactions: (id: string) => this.request(`/wallets/${id}/transactions`),
    credit: (id: string, data: { currency: string; amount: string; reference: string; description?: string }) => this.request(`/wallets/${id}/balances`, { method: "POST", body: JSON.stringify({ action: "credit", ...data }) }),
    debit: (id: string, data: { currency: string; amount: string; reference: string; description?: string }) => this.request(`/wallets/${id}/balances`, { method: "POST", body: JSON.stringify({ action: "debit", ...data }) }),
  };

  transfers = {
    create: (data: { senderWalletId: string; recipientWalletId: string; amount: string; currency: string; idempotencyKey?: string }) => this.request("/transfers", { method: "POST", body: JSON.stringify(data) }),
  };

  payouts = {
    create: (data: { senderWalletId: string; amount: string; currency: string; recipient: string; recipientType?: string; providerName?: string; idempotencyKey?: string }) => this.request("/payouts", { method: "POST", body: JSON.stringify(data) }),
  };

  balances = {
    list: () => this.request("/balances"),
  };

  transactions = {
    list: (status?: string) => this.request(`/transactions${status ? `?status=${status}` : ""}`),
  };

  twinTokens = {
    list: () => this.request("/twin-tokens"),
    supplyStats: () => this.request("/twin-tokens?stats=true"),
    deposit: (data: { walletId: string; currency: string; amount: string; reference?: string }) => this.request("/twin-tokens", { method: "POST", body: JSON.stringify({ action: "deposit", ...data }) }),
    withdraw: (data: { walletId: string; currency: string; amount: string; reference?: string }) => this.request("/twin-tokens", { method: "POST", body: JSON.stringify({ action: "withdraw", ...data }) }),
  };

  ledger = {
    list: () => this.request("/ledger"),
    verify: () => this.request("/ledger?verify=true"),
    getTransaction: (id: string) => this.request(`/ledger/transactions/${id}`),
    reverseTransaction: (id: string, reason: string) => this.request(`/ledger/transactions/${id}`, { method: "POST", body: JSON.stringify({ reason }) }),
  };

  settlements = {
    list: () => this.request("/settlements"),
    get: (id: string) => this.request(`/settlements/${id}`),
    stats: () => this.request("/settlements?stats=true"),
  };

  reconciliation = {
    list: (status?: string) => this.request(`/reconciliation${status ? `?status=${status}` : ""}`),
    stats: () => this.request("/reconciliation?stats=true"),
    reconcile: (settlementId: string) => this.request("/reconciliation", { method: "POST", body: JSON.stringify({ settlementId }) }),
    sweep: () => this.request("/reconciliation", { method: "POST", body: JSON.stringify({ sweep: true }) }),
  };

  // === M5: Network Activation Layer ===
  communityProviders = {
    list: (country?: string, status?: string) => this.request(`/community-providers${country ? `?country=${country}` : ""}${status ? `${country ? "&" : "?"}status=${status}` : ""}`),
    get: (id: string) => this.request(`/community-providers/${id}`),
    apply: (data: { country: string; communityName: string; operatingRegion: string; organizationId?: string; providerType?: string }) => this.request("/community-providers", { method: "POST", body: JSON.stringify(data) }),
    lockCollateral: (id: string, data: { amount: string; currency: string; network?: string }) => this.request(`/community-providers/${id}/collateral`, { method: "POST", body: JSON.stringify(data) }),
    activate: (id: string) => this.request(`/community-providers/${id}/activate`, { method: "POST" }),
    capacity: (id: string) => this.request(`/community-providers/${id}/capacity`),
    startVerification: (id: string) => this.request(`/community-providers/${id}`, { method: "PATCH", body: JSON.stringify({ action: "start_verification" }) }),
    completeVerification: (id: string, verificationLevel: string) => this.request(`/community-providers/${id}`, { method: "PATCH", body: JSON.stringify({ action: "complete_verification", verificationLevel }) }),
  };

  collateral = {
    lock: (data: { providerId: string; amount: string; currency: string; network?: string }) => this.request("/collateral/lock", { method: "POST", body: JSON.stringify(data) }),
    release: (data: { providerId: string; amount: string; currency: string; network?: string }) => this.request("/collateral/release", { method: "POST", body: JSON.stringify(data) }),
  };

  network = {
    countries: () => this.request("/network/countries"),
    country: (code: string) => this.request(`/network/countries/${code}`),
    stats: () => this.request("/network/countries?stats=true"),
    applyCommunity: (data: { country: string; communityName: string; operatingRegion: string; organizationId?: string }) => this.request("/network/community/apply", { method: "POST", body: JSON.stringify(data) }),
    activateCommunity: (id: string) => this.request(`/network/community/${id}/activate`, { method: "POST" }),
    expansion: () => this.request("/network/expansion"),
    expansionRecommend: () => this.request("/network/expansion?recommend=true"),
  };

  reputation = {
    list: (entityType?: string) => this.request(`/reputation${entityType ? `?entityType=${entityType}` : ""}`),
    getOrCreate: (entityType: string, entityId: string) => this.request("/reputation", { method: "POST", body: JSON.stringify({ action: "get_or_create", entityType, entityId }) }),
    recordSuccess: (entityType: string, entityId: string, settlementSpeedScore: number) => this.request("/reputation", { method: "POST", body: JSON.stringify({ action: "record_success", entityType, entityId, settlementSpeedScore }) }),
    recordFraud: (entityType: string, entityId: string, fraudScoreIncrease: number) => this.request("/reputation", { method: "POST", body: JSON.stringify({ action: "record_fraud", entityType, entityId, fraudScoreIncrease }) }),
  };

  settlementAccounts = {
    list: (communityProviderId?: string) => this.request(`/settlement-accounts${communityProviderId ? `?communityProviderId=${communityProviderId}` : ""}`),
    connect: (data: { communityProviderId?: string; provider: string; accountReference: string; currency: string; country: string; availableBalance?: string }) => this.request("/settlement-accounts", { method: "POST", body: JSON.stringify({ action: "connect", ...data }) }),
    verify: (accountId: string, verifiedBalance: string) => this.request("/settlement-accounts", { method: "POST", body: JSON.stringify({ action: "verify", accountId, verifiedBalance }) }),
  };

  // === M6: Cryptoeconomic Security ===
  escrow = {
    list: () => this.request("/escrow"),
    get: (id: string) => this.request(`/escrow/${id}`),
    deposit: (data: { providerId: string; currency: string; totalAmount: string; operationalPercentage?: number; collateralRatio?: number; network?: string }) => this.request("/escrow", { method: "POST", body: JSON.stringify(data) }),
    freeze: (id: string, reason: string) => this.request(`/escrow/${id}/freeze`, { method: "POST", body: JSON.stringify({ reason }) }),
    slash: (id: string, percentage: number, reason: string) => this.request(`/escrow/${id}/slash`, { method: "POST", body: JSON.stringify({ percentage, reason }) }),
    release: (id: string) => this.request(`/escrow/${id}/release`, { method: "POST" }),
  };

  exposure = {
    list: () => this.request("/exposure"),
    get: (providerId: string) => this.request(`/exposure?providerId=${providerId}`),
  };

  guarantees = {
    list: (providerId?: string) => this.request(`/guarantees${providerId ? `?providerId=${providerId}` : ""}`),
    get: (id: string) => this.request(`/guarantees/${id}`),
    create: (data: { providerId: string; escrowId: string; amount: string; currency: string; paymentIntentId?: string; ttlMinutes?: number }) => this.request("/guarantees", { method: "POST", body: JSON.stringify(data) }),
    settle: (id: string) => this.request(`/guarantees/${id}/settle`, { method: "POST" }),
    makeClaimable: (id: string, fraudIncidentId: string) => this.request(`/guarantees/${id}/settle`, { method: "PATCH", body: JSON.stringify({ fraudIncidentId }) }),
  };

  fraud = {
    list: (providerId?: string) => this.request(`/fraud${providerId ? `?providerId=${providerId}` : ""}`),
    get: (id: string) => this.request(`/fraud/${id}`),
    report: (data: { providerId: string; fraudType: string; severity?: string; description: string; confidence?: number; affectedUsers?: number; estimatedLoss?: string; evidence?: { type: string; description: string }[] }) => this.request("/fraud", { method: "POST", body: JSON.stringify(data) }),
    confirm: (id: string) => this.request(`/fraud/${id}`, { method: "PATCH", body: JSON.stringify({ action: "confirm" }) }),
    resolve: (id: string) => this.request(`/fraud/${id}`, { method: "PATCH", body: JSON.stringify({ action: "resolve" }) }),
    evidence: (id: string) => this.request(`/fraud/${id}/evidence`),
  };

  slashing = {
    list: (providerId?: string) => this.request(`/slashing${providerId ? `?providerId=${providerId}` : ""}`),
    execute: (data: { providerId: string; action: string; reason: string; slashPercentage?: number; escrowId?: string; fraudIncidentId?: string }) => this.request("/slashing", { method: "POST", body: JSON.stringify(data) }),
  };

  claims = {
    list: (providerId?: string, status?: string) => this.request(`/claims${providerId ? `?providerId=${providerId}` : ""}${status ? `${providerId ? "&" : "?"}status=${status}` : ""}`),
    get: (id: string) => this.request(`/claims/${id}`),
    create: (data: { providerId: string; affectedUserId: string; amount: string; currency: string; fraudIncidentId?: string }) => this.request("/claims", { method: "POST", body: JSON.stringify(data) }),
    pay: (id: string) => this.request(`/claims/${id}`, { method: "POST", body: JSON.stringify({}) }),
    reject: (id: string, reason: string) => this.request(`/claims/${id}?action=reject`, { method: "POST", body: JSON.stringify({ reason }) }),
  };

  insurance = {
    list: () => this.request("/insurance"),
    stats: () => this.request("/insurance?stats=true"),
    contribute: (data: { currency: string; amount: string; source: string; sourceId?: string; description?: string }) => this.request("/insurance", { method: "POST", body: JSON.stringify(data) }),
  };

  appeals = {
    list: (providerId?: string) => this.request(`/appeals${providerId ? `?providerId=${providerId}` : ""}`),
    get: (id: string) => this.request(`/appeals/${id}`),
    open: (data: { providerId: string; reason: string; slashingEventId?: string; escrowId?: string; evidence?: Record<string, unknown> }) => this.request("/appeals", { method: "POST", body: JSON.stringify(data) }),
    review: (id: string, reviewedBy: string) => this.request(`/appeals/${id}`, { method: "PATCH", body: JSON.stringify({ action: "review", reviewedBy }) }),
    approve: (id: string, reviewNotes: string, resolution: string) => this.request(`/appeals/${id}`, { method: "PATCH", body: JSON.stringify({ action: "approve", reviewNotes, resolution }) }),
    reject: (id: string, reviewNotes: string) => this.request(`/appeals/${id}`, { method: "PATCH", body: JSON.stringify({ action: "reject", reviewNotes }) }),
  };

  // === M7: Payment Rails, Checkout, Deposits, Withdrawals ===
  paymentRails = {
    list: (country?: string, currency?: string) => this.request(`/payment-rails${country ? `?country=${country}${currency ? `&currency=${currency}` : ""}` : ""}`),
    get: (name: string) => this.request(`/payment-rails/${name}`),
  };

  deposits = {
    list: (userId?: string) => this.request(`/deposits${userId ? `?userId=${userId}` : ""}`),
    create: (data: { userId: string; walletId: string; amount: string; currency: string; country: string; paymentMethod?: string; providerName?: string; idempotencyKey?: string }) => this.request("/deposits", { method: "POST", body: JSON.stringify(data) }),
    confirm: (id: string, providerReference: string) => this.request(`/deposits/${id}/confirm`, { method: "POST", body: JSON.stringify({ providerReference }) }),
  };

  withdrawals = {
    list: (userId?: string) => this.request(`/withdrawals${userId ? `?userId=${userId}` : ""}`),
    create: (data: { userId: string; walletId: string; amount: string; currency: string; country: string; payoutMethod: string; recipientAccount: string; recipientName?: string; providerName?: string; idempotencyKey?: string }) => this.request("/withdrawals", { method: "POST", body: JSON.stringify(data) }),
    execute: (id: string) => this.request(`/withdrawals/${id}/execute`, { method: "POST" }),
  };

  checkout = {
    listSessions: (merchantId?: string) => this.request(`/checkout/sessions${merchantId ? `?merchantId=${merchantId}` : ""}`),
    getSession: (id: string) => this.request(`/checkout/sessions/${id}`),
    createSession: (data: { merchantId: string; amount: string; currency: string; country: string; description?: string; customerEmail?: string; allowedMethods?: string[]; successUrl?: string; cancelUrl?: string; idempotencyKey?: string }) => this.request("/checkout/sessions", { method: "POST", body: JSON.stringify(data) }),
    pay: (id: string, data: { paymentMethod: string; providerName?: string }) => this.request(`/checkout/sessions/${id}/pay`, { method: "POST", body: JSON.stringify(data) }),
  };

  paymentLinks = {
    list: (merchantId?: string) => this.request(`/payment-links${merchantId ? `?merchantId=${merchantId}` : ""}`),
    get: (id: string) => this.request(`/payment-links/${id}`),
    create: (data: { merchantId: string; name: string; amount: string; currency: string; country: string; description?: string }) => this.request("/payment-links", { method: "POST", body: JSON.stringify(data) }),
  };

  refunds = {
    list: (merchantId?: string) => this.request(`/refunds${merchantId ? `?merchantId=${merchantId}` : ""}`),
    create: (data: { amount: string; currency: string; reason?: string; paymentIntentId?: string; checkoutSessionId?: string; merchantId?: string }) => this.request("/refunds", { method: "POST", body: JSON.stringify(data) }),
    process: (id: string) => this.request(`/refunds/${id}/process`, { method: "POST" }),
  };

  // === M8: Blockchain Settlement ===
  blockchain = {
    overview: () => this.request("/blockchain?stats=true"),
    networks: () => this.request("/blockchain/networks"),
    providers: () => this.request("/blockchain"),
    wallets: {
      list: (ownerId?: string) => this.request(`/blockchain/wallets${ownerId ? `?ownerId=${ownerId}` : ""}`),
      get: (id: string) => this.request(`/blockchain/wallets/${id}`),
      create: (data: { network?: string; ownerId: string; ownerType: string; paySwapWalletId?: string; custodyType?: string }) => this.request("/blockchain/wallets", { method: "POST", body: JSON.stringify(data) }),
    },
    transactions: {
      list: (network?: string, type?: string) => this.request(`/blockchain/transactions${network ? `?network=${network}` : ""}${type ? `${network ? "&" : "?"}type=${type}` : ""}`),
      get: (txHash: string) => this.request(`/blockchain/transactions/${txHash}`),
    },
    settlements: {
      create: (data: { from: string; to: string; assetCode: string; amount: string; network?: string; paymentIntentId?: string }) => this.request("/blockchain/settlements", { method: "POST", body: JSON.stringify(data) }),
    },
    assets: {
      list: () => this.request("/blockchain/assets"),
    },
    collateral: {
      lock: (data: { providerId: string; assetCode: string; amount: string; ratio?: number; network?: string }) => this.request("/blockchain/collateral", { method: "POST", body: JSON.stringify(data) }),
    },
    mint: (data: { tokenCode: string; amount: string; recipientAddress: string; network?: string; depositIntentId?: string }) => this.request("/tokens/mint", { method: "POST", body: JSON.stringify(data) }),
    burn: (data: { tokenCode: string; amount: string; sourceAddress: string; network?: string; withdrawalIntentId?: string }) => this.request("/tokens/burn", { method: "POST", body: JSON.stringify(data) }),
  };

  // === Convenience aliases (future-proofing) ===
  payments = this.paymentIntents;
  webhooks = {
    list: () => this.request("/merchants"),
  };
}

export const PaySwap = PaySwapClient;
export default PaySwap;
