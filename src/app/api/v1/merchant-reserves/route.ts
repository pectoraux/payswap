/** GET /api/v1/merchant-reserves — list contributions + overview */
import { NextRequest } from "next/server";
import { merchantReserveContributionService } from "@/lib/core/virtual-reserve/merchant-contribution-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const overview = searchParams.get("overview") === "true";
  if (overview) {
    const ov = await merchantReserveContributionService.getOverview();
    return apiSuccess(ov);
  }
  const contributions = await merchantReserveContributionService.list();
  return apiSuccess(contributions);
}

export const GET = withErrorHandler(handleGet);
