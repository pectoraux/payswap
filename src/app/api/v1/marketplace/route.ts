/** POST /api/v1/marketplace + GET list + GET /:id + POST /:id/install + POST /:id/review */
import { NextRequest } from "next/server";
import { z } from "zod";
import { marketplaceService } from "@/lib/core/marketplace/marketplace-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const publishSchema = z.object({
  developerId: z.string(), name: z.string().min(1), slug: z.string().min(1),
  description: z.string().optional(), category: z.string().optional(),
  pricingModel: z.string().optional(), priceAmount: z.string().optional(), priceCurrency: z.string().optional(),
  iconUrl: z.string().url().optional().or(z.literal("")), websiteUrl: z.string().url().optional().or(z.literal("")), documentationUrl: z.string().url().optional().or(z.literal("")),
});

const installSchema = z.object({ installerId: z.string(), installerType: z.string() });
const reviewSchema = z.object({ reviewerId: z.string(), reviewerName: z.string(), rating: z.number().min(1).max(5), title: z.string().optional(), body: z.string().optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const stats = searchParams.get("stats") === "true";
  if (stats) { const s = await marketplaceService.getStats(); return apiSuccess(s); }
  const category = searchParams.get("category") ?? undefined;
  const apps = await marketplaceService.listApps({ category });
  return apiSuccess(apps);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(publishSchema, body);
  const app = await marketplaceService.publishApp(input);
  return apiSuccess(app, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
