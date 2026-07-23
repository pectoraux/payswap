/** GET /api/v1/user-risk + POST (getOrCreate/record events) + GET /:id */
import { NextRequest } from "next/server";
import { z } from "zod";
import { userRiskService } from "@/lib/core/user-risk/user-risk-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const actionSchema = z.object({
  action: z.enum(["get_or_create", "record_claim_filed", "record_claim_approved", "record_claim_rejected", "record_chargeback", "record_fraud_signal"]),
  userId: z.string(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const riskLevel = searchParams.get("riskLevel") ?? undefined;
  const profiles = await userRiskService.list({ riskLevel });
  return apiSuccess(profiles);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(actionSchema, body);
  let result;
  switch (input.action) {
    case "get_or_create": result = await userRiskService.getOrCreate(input.userId); break;
    case "record_claim_filed": await userRiskService.recordClaimFiled(input.userId); result = await userRiskService.getOrCreate(input.userId); break;
    case "record_claim_approved": await userRiskService.recordClaimApproved(input.userId); result = await userRiskService.getOrCreate(input.userId); break;
    case "record_claim_rejected": await userRiskService.recordClaimRejected(input.userId); result = await userRiskService.getOrCreate(input.userId); break;
    case "record_chargeback": await userRiskService.recordChargeback(input.userId); result = await userRiskService.getOrCreate(input.userId); break;
    case "record_fraud_signal": await userRiskService.recordFraudSignal(input.userId); result = await userRiskService.getOrCreate(input.userId); break;
  }
  return apiSuccess(result);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
