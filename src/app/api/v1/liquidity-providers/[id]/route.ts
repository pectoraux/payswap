/**
 * GET /api/v1/liquidity-providers/:id
 * PATCH /api/v1/liquidity-providers/:id (transition status)
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { liquidityProviderService } from "@/lib/core/liquidity/liquidity-provider-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";
import { LiquidityProviderStatus } from "@/lib/packages/shared/m2";

const transitionSchema = z.object({
  status: z.nativeEnum(LiquidityProviderStatus),
});

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const provider = await liquidityProviderService.getById(id);
  if (!provider) throw new NotFoundError("Liquidity provider");
  return apiSuccess(provider);
}

async function handlePatch(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(transitionSchema, body);
  const provider = await liquidityProviderService.transition(id, input.status);
  return apiSuccess(provider);
}

export const GET = withErrorHandler(handleGet);
export const PATCH = withErrorHandler(handlePatch);
