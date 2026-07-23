/**
 * Intent Service — foundation for all financial actions.
 *
 * Pattern: intent → processing → settlement → completion
 * Enables retries, reversals, disputes, cross-border settlement.
 *
 * Milestone 1: only lifecycle management, no payment processing.
 */

import { db } from "../../db";
import { IntentType, IntentStatus, IntentMetadata, safeJsonStringify } from "../../packages/shared";
import { getEventBus, PaySwapEvents } from "../events/event-bus";

export interface CreateIntentInput {
  type: IntentType;
  organizationId?: string;
  createdById?: string;
  metadata?: IntentMetadata;
}

export interface Intent {
  id: string;
  type: string;
  status: string;
  organizationId: string | null;
  metadata: IntentMetadata;
  createdAt: Date;
  updatedAt: Date;
}

function toIntent(row: {
  id: string;
  type: string;
  status: string;
  organizationId: string | null;
  metadata: string;
  createdAt: Date;
  updatedAt: Date;
}): Intent {
  let parsed: IntentMetadata = {};
  try {
    parsed = JSON.parse(row.metadata);
  } catch {
    parsed = {};
  }
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    organizationId: row.organizationId,
    metadata: parsed,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class IntentService {
  async create(input: CreateIntentInput): Promise<Intent> {
    const row = await db.intent.create({
      data: {
        type: input.type,
        status: IntentStatus.CREATED,
        organizationId: input.organizationId ?? null,
        createdById: input.createdById ?? null,
        metadata: safeJsonStringify(input.metadata ?? {}),
      },
    });

    const intent = toIntent(row);
    const bus = getEventBus();
    await bus.publish(PaySwapEvents.INTENT_CREATED, intent, { intentId: intent.id });

    return intent;
  }

  async getById(id: string): Promise<Intent | null> {
    const row = await db.intent.findUnique({ where: { id } });
    return row ? toIntent(row) : null;
  }

  async list(filters?: {
    organizationId?: string;
    type?: IntentType;
    status?: IntentStatus;
    limit?: number;
  }): Promise<Intent[]> {
    const where: Record<string, unknown> = {};
    if (filters?.organizationId) where.organizationId = filters.organizationId;
    if (filters?.type) where.type = filters.type;
    if (filters?.status) where.status = filters.status;

    const rows = await db.intent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: Math.min(filters?.limit ?? 50, 100),
    });

    return rows.map(toIntent);
  }

  async transition(
    id: string,
    newStatus: IntentStatus,
    metadataPatch?: IntentMetadata
  ): Promise<Intent> {
    const existing = await db.intent.findUnique({ where: { id } });
    if (!existing) throw new Error(`Intent not found: ${id}`);

    const currentMeta: IntentMetadata = (() => {
      try {
        return JSON.parse(existing.metadata);
      } catch {
        return {};
      }
    })();

    const merged = { ...currentMeta, ...(metadataPatch ?? {}) };

    const row = await db.intent.update({
      where: { id },
      data: {
        status: newStatus,
        metadata: safeJsonStringify(merged),
      },
    });

    const intent = toIntent(row);
    const bus = getEventBus();
    const eventMap: Record<IntentStatus, string> = {
      [IntentStatus.CREATED]: PaySwapEvents.INTENT_CREATED,
      [IntentStatus.PROCESSING]: PaySwapEvents.INTENT_PROCESSING,
      [IntentStatus.COMPLETED]: PaySwapEvents.INTENT_COMPLETED,
      [IntentStatus.FAILED]: PaySwapEvents.INTENT_FAILED,
      [IntentStatus.REVERSED]: PaySwapEvents.INTENT_REVERSED,
    };
    await bus.publish(eventMap[newStatus], intent, { intentId: id });

    return intent;
  }
}

export const intentService = new IntentService();
