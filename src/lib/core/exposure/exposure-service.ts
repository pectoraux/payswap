/**
 * ExposureService — real-time provider exposure tracking
 *
 * Tracks: current exposure, pending settlements, locked liquidity,
 * available capacity, max exposure, time-weighted exposure, peak exposure.
 *
 * Every payment updates exposure immediately.
 * Rejects new transactions when exposure exceeds policy.
 */

import { db } from "../../db";
import type { ProviderExposureInfo } from "../../packages/shared/m6";
import { getEventBus } from "../events/event-bus";

const EXPOSURE_EVENTS = {
  EXPOSURE_CHANGED: "exposure.changed",
  EXPOSURE_PEAK: "exposure.peak",
  EXPOSURE_REJECTED: "exposure.rejected",
} as const;

function toInfo(row: {
  id: string; providerId: string; currency: string; currentExposure: string;
  pendingSettlements: number; lockedLiquidity: string; availableCapacity: string;
  maxExposure: string; timeWeightedExposure: string; peakExposure: string;
  peakExposureAt: Date | null; lastUpdated: Date;
}): ProviderExposureInfo {
  return {
    id: row.id,
    providerId: row.providerId,
    currency: row.currency,
    currentExposure: row.currentExposure,
    pendingSettlements: row.pendingSettlements,
    lockedLiquidity: row.lockedLiquidity,
    availableCapacity: row.availableCapacity,
    maxExposure: row.maxExposure,
    timeWeightedExposure: row.timeWeightedExposure,
    peakExposure: row.peakExposure,
    peakExposureAt: row.peakExposureAt ? row.peakExposureAt.toISOString() : null,
    lastUpdated: row.lastUpdated.toISOString(),
  };
}

export class ExposureService {
  /**
   * Check if a provider can accept a new exposure of the given amount.
   */
  async canAccept(providerId: string, amount: string): Promise<{ canAccept: boolean; reason: string }> {
    const exposure = await db.providerExposure.findFirst({
      where: { providerId },
      orderBy: { createdAt: "desc" },
    });
    if (!exposure) return { canAccept: false, reason: "No exposure record" };

    const current = Number(exposure.currentExposure);
    const max = Number(exposure.maxExposure);
    const amt = Number(amount);

    if (current + amt > max) {
      return { canAccept: false, reason: `Exposure would exceed max: ${current + amt} > ${max}` };
    }
    return { canAccept: true, reason: "OK" };
  }

  /**
   * Increase exposure (when a payment is accepted).
   */
  async increase(providerId: string, amount: string): Promise<ProviderExposureInfo> {
    const exposure = await db.providerExposure.findFirst({
      where: { providerId },
      orderBy: { createdAt: "desc" },
    });
    if (!exposure) throw new Error("No exposure record for provider");

    const newExposure = Number(exposure.currentExposure) + Number(amount);
    const newLocked = Number(exposure.lockedLiquidity) + Number(amount);
    const newAvailable = Math.max(0, Number(exposure.availableCapacity) - Number(amount));
    const newPending = exposure.pendingSettlements + 1;
    const newPeak = Math.max(Number(exposure.peakExposure), newExposure);
    const peakExposureAt = newPeak > Number(exposure.peakExposure) ? new Date() : exposure.peakExposureAt;

    // Time-weighted: simple exponential moving average
    const tw = Number(exposure.timeWeightedExposure);
    const newTw = tw * 0.95 + newExposure * 0.05;

    const updated = await db.providerExposure.update({
      where: { id: exposure.id },
      data: {
        currentExposure: String(newExposure),
        lockedLiquidity: String(newLocked),
        availableCapacity: String(newAvailable),
        pendingSettlements: newPending,
        peakExposure: String(newPeak),
        peakExposureAt,
        timeWeightedExposure: String(newTw),
        lastUpdated: new Date(),
      },
    });

    const bus = getEventBus();
    await bus.publish(EXPOSURE_EVENTS.EXPOSURE_CHANGED, toInfo(updated), { providerId, change: "increase", amount });

    if (newPeak > Number(exposure.peakExposure)) {
      await bus.publish(EXPOSURE_EVENTS.EXPOSURE_PEAK, { providerId, peak: String(newPeak) }, { providerId });
    }

    return toInfo(updated);
  }

  /**
   * Decrease exposure (when a settlement completes).
   */
  async decrease(providerId: string, amount: string): Promise<ProviderExposureInfo> {
    const exposure = await db.providerExposure.findFirst({
      where: { providerId },
      orderBy: { createdAt: "desc" },
    });
    if (!exposure) throw new Error("No exposure record for provider");

    const newExposure = Math.max(0, Number(exposure.currentExposure) - Number(amount));
    const newLocked = Math.max(0, Number(exposure.lockedLiquidity) - Number(amount));
    const newPending = Math.max(0, exposure.pendingSettlements - 1);
    const newAvailable = Number(exposure.availableCapacity) + Number(amount);

    const updated = await db.providerExposure.update({
      where: { id: exposure.id },
      data: {
        currentExposure: String(newExposure),
        lockedLiquidity: String(newLocked),
        availableCapacity: String(newAvailable),
        pendingSettlements: newPending,
        lastUpdated: new Date(),
      },
    });

    const bus = getEventBus();
    await bus.publish(EXPOSURE_EVENTS.EXPOSURE_CHANGED, toInfo(updated), { providerId, change: "decrease", amount });

    return toInfo(updated);
  }

  async get(providerId: string): Promise<ProviderExposureInfo | null> {
    const row = await db.providerExposure.findFirst({ where: { providerId }, orderBy: { createdAt: "desc" } });
    return row ? toInfo(row) : null;
  }

  async list(): Promise<ProviderExposureInfo[]> {
    const rows = await db.providerExposure.findMany({ orderBy: { lastUpdated: "desc" } });
    return rows.map(toInfo);
  }

  /**
   * Get utilization rate for a provider.
   */
  async getUtilization(providerId: string): Promise<number> {
    const exposure = await this.get(providerId);
    if (!exposure) return 0;
    const max = Number(exposure.maxExposure);
    const current = Number(exposure.currentExposure);
    return max > 0 ? current / max : 0;
  }
}

export const exposureService = new ExposureService();
export { EXPOSURE_EVENTS };
