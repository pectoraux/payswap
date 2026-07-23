import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const createSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  scopes: z.array(z.string()).optional(),
  createdBy: z.string().optional(),
  expiresAt: z.string().datetime().optional(),
});

async function handleGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const creatorId = searchParams.get("creatorId") ?? undefined;
  const accounts = await iamService.listServiceAccounts(creatorId);
  return apiSuccess(accounts);
}

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : undefined;
  const result = await iamService.createServiceAccount({
    name: input.name,
    description: input.description,
    scopes: input.scopes,
    createdBy: input.createdBy,
    expiresAt,
  });
  return apiSuccess(result, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
