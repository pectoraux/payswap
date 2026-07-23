/**
 * GET /api/v1/organizations/:id — fetch organization
 */
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import {
  apiSuccess,
  withErrorHandler,
  AuthenticationError,
  NotFoundError,
} from "@/lib/core/api-helpers";

async function handleGet(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();

  const { id } = await params;
  const org = await db.organization.findUnique({ where: { id } });
  if (!org || org.id !== ctx.organizationId) throw new NotFoundError("Organization");

  return apiSuccess(org);
}

export const GET = withErrorHandler(handleGet);
