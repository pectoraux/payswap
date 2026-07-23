/**
 * DELETE /api/v1/api-keys/:id — revoke an API key.
 * Also supports POST for clients that can't send DELETE.
 */
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { auditService } from "@/lib/core/audit/audit-service";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleDelete(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;

  const key = await db.apiKey.findUnique({ where: { id } });
  if (!key || key.organizationId !== ctx.organizationId) {
    throw new NotFoundError("API key not found");
  }

  await db.apiKey.update({
    where: { id },
    data: { revokedAt: new Date() },
  });

  await auditService.log({
    organizationId: ctx.organizationId,
    action: "api_key.revoked",
    resource: "api_key",
    metadata: { keyId: id, prefix: key.prefix },
  });

  return apiSuccess({ revoked: true });
}

export const DELETE = withErrorHandler(handleDelete);
export const POST = withErrorHandler(handleDelete);
