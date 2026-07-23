/** GET /api/v1/extensions/:id — extension detail with reviews */
import { NextRequest } from "next/server";
import { extensionService } from "@/lib/core/extensions/extension-service";
import { apiSuccess, withErrorHandler, apiError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ext = await extensionService.getExtension(id);
  if (!ext) return apiError("NOT_FOUND", "Extension not found", 404);
  return apiSuccess(ext);
}

export { handleGet as GET };
export const _ = withErrorHandler;
