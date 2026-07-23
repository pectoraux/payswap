/** GET /api/v1/extensions/installed — list installed extensions for an org */
import { NextRequest } from "next/server";
import { extensionService } from "@/lib/core/extensions/extension-service";
import { apiSuccess, withErrorHandler, apiError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const organizationId = searchParams.get("organizationId");
  if (!organizationId) return apiError("VALIDATION_ERROR", "organizationId required", 422);
  const installs = await extensionService.listInstalls(organizationId);
  return apiSuccess(installs);
}

export { handleGet as GET };
