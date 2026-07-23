import { NextRequest } from "next/server";
import { z } from "zod";
import { adoptionService } from "@/lib/core/adoption/adoption-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ partnerType: z.string(), partnerName: z.string(), country: z.string().optional(), description: z.string().optional(), estimatedValue: z.string().optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const partners = await adoptionService.listPartnerships(searchParams.get("type") ?? undefined);
  return apiSuccess(partners);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const id = await adoptionService.createPartnership(input);
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
