import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const schema = z.object({
  identityId: z.string().min(1),
  ipAddress: z.string().optional(),
  userAgent: z.string().optional(),
  country: z.string().optional(),
});

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const assessment = await iamService.assessLoginRisk({
    identityId: input.identityId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    country: input.country,
  });
  return apiSuccess(assessment);
}

export const POST = withErrorHandler(handlePost);
