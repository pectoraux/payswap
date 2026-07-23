import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const schema = z.object({ accessToken: z.string() });

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  await iamService.logout(input.accessToken);
  return apiSuccess({ loggedOut: true });
}

export const POST = withErrorHandler(handlePost);
