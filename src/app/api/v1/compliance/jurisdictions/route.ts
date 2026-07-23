import { NextRequest } from "next/server";
import { z } from "zod";
import { complianceService } from "@/lib/core/compliance/compliance-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ country: z.string(), paymentLicenseRequired: z.boolean().optional(), kycRequirements: z.string().optional(), regulatoryStatus: z.string().optional(), allowedOperations: z.array(z.string()).optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const jurisdictions = await complianceService.listJurisdictions();
  return apiSuccess(jurisdictions);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const id = await complianceService.createJurisdiction(input);
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
