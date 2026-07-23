import { NextRequest } from "next/server";
import { z } from "zod";
import { complianceService } from "@/lib/core/compliance/compliance-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ identityProfileId: z.string(), provider: z.string(), businessName: z.string(), registrationNumber: z.string().optional(), jurisdiction: z.string().optional() });

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const result = await complianceService.runKYB(input);
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handlePost);
