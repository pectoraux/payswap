/**
 * Liquidity Providers API
 * GET  /api/v1/liquidity-providers  — list
 * POST /api/v1/liquidity-providers  — create
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { liquidityProviderService } from "@/lib/core/liquidity/liquidity-provider-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { LiquidityProviderStatus } from "@/lib/packages/shared/m2";

const createSchema = z.object({
  name: z.string().min(1).max(120),
  code: z.string().min(2).max(40),
  capabilities: z.record(z.string(), z.any()).optional(),
  fees: z.record(z.string(), z.any()).optional(),
  spreads: z.record(z.string(), z.any()).optional(),
  maxExposure: z.string().optional(),
  collateralRatio: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") as LiquidityProviderStatus | null;
  const providers = await liquidityProviderService.list(status ?? undefined);
  return apiSuccess(providers);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const provider = await liquidityProviderService.create(input);
  return apiSuccess(provider, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
