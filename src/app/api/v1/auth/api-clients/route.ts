import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const createSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  scopes: z.array(z.string()).optional(),
  redirectUris: z.array(z.string()).optional(),
  isPublic: z.boolean().optional(),
  createdBy: z.string().optional(),
});

async function handleGet() {
  const clients = await iamService.listApiClients();
  return apiSuccess(clients);
}

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const result = await iamService.createApiClient({
    name: input.name,
    description: input.description,
    scopes: input.scopes,
    redirectUris: input.redirectUris,
    isPublic: input.isPublic,
    createdBy: input.createdBy,
  });
  return apiSuccess(result, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
