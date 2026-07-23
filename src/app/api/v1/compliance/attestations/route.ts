import { NextRequest } from "next/server";
import { z } from "zod";
import { complianceService } from "@/lib/core/compliance/compliance-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ currency: z.string(), totalReserves: z.string(), availableLiquidity: z.string(), lockedCollateral: z.string(), insuranceCoverage: z.string(), settlementExposure: z.string(), riskScore: z.number().optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const attestations = await complianceService.listAttestations(searchParams.get("currency") ?? undefined);
  return apiSuccess(attestations);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const id = await complianceService.createAttestation(input);
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
