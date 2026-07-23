import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const requestSchema = z.object({ email: z.string().email() });
const resetSchema = z.object({ token: z.string(), newPassword: z.string().min(8) });

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  if (body.token) {
    const input = validate(resetSchema, body);
    await iamService.resetPassword(input.token, input.newPassword);
    return apiSuccess({ reset: true });
  }
  const input = validate(requestSchema, body);
  await iamService.requestPasswordReset(input.email);
  return apiSuccess({ sent: true });
}

export const POST = withErrorHandler(handlePost);
