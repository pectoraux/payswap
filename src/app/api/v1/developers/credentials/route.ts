/** POST /api/v1/developers/credentials + GET list */
import { NextRequest } from "next/server";
import { z } from "zod";
import { developerService } from "@/lib/core/developer/developer-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  developerId: z.string().optional(),
  applicationId: z.string().optional(),
  organizationId: z.string().optional(),
  credentialType: z.enum(["pk_test", "pk_live", "sk_test", "sk_live"]),
  scopes: z.array(z.string()).optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const developerId = searchParams.get("developerId");
  if (!developerId) throw new Error("developerId required");
  const creds = await developerService.listCredentials(developerId);
  return apiSuccess(creds);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const cred = await developerService.createCredential(input);
  return apiSuccess(cred, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
