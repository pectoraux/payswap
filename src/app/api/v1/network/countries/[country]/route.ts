/** GET /api/v1/network/countries/:country */
import { NextRequest } from "next/server";
import { networkMarketplaceService } from "@/lib/core/marketplace/network-marketplace-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ country: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { country } = await params;
  const info = await networkMarketplaceService.getCountry(country.toUpperCase());
  return apiSuccess(info);
}

export const GET = withErrorHandler(handleGet);
