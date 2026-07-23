import { NextRequest } from "next/server";
import { z } from "zod";
import { adoptionService } from "@/lib/core/adoption/adoption-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ opportunityType: z.string(), title: z.string(), description: z.string().optional(), targetCountry: z.string().optional(), targetIndustry: z.string().optional(), estimatedValue: z.string().optional(), estimatedUsers: z.number().optional(), confidence: z.number().optional(), recommendedActions: z.array(z.string()).optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const opps = await adoptionService.listGrowthOpportunities(searchParams.get("type") ?? undefined);
  return apiSuccess(opps);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const id = await adoptionService.createGrowthOpportunity(input);
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
