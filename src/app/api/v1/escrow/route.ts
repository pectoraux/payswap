/** POST /api/v1/escrow + GET list */
import { NextRequest } from "next/server";
import { z } from "zod";
import { escrowService } from "@/lib/core/escrow/escrow-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const depositSchema = z.object({
  providerId: z.string(),
  providerType: z.string().optional(),
  currency: z.string().min(3),
  totalAmount: z.string(),
  operationalPercentage: z.number().min(0).max(1).optional(),
  collateralRatio: z.number().min(0).max(1).optional(),
  network: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const escrows = await escrowService.list();
  return apiSuccess(escrows);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(depositSchema, body);
  const escrow = await escrowService.deposit(input);
  return apiSuccess(escrow, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
