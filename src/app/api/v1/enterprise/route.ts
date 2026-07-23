import { NextRequest } from "next/server";
import { z } from "zod";
import { adoptionService } from "@/lib/core/adoption/adoption-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ organizationId: z.string(), enterpriseType: z.string(), treasuryControls: z.record(z.string(), z.any()).optional(), spendingPolicies: z.record(z.string(), z.any()).optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const enterprises = await adoptionService.listEnterprises(searchParams.get("organizationId") ?? undefined);
  return apiSuccess(enterprises);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const id = await adoptionService.createEnterprise(input);
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
