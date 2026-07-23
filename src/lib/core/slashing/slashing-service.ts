/**
 * SlashingService — enforces penalties on misbehaving providers
 *
 * Actions: WARNING → CAPACITY_REDUCTION → COLLATERAL_FREEZE → PARTIAL_SLASH → FULL_SLASH → REMOVAL → BAN
 * Slash percentages: 5%, 10%, 25%, 100% (configurable)
 */

import { db } from "../../db";
import { SlashingAction, type SlashingEventInfo } from "../../packages/shared/m6";
import { escrowService } from "../escrow/escrow-service";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const SLASHING_EVENTS = {
  PROVIDER_SLASHED: "provider.slashed",
  PROVIDER_WARNED: "provider.warned",
  PROVIDER_BANNED: "provider.banned",
} as const;

function toInfo(row: {
  id: string; providerId: string; escrowId: string | null; fraudIncidentId: string | null;
  action: string; slashPercentage: number; slashedAmount: string; reason: string;
  status: string; executedBy: string; executedAt: Date;
}): SlashingEventInfo {
  return {
    id: row.id,
    providerId: row.providerId,
    escrowId: row.escrowId,
    fraudIncidentId: row.fraudIncidentId,
    action: row.action as SlashingAction,
    slashPercentage: row.slashPercentage,
    slashedAmount: row.slashedAmount,
    reason: row.reason,
    status: row.status,
    executedBy: row.executedBy,
    executedAt: row.executedAt.toISOString(),
  };
}

const SEVERITY_TO_ACTION: Record<string, { action: SlashingAction; percentage: number }> = {
  LOW: { action: SlashingAction.WARNING, percentage: 0 },
  MEDIUM: { action: SlashingAction.CAPACITY_REDUCTION, percentage: 0.05 },
  HIGH: { action: SlashingAction.PARTIAL_SLASH, percentage: 0.25 },
  CRITICAL: { action: SlashingAction.FULL_SLASH, percentage: 1.0 },
};

export class SlashingService {
  /**
   * Execute a slashing action on a provider.
   */
  async execute(input: {
    providerId: string;
    escrowId?: string;
    fraudIncidentId?: string;
    action: SlashingAction;
    slashPercentage?: number;
    reason: string;
    executedBy?: string;
  }): Promise<SlashingEventInfo> {
    const percentage = input.slashPercentage ?? this.getDefaultPercentage(input.action);

    let slashedAmount = "0";
    let escrowId = input.escrowId;

    // If slashing involves collateral, execute on escrow
    if (percentage > 0 && (input.action === SlashingAction.PARTIAL_SLASH || input.action === SlashingAction.FULL_SLASH)) {
      if (!escrowId) {
        const escrows = await escrowService.getByProvider(input.providerId);
        if (escrows.length > 0) escrowId = escrows[0].id;
      }
      if (escrowId) {
        const result = await escrowService.slash(escrowId, percentage, input.reason);
        slashedAmount = result.slashedAmount;
      }
    }

    // If freezing, freeze the escrow
    if (input.action === SlashingAction.COLLATERAL_FREEZE && escrowId) {
      await escrowService.freeze(escrowId, input.reason);
    }

    const row = await db.slashingEvent.create({
      data: {
        providerId: input.providerId,
        escrowId: escrowId ?? null,
        fraudIncidentId: input.fraudIncidentId ?? null,
        action: input.action,
        slashPercentage: percentage,
        slashedAmount,
        reason: input.reason,
        status: "EXECUTED",
        executedBy: input.executedBy ?? "SYSTEM",
        executedAt: new Date(),
      },
    });

    const info = toInfo(row);
    const bus = getEventBus();
    const eventMap: Partial<Record<SlashingAction, string>> = {
      [SlashingAction.WARNING]: SLASHING_EVENTS.PROVIDER_WARNED,
      [SlashingAction.BAN]: SLASHING_EVENTS.PROVIDER_BANNED,
    };
    if (eventMap[input.action]) {
      await bus.publish(eventMap[input.action]!, info, { providerId: input.providerId });
    }
    await bus.publish(SLASHING_EVENTS.PROVIDER_SLASHED, info, { providerId: input.providerId });
    await auditService.log({ action: "slashing.executed", resource: "slashing_event", metadata: { slashingId: row.id, providerId: input.providerId, action: input.action, percentage, slashedAmount } });

    return info;
  }

  /**
   * Auto-slash based on fraud severity.
   */
  async autoSlash(input: { providerId: string; fraudIncidentId: string; severity: string; reason: string }): Promise<SlashingEventInfo> {
    const config = SEVERITY_TO_ACTION[input.severity] ?? SEVERITY_TO_ACTION.HIGH;
    return this.execute({
      providerId: input.providerId,
      fraudIncidentId: input.fraudIncidentId,
      action: config.action,
      slashPercentage: config.percentage,
      reason: input.reason,
      executedBy: "AUTO_SYSTEM",
    });
  }

  private getDefaultPercentage(action: SlashingAction): number {
    switch (action) {
      case SlashingAction.WARNING: return 0;
      case SlashingAction.CAPACITY_REDUCTION: return 0.05;
      case SlashingAction.COLLATERAL_FREEZE: return 0;
      case SlashingAction.PARTIAL_SLASH: return 0.25;
      case SlashingAction.FULL_SLASH: return 1.0;
      case SlashingAction.REMOVAL: return 0;
      case SlashingAction.BAN: return 0;
      default: return 0;
    }
  }

  async getById(id: string): Promise<SlashingEventInfo | null> {
    const row = await db.slashingEvent.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async list(filters?: { providerId?: string }): Promise<SlashingEventInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.providerId) where.providerId = filters.providerId;
    const rows = await db.slashingEvent.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
    return rows.map(toInfo);
  }
}

export const slashingService = new SlashingService();
export { SLASHING_EVENTS };
