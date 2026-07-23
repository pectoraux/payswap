/**
 * AdoptionService — Global Financial Network Adoption & Marketplace Economy
 *
 * Enterprise accounts, merchant network, consumer wallets, rewards,
 * marketplace apps, user financial profiles, growth opportunities.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { auditService } from "../audit/audit-service";

export class AdoptionService {
  // ===== ENTERPRISE =====
  async createEnterprise(input: { organizationId: string; enterpriseType: string; treasuryControls?: Record<string, unknown>; spendingPolicies?: Record<string, unknown> }): Promise<string> {
    const ent = await db.enterpriseAccount.create({ data: { organizationId: input.organizationId, enterpriseType: input.enterpriseType, treasuryControls: safeJsonStringify(input.treasuryControls ?? {}), spendingPolicies: safeJsonStringify(input.spendingPolicies ?? {}) } });
    return ent.id;
  }

  async addMember(input: { enterpriseAccountId: string; userId: string; role?: string; permissions?: string[] }): Promise<string> {
    const member = await db.enterpriseMember.create({ data: { enterpriseAccountId: input.enterpriseAccountId, userId: input.userId, role: input.role ?? "VIEWER", permissions: safeJsonStringify(input.permissions ?? []), joinedAt: new Date() } });
    return member.id;
  }

  async listMembers(enterpriseAccountId: string) { return db.enterpriseMember.findMany({ where: { enterpriseAccountId }, orderBy: { createdAt: "desc" } }); }
  async getEnterprise(id: string) { return db.enterpriseAccount.findUnique({ where: { id }, include: { members: true } }); }
  async listEnterprises(organizationId?: string) { return db.enterpriseAccount.findMany({ where: organizationId ? { organizationId } : {}, orderBy: { createdAt: "desc" } }); }

  // ===== MERCHANT NETWORK =====
  async createMerchantProfile(input: { merchantId: string; category?: string; description?: string; tags?: string[] }): Promise<string> {
    const profile = await db.merchantNetworkProfile.create({ data: { merchantId: input.merchantId, category: input.category ?? "GENERAL", description: input.description ?? "", tags: safeJsonStringify(input.tags ?? []) } });
    return profile.id;
  }

  async updateMerchantLifecycle(merchantId: string, stage: string): Promise<void> {
    const data: Record<string, unknown> = { lifecycleStage: stage };
    if (stage === "PREMIUM") { data.isPremium = true; data.premiumSince = new Date(); }
    await db.merchantNetworkProfile.update({ where: { merchantId }, data });
  }

  async getMerchantProfile(merchantId: string) { return db.merchantNetworkProfile.findUnique({ where: { merchantId } }); }
  async discoverMerchants(filters?: { category?: string; lifecycleStage?: string; isPremium?: boolean }) {
    const where: Record<string, unknown> = {};
    if (filters?.category) where.category = filters.category;
    if (filters?.lifecycleStage) where.lifecycleStage = filters.lifecycleStage;
    if (filters?.isPremium !== undefined) where.isPremium = filters.isPremium;
    return db.merchantNetworkProfile.findMany({ where, orderBy: { paymentVolume: "desc" }, take: 50 });
  }

  // ===== CONSUMER WALLETS =====
  async createConsumerWallet(input: { userId: string; walletType?: string; displayName?: string; isPrimary?: boolean }): Promise<string> {
    const wallet = await db.consumerWallet.create({ data: { userId: input.userId, walletType: input.walletType ?? "PERSONAL", displayName: input.displayName ?? "My Wallet", isPrimary: input.isPrimary ?? false } });
    return wallet.id;
  }

  async setWalletPreference(consumerWalletId: string, input: { defaultCurrency?: string; preferredPaymentMethod?: string; autoOptimize?: boolean; riskTolerance?: string }): Promise<void> {
    const existing = await db.walletPreference.findUnique({ where: { consumerWalletId } });
    if (existing) {
      await db.walletPreference.update({ where: { consumerWalletId }, data: { defaultCurrency: input.defaultCurrency ?? existing.defaultCurrency, preferredPaymentMethod: input.preferredPaymentMethod ?? existing.preferredPaymentMethod, autoOptimize: input.autoOptimize ?? existing.autoOptimize, riskTolerance: input.riskTolerance ?? existing.riskTolerance } });
    } else {
      await db.walletPreference.create({ data: { consumerWalletId, defaultCurrency: input.defaultCurrency ?? "GHS", preferredPaymentMethod: input.preferredPaymentMethod ?? "mobile_money", autoOptimize: input.autoOptimize ?? true, riskTolerance: input.riskTolerance ?? "MEDIUM" } });
    }
  }

  async getConsumerWallet(id: string) { return db.consumerWallet.findUnique({ where: { id }, include: { preferences: true } }); }
  async listConsumerWallets(userId: string) { return db.consumerWallet.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }); }

  // ===== PAYMENT PREFERENCES =====
  async setPaymentPreference(userId: string, input: { optimizeFor?: string; autoChooseMethod?: boolean; autoChooseCurrency?: boolean; preferredCountries?: string[]; excludedCountries?: string[] }): Promise<void> {
    const existing = await db.paymentPreference.findFirst({ where: { userId } });
    const data = { optimizeFor: input.optimizeFor ?? "BALANCED", autoChooseMethod: input.autoChooseMethod ?? true, autoChooseCurrency: input.autoChooseCurrency ?? true, preferredCountries: safeJsonStringify(input.preferredCountries ?? []), excludedCountries: safeJsonStringify(input.excludedCountries ?? []) };
    if (existing) { await db.paymentPreference.update({ where: { id: existing.id }, data }); }
    else { await db.paymentPreference.create({ data: { userId, ...data } }); }
  }

  async getPaymentPreference(userId: string) { return db.paymentPreference.findFirst({ where: { userId } }); }

  // ===== REWARDS =====
  async getOrCreateRewardAccount(userId: string): Promise<string> {
    let account = await db.rewardAccount.findUnique({ where: { userId } });
    if (!account) { account = await db.rewardAccount.create({ data: { userId } }); }
    return account.id;
  }

  async awardReward(input: { userId: string; rewardType: string; amount: string; currency?: string; description?: string; sourceType: string; sourceId?: string }): Promise<string> {
    const accountId = await this.getOrCreateRewardAccount(input.userId);
    const txn = await db.rewardTransaction.create({ data: { rewardAccountId: accountId, rewardType: input.rewardType, amount: input.amount, currency: input.currency ?? "USD", description: input.description ?? "", sourceType: input.sourceType, sourceId: input.sourceId ?? null } });
    // Update account balance
    const account = await db.rewardAccount.findUnique({ where: { id: accountId } });
    if (account) {
      const updates: Record<string, unknown> = { totalRewards: String(Number(account.totalRewards) + Number(input.amount)), pendingRewards: String(Number(account.pendingRewards) + Number(input.amount)) };
      if (input.rewardType === "ROUTING_FEE") updates.routingFees = String(Number(account.routingFees) + Number(input.amount));
      else if (input.rewardType === "LIQUIDITY") updates.liquidityRewards = String(Number(account.liquidityRewards) + Number(input.amount));
      else if (input.rewardType === "VOLUME") updates.volumeIncentives = String(Number(account.volumeIncentives) + Number(input.amount));
      else if (input.rewardType === "REFERRAL") updates.referralRewards = String(Number(account.referralRewards) + Number(input.amount));
      else if (input.rewardType === "LOYALTY") updates.loyaltyPoints = account.loyaltyPoints + Math.floor(Number(input.amount));
      else if (input.rewardType === "COMMUNITY") updates.communityIncentives = String(Number(account.communityIncentives) + Number(input.amount));
      await db.rewardAccount.update({ where: { id: accountId }, data: updates });
    }
    return txn.id;
  }

  async claimRewards(userId: string): Promise<{ claimed: string }> {
    const account = await db.rewardAccount.findUnique({ where: { userId } });
    if (!account) return { claimed: "0" };
    const claimed = account.pendingRewards;
    await db.rewardAccount.update({ where: { userId }, data: { pendingRewards: "0", claimedRewards: String(Number(account.claimedRewards) + Number(claimed)) } });
    await db.rewardTransaction.updateMany({ where: { rewardAccountId: account.id, status: "ACCRUED" }, data: { status: "CLAIMED", claimedAt: new Date() } });
    return { claimed };
  }

  async getRewardAccount(userId: string) { return db.rewardAccount.findUnique({ where: { userId }, include: { transactions: { take: 10, orderBy: { createdAt: "desc" } } } }); }

  // ===== REFERRALS =====
  async createReferral(input: { referrerId: string; refereeId: string; referrerReward?: string; refereeReward?: string }): Promise<string> {
    const ref = await db.referralProgram.create({ data: { referrerId: input.referrerId, refereeId: input.refereeId, referrerReward: input.referrerReward ?? "10", refereeReward: input.refereeReward ?? "5" } });
    return ref.id;
  }

  async completeReferral(referralId: string): Promise<void> {
    const ref = await db.referralProgram.findUnique({ where: { id: referralId } });
    if (!ref) return;
    await db.referralProgram.update({ where: { id: referralId }, data: { status: "COMPLETED", completedAt: new Date() } });
    await this.awardReward({ userId: ref.referrerId, rewardType: "REFERRAL", amount: ref.referrerReward, description: "Referral bonus", sourceType: "REFERRAL", sourceId: referralId });
    await this.awardReward({ userId: ref.refereeId, rewardType: "REFERRAL", amount: ref.refereeReward, description: "Welcome bonus", sourceType: "REFERRAL", sourceId: referralId });
  }

  // ===== MARKETPLACE APPS =====
  async publishNetworkApp(input: { developerId: string; name: string; slug: string; description?: string; category?: string; pricingModel?: string; priceAmount?: string; revenueSharePercent?: number; requestedPermissions?: string[] }): Promise<string> {
    const app = await db.networkApplication.create({ data: { developerId: input.developerId, name: input.name, slug: input.slug, description: input.description ?? "", category: input.category ?? "FINANCE", pricingModel: input.pricingModel ?? "FREE", priceAmount: input.priceAmount ?? "0", revenueSharePercent: input.revenueSharePercent ?? 0, requestedPermissions: safeJsonStringify(input.requestedPermissions ?? []), status: "PUBLISHED", publishedAt: new Date() } });
    return app.id;
  }

  async grantPermission(applicationId: string, permissionType: string, scope?: string): Promise<string> {
    const perm = await db.applicationPermission.create({ data: { applicationId, permissionType, scope: scope ?? "LIMITED", isGranted: true, grantedAt: new Date() } });
    return perm.id;
  }

  async listNetworkApps(filters?: { category?: string; status?: string }) {
    const where: Record<string, unknown> = { status: "PUBLISHED" };
    if (filters?.category) where.category = filters.category;
    return db.networkApplication.findMany({ where, orderBy: { installCount: "desc" }, take: 50, include: { permissions: true } });
  }

  // ===== USER FINANCIAL PROFILE =====
  async getOrCreateFinancialProfile(userId: string): Promise<string> {
    let profile = await db.userFinancialProfile.findUnique({ where: { userId } });
    if (!profile) {
      const payswapId = `pswap_${userId.slice(-12)}_${Date.now().toString(36)}`;
      profile = await db.userFinancialProfile.create({ data: { userId, payswapId } });
    }
    return profile.id;
  }

  async getFinancialProfile(userId: string) { return db.userFinancialProfile.findUnique({ where: { userId } }); }
  async updateTrustLevel(userId: string, level: string): Promise<void> { await db.userFinancialProfile.update({ where: { userId }, data: { trustLevel: level } }); }

  // ===== GROWTH =====
  async createGrowthOpportunity(input: { opportunityType: string; title: string; description?: string; targetCountry?: string; targetIndustry?: string; estimatedValue?: string; estimatedUsers?: number; confidence?: number; recommendedActions?: string[] }): Promise<string> {
    const opp = await db.growthOpportunity.create({ data: { opportunityType: input.opportunityType, title: input.title, description: input.description ?? "", targetCountry: input.targetCountry ?? null, targetIndustry: input.targetIndustry ?? null, estimatedValue: input.estimatedValue ?? "0", estimatedUsers: input.estimatedUsers ?? 0, confidence: input.confidence ?? 0.5, recommendedActions: safeJsonStringify(input.recommendedActions ?? []) } });
    return opp.id;
  }

  async createPartnership(input: { partnerType: string; partnerName: string; country?: string; description?: string; estimatedValue?: string }): Promise<string> {
    const partner = await db.partnershipOpportunity.create({ data: { partnerType: input.partnerType, partnerName: input.partnerName, country: input.country ?? null, description: input.description ?? "", estimatedValue: input.estimatedValue ?? "0" } });
    return partner.id;
  }

  async listGrowthOpportunities(type?: string) { return db.growthOpportunity.findMany({ where: type ? { opportunityType: type } : {}, orderBy: { createdAt: "desc" }, take: 50 }); }
  async listPartnerships(type?: string) { return db.partnershipOpportunity.findMany({ where: type ? { partnerType: type } : {}, orderBy: { createdAt: "desc" }, take: 50 }); }

  // ===== STATS =====
  async getStats() {
    const enterprises = await db.enterpriseAccount.count();
    const members = await db.enterpriseMember.count();
    const merchantProfiles = await db.merchantNetworkProfile.count();
    const premiumMerchants = await db.merchantNetworkProfile.count({ where: { isPremium: true } });
    const consumerWallets = await db.consumerWallet.count();
    const rewardAccounts = await db.rewardAccount.count();
    const referrals = await db.referralProgram.count({ where: { status: "COMPLETED" } });
    const networkApps = await db.networkApplication.count({ where: { status: "PUBLISHED" } });
    const financialProfiles = await db.userFinancialProfile.count();
    const growthOpps = await db.growthOpportunity.count();
    const partnerships = await db.partnershipOpportunity.count();
    return { enterprises, members, merchantProfiles, premiumMerchants, consumerWallets, rewardAccounts, referrals, networkApps, financialProfiles, growthOpps, partnerships };
  }
}

export const adoptionService = new AdoptionService();
