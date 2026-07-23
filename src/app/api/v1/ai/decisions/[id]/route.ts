/** POST /api/v1/ai/decisions/:id (approve/reject/execute) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { aiAgentRuntime } from "@/lib/core/ai-ops/agent-runtime";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const actionSchema = z.object({ action: z.enum(["approve", "reject", "execute"]), approverId: z.string().optional(), reason: z.string().optional(), notes: z.string().optional() });

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(actionSchema, body);
  let result;
  if (input.action === "approve") result = await aiAgentRuntime.approveDecision(id, input.approverId ?? "admin", input.notes);
  else if (input.action === "reject") result = await aiAgentRuntime.rejectDecision(id, input.approverId ?? "admin", input.reason ?? "Rejected");
  else result = await aiAgentRuntime.executeDecision(id);
  return apiSuccess(result);
}

export const POST = withErrorHandler(handlePost);
