import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const schema = z.object({ identityId: z.string(), currentPassword: z.string(), newPassword: z.string().min(8) });

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  await iamService.changePassword(input.identityId, input.currentPassword, input.newPassword);
  return apiSuccess({ changed: true });
}

export const POST = withErrorHandler(handlePost);
