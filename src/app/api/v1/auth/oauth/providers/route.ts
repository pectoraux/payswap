import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const createSchema = z.object({
  name: z.string().min(1),
  displayName: z.string().min(1),
  providerType: z.string().optional(),
  issuerUrl: z.string().url().optional().or(z.literal("")),
  clientId: z.string().optional(),
  clientSecret: z.string().optional(),
  scopes: z.string().optional(),
  emailDomains: z.array(z.string()).optional(),
});

async function handleGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const activeOnly = searchParams.get("activeOnly") === "true";
  const providers = await iamService.listOidcProviders(activeOnly);
  return apiSuccess(providers);
}

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const id = await iamService.createOidcProvider({
    name: input.name,
    displayName: input.displayName,
    providerType: input.providerType,
    issuerUrl: input.issuerUrl || undefined,
    clientId: input.clientId,
    clientSecret: input.clientSecret,
    scopes: input.scopes,
    emailDomains: input.emailDomains,
  });
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
