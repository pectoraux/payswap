/** POST /api/v1/guarantees + GET list + GET /:id + POST /:id/settle + POST /:id/claimable */
import { NextRequest } from "next/server";
import { z } from "zod";
import { guaranteeService } from "@/lib/core/guarantee/guarantee-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  paymentIntentId: z.string().optional(),
  providerId: z.string(),
  escrowId: z.string(),
  amount: z.string(),
  currency: z.string().min(3),
  ttlMinutes: z.number().optional(),
});

const claimableSchema = z.object({ fraudIncidentId: z.string() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const providerId = searchParams.get("providerId") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const guarantees = await guaranteeService.list({ providerId, status: status as never });
  return apiSuccess(guarantees);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const guarantee = await guaranteeService.create(input);
  return apiSuccess(guarantee, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);

// /:id
export async function GET_id(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const g = await guaranteeService.getById(id);
  if (!g) throw new NotFoundError("Guarantee");
  return apiSuccess(g);
}
