/** POST /api/v1/reserve-network/rank — multi-objective route ranking */
import { NextRequest } from "next/server";
import { z } from "zod";
import { virtualReserveNetworkService } from "@/lib/core/virtual-reserve/virtual-reserve-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { RoutePreference } from "@/lib/packages/shared/m3";

const rankSchema = z.object({
  currency: z.string().min(3),
  amount: z.string(),
  fxRate: z.number().optional(),
  preference: z.nativeEnum(RoutePreference).default(RoutePreference.BALANCED),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(rankSchema, body);
  const result = await virtualReserveNetworkService.rankRoutes(input);
  return apiSuccess(result);
}

export const POST = withErrorHandler(handlePost);
