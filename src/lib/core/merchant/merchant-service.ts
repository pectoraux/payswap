/**
 * Merchant Service — complete merchant onboarding & management.
 *
 * Integrates with: Organization, AuditService, EventBus, CountryAdapter
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import {
  MerchantStatus,
  MerchantVerificationLevel,
  type MerchantProfile,
} from "../../packages/shared/m2";
import { getEventBus, PaySwapEvents } from "../events/event-bus";
import { auditService } from "../audit/audit-service";

const MERCHANT_EVENTS = {
  ...PaySwapEvents,
  MERCHANT_ONBOARDED: "merchant.onboarded",
  MERCHANT_VERIFIED: "merchant.verified",
  MERCHANT_SUSPENDED: "merchant.suspended",
} as const;

export interface OnboardMerchantInput {
  organizationId: string;
  businessName: string;
  businessType?: string;
  registrationNumber?: string;
  taxId?: string;
  country: string;
  settlementPreferences?: Record<string, unknown>;
  fxPreferences?: Record<string, unknown>;
  reservePreferences?: Record<string, unknown>;
  webhookUrl?: string;
}

function toProfile(row: {
  id: string; organizationId: string; status: string; verificationLevel: string;
  businessName: string; businessType: string | null; registrationNumber: string | null;
  taxId: string | null; country: string;
  settlementPreferences: string; fxPreferences: string; reservePreferences: string;
  webhookUrl: string | null; totalVolume: string; totalTransactions: number;
  createdAt: Date;
}): MerchantProfile {
  return {
    id: row.id,
    organizationId: row.organizationId,
    status: row.status as MerchantStatus,
    verificationLevel: row.verificationLevel as MerchantVerificationLevel,
    businessName: row.businessName,
    businessType: row.businessType,
    registrationNumber: row.registrationNumber,
    taxId: row.taxId,
    country: row.country,
    settlementPreferences: parseJsonField(row.settlementPreferences, {}),
    fxPreferences: parseJsonField(row.fxPreferences, {}),
    reservePreferences: parseJsonField(row.reservePreferences, {}),
    webhookUrl: row.webhookUrl,
    totalVolume: row.totalVolume,
    totalTransactions: row.totalTransactions,
    createdAt: row.createdAt.toISOString(),
  };
}

export class MerchantService {
  async onboard(input: OnboardMerchantInput, actorId?: string): Promise<MerchantProfile> {
    // Check org exists
    const org = await db.organization.findUnique({ where: { id: input.organizationId } });
    if (!org) throw new Error("Organization not found");

    // Check not already a merchant
    const existing = await db.merchant.findUnique({ where: { organizationId: input.organizationId } });
    if (existing) throw new Error("Organization already has a merchant profile");

    const row = await db.merchant.create({
      data: {
        organizationId: input.organizationId,
        status: MerchantStatus.PENDING,
        verificationLevel: MerchantVerificationLevel.NONE,
        businessName: input.businessName,
        businessType: input.businessType ?? null,
        registrationNumber: input.registrationNumber ?? null,
        taxId: input.taxId ?? null,
        country: input.country,
        settlementPreferences: safeJsonStringify(input.settlementPreferences ?? {}),
        fxPreferences: safeJsonStringify(input.fxPreferences ?? {}),
        reservePreferences: safeJsonStringify(input.reservePreferences ?? {}),
        webhookUrl: input.webhookUrl ?? null,
      },
    });

    const profile = toProfile(row);
    const bus = getEventBus();
    await bus.publish(MERCHANT_EVENTS.MERCHANT_ONBOARDED, profile, { merchantId: row.id });

    await auditService.log({
      actorId,
      organizationId: input.organizationId,
      action: "merchant.onboarded",
      resource: "merchant",
      metadata: { merchantId: row.id, businessName: input.businessName, country: input.country },
    });

    return profile;
  }

  async getById(id: string): Promise<MerchantProfile | null> {
    const row = await db.merchant.findUnique({ where: { id } });
    return row ? toProfile(row) : null;
  }

  async getByOrganization(organizationId: string): Promise<MerchantProfile | null> {
    const row = await db.merchant.findUnique({ where: { organizationId } });
    return row ? toProfile(row) : null;
  }

  async list(filters?: { status?: MerchantStatus; country?: string }): Promise<MerchantProfile[]> {
    const where: Record<string, unknown> = {};
    if (filters?.status) where.status = filters.status;
    if (filters?.country) where.country = filters.country;
    const rows = await db.merchant.findMany({ where, orderBy: { createdAt: "desc" } });
    return rows.map(toProfile);
  }

  async verify(id: string, level: MerchantVerificationLevel, actorId?: string): Promise<MerchantProfile> {
    const row = await db.merchant.update({
      where: { id },
      data: {
        verificationLevel: level,
        status: MerchantStatus.ACTIVE,
      },
    });

    const profile = toProfile(row);
    const bus = getEventBus();
    await bus.publish(MERCHANT_EVENTS.MERCHANT_VERIFIED, profile, { merchantId: id, level });

    await auditService.log({
      actorId,
      action: "merchant.verified",
      resource: "merchant",
      metadata: { merchantId: id, level },
    });

    return profile;
  }

  async suspend(id: string, reason: string, actorId?: string): Promise<MerchantProfile> {
    const row = await db.merchant.update({
      where: { id },
      data: { status: MerchantStatus.SUSPENDED },
    });

    const profile = toProfile(row);
    const bus = getEventBus();
    await bus.publish(MERCHANT_EVENTS.MERCHANT_SUSPENDED, profile, { merchantId: id, reason });

    await auditService.log({
      actorId,
      action: "merchant.suspended",
      resource: "merchant",
      metadata: { merchantId: id, reason },
    });

    return profile;
  }

  async updatePreferences(
    id: string,
    prefs: {
      settlement?: Record<string, unknown>;
      fx?: Record<string, unknown>;
      reserve?: Record<string, unknown>;
      webhookUrl?: string;
    }
  ): Promise<MerchantProfile> {
    const row = await db.merchant.findUnique({ where: { id } });
    if (!row) throw new Error("Merchant not found");

    const data: Record<string, unknown> = {};
    if (prefs.settlement) data.settlementPreferences = safeJsonStringify({ ...parseJsonField(row.settlementPreferences, {}), ...prefs.settlement });
    if (prefs.fx) data.fxPreferences = safeJsonStringify({ ...parseJsonField(row.fxPreferences, {}), ...prefs.fx });
    if (prefs.reserve) data.reservePreferences = safeJsonStringify({ ...parseJsonField(row.reservePreferences, {}), ...prefs.reserve });
    if (prefs.webhookUrl !== undefined) data.webhookUrl = prefs.webhookUrl;

    const updated = await db.merchant.update({ where: { id }, data });
    return toProfile(updated);
  }

  async recordTransaction(id: string, volume: string): Promise<MerchantProfile> {
    const row = await db.merchant.findUnique({ where: { id } });
    if (!row) throw new Error("Merchant not found");
    const updated = await db.merchant.update({
      where: { id },
      data: {
        totalVolume: String(Number(row.totalVolume) + Number(volume)),
        totalTransactions: row.totalTransactions + 1,
      },
    });
    return toProfile(updated);
  }
}

export const merchantService = new MerchantService();
export { MERCHANT_EVENTS };
