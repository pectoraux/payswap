/** GET /api/v1/marketplace/:id + POST /:id/install + POST /:id/review */
import { NextRequest } from "next/server";
import { z } from "zod";
import { marketplaceService } from "@/lib/core/marketplace/marketplace-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const installSchema = z.object({ installerId: z.string(), installerType: z.string() });
const reviewSchema = z.object({ reviewerId: z.string(), reviewerName: z.string(), rating: z.number().min(1).max(5), title: z.string().optional(), body: z.string().optional() });

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const app = await marketplaceService.getApp(id);
  if (!app) throw new NotFoundError("Application");
  return apiSuccess(app);
}

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action") ?? "install";
  const body = await req.json().catch(() => ({}));
  if (action === "review") {
    const input = validate(reviewSchema, body);
    const result = await marketplaceService.reviewApp({ applicationId: id, ...input });
    return apiSuccess(result, 201);
  }
  const input = validate(installSchema, body);
  const result = await marketplaceService.installApp({ applicationId: id, ...input });
  return apiSuccess(result, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
