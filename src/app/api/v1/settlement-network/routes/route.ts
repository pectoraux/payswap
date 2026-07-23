/** POST /api/v1/settlement-network/routes — search for best route */
import { NextRequest } from "next/server";
import { z } from "zod";
import { settlementNetworkGraphService } from "@/lib/core/network-graph/graph-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { CountryCode } from "@/lib/packages/shared";

const searchSchema = z.object({
  originCountry: z.nativeEnum(CountryCode),
  destinationCountry: z.nativeEnum(CountryCode),
  sourceCurrency: z.string().min(3),
  destinationCurrency: z.string().min(3),
  amount: z.string(),
  preference: z.enum(["CHEAPEST", "FASTEST", "MOST_RELIABLE", "LOWEST_RISK", "BALANCED"]).default("BALANCED"),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(searchSchema, body);
  const result = await settlementNetworkGraphService.searchRoute(input);
  return apiSuccess(result);
}

export const POST = withErrorHandler(handlePost);
