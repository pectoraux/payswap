import { describe, test, expect } from "bun:test";
import { adoptionService } from "../../src/lib/core/adoption/adoption-service";

const T = `m12x_${Date.now()}`;

describe("M12: Extended Enterprise", () => {
  for (const type of ["MULTINATIONAL", "MARKETPLACE", "FINTECH", "BANK", "NGO", "GOVERNMENT"]) {
    test(`create ${type} enterprise`, async () => {
      const id = await adoptionService.createEnterprise({ organizationId: `${T}_${type}`, enterpriseType: type });
      expect(id).toBeTruthy();
    });
  }

  test("enterprise with treasury controls", async () => {
    const id = await adoptionService.createEnterprise({ organizationId: `${T}_treasury`, enterpriseType: "BANK", treasuryControls: { maxTransfer: 1000000, requireApproval: true } });
    expect(id).toBeTruthy();
  });

  test("enterprise with spending policies", async () => {
    const id = await adoptionService.createEnterprise({ organizationId: `${T}_spending`, enterpriseType: "FINTECH", spendingPolicies: { dailyLimit: 50000, monthlyLimit: 500000 } });
    expect(id).toBeTruthy();
  });
});

describe("M12: Extended Merchant Lifecycle", () => {
  for (const stage of ["REGISTERED", "VERIFIED", "ACTIVE", "GROWING", "PREMIUM"]) {
    test(`update lifecycle to ${stage}`, async () => {
      const merchantId = `${T}_lc_${stage}`;
      await adoptionService.createMerchantProfile({ merchantId });
      await adoptionService.updateMerchantLifecycle(merchantId, stage);
      const profile = await adoptionService.getMerchantProfile(merchantId);
      expect(profile!.lifecycleStage).toBe(stage);
    });
  }
});

describe("M12: Extended Rewards Types", () => {
  for (const type of ["ROUTING_FEE", "LIQUIDITY", "REPUTATION", "VOLUME", "REFERRAL", "LOYALTY", "COMMUNITY"]) {
    test(`award ${type} reward`, async () => {
      const id = await adoptionService.awardReward({ userId: `${T}_rw_${type}`, rewardType: type, amount: "50", sourceType: "SYSTEM" });
      expect(id).toBeTruthy();
    });
  }
});

describe("M12: Extended Network Apps", () => {
  for (const cat of ["ACCOUNTING", "LENDING", "PAYROLL", "REMITTANCE", "SAVINGS", "BUSINESS_TOOLS", "FINANCE"]) {
    test(`publish ${cat} app`, async () => {
      const id = await adoptionService.publishNetworkApp({ developerId: `${T}_dev_${cat}`, name: `${cat} App`, slug: `${T}-${cat.toLowerCase()}-${Date.now()}`, category: cat });
      expect(id).toBeTruthy();
    });
  }
});

describe("M12: Extended Permissions", () => {
  for (const perm of ["READ_WALLET", "WRITE_PAYMENT", "READ_HISTORY", "MANAGE_WALLET", "ACCESS_COMPLIANCE"]) {
    test(`grant ${perm} permission`, async () => {
      const appId = await adoptionService.publishNetworkApp({ developerId: `${T}_perm_dev_${perm}`, name: `Perm ${perm}`, slug: `${T}-perm-${perm.toLowerCase()}-${Date.now()}` });
      const permId = await adoptionService.grantPermission(appId, perm);
      expect(permId).toBeTruthy();
    });
  }
});

describe("M12: Extended Wallet Types", () => {
  for (const type of ["PERSONAL", "BUSINESS", "COMMUNITY", "FAMILY", "INSTITUTIONAL"]) {
    test(`create ${type} wallet`, async () => {
      const id = await adoptionService.createConsumerWallet({ userId: `${T}_wt_${type}`, walletType: type });
      expect(id).toBeTruthy();
    });
  }
});

describe("M12: Extended Growth", () => {
  for (const type of ["MERCHANT_EXPANSION", "COMMUNITY_GROWTH", "PARTNERSHIP", "UNDERSERVED_REGION"]) {
    test(`create ${type} growth opportunity`, async () => {
      const id = await adoptionService.createGrowthOpportunity({ opportunityType: type, title: `${type} Opportunity` });
      expect(id).toBeTruthy();
    });
  }
});

describe("M12: Extended Partnerships", () => {
  for (const type of ["BANK", "PSP", "FINTECH", "GOVERNMENT", "NGO"]) {
    test(`create ${type} partnership`, async () => {
      const id = await adoptionService.createPartnership({ partnerType: type, partnerName: `${type} Partner` });
      expect(id).toBeTruthy();
    });
  }
});

describe("M12: Extended Trust Levels", () => {
  for (const level of ["NEW", "BRONZE", "SILVER", "GOLD", "PLATINUM"]) {
    test(`update trust level to ${level}`, async () => {
      const userId = `${T}_tl_${level}`;
      await adoptionService.getOrCreateFinancialProfile(userId);
      await adoptionService.updateTrustLevel(userId, level);
      const profile = await adoptionService.getFinancialProfile(userId);
      expect(profile!.trustLevel).toBe(level);
    });
  }
});
