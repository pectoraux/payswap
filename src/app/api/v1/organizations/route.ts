/**
 * Organizations API
 * GET  /api/v1/organizations  — list (placeholder)
 * POST /api/v1/organizations  — create (placeholder)
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey, authenticateSession } from "@/lib/core/auth/auth";
import { auditService } from "@/lib/core/audit/audit-service";
import {
  apiSuccess,
  withErrorHandler,
  validate,
  AuthenticationError,
} from "@/lib/core/api-helpers";
import { OrganizationType } from "@/lib/packages/shared";

const createOrgSchema = z.object({
  name: z.string().min(1).max(120),
  type: z.nativeEnum(OrganizationType).default(OrganizationType.MERCHANT),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();

  const org = await db.organization.findUnique({
    where: { id: ctx.organizationId },
  });
  return apiSuccess(org ? [org] : []);
}

async function handlePost(req: NextRequest) {
  // Allow session-based creation (dashboard) or API key (admin)
  let actorId: string | undefined;
  const apiKeyCtx = await authenticateApiKey(req);
  const sessionCtx = await authenticateSession(req);
  if (!apiKeyCtx && !sessionCtx) throw new AuthenticationError();
  actorId = sessionCtx?.userId;

  const body = await req.json().catch(() => null);
  const input = validate(createOrgSchema, body);

  const org = await db.organization.create({
    data: { name: input.name, type: input.type },
  });

  await auditService.log({
    actorId,
    organizationId: org.id,
    action: "organization.created",
    resource: "organization",
    metadata: { name: org.name, type: org.type },
  });

  return apiSuccess(org, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
