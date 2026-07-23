import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const schema = z.object({ identityId: z.string(), methodType: z.string().optional() });

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const result = await iamService.setupMFA(input.identityId, input.methodType);
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handlePost);
