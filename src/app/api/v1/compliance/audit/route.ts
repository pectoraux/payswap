import { NextRequest } from "next/server";
import { complianceService } from "@/lib/core/compliance/compliance-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const audit = await complianceService.listAudit({
    entityType: searchParams.get("entityType") ?? undefined,
    action: searchParams.get("action") ?? undefined,
    decision: searchParams.get("decision") ?? undefined,
  });
  return apiSuccess(audit);
}

export const GET = withErrorHandler(handleGet);
