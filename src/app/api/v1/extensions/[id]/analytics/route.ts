/** GET /api/v1/extensions/:id/analytics — per-extension analytics + logs */
import { NextRequest } from "next/server";
import { extensionService } from "@/lib/core/extensions/extension-service";
import { apiSuccess, withErrorHandler, apiError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: _id } = await params;
  const { searchParams } = new URL(req.url);
  const installId = searchParams.get("installId");
  if (!installId) return apiError("VALIDATION_ERROR", "installId required", 422);
  const analytics = await extensionService.getExtensionAnalytics(installId);
  if (!analytics) return apiError("NOT_FOUND", "Install not found", 404);
  return apiSuccess(analytics);
}

export { handleGet as GET };
