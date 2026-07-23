import { NextRequest } from "next/server";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler } from "@/lib/core/api-helpers";

/**
 * DELETE /auth/sessions/:id — revoke a session.
 * Also accepts POST (for clients that can't send DELETE).
 */
async function handleDelete(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await iamService.revokeSession(id, "Revoked via API");
  return apiSuccess({ revoked: true });
}

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await iamService.revokeSession(id, "Revoked via API");
  return apiSuccess({ revoked: true });
}

export const DELETE = withErrorHandler(handleDelete);
export const POST = withErrorHandler(handlePost);
