import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, apiError } from "@/lib/core/api-helpers";

/**
 * DELETE /auth/oauth/accounts/:id
 * Unlinks an OAuth account. The :id can be either the OAuthAccount id or
 * the provider name (with ?identityId= to disambiguate). Provider-name mode
 * is the canonical API since one identity can have at most one account per
 * provider.
 */
async function handleDelete(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const identityId = searchParams.get("identityId");

  // If id is a provider name and identityId is provided, use provider-name unlink
  if (identityId) {
    await iamService.unlinkOAuthAccount(identityId, id);
    return apiSuccess({ unlinked: true });
  }

  // Otherwise treat id as the OAuthAccount record id
  const account = await db.oAuthAccount.findUnique({ where: { id } });
  if (!account) return apiError("NOT_FOUND", "OAuth account not found", 404);
  await iamService.unlinkOAuthAccount(account.identityId, account.provider);
  return apiSuccess({ unlinked: true });
}

export const DELETE = withErrorHandler(handleDelete);
