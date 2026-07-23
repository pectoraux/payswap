import { NextRequest } from "next/server";
import { z } from "zod";
import { adoptionService } from "@/lib/core/adoption/adoption-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ developerId: z.string(), name: z.string(), slug: z.string(), description: z.string().optional(), category: z.string().optional(), pricingModel: z.string().optional(), priceAmount: z.string().optional(), revenueSharePercent: z.number().optional(), requestedPermissions: z.array(z.string()).optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const apps = await adoptionService.listNetworkApps({ category: searchParams.get("category") ?? undefined });
  return apiSuccess(apps);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const id = await adoptionService.publishNetworkApp(input);
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
