/** GET /api/v1/ledger/transactions/:id + POST reverse */
import { NextRequest } from "next/server";
import { z } from "zod";
import { ledgerService } from "@/lib/core/ledger/ledger-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const reverseSchema = z.object({ reason: z.string() });

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const txn = await ledgerService.getTransaction(id);
  if (!txn) throw new NotFoundError("LedgerTransaction");
  return apiSuccess(txn);
}

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(reverseSchema, body);
  const reversed = await ledgerService.reverseTransaction(id, input.reason);
  return apiSuccess(reversed);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
