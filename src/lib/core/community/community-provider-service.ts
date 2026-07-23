/**
 * CommunityProviderService — community-operated liquidity nodes
 *
 * Activation lifecycle:
 *   REQUESTED → VERIFICATION → COLLATERAL_REQUIRED → ACTIVE → SUSPENDED → DEACTIVATED
 *
 * A community can activate PaySwap locally by:
 *   1. Acquiring tGHS collateral
 *   2. Locking it inside PaySwap reserve orchestration
 *   3. Passing verification
 *   4. Becoming a Ghana settlement provider
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import {
  CommunityProviderType,
  CommunityActivationStatus,
  VerificationStatus,
  type CommunityProviderInfo,
} from "../../packages/shared/m5";
import { collateralRiskEngine } from "../collateral-provider/collateral-risk-engine";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const COMMUNITY_EVENTS = {
  PROVIDER_REQUESTED: "community_provider.requested",
  PROVIDER_VERIFIED: "community_provider.verified",
  PROVIDER_COLLATERAL_LOCKED: "community_provider.collateral_locked",
  PROVIDER_ACTIVATED: "community_provider.activated",
  PROVIDER_SUSPENDED: "community_provider.suspended",
  PROVIDER_DEACTIVATED: "community_provider.deactivated",
} as const;

function toInfo(row: {
  id: string; organizationId: string | null; country: string; communityName: string;
  operatingRegion: string; providerType: string; activationStatus: string; verificationLevel: string;
  liquidityProviderId: string | null; walletId: string | null; lockedCollateral: string;
  collateralRatio: number; maxCapacity: string; currentExposure: string;
  transactionsFacilitated: number; totalVolume: string; rewardsEarned: string;
  activatedAt: Date | null; createdAt: Date;
}): CommunityProviderInfo {
  return {
    id: row.id,
    organizationId: row.organizationId,
    country: row.country,
    communityName: row.communityName,
    operatingRegion: row.operatingRegion,
    providerType: row.providerType as CommunityProviderType,
    activationStatus: row.activationStatus as CommunityActivationStatus,
    verificationLevel: row.verificationLevel,
    liquidityProviderId: row.liquidityProviderId,
    walletId: row.walletId,
    lockedCollateral: row.lockedCollateral,
    collateralRatio: row.collateralRatio,
    maxCapacity: row.maxCapacity,
    currentExposure: row.currentExposure,
    transactionsFacilitated: row.transactionsFacilitated,
    totalVolume: row.totalVolume,
    rewardsEarned: row.rewardsEarned,
    activatedAt: row.activatedAt ? row.activatedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export interface ApplyCommunityInput {
  organizationId?: string;
  country: string;
  communityName: string;
  operatingRegion: string;
  providerType?: CommunityProviderType;
}

export class CommunityProviderService {
  /**
   * Apply to become a community provider (step 1: REQUESTED).
   */
  async apply(input: ApplyCommunityInput): Promise<CommunityProviderInfo> {
    const row = await db.communityProvider.create({
      data: {
        organizationId: input.organizationId ?? null,
        country: input.country,
        communityName: input.communityName,
        operatingRegion: input.operatingRegion,
        providerType: input.providerType ?? CommunityProviderType.COMMUNITY,
        activationStatus: CommunityActivationStatus.REQUESTED,
        verificationLevel: VerificationStatus.NONE,
      },
    });

    // Create a community profile
    await db.communityProfile.create({
      data: {
        communityProviderId: row.id,
        country: input.country,
        region: input.operatingRegion,
        activationStatus: CommunityActivationStatus.REQUESTED,
      },
    });

    const info = toInfo(row);
    const bus = getEventBus();
    await bus.publish(COMMUNITY_EVENTS.PROVIDER_REQUESTED, info, { providerId: row.id });
    await auditService.log({ action: "community_provider.applied", resource: "community_provider", metadata: { providerId: row.id, country: input.country, communityName: input.communityName } });

    return info;
  }

  async getById(id: string): Promise<CommunityProviderInfo | null> {
    const row = await db.communityProvider.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async list(filters?: { country?: string; status?: CommunityActivationStatus; providerType?: CommunityProviderType }): Promise<CommunityProviderInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.country) where.country = filters.country;
    if (filters?.status) where.activationStatus = filters.status;
    if (filters?.providerType) where.providerType = filters.providerType;
    const rows = await db.communityProvider.findMany({ where, orderBy: { createdAt: "desc" } });
    return rows.map(toInfo);
  }

  /**
   * Move to VERIFICATION status (step 2).
   */
  async startVerification(id: string): Promise<CommunityProviderInfo> {
    return this.transition(id, CommunityActivationStatus.VERIFICATION);
  }

  /**
   * Complete verification — move to COLLATERAL_REQUIRED (step 3).
   */
  async completeVerification(id: string, verificationLevel: string): Promise<CommunityProviderInfo> {
    const row = await db.communityProvider.update({
      where: { id },
      data: {
        activationStatus: CommunityActivationStatus.COLLATERAL_REQUIRED,
        verificationLevel,
      },
    });
    const info = toInfo(row);
    const bus = getEventBus();
    await bus.publish(COMMUNITY_EVENTS.PROVIDER_VERIFIED, info, { providerId: id, verificationLevel });
    await auditService.log({ action: "community_provider.verified", resource: "community_provider", metadata: { providerId: id, verificationLevel } });
    return info;
  }

  /**
   * Lock collateral — the key step. Computes dynamic collateral ratio and capacity.
   * After this, the provider can be activated.
   */
  async lockCollateral(id: string, amount: string): Promise<CommunityProviderInfo> {
    const provider = await db.communityProvider.findUnique({ where: { id } });
    if (!provider) throw new Error("Community provider not found");
    if (provider.activationStatus !== CommunityActivationStatus.COLLATERAL_REQUIRED && provider.activationStatus !== CommunityActivationStatus.ACTIVE) {
      throw new Error(`Cannot lock collateral in status: ${provider.activationStatus}`);
    }

    // Calculate dynamic collateral ratio based on reputation/verification
    const ratio = await collateralRiskEngine.calculateRatio({
      reputationScore: 50, // default for new providers, improves over time
      verificationStatus: provider.verificationLevel,
      fraudScore: 0,
      settlementSuccessRate: 0,
    });

    const capacity = Math.floor(Number(amount) * ratio);

    const updated = await db.communityProvider.update({
      where: { id },
      data: {
        lockedCollateral: amount,
        collateralRatio: ratio,
        maxCapacity: String(capacity),
      },
    });

    const info = toInfo(updated);
    const bus = getEventBus();
    await bus.publish(COMMUNITY_EVENTS.PROVIDER_COLLATERAL_LOCKED, info, { providerId: id, amount, ratio, capacity: String(capacity) });
    await auditService.log({ action: "community_provider.collateral_locked", resource: "community_provider", metadata: { providerId: id, amount, ratio, capacity: String(capacity) } });

    return info;
  }

  /**
   * Activate the provider — they can now facilitate settlements (step 4: ACTIVE).
   */
  async activate(id: string): Promise<CommunityProviderInfo> {
    const provider = await db.communityProvider.findUnique({ where: { id } });
    if (!provider) throw new Error("Community provider not found");
    if (provider.activationStatus !== CommunityActivationStatus.COLLATERAL_REQUIRED) {
      throw new Error(`Cannot activate from status: ${provider.activationStatus}`);
    }
    if (Number(provider.lockedCollateral) === 0) throw new Error("Cannot activate: no collateral locked");

    const updated = await db.communityProvider.update({
      where: { id },
      data: {
        activationStatus: CommunityActivationStatus.ACTIVE,
        activatedAt: new Date(),
      },
    });

    const info = toInfo(updated);
    const bus = getEventBus();
    await bus.publish(COMMUNITY_EVENTS.PROVIDER_ACTIVATED, info, { providerId: id });
    await auditService.log({ action: "community_provider.activated", resource: "community_provider", metadata: { providerId: id, country: provider.country } });

    return info;
  }

  async suspend(id: string, reason: string): Promise<CommunityProviderInfo> {
    const updated = await db.communityProvider.update({
      where: { id },
      data: { activationStatus: CommunityActivationStatus.SUSPENDED, suspendedAt: new Date() },
    });
    const info = toInfo(updated);
    const bus = getEventBus();
    await bus.publish(COMMUNITY_EVENTS.PROVIDER_SUSPENDED, info, { providerId: id, reason });
    await auditService.log({ action: "community_provider.suspended", resource: "community_provider", metadata: { providerId: id, reason } });
    return info;
  }

  async deactivate(id: string): Promise<CommunityProviderInfo> {
    const provider = await db.communityProvider.findUnique({ where: { id } });
    if (!provider) throw new Error("Provider not found");
    if (Number(provider.currentExposure) > 0) throw new Error("Cannot deactivate: outstanding exposure");

    const updated = await db.communityProvider.update({
      where: { id },
      data: { activationStatus: CommunityActivationStatus.DEACTIVATED },
    });
    const info = toInfo(updated);
    const bus = getEventBus();
    await bus.publish(COMMUNITY_EVENTS.PROVIDER_DEACTIVATED, info, { providerId: id });
    await auditService.log({ action: "community_provider.deactivated", resource: "community_provider", metadata: { providerId: id } });
    return info;
  }

  /**
   * Check if a provider can facilitate a transaction of a given amount.
   */
  async canFacilitate(id: string, amount: string): Promise<{ canFacilitate: boolean; reason: string }> {
    const provider = await db.communityProvider.findUnique({ where: { id } });
    if (!provider) return { canFacilitate: false, reason: "Provider not found" };
    if (provider.activationStatus !== CommunityActivationStatus.ACTIVE) {
      return { canFacilitate: false, reason: `Provider not active (status: ${provider.activationStatus})` };
    }
    const available = Number(provider.maxCapacity) - Number(provider.currentExposure);
    if (available < Number(amount)) {
      return { canFacilitate: false, reason: `Insufficient capacity: ${available} < ${amount}` };
    }
    return { canFacilitate: true, reason: "OK" };
  }

  /**
   * Record a facilitated transaction (updates metrics).
   */
  async recordTransaction(id: string, amount: string): Promise<CommunityProviderInfo> {
    const provider = await db.communityProvider.findUnique({ where: { id } });
    if (!provider) throw new Error("Provider not found");
    const updated = await db.communityProvider.update({
      where: { id },
      data: {
        transactionsFacilitated: provider.transactionsFacilitated + 1,
        totalVolume: String(Number(provider.totalVolume) + Number(amount)),
        currentExposure: String(Number(provider.currentExposure) + Number(amount)),
      },
    });
    return toInfo(updated);
  }

  /**
   * Get capacity info for a provider.
   */
  async getCapacity(id: string) {
    const provider = await db.communityProvider.findUnique({ where: { id } });
    if (!provider) throw new Error("Provider not found");
    const max = Number(provider.maxCapacity);
    const exposure = Number(provider.currentExposure);
    const available = max - exposure;
    return {
      providerId: id,
      lockedCollateral: provider.lockedCollateral,
      collateralRatio: provider.collateralRatio,
      maxCapacity: provider.maxCapacity,
      currentExposure: provider.currentExposure,
      availableCapacity: String(Math.max(0, available)),
      utilizationRate: max > 0 ? exposure / max : 0,
    };
  }

  private async transition(id: string, newStatus: CommunityActivationStatus): Promise<CommunityProviderInfo> {
    const updated = await db.communityProvider.update({ where: { id }, data: { activationStatus: newStatus } });
    return toInfo(updated);
  }
}

export const communityProviderService = new CommunityProviderService();
export { COMMUNITY_EVENTS };
