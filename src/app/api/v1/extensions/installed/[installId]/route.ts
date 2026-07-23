/** DELETE /api/v1/extensions/installed/:installId — uninstall extension */
import { NextRequest } from "next/server";
import { extensionService } from "@/lib/core/extensions/extension-service";
import { apiSuccess, withErrorHandler } from "@/lib/core/api-helpers";

async function handleDelete(req: NextRequest, { params }: { params: Promise<{ installId: string }> }) {
  const { installId } = await params;
  await extensionService.uninstall(installId);
  return apiSuccess({ uninstalled: true });
}

export const DELETE = withErrorHandler(handleDelete);
