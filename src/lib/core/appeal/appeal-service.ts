/**
 * AppealService — providers can dispute slashing
 *
 * Lifecycle: OPEN → UNDER_REVIEW → APPROVED/REJECTED → EXECUTED
 * Appeals never block urgent user compensation.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { AppealStatus, type AppealInfo } from "../../packages/shared/m6";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const APPEAL_EVENTS = {
  APPEAL_OPENED: "appeal.opened",
  APPEAL_RESOLVED: "appeal.resolved",
} as const;

function toInfo(row: {
  id: string; providerId: string; slashingEventId: string | null; escrowId: string | null;
  reason: string; status: string; reviewedBy: string | null; reviewNotes: string | null;
  resolution: string | null; createdAt: Date; reviewedAt: Date | null;
}): AppealInfo {
  return {
    id: row.id,
    providerId: row.providerId,
    slashingEventId: row.slashingEventId,
    escrowId: row.escrowId,
    reason: row.reason,
    status: row.status as AppealStatus,
    reviewedBy: row.reviewedBy,
    reviewNotes: row.reviewNotes,
    resolution: row.resolution,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
  };
}

export class AppealService {
  async open(input: { providerId: string; slashingEventId?: string; escrowId?: string; reason: string; evidence?: Record<string, unknown> }): Promise<AppealInfo> {
    const row = await db.appeal.create({
      data: {
        providerId: input.providerId,
        slashingEventId: input.slashingEventId ?? null,
        escrowId: input.escrowId ?? null,
        reason: input.reason,
        evidence: safeJsonStringify(input.evidence ?? {}),
        status: AppealStatus.OPEN,
      },
    });

    const info = toInfo(row);
    const bus = getEventBus();
    await bus.publish(APPEAL_EVENTS.APPEAL_OPENED, info, { appealId: row.id });
    await auditService.log({ action: "appeal.opened", resource: "appeal", metadata: { appealId: row.id, providerId: input.providerId } });
    return info;
  }

  async review(id: string, reviewedBy: string): Promise<AppealInfo> {
    const updated = await db.appeal.update({
      where: { id },
      data: { status: AppealStatus.UNDER_REVIEW, reviewedBy, reviewedAt: new Date() },
    });
    return toInfo(updated);
  }

  async approve(id: string, reviewNotes: string, resolution: string): Promise<AppealInfo> {
    const updated = await db.appeal.update({
      where: { id },
      data: { status: AppealStatus.APPROVED, reviewNotes, resolution, reviewedAt: new Date() },
    });
    const bus = getEventBus();
    await bus.publish(APPEAL_EVENTS.APPEAL_RESOLVED, { appealId: id, status: "APPROVED" }, { appealId: id });
    await auditService.log({ action: "appeal.approved", resource: "appeal", metadata: { appealId: id, reviewNotes, resolution } });
    return toInfo(updated);
  }

  async reject(id: string, reviewNotes: string): Promise<AppealInfo> {
    const updated = await db.appeal.update({
      where: { id },
      data: { status: AppealStatus.REJECTED, reviewNotes, reviewedAt: new Date() },
    });
    const bus = getEventBus();
    await bus.publish(APPEAL_EVENTS.APPEAL_RESOLVED, { appealId: id, status: "REJECTED" }, { appealId: id });
    await auditService.log({ action: "appeal.rejected", resource: "appeal", metadata: { appealId: id, reviewNotes } });
    return toInfo(updated);
  }

  async getById(id: string): Promise<AppealInfo | null> {
    const row = await db.appeal.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async list(filters?: { providerId?: string; status?: AppealStatus }): Promise<AppealInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.providerId) where.providerId = filters.providerId;
    if (filters?.status) where.status = filters.status;
    const rows = await db.appeal.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
    return rows.map(toInfo);
  }
}

export const appealService = new AppealService();
export { APPEAL_EVENTS };
