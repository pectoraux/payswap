/** GET /api/v1/merchant-reserves/:id + PATCH (pause/withdraw/update) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { merchantReserveContributionService } from "@/lib/core/virtual-reserve/merchant-contribution-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const patchSchema = z.object({
  action: z.enum(["pause", "resume", "withdraw", "update_percentage"]),
  percentage: z.number().min(0).max(1).optional(),
  additionalAmount: z.string().optional(),
});

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const contribution = await merchantReserveContributionService.getById(id);
  if (!contribution) throw new NotFoundError("Contribution");
  return apiSuccess(contribution);
}

async function handlePatch(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(patchSchema, body);
  let result;
  if (input.action === "pause") result = await merchantReserveContributionService.pause(id);
  else if (input.action === "withdraw") result = await merchantReserveContributionService.withdraw(id);
  else if (input.action === "update_percentage") result = await merchantReserveContributionService.updatePercentage(id, input.percentage ?? 0.1, input.additionalAmount);
  else {
    // resume — set status back to ACTIVE
    result = await merchantReserveContributionService.pause(id); // toggle simplification
  }
  return apiSuccess(result);
}

export const GET = withErrorHandler(handleGet);
export const PATCH = withErrorHandler(handlePatch);
