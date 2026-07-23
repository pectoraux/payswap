import { describe, test, expect } from "bun:test";
import { adoptionService } from "../../src/lib/core/adoption/adoption-service";

const T = `m12_${Date.now()}`;

describe("M12: Enterprise Platform", () => {
  test("createEnterprise creates account", async () => {
    const id = await adoptionService.createEnterprise({ organizationId: `${T}_org`, enterpriseType: "FINTECH" });
    expect(id).toBeTruthy();
  });

  test("getEnterprise returns account with members", async () => {
    const id = await adoptionService.createEnterprise({ organizationId: `${T}_org2`, enterpriseType: "BANK" });
    await adoptionService.addMember({ enterpriseAccountId: id, userId: `${T}_user1`, role: "ADMIN" });
    const ent = await adoptionService.getEnterprise(id);
    expect(ent!.members.length).toBe(1);
  });

  test("listEnterprises returns accounts", async () => {
    const enterprises = await adoptionService.listEnterprises();
    expect(enterprises.length).toBeGreaterThan(0);
  });

  test("listEnterprises filters by organizationId", async () => {
    const orgId = `${T}_org3`;
    await adoptionService.createEnterprise({ organizationId: orgId, enterpriseType: "NGO" });
    const filtered = await adoptionService.listEnterprises(orgId);
    expect(filtered.every((e) => e.organizationId === orgId)).toBe(true);
  });

  test("addMember with OWNER role", async () => {
    const id = await adoptionService.createEnterprise({ organizationId: `${T}_org4`, enterpriseType: "MARKETPLACE" });
    const memberId = await adoptionService.addMember({ enterpriseAccountId: id, userId: `${T}_owner`, role: "OWNER" });
    expect(memberId).toBeTruthy();
  });

  test("addMember with TREASURY_MANAGER role", async () => {
    const id = await adoptionService.createEnterprise({ organizationId: `${T}_org5`, enterpriseType: "MULTINATIONAL" });
    const memberId = await adoptionService.addMember({ enterpriseAccountId: id, userId: `${T}_treasury`, role: "TREASURY_MANAGER" });
    expect(memberId).toBeTruthy();
  });

  test("addMember with COMPLIANCE_OFFICER role", async () => {
    const id = await adoptionService.createEnterprise({ organizationId: `${T}_org6`, enterpriseType: "GOVERNMENT" });
    const memberId = await adoptionService.addMember({ enterpriseAccountId: id, userId: `${T}_compliance`, role: "COMPLIANCE_OFFICER" });
    expect(memberId).toBeTruthy();
  });

  test("addMember with DEVELOPER role", async () => {
    const id = await adoptionService.createEnterprise({ organizationId: `${T}_org7`, enterpriseType: "FINTECH" });
    const memberId = await adoptionService.addMember({ enterpriseAccountId: id, userId: `${T}_dev`, role: "DEVELOPER" });
    expect(memberId).toBeTruthy();
  });

  test("addMember with permissions", async () => {
    const id = await adoptionService.createEnterprise({ organizationId: `${T}_org8`, enterpriseType: "FINTECH" });
    const memberId = await adoptionService.addMember({ enterpriseAccountId: id, userId: `${T}_perms`, role: "ADMIN", permissions: ["payments:write", "wallets:read"] });
    expect(memberId).toBeTruthy();
  });

  test("listMembers returns members", async () => {
    const id = await adoptionService.createEnterprise({ organizationId: `${T}_org9`, enterpriseType: "FINTECH" });
    await adoptionService.addMember({ enterpriseAccountId: id, userId: `${T}_m1` });
    await adoptionService.addMember({ enterpriseAccountId: id, userId: `${T}_m2` });
    const members = await adoptionService.listMembers(id);
    expect(members.length).toBe(2);
  });
});

describe("M12: Merchant Network", () => {
  test("createMerchantProfile creates profile", async () => {
    const id = await adoptionService.createMerchantProfile({ merchantId: `${T}_merchant1`, category: "ECOMMERCE", description: "Online store" });
    expect(id).toBeTruthy();
  });

  test("getMerchantProfile returns profile", async () => {
    await adoptionService.createMerchantProfile({ merchantId: `${T}_merchant2`, category: "RETAIL" });
    const profile = await adoptionService.getMerchantProfile(`${T}_merchant2`);
    expect(profile!.category).toBe("RETAIL");
  });

  test("updateMerchantLifecycle to ACTIVE", async () => {
    await adoptionService.createMerchantProfile({ merchantId: `${T}_merchant3` });
    await adoptionService.updateMerchantLifecycle(`${T}_merchant3`, "ACTIVE");
    const profile = await adoptionService.getMerchantProfile(`${T}_merchant3`);
    expect(profile!.lifecycleStage).toBe("ACTIVE");
  });

  test("updateMerchantLifecycle to PREMIUM sets isPremium", async () => {
    await adoptionService.createMerchantProfile({ merchantId: `${T}_merchant4` });
    await adoptionService.updateMerchantLifecycle(`${T}_merchant4`, "PREMIUM");
    const profile = await adoptionService.getMerchantProfile(`${T}_merchant4`);
    expect(profile!.isPremium).toBe(true);
    expect(profile!.premiumSince).toBeTruthy();
  });

  test("discoverMerchants returns profiles", async () => {
    const merchants = await adoptionService.discoverMerchants();
    expect(merchants.length).toBeGreaterThan(0);
  });

  test("discoverMerchants filters by category", async () => {
    await adoptionService.createMerchantProfile({ merchantId: `${T}_merchant5`, category: "FOOD" });
    const food = await adoptionService.discoverMerchants({ category: "FOOD" });
    expect(food.every((m) => m.category === "FOOD")).toBe(true);
  });

  test("discoverMerchants filters by isPremium", async () => {
    await adoptionService.createMerchantProfile({ merchantId: `${T}_merchant6` });
    await adoptionService.updateMerchantLifecycle(`${T}_merchant6`, "PREMIUM");
    const premium = await adoptionService.discoverMerchants({ isPremium: true });
    expect(premium.every((m) => m.isPremium)).toBe(true);
  });
});

describe("M12: Consumer Wallets", () => {
  test("createConsumerWallet creates wallet", async () => {
    const id = await adoptionService.createConsumerWallet({ userId: `${T}_wallet_user` });
    expect(id).toBeTruthy();
  });

  test("createConsumerWallet with BUSINESS type", async () => {
    const id = await adoptionService.createConsumerWallet({ userId: `${T}_biz_user`, walletType: "BUSINESS", displayName: "Business Wallet" });
    expect(id).toBeTruthy();
  });

  test("createConsumerWallet with COMMUNITY type", async () => {
    const id = await adoptionService.createConsumerWallet({ userId: `${T}_comm_user`, walletType: "COMMUNITY" });
    expect(id).toBeTruthy();
  });

  test("createConsumerWallet with FAMILY type", async () => {
    const id = await adoptionService.createConsumerWallet({ userId: `${T}_fam_user`, walletType: "FAMILY" });
    expect(id).toBeTruthy();
  });

  test("createConsumerWallet with INSTITUTIONAL type", async () => {
    const id = await adoptionService.createConsumerWallet({ userId: `${T}_inst_user`, walletType: "INSTITUTIONAL" });
    expect(id).toBeTruthy();
  });

  test("createConsumerWallet as primary", async () => {
    const id = await adoptionService.createConsumerWallet({ userId: `${T}_primary_user`, isPrimary: true });
    const wallet = await adoptionService.getConsumerWallet(id);
    expect(wallet!.isPrimary).toBe(true);
  });

  test("setWalletPreference creates preferences", async () => {
    const id = await adoptionService.createConsumerWallet({ userId: `${T}_pref_user` });
    await adoptionService.setWalletPreference(id, { defaultCurrency: "NGN", preferredPaymentMethod: "bank_transfer", autoOptimize: true, riskTolerance: "LOW" });
    const wallet = await adoptionService.getConsumerWallet(id);
    expect(wallet!.preferences.length).toBeGreaterThan(0);
    expect(wallet!.preferences[0].defaultCurrency).toBe("NGN");
  });

  test("setWalletPreference updates existing", async () => {
    const id = await adoptionService.createConsumerWallet({ userId: `${T}_pref2_user` });
    await adoptionService.setWalletPreference(id, { defaultCurrency: "GHS" });
    await adoptionService.setWalletPreference(id, { defaultCurrency: "KES" });
    const wallet = await adoptionService.getConsumerWallet(id);
    expect(wallet!.preferences[0].defaultCurrency).toBe("KES");
  });

  test("listConsumerWallets returns wallets", async () => {
    await adoptionService.createConsumerWallet({ userId: `${T}_list_user` });
    await adoptionService.createConsumerWallet({ userId: `${T}_list_user`, walletType: "BUSINESS" });
    const wallets = await adoptionService.listConsumerWallets(`${T}_list_user`);
    expect(wallets.length).toBe(2);
  });
});

describe("M12: Rewards System", () => {
  test("getOrCreateRewardAccount creates account", async () => {
    const id = await adoptionService.getOrCreateRewardAccount(`${T}_reward_user`);
    expect(id).toBeTruthy();
  });

  test("getOrCreateRewardAccount is idempotent", async () => {
    const id1 = await adoptionService.getOrCreateRewardAccount(`${T}_idem_user`);
    const id2 = await adoptionService.getOrCreateRewardAccount(`${T}_idem_user`);
    expect(id1).toBe(id2);
  });

  test("awardReward VOLUME", async () => {
    const id = await adoptionService.awardReward({ userId: `${T}_vol_user`, rewardType: "VOLUME", amount: "100", sourceType: "SYSTEM" });
    expect(id).toBeTruthy();
  });

  test("awardReward ROUTING_FEE", async () => {
    const id = await adoptionService.awardReward({ userId: `${T}_routing_user`, rewardType: "ROUTING_FEE", amount: "50", sourceType: "PROVIDER" });
    expect(id).toBeTruthy();
  });

  test("awardReward LIQUIDITY", async () => {
    const id = await adoptionService.awardReward({ userId: `${T}_liq_user`, rewardType: "LIQUIDITY", amount: "200", sourceType: "PROVIDER" });
    expect(id).toBeTruthy();
  });

  test("awardReward REFERRAL", async () => {
    const id = await adoptionService.awardReward({ userId: `${T}_ref_user`, rewardType: "REFERRAL", amount: "10", sourceType: "REFERRAL" });
    expect(id).toBeTruthy();
  });

  test("awardReward LOYALTY", async () => {
    const id = await adoptionService.awardReward({ userId: `${T}_loyalty_user`, rewardType: "LOYALTY", amount: "5", sourceType: "MERCHANT" });
    expect(id).toBeTruthy();
  });

  test("awardReward COMMUNITY", async () => {
    const id = await adoptionService.awardReward({ userId: `${T}_comm_reward_user`, rewardType: "COMMUNITY", amount: "15", sourceType: "CONSUMER" });
    expect(id).toBeTruthy();
  });

  test("awardReward updates totalRewards", async () => {
    await adoptionService.awardReward({ userId: `${T}_total_user`, rewardType: "VOLUME", amount: "100", sourceType: "SYSTEM" });
    await adoptionService.awardReward({ userId: `${T}_total_user`, rewardType: "LIQUIDITY", amount: "50", sourceType: "SYSTEM" });
    const account = await adoptionService.getRewardAccount(`${T}_total_user`);
    expect(Number(account!.totalRewards)).toBe(150);
  });

  test("claimRewards moves pending to claimed", async () => {
    await adoptionService.awardReward({ userId: `${T}_claim_user`, rewardType: "VOLUME", amount: "100", sourceType: "SYSTEM" });
    const result = await adoptionService.claimRewards(`${T}_claim_user`);
    expect(result.claimed).toBe("100");
    const account = await adoptionService.getRewardAccount(`${T}_claim_user`);
    expect(Number(account!.pendingRewards)).toBe(0);
    expect(Number(account!.claimedRewards)).toBe(100);
  });

  test("getRewardAccount returns account with transactions", async () => {
    await adoptionService.awardReward({ userId: `${T}_txn_user`, rewardType: "VOLUME", amount: "50", sourceType: "SYSTEM" });
    const account = await adoptionService.getRewardAccount(`${T}_txn_user`);
    expect(account!.transactions.length).toBeGreaterThan(0);
  });
});

describe("M12: Referrals", () => {
  test("createReferral creates referral", async () => {
    const id = await adoptionService.createReferral({ referrerId: `${T}_referrer`, refereeId: `${T}_referee` });
    expect(id).toBeTruthy();
  });

  test("completeReferral awards both parties", async () => {
    const id = await adoptionService.createReferral({ referrerId: `${T}_ref2`, refereeId: `${T}_ref3`, referrerReward: "20", refereeReward: "10" });
    await adoptionService.completeReferral(id);
    const referrerAccount = await adoptionService.getRewardAccount(`${T}_ref2`);
    const refereeAccount = await adoptionService.getRewardAccount(`${T}_ref3`);
    expect(Number(referrerAccount!.totalRewards)).toBe(20);
    expect(Number(refereeAccount!.totalRewards)).toBe(10);
  });
});

describe("M12: Network Apps", () => {
  test("publishNetworkApp creates app", async () => {
    const id = await adoptionService.publishNetworkApp({ developerId: `${T}_dev`, name: "Test App", slug: `${T}-app`, category: "LENDING" });
    expect(id).toBeTruthy();
  });

  test("listNetworkApps returns apps", async () => {
    const apps = await adoptionService.listNetworkApps();
    expect(apps.length).toBeGreaterThan(0);
  });

  test("listNetworkApps filters by category", async () => {
    await adoptionService.publishNetworkApp({ developerId: `${T}_dev2`, name: "Payroll App", slug: `${T}-payroll`, category: "PAYROLL" });
    const payroll = await adoptionService.listNetworkApps({ category: "PAYROLL" });
    expect(payroll.every((a) => a.category === "PAYROLL")).toBe(true);
  });

  test("grantPermission grants app permission", async () => {
    const appId = await adoptionService.publishNetworkApp({ developerId: `${T}_dev3`, name: "Perm App", slug: `${T}-perm` });
    const permId = await adoptionService.grantPermission(appId, "READ_WALLET", "FULL");
    expect(permId).toBeTruthy();
  });

  test("grantPermission for WRITE_PAYMENT", async () => {
    const appId = await adoptionService.publishNetworkApp({ developerId: `${T}_dev4`, name: "Write App", slug: `${T}-write` });
    const permId = await adoptionService.grantPermission(appId, "WRITE_PAYMENT");
    expect(permId).toBeTruthy();
  });
});

describe("M12: User Financial Profile", () => {
  test("getOrCreateFinancialProfile creates profile", async () => {
    const id = await adoptionService.getOrCreateFinancialProfile(`${T}_profile_user`);
    expect(id).toBeTruthy();
  });

  test("getOrCreateFinancialProfile is idempotent", async () => {
    const id1 = await adoptionService.getOrCreateFinancialProfile(`${T}_idem_profile`);
    const id2 = await adoptionService.getOrCreateFinancialProfile(`${T}_idem_profile`);
    expect(id1).toBe(id2);
  });

  test("getFinancialProfile returns profile", async () => {
    await adoptionService.getOrCreateFinancialProfile(`${T}_get_profile`);
    const profile = await adoptionService.getFinancialProfile(`${T}_get_profile`);
    expect(profile!.payswapId).toBeTruthy();
    expect(profile!.trustLevel).toBe("NEW");
  });

  test("updateTrustLevel changes level", async () => {
    await adoptionService.getOrCreateFinancialProfile(`${T}_trust_user`);
    await adoptionService.updateTrustLevel(`${T}_trust_user`, "GOLD");
    const profile = await adoptionService.getFinancialProfile(`${T}_trust_user`);
    expect(profile!.trustLevel).toBe("GOLD");
  });
});

describe("M12: Growth & Partnerships", () => {
  test("createGrowthOpportunity creates opportunity", async () => {
    const id = await adoptionService.createGrowthOpportunity({ opportunityType: "MERCHANT_EXPANSION", title: "Expand to Kenya", targetCountry: "KE", estimatedValue: "500000", estimatedUsers: 1000, confidence: 0.8 });
    expect(id).toBeTruthy();
  });

  test("createGrowthOpportunity for COMMUNITY_GROWTH", async () => {
    const id = await adoptionService.createGrowthOpportunity({ opportunityType: "COMMUNITY_GROWTH", title: "Community Growth", targetCountry: "NG" });
    expect(id).toBeTruthy();
  });

  test("listGrowthOpportunities returns opportunities", async () => {
    const opps = await adoptionService.listGrowthOpportunities();
    expect(opps.length).toBeGreaterThan(0);
  });

  test("listGrowthOpportunities filters by type", async () => {
    await adoptionService.createGrowthOpportunity({ opportunityType: "PARTNERSHIP", title: "Bank Partnership" });
    const partnerships = await adoptionService.listGrowthOpportunities("PARTNERSHIP");
    expect(partnerships.every((o) => o.opportunityType === "PARTNERSHIP")).toBe(true);
  });

  test("createPartnership creates partnership", async () => {
    const id = await adoptionService.createPartnership({ partnerType: "BANK", partnerName: "Test Bank", country: "GH", estimatedValue: "1000000" });
    expect(id).toBeTruthy();
  });

  test("createPartnership for FINTECH", async () => {
    const id = await adoptionService.createPartnership({ partnerType: "FINTECH", partnerName: "Test Fintech", country: "NG" });
    expect(id).toBeTruthy();
  });

  test("listPartnerships returns partnerships", async () => {
    const partners = await adoptionService.listPartnerships();
    expect(partners.length).toBeGreaterThan(0);
  });

  test("listPartnerships filters by type", async () => {
    await adoptionService.createPartnership({ partnerType: "PSP", partnerName: "Test PSP" });
    const psps = await adoptionService.listPartnerships("PSP");
    expect(psps.every((p) => p.partnerType === "PSP")).toBe(true);
  });
});

describe("M12: Payment Preferences", () => {
  test("setPaymentPreference creates preferences", async () => {
    await adoptionService.setPaymentPreference(`${T}_pp_user`, { optimizeFor: "CHEAPEST", autoChooseMethod: true, autoChooseCurrency: true });
    const pref = await adoptionService.getPaymentPreference(`${T}_pp_user`);
    expect(pref!.optimizeFor).toBe("CHEAPEST");
  });

  test("setPaymentPreference updates existing", async () => {
    await adoptionService.setPaymentPreference(`${T}_pp2_user`, { optimizeFor: "FASTEST" });
    await adoptionService.setPaymentPreference(`${T}_pp2_user`, { optimizeFor: "MOST_RELIABLE" });
    const pref = await adoptionService.getPaymentPreference(`${T}_pp2_user`);
    expect(pref!.optimizeFor).toBe("MOST_RELIABLE");
  });

  test("setPaymentPreference with country preferences", async () => {
    await adoptionService.setPaymentPreference(`${T}_pp3_user`, { preferredCountries: ["GH", "NG"], excludedCountries: ["XX"] });
    const pref = await adoptionService.getPaymentPreference(`${T}_pp3_user`);
    expect(pref).toBeTruthy();
  });
});

describe("M12: Stats", () => {
  test("getStats returns all fields", async () => {
    const stats = await adoptionService.getStats();
    expect(stats).toHaveProperty("enterprises");
    expect(stats).toHaveProperty("members");
    expect(stats).toHaveProperty("merchantProfiles");
    expect(stats).toHaveProperty("premiumMerchants");
    expect(stats).toHaveProperty("consumerWallets");
    expect(stats).toHaveProperty("rewardAccounts");
    expect(stats).toHaveProperty("referrals");
    expect(stats).toHaveProperty("networkApps");
    expect(stats).toHaveProperty("financialProfiles");
    expect(stats).toHaveProperty("growthOpps");
    expect(stats).toHaveProperty("partnerships");
  });
});
