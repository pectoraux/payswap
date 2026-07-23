/** GET /api/v1/network/countries + stats */
import { NextRequest } from "next/server";
import { networkMarketplaceService } from "@/lib/core/marketplace/network-marketplace-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const stats = searchParams.get("stats") === "true";
  if (stats) {
    const s = await networkMarketplaceService.getNetworkStats();
    return apiSuccess(s);
  }
  const countries = await networkMarketplaceService.getCountries();
  return apiSuccess(countries);
}

export const GET = withErrorHandler(handleGet);
