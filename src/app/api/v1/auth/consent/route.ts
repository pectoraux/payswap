import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate, apiError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  identityId: z.string().min(1),
  purpose: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  legalBasis: z.string().optional(),
  policyUri: z.string().url().optional().or(z.literal("")),
  text: z.string().min(1),
});

async function handleGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const identityId = searchParams.get("identityId");
  if (!identityId) return apiError("VALIDATION_ERROR", "identityId query param is required", 422);
  const consents = await iamService.listConsents(identityId);
  return apiSuccess(consents);
}

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const id = await iamService.createConsent({
    identityId: input.identityId,
    purpose: input.purpose,
    title: input.title,
    description: input.description,
    legalBasis: input.legalBasis,
    policyUri: input.policyUri || undefined,
    text: input.text,
  });
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
