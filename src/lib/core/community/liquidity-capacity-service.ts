/**
 * LiquidityCapacityService — PSP connected liquidity
 *
 * Connected accounts (Stripe Connect, Paystack, Flutterwave, PayPal, Mobile Money, Bank)
 * reduce the collateral requirement. A provider with verified PSP balance can get
 * increased capacity.
 *
 * Example: $1000 collateral + verified $50k Paystack balance → reduced collateral requirement
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { VerificationStatus, type SettlementAccountInfo } from "../../packages/shared/m5";
import { auditService } from "../audit/audit-service";

function toInfo(row: {
  id: string; communityProviderId: string | null; provider: string; accountReference: string;
  currency: string; country: string; verificationStatus: string; availableBalance: string;
  lastVerifiedAt: Date | null; isActive: boolean;
}): SettlementAccountInfo {
  return {
    id: row.id,
    communityProviderId: row.communityProviderId,
    provider: row.provider,
    accountReference: row.accountReference,
    currency: row.currency,
    country: row.country,
    verificationStatus: row.verificationStatus as VerificationStatus,
    availableBalance: row.availableBalance,
    lastVerifiedAt: row.lastVerifiedAt ? row.lastVerifiedAt.toISOString() : null,
    isActive: row.isActive,
  };
}

export class LiquidityCapacityService {
  /**
   * Connect a PSP settlement account to a community provider.
   */
  async connectAccount(input: {
    communityProviderId?: string;
    liquidityProviderId?: string;
    provider: string; // stripe, paystack, flutterwave, paypal, mobile_money, bank
    accountReference: string;
    currency: string;
    country: string;
    availableBalance?: string;
  }): Promise<SettlementAccountInfo> {
    const row = await db.settlementAccount.create({
      data: {
        communityProviderId: input.communityProviderId ?? null,
        liquidityProviderId: input.liquidityProviderId ?? null,
        provider: input.provider,
        accountReference: input.accountReference,
        currency: input.currency,
        country: input.country,
        verificationStatus: VerificationStatus.PENDING,
        availableBalance: input.availableBalance ?? "0",
      },
    });

    await auditService.log({
      action: "settlement_account.connected",
      resource: "settlement_account",
      metadata: { accountId: row.id, provider: input.provider, communityProviderId: input.communityProviderId },
    });

    return toInfo(row);
  }

  /**
   * Verify a connected account (mock — in production, calls PSP API).
   */
  async verifyAccount(id: string, verifiedBalance: string): Promise<SettlementAccountInfo> {
    const updated = await db.settlementAccount.update({
      where: { id },
      data: {
        verificationStatus: VerificationStatus.VERIFIED,
        availableBalance: verifiedBalance,
        lastVerifiedAt: new Date(),
      },
    });

    await auditService.log({
      action: "settlement_account.verified",
      resource: "settlement_account",
      metadata: { accountId: id, verifiedBalance },
    });

    return toInfo(updated);
  }

  async getAccount(id: string): Promise<SettlementAccountInfo | null> {
    const row = await db.settlementAccount.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async listAccounts(filters?: { communityProviderId?: string; provider?: string }): Promise<SettlementAccountInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.communityProviderId) where.communityProviderId = filters.communityProviderId;
    if (filters?.provider) where.provider = filters.provider;
    const rows = await db.settlementAccount.findMany({ where, orderBy: { createdAt: "desc" } });
    return rows.map(toInfo);
  }

  /**
   * Calculate the total verified PSP balance for a community provider.
   * This reduces the collateral requirement.
   */
  async getTotalVerifiedBalance(communityProviderId: string): Promise<{ total: number; byProvider: Record<string, number> }> {
    const accounts = await db.settlementAccount.findMany({
      where: { communityProviderId, verificationStatus: VerificationStatus.VERIFIED, isActive: true },
    });

    let total = 0;
    const byProvider: Record<string, number> = {};
    for (const a of accounts) {
      const balance = Number(a.availableBalance);
      total += balance;
      byProvider[a.provider] = (byProvider[a.provider] ?? 0) + balance;
    }

    return { total, byProvider };
  }

  /**
   * Calculate the effective capacity for a community provider.
   * capacity = (lockedCollateral × ratio) + pspCapacityBonus
   *
   * PSP connected accounts with verified balances provide additional capacity
   * at a reduced collateral ratio (since they're externally verified).
   */
  async calculateEffectiveCapacity(communityProviderId: string, lockedCollateral: string, collateralRatio: number): Promise<{
    collateralCapacity: number;
    pspCapacityBonus: number;
    totalCapacity: number;
    pspAccounts: { provider: string; balance: number; capacityBonus: number }[];
  }> {
    const collateralCapacity = Math.floor(Number(lockedCollateral) * collateralRatio);
    const { total: pspTotal, byProvider } = await this.getTotalVerifiedBalance(communityProviderId);

    // PSP balance provides capacity at a reduced ratio (e.g., 5% of verified balance)
    // because it's externally verified and liquid
    const PSP_CAPACITY_RATIO = 0.05;
    const pspCapacityBonus = Math.floor(pspTotal * PSP_CAPACITY_RATIO);

    const pspAccounts = Object.entries(byProvider).map(([provider, balance]) => ({
      provider,
      balance,
      capacityBonus: Math.floor(balance * PSP_CAPACITY_RATIO),
    }));

    return {
      collateralCapacity,
      pspCapacityBonus,
      totalCapacity: collateralCapacity + pspCapacityBonus,
      pspAccounts,
    };
  }
}

export const liquidityCapacityService = new LiquidityCapacityService();
