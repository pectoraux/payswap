/**
 * PaySwap Database Seed Script (Milestone 1 + 2)
 *
 * Creates: admin user, demo org, API keys, sample intent,
 * liquidity providers (Paystack/Flutterwave), reserves, country configs (GH/NG),
 * demo merchant.
 * Idempotent — safe to run multiple times.
 */

import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import { generateApiKey, hashPassword } from "../src/lib/packages/security";

const db = new PrismaClient();

async function main() {
  console.log("🌱 Seeding PaySwap database (M1 + M2)...\n");

  // ===== M1: Admin + Org + API Keys =====
  const adminEmail = "admin@payswap.io";
  let admin = await db.user.findUnique({ where: { email: adminEmail } });
  if (!admin) {
    admin = await db.user.create({
      data: { email: adminEmail, name: "PaySwap Admin", role: "ADMIN", passwordHash: await hashPassword("payswap-admin-2024") },
    });
    console.log(`✅ Admin: ${admin.email}`);
  }

  const orgName = "Demo Merchant Inc.";
  let org = await db.organization.findFirst({ where: { name: orgName } });
  if (!org) {
    org = await db.organization.create({ data: { name: orgName, type: "MERCHANT" } });
    console.log(`✅ Organization: ${org.name}`);
  }

  const membership = await db.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: org.id, userId: admin.id } },
  });
  if (!membership) {
    await db.organizationMember.create({ data: { organizationId: org.id, userId: admin.id, role: "ADMIN" } });
  }

  const existingKeys = await db.apiKey.count({ where: { organizationId: org.id } });
  if (existingKeys === 0) {
    const testKey = generateApiKey("TEST");
    await db.apiKey.create({ data: { organizationId: org.id, keyHash: testKey.keyHash, prefix: testKey.prefix, environment: "TEST", createdById: admin.id } });
    console.log(`🔑 TEST key: ${testKey.fullKey}`);
    const liveKey = generateApiKey("LIVE");
    await db.apiKey.create({ data: { organizationId: org.id, keyHash: liveKey.keyHash, prefix: liveKey.prefix, environment: "LIVE", createdById: admin.id } });
    console.log(`🔑 LIVE key: ${liveKey.fullKey}\n`);
  }

  if ((await db.intent.count()) === 0) {
    await db.intent.create({ data: { type: "PAYMENT", status: "CREATED", organizationId: org.id, createdById: admin.id, metadata: JSON.stringify({ description: "Seed demo intent" }) } });
  }

  // ===== M2: Liquidity Providers =====
  console.log("📦 M2: Liquidity providers...");

  const lpData = [
    {
      name: "Paystack", code: "paystack",
      capabilities: { countries: ["GH", "NG"], currencies: ["GHS", "NGN"], payoutMethods: ["bank_transfer", "mobile_money"], pspConnections: ["paystack"], bankingPartners: ["zenith", "gtbank"], operatingHours: { days: ["mon","tue","wed","thu","fri"], start: "08:00", end: "17:00", timezone: "Africa/Lagos" } },
      fees: { percentageBps: 150, fixedFee: "100" },
      spreads: { GHS_NGN: 50, NGN_GHS: 60 },
      maxExposure: "10000000", collateralRatio: "0.2", reputationScore: 92,
      performance: { latencyMs: 1200, successRate: 0.98, uptime: 0.999, avgSettlementTimeMins: 30 },
    },
    {
      name: "Flutterwave", code: "flutterwave",
      capabilities: { countries: ["GH", "NG", "KE"], currencies: ["GHS", "NGN", "KES"], payoutMethods: ["bank_transfer", "mobile_money"], pspConnections: ["flutterwave"], bankingPartners: ["access", "stanbic"], operatingHours: { days: ["mon","tue","wed","thu","fri","sat"], start: "08:00", end: "18:00", timezone: "Africa/Lagos" } },
      fees: { percentageBps: 140, fixedFee: "150" },
      spreads: { GHS_NGN: 45, NGN_GHS: 55 },
      maxExposure: "8000000", collateralRatio: "0.18", reputationScore: 88,
      performance: { latencyMs: 1500, successRate: 0.97, uptime: 0.995, avgSettlementTimeMins: 45 },
    },
  ];

  for (const lp of lpData) {
    const existing = await db.liquidityProvider.findUnique({ where: { code: lp.code } });
    if (!existing) {
      await db.liquidityProvider.create({
        data: {
          name: lp.name, code: lp.code, status: "ACTIVE",
          capabilities: JSON.stringify(lp.capabilities),
          fees: JSON.stringify(lp.fees),
          spreads: JSON.stringify(lp.spreads),
          maxExposure: lp.maxExposure, collateralRatio: lp.collateralRatio, reputationScore: lp.reputationScore,
          performanceMetrics: JSON.stringify(lp.performance),
          verifiedBacking: JSON.stringify({ audited: true, lastAudit: "2024-01-01" }),
        },
      });
      console.log(`  ✅ ${lp.name}`);
    } else {
      console.log(`  ℹ️  ${lp.name} exists`);
    }
  }

  // ===== M2: Reserves =====
  console.log("🏦 M2: Reserves...");
  const paystack = await db.liquidityProvider.findUnique({ where: { code: "paystack" } });
  const flutterwave = await db.liquidityProvider.findUnique({ where: { code: "flutterwave" } });

  const reserveData = [
    { source: "PAYSWAP", currency: "GHS", availableBalance: "5000000", riskLevel: "LOW", latencyMs: 800, reputationScore: 95, costBps: 5 },
    { source: "PAYSWAP", currency: "NGN", availableBalance: "20000000", riskLevel: "LOW", latencyMs: 800, reputationScore: 95, costBps: 5 },
    { source: "LIQUIDITY_PROVIDER", liquidityProviderId: paystack?.id, currency: "NGN", availableBalance: "8000000", riskLevel: "LOW", latencyMs: 1200, reputationScore: 92, costBps: 15 },
    { source: "LIQUIDITY_PROVIDER", liquidityProviderId: flutterwave?.id, currency: "GHS", availableBalance: "3000000", riskLevel: "MEDIUM", latencyMs: 1500, reputationScore: 88, costBps: 14 },
    { source: "STABLECOIN", currency: "USD", availableBalance: "10000000", riskLevel: "LOW", latencyMs: 2000, reputationScore: 90, costBps: 10 },
    { source: "PARTNER_PSP", currency: "GHS", availableBalance: "2000000", riskLevel: "MEDIUM", latencyMs: 1800, reputationScore: 80, costBps: 20 },
  ];

  for (const r of reserveData) {
    const existing = await db.reserve.findFirst({ where: { source: r.source, currency: r.currency, liquidityProviderId: r.liquidityProviderId ?? null } });
    if (!existing) {
      await db.reserve.create({ data: { ...r, totalBalance: r.availableBalance, lastVerifiedAt: new Date() } as never });
    }
  }
  console.log(`  ✅ ${reserveData.length} reserves`);

  // ===== M2: Country Configs (GH + NG) =====
  console.log("🌍 M2: Country configs...");
  const GHANA_CONFIG = { currency: "GHS", timezone: "Africa/Accra", bankRails: ["GIPSS","ECOBANK","STANBIC","GCB"], mobileMoney: ["MTN_MOMO","TELECEL_CASH","AIRTELTIGO_MONEY"], cardProcessors: ["VISA","MASTERCARD","VERVE"], complianceProvider: "SMILE_IDENTITY", identityProvider: "GHANA_CARD", settlementProviders: ["BANK_TRANSFER","MOBILE_MONEY","TWIN_TOKEN_TGHS"], liquidityProviders: ["paystack","flutterwave","hubtel"], fxProviders: ["PAYSWAP_FX","manual"], riskSettings: { maxTransactionLimit: "100000", dailyLimit: "500000", kycLevelRequired: 2, sanctionsScreening: true }, supportedProducts: ["PAYMENT","PAYOUT","CROSS_BORDER","MOBILE_MONEY"] };
  const NIGERIA_CONFIG = { currency: "NGN", timezone: "Africa/Lagos", bankRails: ["NIBSS","ZENITH","GTBANK","ACCESS","FIRST_BANK"], mobileMoney: ["OPAY","PALMPAY","MONIEPOINT"], cardProcessors: ["VISA","MASTERCARD","VERVE"], complianceProvider: "YOUVERIFY", identityProvider: "NIN", settlementProviders: ["BANK_TRANSFER","MOBILE_MONEY","TWIN_TOKEN_TNGN"], liquidityProviders: ["paystack","flutterwave","kuda"], fxProviders: ["PAYSWAP_FX","manual"], riskSettings: { maxTransactionLimit: "5000000", dailyLimit: "20000000", kycLevelRequired: 2, sanctionsScreening: true }, supportedProducts: ["PAYMENT","PAYOUT","CROSS_BORDER","MOBILE_MONEY"] };

  for (const [code, config] of Object.entries({ GH: GHANA_CONFIG, NG: NIGERIA_CONFIG })) {
    const existing = await db.countryConfig.findUnique({ where: { country: code } });
    if (!existing) {
      await db.countryConfig.create({ data: { country: code, isActive: true, currency: config.currency, timezone: config.timezone, config: JSON.stringify(config) } });
      console.log(`  ✅ ${code}`);
    }
  }

  // ===== M2: Merchant =====
  console.log("🏪 M2: Merchant...");
  const existingMerchant = await db.merchant.findUnique({ where: { organizationId: org.id } });
  if (!existingMerchant) {
    await db.merchant.create({
      data: {
        organizationId: org.id, status: "ACTIVE", verificationLevel: "FULL",
        businessName: orgName, businessType: "LLC", registrationNumber: "CS123456", taxId: "GHA-12345", country: "GH",
        settlementPreferences: JSON.stringify({ method: "bank_transfer", frequency: "daily" }),
        fxPreferences: JSON.stringify({ preferredRate: "mid_market" }),
        reservePreferences: JSON.stringify({ preferredSource: "PAYSWAP" }),
        webhookUrl: "https://demo.payswap.io/webhook",
      },
    });
    console.log("  ✅ Demo merchant created");
  }

  // ===== Audit =====
  await db.auditLog.create({ data: { organizationId: org.id, actorId: admin.id, action: "system.seed_m2", resource: "database", metadata: JSON.stringify({ timestamp: new Date().toISOString() }) } });

  // ===== M3: Virtual Reserves =====
  console.log("🌐 M3: Virtual reserves...");
  const merchant = await db.merchant.findUnique({ where: { organizationId: org.id } });
  const vrData = [
    { sourceType: "PAYSWAP_OWNED", currency: "GHS", availableBalance: "5000000", reputationScore: 95, riskScore: 5, complianceScore: 90 },
    { sourceType: "PAYSWAP_OWNED", currency: "NGN", availableBalance: "20000000", reputationScore: 95, riskScore: 5, complianceScore: 90 },
    { sourceType: "STABLECOIN", currency: "USD", availableBalance: "10000000", reputationScore: 90, riskScore: 10, complianceScore: 85 },
    { sourceType: "COMMUNITY_PROVIDER", liquidityProviderId: paystack?.id, currency: "NGN", availableBalance: "8000000", reputationScore: 88, riskScore: 15, complianceScore: 80 },
    { sourceType: "COMMUNITY_PROVIDER", liquidityProviderId: flutterwave?.id, currency: "GHS", availableBalance: "3000000", reputationScore: 85, riskScore: 20, complianceScore: 75 },
    { sourceType: "PARTNER_PSP", currency: "GHS", availableBalance: "2000000", reputationScore: 70, riskScore: 30, complianceScore: 70 },
  ];
  for (const vr of vrData) {
    const existing = await db.virtualReserve.findFirst({ where: { sourceType: vr.sourceType, currency: vr.currency, liquidityProviderId: vr.liquidityProviderId ?? null } });
    if (!existing) {
      const collateralRatio = vr.sourceType === "PAYSWAP_OWNED" ? 1.0 : 0.9;
      await db.virtualReserve.create({ data: { ...vr, totalCapacity: vr.availableBalance, lockedBalance: "0", exposure: "0", maxExposure: String(Math.floor(Number(vr.availableBalance) * collateralRatio)), collateralRatio, isActive: true, lastVerifiedAt: new Date() } as never });
    }
  }
  console.log(`  ✅ ${vrData.length} virtual reserves`);

  // ===== M3: Merchant Contribution =====
  console.log("🤝 M3: Merchant contribution...");
  if (merchant && (await db.reserveContribution.count()) === 0) {
    await db.reserveContribution.create({
      data: { merchantId: merchant.id, currency: "GHS", percentage: 0.1, lockedAmount: "500000", availableAmount: "500000", status: "ACTIVE", rewardsEarned: "1250", routingFeesEarned: "800" },
    });
    console.log("  ✅ Demo contribution (10%, 500000 GHS)");
  }

  // ===== M3: Collateral Positions =====
  console.log("🔒 M3: Collateral positions...");
  if (paystack && (await db.collateralPosition.count({ where: { liquidityProviderId: paystack.id } })) === 0) {
    await db.collateralPosition.create({
      data: { liquidityProviderId: paystack.id, currency: "NGN", collateralAmount: "1000000", collateralRatio: 0.7, maxExposure: "700000", currentExposure: "0", status: "LOCKED", reputationScore: 92, verificationStatus: "FULL", fraudScore: 5, settlementSuccessRate: 0.98 },
    });
    console.log("  ✅ Paystack collateral (1M NGN, 70% ratio)");
  }
  if (flutterwave && (await db.collateralPosition.count({ where: { liquidityProviderId: flutterwave.id } })) === 0) {
    await db.collateralPosition.create({
      data: { liquidityProviderId: flutterwave.id, currency: "GHS", collateralAmount: "500000", collateralRatio: 0.8, maxExposure: "400000", currentExposure: "0", status: "LOCKED", reputationScore: 85, verificationStatus: "BASIC", fraudScore: 10, settlementSuccessRate: 0.95 },
    });
    console.log("  ✅ Flutterwave collateral (500K GHS, 80% ratio)");
  }

  // ===== M3: Settlement Routes =====
  console.log("🗺️  M3: Settlement routes...");
  const routeData = [
    { fromNode: "country:GH", toNode: "country:NG", fromType: "COUNTRY", toType: "COUNTRY", currency: "GHS", provider: "PAYSWAP_FX", costBps: 50, latencyMs: 500, reliabilityScore: 0.98, fxRate: "125.5", maxCapacity: "5000000" },
    { fromNode: "country:NG", toNode: "country:GH", fromType: "COUNTRY", toType: "COUNTRY", currency: "NGN", provider: "PAYSWAP_FX", costBps: 60, latencyMs: 500, reliabilityScore: 0.98, fxRate: "0.008", maxCapacity: "50000000" },
    { fromNode: "country:GH", toNode: "country:KE", fromType: "COUNTRY", toType: "COUNTRY", currency: "GHS", provider: "PAYSWAP_FX", costBps: 55, latencyMs: 600, reliabilityScore: 0.95, fxRate: "10.5", maxCapacity: "2000000" },
    { fromNode: "country:NG", toNode: "country:KE", fromType: "COUNTRY", toType: "COUNTRY", currency: "NGN", provider: "PAYSWAP_FX", costBps: 45, latencyMs: 550, reliabilityScore: 0.96, fxRate: "0.084", maxCapacity: "30000000" },
  ];
  for (const r of routeData) {
    const existing = await db.settlementRoute.findFirst({ where: { fromNode: r.fromNode, toNode: r.toNode, currency: r.currency } });
    if (!existing) await db.settlementRoute.create({ data: { ...r, isActive: true } as never });
  }
  console.log(`  ✅ ${routeData.length} settlement routes`);

  // ===== M3: AI Recommendation =====
  console.log("🤖 M3: AI recommendation...");
  if ((await db.aIRecommendation.count()) === 0) {
    await db.aIRecommendation.create({
      data: { agentType: "LIQUIDITY", recommendationType: "RESERVE_SELECTION", payload: JSON.stringify({ virtualReserveId: "demo", sourceType: "MERCHANT_CONTRIBUTED", estimatedSavings: "500" }), reasoning: "Merchant-contributed reserves offer lowest cost for GHS transactions.", confidenceScore: 0.85, status: "PENDING" },
    });
    console.log("  ✅ Demo AI recommendation");
  }

  await db.auditLog.create({ data: { organizationId: org.id, actorId: admin.id, action: "system.seed_m3", resource: "database", metadata: JSON.stringify({ timestamp: new Date().toISOString() }) } });

  // ===== M4: Twin Tokens =====
  console.log("💎 M4: Twin tokens...");
  const twinTokenDefs = [
    { code: "tGHS", name: "Twin Ghanaian Cedi", symbol: "tGHS", fiatBacking: "GHS", decimals: 2 },
    { code: "tNGN", name: "Twin Nigerian Naira", symbol: "tNGN", fiatBacking: "NGN", decimals: 2 },
    { code: "tKES", name: "Twin Kenyan Shilling", symbol: "tKES", fiatBacking: "KES", decimals: 2 },
    { code: "tUSD", name: "Twin US Dollar", symbol: "tUSD", fiatBacking: "USD", decimals: 2 },
    { code: "tEUR", name: "Twin Euro", symbol: "tEUR", fiatBacking: "EUR", decimals: 2 },
  ];
  for (const def of twinTokenDefs) {
    const existing = await db.twinToken.findUnique({ where: { code: def.code } });
    if (!existing) await db.twinToken.create({ data: { ...def, totalSupply: "100000000", circulatingSupply: "50000000" } });
  }
  console.log(`  ✅ ${twinTokenDefs.length} twin tokens`);

  // ===== M4: Wallets =====
  console.log("👛 M4: Wallets...");
  const m4Merchant = await db.merchant.findUnique({ where: { organizationId: org.id } });
  if (m4Merchant && (await db.wallet.count({ where: { ownerId: m4Merchant.id } })) === 0) {
    // Merchant wallet
    const mWallet = await db.wallet.create({ data: { ownerId: m4Merchant.id, ownerType: "MERCHANT", label: "Primary" } });
    await db.walletBalance.create({ data: { walletId: mWallet.id, currency: "tGHS", assetType: "TWIN_TOKEN", available: "150000" } });
    await db.walletBalance.create({ data: { walletId: mWallet.id, currency: "tNGN", assetType: "TWIN_TOKEN", available: "500000" } });
    await db.walletBalance.create({ data: { walletId: mWallet.id, currency: "GHS", assetType: "FIAT", available: "25000" } });
    console.log("  ✅ Merchant wallet (tGHS + tNGN + GHS)");

    // Customer wallet
    const cWallet = await db.wallet.create({ data: { ownerId: admin.id, ownerType: "CUSTOMER", label: "Primary" } });
    await db.walletBalance.create({ data: { walletId: cWallet.id, currency: "tGHS", assetType: "TWIN_TOKEN", available: "5000" } });
    await db.walletBalance.create({ data: { walletId: cWallet.id, currency: "tUSD", assetType: "TWIN_TOKEN", available: "200" } });
    console.log("  ✅ Customer wallet (tGHS + tUSD)");
  }

  // ===== M4: Treasury ledger accounts =====
  console.log("📒 M4: Ledger accounts...");
  for (const cur of ["GHS", "NGN", "USD"]) {
    const code = `treasury:clearing:${cur}`;
    const existing = await db.ledgerAccount.findUnique({ where: { code } });
    if (!existing) await db.ledgerAccount.create({ data: { code, type: "ASSET", ownerType: "TREASURY", currency: cur } });
  }
  console.log("  ✅ Treasury accounts (GHS, NGN, USD)");

  await db.auditLog.create({ data: { organizationId: org.id, actorId: admin.id, action: "system.seed_m4", resource: "database", metadata: JSON.stringify({ timestamp: new Date().toISOString() }) } });

  // ===== M5: Collateral Policy =====
  console.log("📋 M5: Collateral policy...");
  if ((await db.collateralPolicy.count()) === 0) {
    await db.collateralPolicy.create({ data: { name: "default", minimumRatio: 0.5, maximumRatio: 0.95, defaultRatio: 0.9, riskFactors: JSON.stringify({ newProvider: 0.5, trusted: 0.9, exceptional: 0.95 }), description: "Default policy", isActive: true, effectiveDate: new Date() } });
    console.log("  ✅ Default collateral policy (50%-95%)");
  }

  // ===== M5: Community Providers =====
  console.log("🏘️  M5: Community providers...");
  const communityData = [
    { country: "GH", communityName: "Accra Community Hub", operatingRegion: "Greater Accra", providerType: "COMMUNITY", activationStatus: "ACTIVE", verificationLevel: "FULL", lockedCollateral: "10000", collateralRatio: 0.9, maxCapacity: "9000", activatedAt: new Date() },
    { country: "GH", communityName: "Kumasi Liquidity Coop", operatingRegion: "Ashanti", providerType: "COMMUNITY", activationStatus: "COLLATERAL_REQUIRED", verificationLevel: "BASIC", lockedCollateral: "5000", collateralRatio: 0.7, maxCapacity: "3500" },
    { country: "NG", communityName: "Lagos Settlement Network", operatingRegion: "Lagos", providerType: "COMMUNITY", activationStatus: "ACTIVE", verificationLevel: "FULL", lockedCollateral: "20000", collateralRatio: 0.9, maxCapacity: "18000", activatedAt: new Date() },
    { country: "NG", communityName: "Abuja Payment Hub", operatingRegion: "FCT", providerType: "INSTITUTION", activationStatus: "VERIFICATION", verificationLevel: "NONE" },
  ];
  for (const c of communityData) {
    const existing = await db.communityProvider.findFirst({ where: { communityName: c.communityName } });
    if (!existing) {
      const provider = await db.communityProvider.create({ data: { ...c, organizationId: org.id } as never });
      await db.communityProfile.create({ data: { communityProviderId: provider.id, country: c.country, region: c.operatingRegion, activationStatus: c.activationStatus, providerCount: 1, merchantCount: 5, totalLiquidity: c.maxCapacity ?? "0" } });
    }
  }
  console.log(`  ✅ ${communityData.length} community providers`);

  // ===== M5: Settlement Accounts (PSP connected) =====
  console.log("🏦 M5: Settlement accounts...");
  const accraProvider = await db.communityProvider.findFirst({ where: { communityName: "Accra Community Hub" } });
  const lagosProvider = await db.communityProvider.findFirst({ where: { communityName: "Lagos Settlement Network" } });
  if (accraProvider && (await db.settlementAccount.count({ where: { communityProviderId: accraProvider.id } })) === 0) {
    await db.settlementAccount.create({ data: { communityProviderId: accraProvider.id, provider: "paystack", accountReference: "acct_gh_001", currency: "GHS", country: "GH", verificationStatus: "VERIFIED", availableBalance: "50000", lastVerifiedAt: new Date() } });
    await db.settlementAccount.create({ data: { communityProviderId: accraProvider.id, provider: "mobile_money", accountReference: "momo_gh_001", currency: "GHS", country: "GH", verificationStatus: "VERIFIED", availableBalance: "15000", lastVerifiedAt: new Date() } });
    console.log("  ✅ Accra: Paystack + Mobile Money connected");
  }
  if (lagosProvider && (await db.settlementAccount.count({ where: { communityProviderId: lagosProvider.id } })) === 0) {
    await db.settlementAccount.create({ data: { communityProviderId: lagosProvider.id, provider: "flutterwave", accountReference: "acct_ng_001", currency: "NGN", country: "NG", verificationStatus: "VERIFIED", availableBalance: "200000", lastVerifiedAt: new Date() } });
    console.log("  ✅ Lagos: Flutterwave connected");
  }

  // ===== M5: Reputation Scores =====
  console.log("⭐ M5: Reputation scores...");
  if (accraProvider && (await db.reputationScore.count({ where: { communityProviderId: accraProvider.id } })) === 0) {
    await db.reputationScore.create({ data: { entityType: "COMMUNITY", entityId: accraProvider.id, communityProviderId: accraProvider.id, transactionSuccess: 92, fraudHistory: 98, settlementSpeed: 85, chargebackRate: 1, disputeRate: 2, verificationLevel: 80, liquidityReliability: 88, overallScore: 87, tier: "GOLD", transactionCount: 150 } });
  }
  if (lagosProvider && (await db.reputationScore.count({ where: { communityProviderId: lagosProvider.id } })) === 0) {
    await db.reputationScore.create({ data: { entityType: "COMMUNITY", entityId: lagosProvider.id, communityProviderId: lagosProvider.id, transactionSuccess: 95, fraudHistory: 99, settlementSpeed: 90, chargebackRate: 0, disputeRate: 1, verificationLevel: 90, liquidityReliability: 92, overallScore: 92, tier: "PLATINUM", transactionCount: 300 } });
  }
  console.log("  ✅ Reputation scores seeded");

  await db.auditLog.create({ data: { organizationId: org.id, actorId: admin.id, action: "system.seed_m5", resource: "database", metadata: JSON.stringify({ timestamp: new Date().toISOString() }) } });

  // ===== M6: Insurance Pool + Escrow + Risk =====
  console.log("🛡️  M6: Cryptoeconomic security...");
  // Insurance pool
  for (const cur of ["GHS", "NGN", "USD"]) {
    const existing = await db.insurancePool.findUnique({ where: { currency: cur } });
    if (!existing) await db.insurancePool.create({ data: { currency: cur, totalBalance: cur === "GHS" ? "500000" : cur === "NGN" ? "2000000" : "100000", availableBalance: cur === "GHS" ? "500000" : cur === "NGN" ? "2000000" : "100000" } });
  }
  console.log("  ✅ Insurance pools (GHS, NGN, USD)");

  // Escrow for Accra provider
  const accraForEscrow = await db.communityProvider.findFirst({ where: { communityName: "Accra Community Hub" } });
  if (accraForEscrow && (await db.collateralEscrow.count({ where: { providerId: accraForEscrow.id } })) === 0) {
    const escrow = await db.collateralEscrow.create({ data: { providerId: accraForEscrow.id, providerType: "COMMUNITY", currency: "GHS", operationalCollateral: "9000", insuranceCollateral: "1000", totalCollateral: "10000", collateralRatio: 0.9, maxCapacity: "8100", status: "ACTIVE", network: "mock", escrowAddress: "escrow_accra_001" } });
    await db.providerExposure.create({ data: { providerId: accraForEscrow.id, escrowId: escrow.id, currency: "GHS", maxExposure: "8100", availableCapacity: "8100" } });
    console.log("  ✅ Accra escrow (10000 GHS, 90% operational)");
  }

  // Risk snapshot for Accra
  if (accraForEscrow && (await db.riskSnapshot.count({ where: { providerId: accraForEscrow.id } })) === 0) {
    await db.riskSnapshot.create({ data: { providerId: accraForEscrow.id, reputationRisk: 15, settlementRisk: 10, collateralUtilization: 20, fraudRisk: 5, chargebackRisk: 5, disputeRisk: 8, appealRisk: 5, liquidityRisk: 12, pspRisk: 10, networkRisk: 8, overallRisk: 12, recommendedAction: "MONITOR" } });
  }

  // User risk profiles
  if ((await db.userRiskProfile.count()) === 0) {
    await db.userRiskProfile.create({ data: { userId: admin.id, riskScore: 5, riskLevel: "LOW" } });
    await db.userRiskProfile.create({ data: { userId: "test_risky_user", falseClaims: 2, rejectedClaims: 2, riskScore: 65, riskLevel: "HIGH", claimRestrictionLevel: "RESTRICTED", verificationRequired: "ENHANCED" } });
    console.log("  ✅ User risk profiles (1 low, 1 high)");
  }

  await db.auditLog.create({ data: { organizationId: org.id, actorId: admin.id, action: "system.seed_m6", resource: "database", metadata: JSON.stringify({ timestamp: new Date().toISOString() }) } });

  // ===== M7: Payment Rail Providers =====
  console.log("🚄 M7: Payment rail providers...");
  const railProviders = [
    { name: "paystack", displayName: "Paystack", providerType: "PSP", countries: ["GH","NG","KE"], currencies: ["GHS","NGN","KES"], paymentMethods: ["card","mobile_money","bank_transfer"], feePercentageBps: 195, feeFixed: "0", avgLatencyMs: 1200, successRate: 0.98, uptime: 0.999 },
    { name: "flutterwave", displayName: "Flutterwave", providerType: "PSP", countries: ["GH","NG","KE"], currencies: ["GHS","NGN","KES"], paymentMethods: ["card","mobile_money","bank_transfer"], feePercentageBps: 140, feeFixed: "0", avgLatencyMs: 1500, successRate: 0.97, uptime: 0.995 },
    { name: "mobile_money", displayName: "Mobile Money", providerType: "MOBILE_MONEY", countries: ["GH","NG","KE"], currencies: ["GHS","NGN","KES"], paymentMethods: ["mobile_money_mtn","mobile_money_telecel","mobile_money_airtel"], feePercentageBps: 100, feeFixed: "0", avgLatencyMs: 800, successRate: 0.99, uptime: 0.998 },
    { name: "bank", displayName: "Bank Transfer", providerType: "BANK", countries: ["GH","NG","KE","US","GB"], currencies: ["GHS","NGN","KES","USD","GBP"], paymentMethods: ["bank_transfer"], feePercentageBps: 0, feeFixed: "100", avgLatencyMs: 2000, successRate: 0.96, uptime: 0.99 },
    { name: "stripe", displayName: "Stripe", providerType: "CARD", countries: ["US","GB"], currencies: ["USD","EUR","GBP"], paymentMethods: ["card_visa","card_mastercard","card_amex"], feePercentageBps: 290, feeFixed: "30", avgLatencyMs: 500, successRate: 0.999, uptime: 0.9999 },
    { name: "paypal", displayName: "PayPal", providerType: "WALLET", countries: ["US","GB"], currencies: ["USD","EUR","GBP"], paymentMethods: ["paypal"], feePercentageBps: 340, feeFixed: "30", avgLatencyMs: 1000, successRate: 0.995, uptime: 0.998 },
  ];
  for (const p of railProviders) {
    const existing = await db.paymentRailProvider.findUnique({ where: { name: p.name } });
    if (!existing) {
      await db.paymentRailProvider.create({ data: { ...p, countries: JSON.stringify(p.countries), currencies: JSON.stringify(p.currencies), paymentMethods: JSON.stringify(p.paymentMethods), isSandbox: true, isActive: true, metadata: "{}" } as never });
    }
  }
  console.log(`  ✅ ${railProviders.length} rail providers`);

  await db.auditLog.create({ data: { organizationId: org.id, actorId: admin.id, action: "system.seed_m7", resource: "database", metadata: JSON.stringify({ timestamp: new Date().toISOString() }) } });

  // ===== M8: Blockchain Networks + Assets + Wallets =====
  console.log("⛓️  M8: Blockchain infrastructure...");
  const networks = [
    { name: "stellar", displayName: "Stellar", networkType: "STELLAR", isTestnet: true, nativeCurrency: "XLM", avgFee: "0.01", avgLatencyMs: 5000 },
    { name: "ethereum", displayName: "Ethereum", networkType: "ETHEREUM", isTestnet: true, nativeCurrency: "ETH", avgFee: "5.00", avgLatencyMs: 15000 },
    { name: "solana", displayName: "Solana", networkType: "SOLANA", isTestnet: true, nativeCurrency: "SOL", avgFee: "0.001", avgLatencyMs: 2000 },
  ];
  for (const n of networks) {
    const existing = await db.blockchainNetwork.findUnique({ where: { name: n.name } });
    if (!existing) await db.blockchainNetwork.create({ data: { ...n, isActive: true, metadata: "{}" } as never });
  }
  console.log(`  ✅ ${networks.length} blockchain networks`);

  // On-chain assets for Twin Tokens
  const stellarNet = await db.blockchainNetwork.findUnique({ where: { name: "stellar" } });
  if (stellarNet) {
    const tokenAssets = [
      { twinTokenCode: "tGHS", assetName: "PaySwap tGHS", assetSymbol: "tGHS", contractAddress: "mock_contract_tGHS", issuerAddress: "mock_issuer_tGHS", totalSupply: "1000000", circulatingSupply: "750000", burnedSupply: "50000" },
      { twinTokenCode: "tNGN", assetName: "PaySwap tNGN", assetSymbol: "tNGN", contractAddress: "mock_contract_tNGN", issuerAddress: "mock_issuer_tNGN", totalSupply: "5000000", circulatingSupply: "4000000", burnedSupply: "200000" },
      { twinTokenCode: "tUSD", assetName: "PaySwap tUSD", assetSymbol: "tUSD", contractAddress: "mock_contract_tUSD", issuerAddress: "mock_issuer_tUSD", totalSupply: "500000", circulatingSupply: "450000", burnedSupply: "10000" },
    ];
    for (const a of tokenAssets) {
      const existing = await db.onChainAsset.findUnique({ where: { twinTokenCode: a.twinTokenCode } });
      if (!existing) await db.onChainAsset.create({ data: { ...a, networkId: stellarNet.id, decimals: 2, backedByReserve: true, status: "ACTIVE", deployedAt: new Date() } as never });
    }
    console.log(`  ✅ ${tokenAssets.length} on-chain Twin Token assets (Stellar)`);

    // Create a blockchain wallet for the merchant
    const m4Merchant2 = await db.merchant.findUnique({ where: { organizationId: org.id } });
    if (m4Merchant2 && (await db.blockchainWallet.count({ where: { ownerId: m4Merchant2.id } })) === 0) {
      await db.blockchainWallet.create({ data: { networkId: stellarNet.id, ownerId: m4Merchant2.id, ownerType: "MERCHANT", address: "GABCDEF1234567890STELLARMOCK1234567890", publicKey: "GABCDEF1234567890STELLARMOCK1234567890", custodyType: "MANAGED", encryptedSecret: "encrypted_mock", lastSyncAt: new Date() } });
      console.log("  ✅ Merchant blockchain wallet (Stellar)");
    }

    // Smart contract deployments
    if ((await db.smartContractDeployment.count()) === 0) {
      await db.smartContractDeployment.create({ data: { networkId: stellarNet.id, contractType: "TWIN_TOKEN", name: "PaySwapTwinToken", address: "C_TWIN_TOKEN_MOCK_001", deployTxHash: "mock_deploy_001", isActive: true, isVerified: true, deployedAt: new Date() } });
      await db.smartContractDeployment.create({ data: { networkId: stellarNet.id, contractType: "RESERVE_COLLATERAL", name: "PaySwapReserveCollateral", address: "C_RESERVE_COLLATERAL_MOCK_001", deployTxHash: "mock_deploy_002", isActive: true, isVerified: true, deployedAt: new Date() } });
      await db.smartContractDeployment.create({ data: { networkId: stellarNet.id, contractType: "INSURANCE_POOL", name: "PaySwapInsurancePool", address: "C_INSURANCE_POOL_MOCK_001", deployTxHash: "mock_deploy_003", isActive: true, isVerified: true, deployedAt: new Date() } });
      await db.smartContractDeployment.create({ data: { networkId: stellarNet.id, contractType: "SETTLEMENT_INTENT", name: "PaySwapSettlementIntent", address: "C_SETTLEMENT_INTENT_MOCK_001", deployTxHash: "mock_deploy_004", isActive: true, isVerified: true, deployedAt: new Date() } });
      console.log("  ✅ 4 smart contract deployments");
    }
  }

  await db.auditLog.create({ data: { organizationId: org.id, actorId: admin.id, action: "system.seed_m8", resource: "database", metadata: JSON.stringify({ timestamp: new Date().toISOString() }) } });

  // ===== M9: Developer Platform =====
  console.log("👨‍💻 M9: Developer platform...");
  // Environments
  for (const env of [{ name: "test", displayName: "Test", rateLimitPerMin: 100 }, { name: "live", displayName: "Live", rateLimitPerMin: 1000 }]) {
    const existing = await db.environment.findUnique({ where: { name: env.name } });
    if (!existing) await db.environment.create({ data: env as never });
  }

  // Developer account
  const devEmail = "dev@payswap.io";
  let devAccount = await db.developerAccount.findUnique({ where: { email: devEmail } });
  if (!devAccount) {
    devAccount = await db.developerAccount.create({ data: { email: devEmail, name: "PaySwap Demo Developer", isVerified: true, verifiedAt: new Date() } });
    await db.developerBilling.create({ data: { developerId: devAccount.id, plan: "GROWTH" } });
    console.log("  ✅ Developer account created");
  }

  // API credentials
  if ((await db.apiCredential.count({ where: { developerId: devAccount.id } })) === 0) {
    await db.apiCredential.create({ data: { developerId: devAccount.id, credentialType: "sk_test", keyHash: crypto.createHash("sha256").update("sk_test_demo_key_123").digest("hex"), prefix: "sk_test_dem", environment: "TEST", scopes: JSON.stringify(["payments:write", "wallets:read"]) } });
    await db.apiCredential.create({ data: { developerId: devAccount.id, credentialType: "pk_test", keyHash: crypto.createHash("sha256").update("pk_test_demo_key_456").digest("hex"), prefix: "pk_test_dem", environment: "TEST", scopes: JSON.stringify(["payments:read"]) } });
    console.log("  ✅ API credentials (sk_test + pk_test)");
  }

  // Developer application
  if ((await db.developerApplication.count({ where: { developerId: devAccount.id } })) === 0) {
    await db.developerApplication.create({ data: { developerId: devAccount.id, name: "PaySwap Demo App", appType: "WEB", status: "APPROVED", clientId: "pswap_client_demo_001", isPublic: true } });
    console.log("  ✅ Developer application");
  }

  // Webhook endpoint
  if ((await db.webhookEndpoint.count()) === 0) {
    await db.webhookEndpoint.create({ data: { developerId: devAccount.id, url: "https://demo.payswap.io/webhook", secret: "whsec_demo_secret_123", events: JSON.stringify(["payment.created", "payment.completed", "payment.failed"]) } });
    console.log("  ✅ Webhook endpoint");
  }

  // Fee schedule
  if ((await db.feeSchedule.count()) === 0) {
    await db.feeSchedule.create({ data: { name: "default", paymentFeeBps: 200, payoutFeeBps: 100, fxFeeBps: 50, volumeThresholds: JSON.stringify([{ threshold: "1000000", discountBps: 50 }]) } });
    console.log("  ✅ Fee schedule");
  }

  // Marketplace apps
  if ((await db.application.count()) === 0) {
    await db.application.create({ data: { developerId: devAccount.id, name: "PaySwap Remittance", slug: "payswap-remittance", description: "Cross-border remittance app", category: "REMITTANCE", pricingModel: "FREEMIUM", installCount: 15, rating: 4.5, reviewCount: 8, status: "PUBLISHED", publishedAt: new Date() } });
    await db.application.create({ data: { developerId: devAccount.id, name: "PaySwap Payroll", slug: "payswap-payroll", description: "Pay employees in any currency", category: "PAYROLL", pricingModel: "PAID", priceAmount: "49", priceCurrency: "USD", installCount: 7, rating: 4.8, reviewCount: 5, status: "PUBLISHED", publishedAt: new Date() } });
    await db.application.create({ data: { developerId: devAccount.id, name: "Community Finance Hub", slug: "community-finance-hub", description: "Community liquidity management", category: "COMMUNITY_FINANCE", pricingModel: "FREE", installCount: 3, rating: 4.2, reviewCount: 2, status: "PUBLISHED", publishedAt: new Date() } });
    console.log("  ✅ 3 marketplace apps");
  }

  await db.auditLog.create({ data: { organizationId: org.id, actorId: admin.id, action: "system.seed_m9", resource: "database", metadata: JSON.stringify({ timestamp: new Date().toISOString() }) } });

  // ===== M10: AI Agents =====
  console.log("🤖 M10: AI autonomous agents...");
  const aiAgents = [
    { name: "liquidity-intelligence", agentType: "LIQUIDITY", description: "Predicts liquidity shortages and rebalances reserves", actionLevel: "AUTO_EXECUTE_LOW_RISK" },
    { name: "settlement-optimizer", agentType: "SETTLEMENT", description: "Optimizes routing, provider ranking, and fallback strategies", actionLevel: "AUTO_EXECUTE_LOW_RISK" },
    { name: "fraud-security", agentType: "FRAUD", description: "Detects suspicious behavior and predicts provider failure", actionLevel: "REQUIRE_APPROVAL" },
    { name: "insurance-risk", agentType: "INSURANCE", description: "Predicts claim probability and manages insurance reserves", actionLevel: "RECOMMEND" },
    { name: "merchant-intelligence", agentType: "MERCHANT", description: "Optimizes merchant payments and expansion", actionLevel: "RECOMMEND" },
    { name: "network-expansion", agentType: "EXPANSION", description: "Identifies underserved markets and expansion opportunities", actionLevel: "RECOMMEND" },
    { name: "developer-assistant", agentType: "DEVELOPER", description: "Helps developers integrate PaySwap APIs", actionLevel: "OBSERVE" },
  ];
  for (const a of aiAgents) {
    const existing = await db.aIAgent.findUnique({ where: { name: a.name } });
    if (!existing) await db.aIAgent.create({ data: { ...a, allowedActions: JSON.stringify([]), maxAutoExecuteAmount: "10000", requiresApprovalAbove: "10000" } as never });
  }
  console.log(`  ✅ ${aiAgents.length} AI agents registered`);

  // Create some initial forecasts
  if ((await db.liquidityForecast.count()) === 0) {
    await db.liquidityForecast.create({ data: { country: "GH", currency: "GHS", currentLiquidity: "9995200", predictedDemand: "15000000", predictedShortage: "5004800", hoursToShortage: 48, recommendedActions: JSON.stringify(["INCREASE_COLLATERAL", "ACTIVATE_PROVIDERS"]), confidence: 0.85, forecastHorizonHours: 72 } });
    await db.liquidityForecast.create({ data: { country: "NG", currency: "NGN", currentLiquidity: "28000000", predictedDemand: "35000000", predictedShortage: "7000000", hoursToShortage: 72, recommendedActions: JSON.stringify(["RECRUIT_PROVIDERS"]), confidence: 0.75, forecastHorizonHours: 72 } });
    console.log("  ✅ 2 liquidity forecasts");
  }

  await db.auditLog.create({ data: { organizationId: org.id, actorId: admin.id, action: "system.seed_m10", resource: "database", metadata: JSON.stringify({ timestamp: new Date().toISOString() }) } });

  console.log("\n✅ Seed complete.\n");
}

main().catch((e) => { console.error("❌ Seed failed:", e); process.exit(1); }).finally(async () => { await db.$disconnect(); });
