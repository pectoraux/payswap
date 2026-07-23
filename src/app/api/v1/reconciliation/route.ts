/** GET /api/v1/reconciliation — list + sweep + POST (reconcile by settlement) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { reconciliationEngine } from "@/lib/core/reconciliation/reconciliation-engine";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { ReconciliationStatus } from "@/lib/packages/shared/m4";

const reconcileSchema = z.object({
  settlementId: z.string().optional(),
  providerReference: z.string().optional(),
  sweep: z.boolean().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const stats = searchParams.get("stats") === "true";
  if (stats) {
    const s = await reconciliationEngine.getStats();
    return apiSuccess(s);
  }
  const status = searchParams.get("status") as ReconciliationStatus | null;
  const recs = await reconciliationEngine.list({ status: status ?? undefined });
  return apiSuccess(recs);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(reconcileSchema, body);
  if (input.sweep) {
    const result = await reconciliationEngine.sweep();
    return apiSuccess(result);
  }
  if (input.settlementId) {
    const result = await reconciliationEngine.reconcile(input.settlementId);
    return apiSuccess(result);
  }
  if (input.providerReference) {
    const result = await reconciliationEngine.reconcileByProviderReference(input.providerReference);
    return apiSuccess(result);
  }
  throw new Error("Provide settlementId, providerReference, or sweep=true");
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
