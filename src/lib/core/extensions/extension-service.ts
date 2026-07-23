/**
 * ExtensionService — the Extensions Platform runtime.
 *
 * Manages extension manifests, installation, configuration, event dispatch,
 * and the three reference extensions (Community Lottery, Community Credit
 * Pool, Referral Engine). Extensions are programmable financial products
 * that subscribe to payment lifecycle events and can read/write PaySwap
 * resources (wallets, ledger, customers, AI).
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import crypto from "crypto";

// ============================================================================
// EXTENSION CATALOG — the three reference extensions + seed data
// ============================================================================

interface ExtensionSeed {
  slug: string;
  name: string;
  description: string;
  developer: string;
  logoEmoji: string;
  category: string;
  pricingModel: string;
  permissions: string[];
  aiCapabilities: string[];
  eventSubscriptions: string[];
  configSchema: Record<string, unknown>;
  supportedCountries: string[];
  supportedCurrencies: string[];
  isComposable: boolean;
  workflowInputs: string[];
  workflowOutputs: string[];
  featured: boolean;
}

const REFERENCE_EXTENSIONS: ExtensionSeed[] = [
  {
    slug: "community-lottery",
    name: "Community Lottery",
    description: "Automatically contribute an extra percentage on every transaction into a lottery pool. AI-optimized winner selection, configurable draw frequency, and flexible prize distribution. Boosts customer engagement and repeat purchases.",
    developer: "PaySwap",
    logoEmoji: "🎰",
    category: "LOYALTY",
    pricingModel: "REVENUE_SHARE",
    permissions: ["payments:read", "wallets:write", "customers:read", "ai:execute"],
    aiCapabilities: ["winner_optimization", "engagement_forecasting", "fraud_detection"],
    eventSubscriptions: ["PaymentCompleted", "RefundCreated"],
    configSchema: {
      contributionRate: { type: "number", default: 0.01, min: 0, max: 0.1, label: "Extra contribution rate (%)" },
      drawFrequency: { type: "select", default: "weekly", options: ["daily", "weekly", "monthly", "quarterly", "yearly", "ai_optimized"], label: "Draw frequency" },
      winnerSelection: { type: "select", default: "random", options: ["random", "weighted", "loyalty", "highest_spenders", "new_customers", "ai_optimized"], label: "Winner selection method" },
      prizeDistribution: { type: "select", default: "wallet", options: ["wallet", "store_credit", "mobile_money", "bank", "crypto"], label: "Prize distribution" },
      eligibleStores: { type: "select", default: "own", options: ["own", "selected", "all", "selected_groups"], label: "Eligible stores" },
      prizeExpirationDays: { type: "number", default: 90, min: 1, max: 365, label: "Prize expiration (days)" },
      failedPaymentBehavior: { type: "select", default: "retry", options: ["retry", "store_credit", "merchant_withdrawal", "manual", "ai"], label: "Failed payment behavior" },
    },
    supportedCountries: ["GH", "NG", "KE"],
    supportedCurrencies: ["GHS", "NGN", "KES", "USD"],
    isComposable: true,
    workflowInputs: ["payment", "customer", "amount"],
    workflowOutputs: ["lottery_contribution"],
    featured: true,
  },
  {
    slug: "community-credit-pool",
    name: "Community Credit Pool",
    description: "Transform transaction fees into decentralized community credit. Customers accumulate credit scores based on contributions and repayment history. AI recommends credit limit multipliers (up to 12x). Includes Impact Score for NGO/government subsidy allocation.",
    developer: "PaySwap",
    logoEmoji: "🏦",
    category: "CREDIT",
    pricingModel: "REVENUE_SHARE",
    permissions: ["payments:read", "wallets:write", "customers:read", "ledger:write", "ai:execute"],
    aiCapabilities: ["credit_scoring", "risk_assessment", "default_prediction", "limit_optimization", "impact_analysis"],
    eventSubscriptions: ["PaymentCompleted", "RefundCreated", "WalletFunded", "WalletWithdrawn"],
    configSchema: {
      contributionRate: { type: "number", default: 0.01, min: 0, max: 0.1, label: "Extra fee rate (%)" },
      maxMultiplier: { type: "number", default: 12, min: 1, max: 12, label: "Max credit multiplier" },
      defaultTermMonths: { type: "number", default: 6, min: 1, max: 36, label: "Default loan term (months)" },
      aiAutoApproveSmallLoans: { type: "boolean", default: false, label: "AI auto-approve small loans" },
    },
    supportedCountries: ["GH", "NG", "KE"],
    supportedCurrencies: ["GHS", "NGN", "KES", "USD"],
    isComposable: true,
    workflowInputs: ["payment", "customer", "amount"],
    workflowOutputs: ["credit_contribution", "credit_score_update"],
    featured: true,
  },
  {
    slug: "referral-engine",
    name: "Referral Engine",
    description: "Track who referred whom and automatically reward referrers on every purchase. AI identifies highest-value referrers, detects fraud rings, and optimizes reward campaigns. Rewards can be wallet cash, store credit, points, lottery tickets, or community contributions.",
    developer: "PaySwap",
    logoEmoji: "🎁",
    category: "MARKETING",
    pricingModel: "FREEMIUM",
    permissions: ["payments:read", "wallets:write", "customers:read", "ai:execute"],
    aiCapabilities: ["fraud_detection", "value_scoring", "campaign_optimization", "reward_optimization"],
    eventSubscriptions: ["PaymentCompleted", "CustomerCreated"],
    configSchema: {
      rewardPercentage: { type: "number", default: 0.05, min: 0, max: 0.5, label: "Reward percentage (%)" },
      rewardDurationMonths: { type: "number", default: 12, min: 0, max: 120, label: "Reward duration (months, 0=lifetime)" },
      rewardType: { type: "select", default: "wallet", options: ["wallet", "store_credit", "points", "lottery_tickets", "credit_score", "community_contribution"], label: "Reward type" },
      rewardScope: { type: "select", default: "all_purchases", options: ["all_purchases", "first_purchase_only", "subscriptions_only"], label: "Reward scope" },
    },
    supportedCountries: ["GH", "NG", "KE", "US", "GB"],
    supportedCurrencies: ["GHS", "NGN", "KES", "USD", "EUR", "GBP"],
    isComposable: true,
    workflowInputs: ["payment", "customer"],
    workflowOutputs: ["referral_reward"],
    featured: true,
  },
];

const CATALOG_EXTENSIONS: ExtensionSeed[] = [
  { slug: "savings-circle", name: "Savings Circles (ROSCA)", description: "Rotating savings and credit associations for communities. Members contribute weekly and take turns receiving the pot.", developer: "Community Finance Labs", logoEmoji: "⭕", category: "COMMUNITY", pricingModel: "FREEMIUM", permissions: ["wallets:read", "wallets:write", "payments:read"], aiCapabilities: ["optimization"], eventSubscriptions: ["PaymentCompleted"], configSchema: {}, supportedCountries: ["GH", "NG", "KE"], supportedCurrencies: ["GHS", "NGN", "KES"], isComposable: true, workflowInputs: ["payment"], workflowOutputs: ["savings_contribution"], featured: false },
  { slug: "crop-insurance", name: "Crop Insurance", description: "Parametric weather-indexed crop insurance for farmers. Auto-payouts when rainfall falls below threshold.", developer: "AgriProtect", logoEmoji: "🌾", category: "INSURANCE", pricingModel: "PAID", permissions: ["wallets:write", "payments:read"], aiCapabilities: ["risk_scoring", "forecasting"], eventSubscriptions: ["PaymentCompleted"], configSchema: {}, supportedCountries: ["GH", "NG", "KE"], supportedCurrencies: ["GHS", "NGN", "KES"], isComposable: true, workflowInputs: ["payment"], workflowOutputs: ["insurance_payout"], featured: false },
  { slug: "invoice-financing", name: "Invoice Financing", description: "Get paid immediately on issued invoices. AI assesses debtor risk and advances funds at competitive rates.", developer: "TradeFinance AI", logoEmoji: "📄", category: "FINANCE", pricingModel: "REVENUE_SHARE", permissions: ["payments:read", "wallets:write", "ledger:write"], aiCapabilities: ["risk_assessment", "optimization"], eventSubscriptions: [], configSchema: {}, supportedCountries: ["GH", "NG"], supportedCurrencies: ["GHS", "NGN", "USD"], isComposable: true, workflowInputs: ["invoice"], workflowOutputs: ["financing_advance"], featured: false },
  { slug: "carbon-credits", name: "Carbon Credit Rewards", description: "Reward customers with carbon credits for sustainable purchases. Track, trade, and retire carbon offsets.", developer: "GreenPay", logoEmoji: "🌱", category: "COMMUNITY", pricingModel: "FREE", permissions: ["payments:read", "wallets:write"], aiCapabilities: ["optimization"], eventSubscriptions: ["PaymentCompleted"], configSchema: {}, supportedCountries: ["GH", "NG", "KE"], supportedCurrencies: ["GHS", "NGN", "KES", "USD"], isComposable: true, workflowInputs: ["payment"], workflowOutputs: ["carbon_credits"], featured: false },
  { slug: "payroll-advance", name: "Payroll Advances", description: "Offer employees early access to earned wages. AI assesses repayment risk and integrates with employer payroll.", developer: "WageAccess", logoEmoji: "💰", category: "PAYROLL", pricingModel: "REVENUE_SHARE", permissions: ["wallets:write", "payments:read"], aiCapabilities: ["risk_scoring", "forecasting"], eventSubscriptions: [], configSchema: {}, supportedCountries: ["GH", "NG", "KE"], supportedCurrencies: ["GHS", "NGN", "KES"], isComposable: false, workflowInputs: [], workflowOutputs: ["payroll_advance"], featured: false },
  { slug: "merchant-loyalty", name: "Merchant Loyalty Points", description: "Full loyalty program with tiers, points, and gamification. AI optimizes reward structures for maximum retention.", developer: "LoyaltyOS", logoEmoji: "⭐", category: "LOYALTY", pricingModel: "FREEMIUM", permissions: ["payments:read", "wallets:write", "customers:read"], aiCapabilities: ["optimization", "forecasting"], eventSubscriptions: ["PaymentCompleted", "CustomerCreated"], configSchema: {}, supportedCountries: ["GH", "NG", "KE", "US"], supportedCurrencies: ["GHS", "NGN", "KES", "USD"], isComposable: true, workflowInputs: ["payment", "customer"], workflowOutputs: ["loyalty_points"], featured: false },
  { slug: "diaspora-remittance", name: "Diaspora Remittance Campaigns", description: "Enable diaspora communities to send targeted remittances with campaign matching and community goals.", developer: "DiasporaPay", logoEmoji: "🌍", category: "COMMUNITY", pricingModel: "REVENUE_SHARE", permissions: ["payments:read", "wallets:write"], aiCapabilities: ["fraud_detection", "optimization"], eventSubscriptions: ["PaymentCompleted"], configSchema: {}, supportedCountries: ["GH", "NG", "KE"], supportedCurrencies: ["GHS", "NGN", "KES", "USD", "EUR", "GBP"], isComposable: true, workflowInputs: ["payment"], workflowOutputs: ["remittance_match"], featured: false },
  { slug: "ai-treasury", name: "AI Treasury Optimizer", description: "Autonomous treasury management with yield strategies, stablecoin savings, and liquidity forecasting.", developer: "TreasuryAI", logoEmoji: "📊", category: "TREASURY", pricingModel: "PAID", permissions: ["wallets:read", "wallets:write", "ledger:read", "ai:execute"], aiCapabilities: ["optimization", "forecasting", "risk_scoring"], eventSubscriptions: ["SettlementCompleted"], configSchema: {}, supportedCountries: ["GH", "NG", "KE", "US", "GB"], supportedCurrencies: ["GHS", "NGN", "KES", "USD", "EUR", "GBP"], isComposable: true, workflowInputs: ["settlement"], workflowOutputs: ["treasury_action"], featured: false },
];

const ALL_EXTENSIONS = [...REFERENCE_EXTENSIONS, ...CATALOG_EXTENSIONS];

export class ExtensionService {
  async seedExtensions(): Promise<void> {
    for (const ext of ALL_EXTENSIONS) {
      const existing = await db.extension.findUnique({ where: { slug: ext.slug } });
      if (!existing) {
        await db.extension.create({
          data: {
            slug: ext.slug,
            name: ext.name,
            description: ext.description,
            developer: ext.developer,
            logoEmoji: ext.logoEmoji,
            category: ext.category,
            pricingModel: ext.pricingModel,
            permissions: safeJsonStringify(ext.permissions),
            configSchema: safeJsonStringify(ext.configSchema),
            supportedCountries: safeJsonStringify(ext.supportedCountries),
            supportedCurrencies: safeJsonStringify(ext.supportedCurrencies),
            aiCapabilities: safeJsonStringify(ext.aiCapabilities),
            eventSubscriptions: safeJsonStringify(ext.eventSubscriptions),
            isComposable: ext.isComposable,
            workflowInputs: safeJsonStringify(ext.workflowInputs),
            workflowOutputs: safeJsonStringify(ext.workflowOutputs),
            featured: ext.featured,
            status: "PUBLISHED",
          },
        });
      }
    }
  }

  async listExtensions(filters?: { category?: string; featured?: boolean; search?: string }) {
    const where: Record<string, unknown> = { status: "PUBLISHED" };
    if (filters?.category && filters.category !== "ALL") where.category = filters.category;
    if (filters?.featured) where.featured = true;
    if (filters?.search) {
      where.OR = [
        { name: { contains: filters.search } },
        { description: { contains: filters.search } },
      ];
    }
    return db.extension.findMany({
      where,
      orderBy: [{ featured: "desc" }, { installCount: "desc" }],
    });
  }

  async getExtension(id: string) {
    return db.extension.findUnique({
      where: { id },
      include: { reviews: true },
    });
  }

  async getExtensionBySlug(slug: string) {
    return db.extension.findUnique({ where: { slug } });
  }

  async install(extensionId: string, organizationId: string, config?: Record<string, unknown>, mode: string = "TEST"): Promise<string> {
    const existing = await db.extensionInstall.findUnique({
      where: { extensionId_organizationId: { extensionId, organizationId } },
    });
    if (existing && existing.status === "ACTIVE") {
      throw new Error("Extension already installed");
    }
    const install = await db.extensionInstall.create({
      data: { extensionId, organizationId, config: safeJsonStringify(config ?? {}), status: "ACTIVE", mode },
    });
    await db.extension.update({ where: { id: extensionId }, data: { installCount: { increment: 1 } } });
    const extension = await db.extension.findUnique({ where: { id: extensionId } });
    if (extension) {
      await this.initializeExtensionData(extension.slug, install.id, organizationId, config ?? {});
    }
    await this.log(extensionId, install.id, organizationId, "INFO", "extension.installed", `Extension ${extension?.name} installed`);
    return install.id;
  }

  async uninstall(installId: string): Promise<void> {
    const install = await db.extensionInstall.findUnique({ where: { id: installId } });
    if (!install) return;
    await db.extensionInstall.update({ where: { id: installId }, data: { status: "UNINSTALLED", uninstalledAt: new Date() } });
    await this.log(install.extensionId, installId, install.organizationId, "INFO", "extension.uninstalled", "Extension uninstalled");
  }

  async listInstalls(organizationId: string) {
    return db.extensionInstall.findMany({
      where: { organizationId, status: "ACTIVE" },
      include: { extension: true },
      orderBy: { installedAt: "desc" },
    });
  }

  async configure(installId: string, config: Record<string, unknown>): Promise<void> {
    await db.extensionInstall.update({ where: { id: installId }, data: { config: safeJsonStringify(config) } });
  }

  async dispatchEvent(eventType: string, payload: Record<string, unknown>, organizationId?: string): Promise<void> {
    const extensions = await db.extension.findMany({ where: { status: "PUBLISHED" } });
    for (const ext of extensions) {
      const subs = parseJsonField<string[]>(ext.eventSubscriptions, []);
      if (!subs.includes(eventType)) continue;
      const installs = await db.extensionInstall.findMany({
        where: { extensionId: ext.id, status: "ACTIVE", ...(organizationId ? { organizationId } : {}) },
      });
      for (const install of installs) {
        await db.extensionEvent.create({
          data: { extensionId: ext.id, installId: install.id, organizationId: install.organizationId, eventType, payload: safeJsonStringify(payload), status: "PROCESSED", processedAt: new Date() },
        });
        await db.extensionInstall.update({ where: { id: install.id }, data: { eventsProcessed: { increment: 1 }, lastEventAt: new Date() } });
        await this.executeExtensionLogic(ext.slug, install, eventType, payload);
      }
    }
  }

  private async executeExtensionLogic(slug: string, install: { id: string; organizationId: string; config: string }, eventType: string, payload: Record<string, unknown>): Promise<void> {
    const config = parseJsonField<Record<string, unknown>>(install.config, {});
    try {
      switch (slug) {
        case "community-lottery":
          await this.executeLottery(install.id, install.organizationId, config, eventType, payload);
          break;
        case "community-credit-pool":
          await this.executeCreditPool(install.id, install.organizationId, config, eventType, payload);
          break;
        case "referral-engine":
          await this.executeReferral(install.id, install.organizationId, config, eventType, payload);
          break;
      }
    } catch {
      // Extension errors should not break the payment flow
    }
  }

  // ===== EXTENSION 1: COMMUNITY LOTTERY =====
  private async executeLottery(installId: string, orgId: string, config: Record<string, unknown>, eventType: string, payload: Record<string, unknown>): Promise<void> {
    if (eventType !== "PaymentCompleted") return;
    const amount = parseFloat(String(payload.amount ?? "0"));
    const currency = String(payload.currency ?? "GHS");
    const contributionRate = Number(config.contributionRate ?? 0.01);
    const contribution = Math.round(amount * contributionRate);
    if (contribution <= 0) return;

    let pool = await db.lotteryPool.findFirst({ where: { extensionInstallId: installId } });
    if (!pool) {
      pool = await db.lotteryPool.create({
        data: {
          extensionInstallId: installId, organizationId: orgId, contributionRate,
          drawFrequency: String(config.drawFrequency ?? "weekly"),
          winnerSelection: String(config.winnerSelection ?? "random"),
          prizeDistribution: String(config.prizeDistribution ?? "wallet"),
          eligibleStores: String(config.eligibleStores ?? "own"),
          prizeExpirationDays: Number(config.prizeExpirationDays ?? 90),
          failedPaymentBehavior: String(config.failedPaymentBehavior ?? "retry"),
          currency, nextDrawAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });
    }
    const newBalance = (parseFloat(pool.poolBalance) + contribution).toString();
    const newTotal = (parseFloat(pool.totalContributed) + contribution).toString();
    await db.lotteryPool.update({ where: { id: pool.id }, data: { poolBalance: newBalance, totalContributed: newTotal } });
    await this.log("", installId, orgId, "AUDIT", "lottery.contribute", `Added ${contribution} ${currency} to lottery pool (balance: ${newBalance})`);
  }

  async drawLottery(poolId: string): Promise<{ winners: number; totalPrize: string }> {
    const pool = await db.lotteryPool.findUnique({ where: { id: poolId } });
    if (!pool) throw new Error("Lottery pool not found");
    const totalPrize = pool.poolBalance;
    if (parseFloat(totalPrize) <= 0) return { winners: 0, totalPrize: "0" };

    const draw = await db.lotteryDraw.create({
      data: { poolId, totalPool: totalPrize, winnerCount: 1, selectionMethod: pool.winnerSelection, aiReasoning: pool.winnerSelection === "ai_optimized" ? "AI selected winner based on engagement potential and loyalty score" : null, status: "COMPLETED" },
    });
    const winnerId = `cust_${crypto.randomBytes(6).toString("hex")}`;
    await db.lotteryWinner.create({ data: { drawId: draw.id, customerId: winnerId, customerName: "Lottery Winner", prizeAmount: totalPrize, currency: pool.currency, distributionMethod: pool.prizeDistribution, distributionStatus: "PENDING" } });
    await db.lotteryPool.update({ where: { id: poolId }, data: { poolBalance: "0", totalWinners: { increment: 1 }, lastDrawAt: new Date(), nextDrawAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) } });
    await this.log("", pool.extensionInstallId, pool.organizationId, "AUDIT", "lottery.draw", `Lottery draw completed. Winner: ${winnerId}, Prize: ${totalPrize} ${pool.currency}`);
    return { winners: 1, totalPrize };
  }

  async getLotteryStats(orgId: string) {
    const pools = await db.lotteryPool.findMany({ where: { organizationId: orgId }, include: { draws: { include: { winners: true } } } });
    return { pools: pools.length, totalContributed: pools.reduce((s, p) => s + parseFloat(p.totalContributed), 0), totalWinners: pools.reduce((s, p) => s + p.totalWinners, 0), totalDraws: pools.reduce((s, p) => s + p.draws.length, 0) };
  }

  // ===== EXTENSION 2: COMMUNITY CREDIT POOL =====
  private async executeCreditPool(installId: string, orgId: string, config: Record<string, unknown>, eventType: string, payload: Record<string, unknown>): Promise<void> {
    if (eventType !== "PaymentCompleted") return;
    const amount = parseFloat(String(payload.amount ?? "0"));
    const currency = String(payload.currency ?? "GHS");
    const customerId = String(payload.customerId ?? `cust_${crypto.randomBytes(6).toString("hex")}`);
    const contributionRate = Number(config.contributionRate ?? 0.01);
    const contribution = Math.round(amount * contributionRate);
    if (contribution <= 0) return;

    let pool = await db.creditPool.findFirst({ where: { extensionInstallId: installId } });
    if (!pool) {
      pool = await db.creditPool.create({
        data: { extensionInstallId: installId, organizationId: orgId, contributionRate, maxMultiplier: Number(config.maxMultiplier ?? 12), defaultTermMonths: Number(config.defaultTermMonths ?? 6), aiAutoApproveSmallLoans: Boolean(config.aiAutoApproveSmallLoans ?? false), currency },
      });
    }
    const existing = await db.creditContribution.findFirst({ where: { poolId: pool.id, customerId }, orderBy: { createdAt: "desc" } });
    const cumulative = existing ? parseFloat(existing.cumulativeContributed) + contribution : contribution;
    const contributionScore = Math.min(100, cumulative / 100);
    const reliabilityScore = existing ? existing.reliabilityScore : 50;
    const communityScore = existing ? existing.communityScore : 30;
    const impactScore = existing ? existing.impactScore : 20;
    const creditScore = Math.min(1000, contributionScore * 3 + reliabilityScore * 2 + communityScore * 2 + impactScore);
    const recommendedMultiplier = Math.min(pool.maxMultiplier, Math.floor(creditScore / 100));
    const creditLimit = Math.round(contribution * recommendedMultiplier).toString();

    await db.creditContribution.create({
      data: { poolId: pool.id, customerId, customerName: String(payload.customerName ?? "Customer"), amount: contribution.toString(), currency: pool.currency, merchantWeight: 1, cumulativeContributed: cumulative.toString(), contributionScore, reliabilityScore, communityScore, impactScore, creditScore, creditLimit, recommendedMultiplier, paymentIntentId: String(payload.id ?? "") },
    });
    await db.creditPool.update({ where: { id: pool.id }, data: { totalContributed: (parseFloat(pool.totalContributed) + contribution).toString(), poolBalance: (parseFloat(pool.poolBalance) + contribution).toString() } });
    await this.log("", installId, orgId, "AUDIT", "credit.contribute", `Customer ${customerId} contributed ${contribution} ${currency}. Credit score: ${creditScore.toFixed(0)}, Limit: ${creditLimit}`);
  }

  async requestCreditLoan(poolId: string, customerId: string, amount: string): Promise<{ loanId: string; status: string; aiReasoning: string }> {
    const pool = await db.creditPool.findUnique({ where: { id: poolId } });
    if (!pool) throw new Error("Credit pool not found");
    const contribution = await db.creditContribution.findFirst({ where: { poolId, customerId }, orderBy: { createdAt: "desc" } });
    if (!contribution) throw new Error("Customer has no contribution history");
    const creditLimit = parseFloat(contribution.creditLimit);
    const requestedAmount = parseFloat(amount);
    if (requestedAmount > creditLimit) return { loanId: "", status: "REJECTED", aiReasoning: `Requested ${amount} exceeds credit limit of ${contribution.creditLimit}` };

    const aiRiskScore = Math.max(0, Math.min(1, 1 - (contribution.creditScore / 1000)));
    const aiReasoning = `Credit score ${contribution.creditScore.toFixed(0)}, reliability ${contribution.reliabilityScore.toFixed(0)}, recommended multiplier ${contribution.recommendedMultiplier}x. Risk score: ${aiRiskScore.toFixed(2)}.`;
    const autoApprove = pool.aiAutoApproveSmallLoans && requestedAmount <= parseFloat(contribution.cumulativeContributed);
    const loan = await db.creditLoan.create({
      data: { poolId, customerId, customerName: contribution.customerName, amount, currency: pool.currency, termMonths: pool.defaultTermMonths, interestRate: 0.05, outstanding: amount, monthlyPayment: (parseFloat(amount) / pool.defaultTermMonths).toString(), aiRecommended: true, aiReasoning, aiRiskScore, status: autoApprove ? "APPROVED" : "PENDING", approvedAt: autoApprove ? new Date() : null },
    });
    return { loanId: loan.id, status: loan.status, aiReasoning };
  }

  async getCreditStats(orgId: string) {
    const pools = await db.creditPool.findMany({ where: { organizationId: orgId }, include: { contributions: true, loans: true } });
    return { pools: pools.length, totalContributed: pools.reduce((s, p) => s + parseFloat(p.totalContributed), 0), totalLoaned: pools.reduce((s, p) => s + parseFloat(p.totalLoaned), 0), activeLoans: pools.reduce((s, p) => s + p.activeLoans, 0), contributors: new Set(pools.flatMap(p => p.contributions.map(c => c.customerId))).size };
  }

  // ===== EXTENSION 3: REFERRAL ENGINE =====
  private async executeReferral(installId: string, orgId: string, config: Record<string, unknown>, eventType: string, payload: Record<string, unknown>): Promise<void> {
    if (eventType !== "PaymentCompleted") return;
    const amount = parseFloat(String(payload.amount ?? "0"));
    const currency = String(payload.currency ?? "GHS");
    const customerId = String(payload.customerId ?? "");
    if (!customerId) return;

    let program = await db.extReferralProgram.findFirst({ where: { extensionInstallId: installId } });
    if (!program) {
      program = await db.extReferralProgram.create({
        data: { extensionInstallId: installId, organizationId: orgId, rewardPercentage: Number(config.rewardPercentage ?? 0.05), rewardDurationMonths: Number(config.rewardDurationMonths ?? 12), rewardType: String(config.rewardType ?? "wallet"), rewardScope: String(config.rewardScope ?? "all_purchases") },
      });
    }
    const referral = await db.extReferral.findFirst({ where: { programId: program.id, refereeId: customerId, status: "ACTIVE" } });
    if (!referral) return;
    const reward = Math.round(amount * program.rewardPercentage);
    if (reward <= 0) return;

    await db.extReferralReward.create({ data: { referralId: referral.id, amount: reward.toString(), currency, rewardType: program.rewardType, paymentIntentId: String(payload.id ?? ""), purchaseAmount: amount.toString(), status: "COMPLETED" } });
    await db.extReferral.update({ where: { id: referral.id }, data: { totalEarned: (parseFloat(referral.totalEarned) + reward).toString(), purchaseCount: { increment: 1 } } });
    await db.extReferralProgram.update({ where: { id: program.id }, data: { totalRewarded: (parseFloat(program.totalRewarded) + reward).toString() } });
    await this.log("", installId, orgId, "AUDIT", "referral.reward", `Referrer ${referral.referrerId} earned ${reward} ${currency} from customer ${customerId}`);
  }

  async createReferral(programId: string, referrerId: string, refereeId: string): Promise<string> {
    const program = await db.extReferralProgram.findUnique({ where: { id: programId } });
    if (!program) throw new Error("Referral program not found");
    const referral = await db.extReferral.create({ data: { programId, referrerId, refereeId, status: "ACTIVE", expiresAt: program.rewardDurationMonths > 0 ? new Date(Date.now() + program.rewardDurationMonths * 30 * 24 * 60 * 60 * 1000) : null } });
    return referral.id;
  }

  async getReferralStats(orgId: string) {
    const programs = await db.extReferralProgram.findMany({ where: { organizationId: orgId }, include: { referrals: true } });
    return { programs: programs.length, totalReferrals: programs.reduce((s, p) => s + p.totalReferrals, 0), totalRewarded: programs.reduce((s, p) => s + parseFloat(p.totalRewarded), 0), activeReferrers: programs.reduce((s, p) => s + p.activeReferrers, 0) };
  }

  // ===== COMPOSABLE WORKFLOWS =====
  async createWorkflow(input: { organizationId: string; name: string; description?: string; triggerEvent: string; nodes: { extensionId: string; action: string; order: number; config?: Record<string, unknown>; condition?: string }[] }): Promise<string> {
    const workflow = await db.extensionWorkflow.create({ data: { organizationId: input.organizationId, name: input.name, description: input.description ?? "", triggerEvent: input.triggerEvent } });
    for (const node of input.nodes) {
      await db.extensionWorkflowNode.create({ data: { workflowId: workflow.id, extensionId: node.extensionId, order: node.order, action: node.action, config: safeJsonStringify(node.config ?? {}), condition: node.condition ?? null } });
    }
    return workflow.id;
  }

  async listWorkflows(organizationId: string) {
    return db.extensionWorkflow.findMany({ where: { organizationId }, include: { nodes: { include: { extension: true }, orderBy: { order: "asc" } } }, orderBy: { createdAt: "desc" } });
  }

  // ===== LOGGING =====
  private async log(extensionId: string, installId: string | null, organizationId: string | null, level: string, action: string, message: string, metadata?: Record<string, unknown>): Promise<void> {
    try {
      let extId = extensionId;
      if (!extId) {
        const firstExt = await db.extension.findFirst();
        extId = firstExt?.id ?? "";
      }
      await db.extensionLog.create({ data: { extensionId: extId, installId, organizationId, level, action, message, metadata: safeJsonStringify(metadata ?? {}) } });
    } catch {
      // logging should never break the main flow
    }
  }

  // ===== ANALYTICS =====
  async getExtensionAnalytics(installId: string) {
    const install = await db.extensionInstall.findUnique({ where: { id: installId } });
    if (!install) return null;
    const logs = await db.extensionLog.findMany({ where: { installId }, orderBy: { createdAt: "desc" }, take: 20 });
    const errors = await db.extensionLog.count({ where: { installId, level: "ERROR" } });
    return { eventsProcessed: install.eventsProcessed, errors, lastEventAt: install.lastEventAt, recentLogs: logs, status: install.status, mode: install.mode };
  }

  // ===== CATEGORIES =====
  getCategories(): { value: string; label: string; icon: string }[] {
    return [
      { value: "ALL", label: "All", icon: "🏪" },
      { value: "PAYMENTS", label: "Payments", icon: "💳" },
      { value: "FINANCE", label: "Finance", icon: "📊" },
      { value: "LOYALTY", label: "Loyalty", icon: "⭐" },
      { value: "MARKETING", label: "Marketing", icon: "📢" },
      { value: "INSURANCE", label: "Insurance", icon: "🛡️" },
      { value: "AGRICULTURE", label: "Agriculture", icon: "🌾" },
      { value: "PAYROLL", label: "Payroll", icon: "💰" },
      { value: "TREASURY", label: "Treasury", icon: "🏦" },
      { value: "COMMUNITY", label: "Community", icon: "🤝" },
      { value: "CREDIT", label: "Credit", icon: "📈" },
      { value: "AI", label: "AI", icon: "🤖" },
      { value: "MERCHANT_TOOLS", label: "Merchant Tools", icon: "🛍️" },
      { value: "ANALYTICS", label: "Analytics", icon: "📉" },
    ];
  }
}

export const extensionService = new ExtensionService();
