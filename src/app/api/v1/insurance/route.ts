/** GET /api/v1/insurance + POST /insurance/contribute */
import { NextRequest } from "next/server";
import { z } from "zod";
import { insurancePoolService } from "@/lib/core/insurance/insurance-pool-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const contributeSchema = z.object({
  currency: z.string().min(3),
  amount: z.string(),
  source: z.string(),
  sourceId: z.string().optional(),
  description: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const stats = searchParams.get("stats") === "true";
  if (stats) {
    const s = await insurancePoolService.getStats();
    return apiSuccess(s);
  }
  const pools = await insurancePoolService.list();
  return apiSuccess(pools);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(contributeSchema, body);
  const pool = await insurancePoolService.contribute(input);
  return apiSuccess(pool, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
