/** POST /api/v1/ai/assistant — AI developer assistant */
import { NextRequest } from "next/server";
import { z } from "zod";
import { DeveloperAssistantAgent } from "@/lib/core/ai-ops/autonomous-agents";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ question: z.string() });

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const agent = new DeveloperAssistantAgent();
  const result = await agent.answer(input.question);
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handlePost);
