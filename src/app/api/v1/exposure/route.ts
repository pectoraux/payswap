/** GET /api/v1/exposure + GET /:id */
import { NextRequest } from "next/server";
import { exposureService } from "@/lib/core/exposure/exposure-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const providerId = searchParams.get("providerId");
  if (providerId) {
    const exposure = await exposureService.get(providerId);
    return apiSuccess(exposure);
  }
  const exposures = await exposureService.list();
  return apiSuccess(exposures);
}

export const GET = withErrorHandler(handleGet);
