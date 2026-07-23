/** GET /api/v1/extensions/stats — aggregated stats across all extensions for an org */
import { NextRequest } from "next/server";
import { extensionService } from "@/lib/core/extensions/extension-service";
import { db } from "@/lib/db";
import { apiSuccess, withErrorHandler, apiError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const organizationId = searchParams.get("organizationId");
  if (!organizationId) return apiError("VALIDATION_ERROR", "organizationId required", 422);

  const [installs, lottery, credit, referral] = await Promise.all([
    extensionService.listInstalls(organizationId),
    extensionService.getLotteryStats(organizationId),
    extensionService.getCreditStats(organizationId),
    extensionService.getReferralStats(organizationId),
  ]);

  const totalEvents = installs.reduce((s, i) => s + i.eventsProcessed, 0);
  const totalInstalls = installs.length;

  return apiSuccess({
    totalInstalls,
    totalEvents,
    activeInstalls: installs.filter((i) => i.status === "ACTIVE").length,
    testModeInstalls: installs.filter((i) => i.mode === "TEST").length,
    liveModeInstalls: installs.filter((i) => i.mode === "LIVE").length,
    lottery,
    credit,
    referral,
  });
}

export { handleGet as GET };
