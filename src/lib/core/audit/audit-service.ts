/**
 * Audit Service — global audit logging.
 *
 * Every privileged action writes an audit record. Used for compliance,
 * forensic analysis, and operational dashboards.
 */

import { db } from "../../db";
import { safeJsonStringify } from "../../packages/shared";

export interface AuditLogInput {
  actorId?: string;
  organizationId?: string;
  action: string;
  resource: string;
  metadata?: Record<string, unknown>;
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  organizationId: string | null;
  action: string;
  resource: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export class AuditService {
  async log(input: AuditLogInput): Promise<AuditLogEntry> {
    const row = await db.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        organizationId: input.organizationId ?? null,
        action: input.action,
        resource: input.resource,
        metadata: safeJsonStringify(input.metadata ?? {}),
      },
    });

    return {
      id: row.id,
      actorId: row.actorId,
      organizationId: row.organizationId,
      action: row.action,
      resource: row.resource,
      metadata: input.metadata ?? {},
      createdAt: row.createdAt,
    };
  }

  async list(filters?: {
    actorId?: string;
    organizationId?: string;
    action?: string;
    limit?: number;
  }): Promise<AuditLogEntry[]> {
    const where: Record<string, unknown> = {};
    if (filters?.actorId) where.actorId = filters.actorId;
    if (filters?.organizationId) where.organizationId = filters.organizationId;
    if (filters?.action) where.action = filters.action;

    const rows = await db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: Math.min(filters?.limit ?? 50, 200),
    });

    return rows.map((r) => {
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(r.metadata);
      } catch {
        parsed = {};
      }
      return {
        id: r.id,
        actorId: r.actorId,
        organizationId: r.organizationId,
        action: r.action,
        resource: r.resource,
        metadata: parsed,
        createdAt: r.createdAt,
      };
    });
  }
}

export const auditService = new AuditService();
