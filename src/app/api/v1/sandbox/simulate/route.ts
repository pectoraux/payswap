/**
 * Sandbox Simulation API (M2)
 * POST /api/v1/sandbox/simulate  — run a full simulation
 * GET  /api/v1/sandbox/simulate  — list simulations
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { sandboxSimulationService } from "@/lib/core/simulation/simulation-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { CountryCode } from "@/lib/packages/shared";

const simulateSchema = z.object({
  merchantId: z.string().optional(),
  originCountry: z.nativeEnum(CountryCode),
  destinationCountry: z.nativeEnum(CountryCode),
  amount: z.string(),
  currency: z.string().min(3),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(simulateSchema, body);
  const result = await sandboxSimulationService.run(input);
  return apiSuccess(result, 201);
}

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const simulations = await sandboxSimulationService.list();
  return apiSuccess(simulations);
}

export const POST = withErrorHandler(handlePost);
export const GET = withErrorHandler(handleGet);
