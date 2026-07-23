import { NextRequest } from "next/server";
import { z } from "zod";
import { complianceService } from "@/lib/core/compliance/compliance-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ name: z.string(), ruleType: z.string(), conditions: z.record(z.string(), z.any()).optional(), action: z.string().optional(), jurisdiction: z.string().optional(), entityType: z.string().optional(), priority: z.number().optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const rules = await complianceService.listRules();
  return apiSuccess(rules);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const id = await complianceService.createRule(input);
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
