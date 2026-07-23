import { NextRequest } from "next/server";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, apiError } from "@/lib/core/api-helpers";

/**
 * GET /auth/sessions
 * Returns active sessions for the authenticated identity (resolved from the
 * Bearer access token). Falls back to `identityId` query param for service
 * accounts / admin tooling.
 */
async function handleGet(req: NextRequest) {
  const auth = req.headers.get("authorization");
  let identityId: string | null = null;

  if (auth) {
    const token = auth.replace("Bearer ", "");
    const session = await iamService.getSession(token);
    if (session) identityId = session.identityId;
  }

  // Fallback to query param (admin/service-account use case)
  if (!identityId) {
    const { searchParams } = new URL(req.url);
    identityId = searchParams.get("identityId");
  }

  if (!identityId) return apiError("AUTHENTICATION_ERROR", "Authentication required", 401);
  const sessions = await iamService.listSessions(identityId);
  return apiSuccess(sessions);
}

export { handleGet as GET };
