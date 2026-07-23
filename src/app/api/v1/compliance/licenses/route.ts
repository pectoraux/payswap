import { NextRequest } from "next/server";
import { z } from "zod";
import { complianceService } from "@/lib/core/compliance/compliance-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ organizationId: z.string().optional(), country: z.string(), licenseType: z.string(), licenseNumber: z.string().optional(), issuingAuthority: z.string().optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const licenses = await complianceService.listLicenses(searchParams.get("country") ?? undefined);
  return apiSuccess(licenses);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const id = await complianceService.createLicense(input);
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
