/**
 * GET /api/v1/audit-logs — list audit logs for authenticated org
 */
import { NextRequest } from "next/server";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { auditService } from "@/lib/core/audit/audit-service";
import {
  apiSuccess,
  withErrorHandler,
  AuthenticationError,
} from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();

  const { searchParams } = new URL(req.url);
  const limit = searchParams.get("limit")
    ? Number(searchParams.get("limit"))
    : undefined;

  const logs = await auditService.list({
    organizationId: ctx.organizationId,
    limit,
  });

  return apiSuccess(logs);
}

export const GET = withErrorHandler(handleGet);
