/** POST /api/v1/reserve-network/reserve — reserve liquidity (lock capacity) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { virtualReserveNetworkService } from "@/lib/core/virtual-reserve/virtual-reserve-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const reserveSchema = z.object({
  virtualReserveId: z.string().min(1),
  amount: z.string(),
  currency: z.string().min(3),
  intentId: z.string().optional(),
  ttlMinutes: z.number().int().min(1).max(60).default(5),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(reserveSchema, body);
  const reservation = await virtualReserveNetworkService.reserveLiquidity(input);
  return apiSuccess(reservation, 201);
}

export const POST = withErrorHandler(handlePost);
