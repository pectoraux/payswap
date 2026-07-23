/** GET /api/v1/billing + POST (update plan / create invoice / pay invoice) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { billingService } from "@/lib/core/billing/billing-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const actionSchema = z.object({
  action: z.enum(["get", "update_plan", "create_invoice", "pay_invoice", "calculate_fee"]),
  developerId: z.string().optional(),
  plan: z.string().optional(),
  billingId: z.string().optional(),
  invoiceId: z.string().optional(),
  period: z.string().optional(),
  amount: z.string().optional(),
  apiCalls: z.number().optional(),
  paymentVolume: z.string().optional(),
  paymentFees: z.string().optional(),
  platformFee: z.string().optional(),
  feeAmount: z.string().optional(),
  feeType: z.enum(["PAYMENT", "PAYOUT", "FX"]).optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const stats = searchParams.get("stats") === "true";
  if (stats) { const s = await billingService.getStats(); return apiSuccess(s); }
  const developerId = searchParams.get("developerId");
  if (developerId) { const billing = await billingService.getBilling(developerId); return apiSuccess(billing); }
  const s = await billingService.getStats();
  return apiSuccess(s);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(actionSchema, body);
  let result;
  switch (input.action) {
    case "get": result = await billingService.getBilling(input.developerId!); break;
    case "update_plan": result = await billingService.updatePlan(input.developerId!, input.plan!); break;
    case "create_invoice": result = await billingService.createInvoice({ billingId: input.billingId!, period: input.period!, amount: input.amount!, apiCalls: input.apiCalls!, paymentVolume: input.paymentVolume!, paymentFees: input.paymentFees!, platformFee: input.platformFee! }); break;
    case "pay_invoice": result = await billingService.payInvoice(input.invoiceId!); break;
    case "calculate_fee": result = await billingService.calculateFee(input.feeAmount!, input.feeType!); break;
  }
  return apiSuccess(result);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
