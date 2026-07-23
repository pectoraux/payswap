/** POST /api/v1/developers + GET list */
import { NextRequest } from "next/server";
import { z } from "zod";
import { developerService } from "@/lib/core/developer/developer-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const createSchema = z.object({ email: z.string().email(), name: z.string().min(1), userId: z.string().optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const accounts = await developerService.listAccounts();
  return apiSuccess(accounts);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const account = await developerService.createAccount(input);
  return apiSuccess(account, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
