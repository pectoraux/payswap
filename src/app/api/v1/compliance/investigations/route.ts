import { NextRequest } from "next/server";
import { z } from "zod";
import { complianceService } from "@/lib/core/compliance/compliance-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ caseType: z.string(), title: z.string(), description: z.string().optional(), amlAlertId: z.string().optional(), entityId: z.string().optional(), entityType: z.string().optional(), priority: z.string().optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const cases = await complianceService.listInvestigations({
    status: searchParams.get("status") ?? undefined,
    caseType: searchParams.get("caseType") ?? undefined,
    priority: searchParams.get("priority") ?? undefined,
  });
  return apiSuccess(cases);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const id = await complianceService.createInvestigation(input);
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
