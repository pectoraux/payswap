/**
 * Reserves API
 * GET  /api/v1/reserves  — list reserves
 * POST /api/v1/reserves  — create reserve
 * POST /api/v1/reserves/select  — routing engine selects best reserve
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { reserveOrchestrationService } from "@/lib/core/reserve/reserve-orchestration-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { ReserveSource, RiskLevel } from "@/lib/packages/shared/m2";

const createSchema = z.object({
  source: z.nativeEnum(ReserveSource),
  liquidityProviderId: z.string().optional(),
  currency: z.string().min(3),
  availableBalance: z.string().default("0"),
  riskLevel: z.nativeEnum(RiskLevel).default(RiskLevel.LOW),
  latencyMs: z.number().int().min(0).default(0),
  reputationScore: z.number().min(0).max(100).default(0),
  costBps: z.number().int().min(0).default(0),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const currency = searchParams.get("currency") ?? undefined;
  const source = searchParams.get("source") as ReserveSource | null;
  const reserves = await reserveOrchestrationService.list({ currency, source: source ?? undefined });
  return apiSuccess(reserves);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const reserve = await reserveOrchestrationService.create(input);
  return apiSuccess(reserve, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
