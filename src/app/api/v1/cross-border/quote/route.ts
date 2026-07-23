/**
 * Cross-Border Quote API
 * POST /api/v1/cross-border/quote  — generate a routing plan
 * GET  /api/v1/cross-border/quote  — list recent quotes
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { crossBorderRoutingService } from "@/lib/core/routing/cross-border-routing-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { CountryCode } from "@/lib/packages/shared";

const quoteSchema = z.object({
  originCountry: z.nativeEnum(CountryCode),
  destinationCountry: z.nativeEnum(CountryCode),
  sourceCurrency: z.string().min(3),
  destinationCurrency: z.string().min(3),
  amount: z.string(),
  prioritize: z.enum(["RISK", "LIQUIDITY", "COST", "LATENCY", "REPUTATION"]).optional(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(quoteSchema, body);
  const plan = await crossBorderRoutingService.route(input);
  return apiSuccess(plan, 201);
}

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const quotes = await crossBorderRoutingService.listQuotes();
  return apiSuccess(quotes);
}

export const POST = withErrorHandler(handlePost);
export const GET = withErrorHandler(handleGet);
