/** POST /api/v1/reserves/select — routing engine */
import { NextRequest } from "next/server";
import { z } from "zod";
import { reserveOrchestrationService } from "@/lib/core/reserve/reserve-orchestration-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const selectSchema = z.object({
  currency: z.string().min(3),
  amount: z.string(),
  prioritize: z.enum(["RISK", "LIQUIDITY", "COST", "LATENCY", "REPUTATION"]).optional(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(selectSchema, body);
  const selection = await reserveOrchestrationService.selectReserve(input);
  return apiSuccess(selection);
}

export const POST = withErrorHandler(handlePost);
