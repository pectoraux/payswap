import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const schema = z.object({
  granterIdentityId: z.string().min(1),
  delegateeIdentityId: z.string().min(1),
  scope: z.string().min(1),
});

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const hasDelegation = await iamService.checkDelegation(
    input.granterIdentityId,
    input.delegateeIdentityId,
    input.scope,
  );
  return apiSuccess({ hasDelegation });
}

export const POST = withErrorHandler(handlePost);
