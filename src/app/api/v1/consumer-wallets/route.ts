import { NextRequest } from "next/server";
import { z } from "zod";
import { adoptionService } from "@/lib/core/adoption/adoption-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ userId: z.string(), walletType: z.string().optional(), displayName: z.string().optional(), isPrimary: z.boolean().optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const wallets = await adoptionService.listConsumerWallets(searchParams.get("userId") ?? "");
  return apiSuccess(wallets);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const id = await adoptionService.createConsumerWallet(input);
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
