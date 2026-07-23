/** POST /api/v1/deposits/:id/confirm */
import { NextRequest } from "next/server";
import { z } from "zod";
import { depositService } from "@/lib/core/payment-rail/deposit-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ providerReference: z.string() });

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const result = await depositService.confirm(id, input.providerReference);
  return apiSuccess(result);
}

export const POST = withErrorHandler(handlePost);
