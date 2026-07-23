import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate, apiError } from "@/lib/core/api-helpers";
import { isDemoProviderEnabled } from "@/lib/auth/identity-config";

const schema = z.object({ email: z.string().email() });

async function handlePost(req: NextRequest) {
  // Demo Identity Provider — can be disabled in production via env flag
  if (!isDemoProviderEnabled()) {
    return apiError(
      "AUTHENTICATION_ERROR",
      "Demo Identity Provider is disabled in this environment",
      403
    );
  }

  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);

  // Lazy-init demo accounts if missing (idempotent)
  try {
    await iamService.createDemoAccounts();
  } catch {
    // ignore — demoLogin below will return 404 if the account still doesn't exist
  }

  const result = await iamService.demoLogin(input.email);
  if (!result) return apiError("AUTHENTICATION_ERROR", "Demo account not found", 404);
  return apiSuccess(result);
}

export const POST = withErrorHandler(handlePost);
