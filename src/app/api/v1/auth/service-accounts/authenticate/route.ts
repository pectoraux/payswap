import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate, apiError } from "@/lib/core/api-helpers";

const schema = z.object({
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
});

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const result = await iamService.authenticateServiceAccount(input.clientId, input.clientSecret);
  if (!result) {
    return apiError("AUTHENTICATION_ERROR", "Invalid service account credentials", 401);
  }
  return apiSuccess(result);
}

export const POST = withErrorHandler(handlePost);
