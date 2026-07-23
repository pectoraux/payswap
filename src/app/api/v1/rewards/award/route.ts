import { NextRequest } from "next/server";
import { z } from "zod";
import { adoptionService } from "@/lib/core/adoption/adoption-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ userId: z.string(), rewardType: z.string(), amount: z.string(), currency: z.string().optional(), description: z.string().optional(), sourceType: z.string(), sourceId: z.string().optional() });

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const id = await adoptionService.awardReward(input);
  return apiSuccess({ id }, 201);
}

export const POST = withErrorHandler(handlePost);
