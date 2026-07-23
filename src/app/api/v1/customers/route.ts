/** POST /api/v1/customers + GET list */
import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { safeJsonStringify } from "@/lib/packages/shared";

const createSchema = z.object({
  email: z.string().email().optional(),
  phone: z.string().optional(),
  name: z.string().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const customers = await db.customer.findMany({ where: { organizationId: ctx.organizationId }, orderBy: { createdAt: "desc" }, take: 50 });
  return apiSuccess(customers);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const customer = await db.customer.create({
    data: {
      organizationId: ctx.organizationId,
      email: input.email ?? null,
      phone: input.phone ?? null,
      name: input.name ?? null,
      metadata: safeJsonStringify(input.metadata ?? {}),
    },
  });
  return apiSuccess(customer, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
