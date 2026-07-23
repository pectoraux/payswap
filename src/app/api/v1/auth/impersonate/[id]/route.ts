import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const endSchema = z.object({
  endReason: z.string().optional(),
});

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(endSchema, body);
  await iamService.endImpersonation(id, input.endReason);
  return apiSuccess({ ended: true });
}

export const POST = withErrorHandler(handlePost);
