import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const schema = z.object({ identityId: z.string(), code: z.string() });

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const verified = await iamService.verifyMFA(input.identityId, input.code);
  return apiSuccess({ verified });
}

export const POST = withErrorHandler(handlePost);
