import { NextRequest } from "next/server";
import { iamService } from "@/lib/core/iam/iam-service";
import { db } from "@/lib/db";
import { apiSuccess, withErrorHandler, apiError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (!auth) return apiError("AUTHENTICATION_ERROR", "No token", 401);
  const token = auth.replace("Bearer ", "");
  const session = await iamService.getSession(token);
  if (!session) return apiError("AUTHENTICATION_ERROR", "Invalid or expired session", 401);

  // Resolve role from the primary organization membership (if any), else fall back to CUSTOMER
  let role = "CUSTOMER";
  try {
    const membership = await db.organizationUser.findFirst({
      where: { identityId: session.identityId, status: "ACTIVE" },
      orderBy: { joinedAt: "asc" },
    });
    if (membership) role = membership.role;
  } catch {
    // ignore — default role
  }

  return apiSuccess({
    identityId: session.identityId,
    email: session.identity.email,
    name: session.identity.name,
    avatar: session.identity.avatar,
    identityType: session.identity.identityType,
    emailVerified: session.identity.emailVerified,
    mfaEnabled: session.identity.mfaEnabled,
    role,
  });
}

export const GET = withErrorHandler(handleGet);
