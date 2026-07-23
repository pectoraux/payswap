/** POST /api/v1/extensions/:id/install — install extension for an org */
import { NextRequest } from "next/server";
import { z } from "zod";
import { extensionService } from "@/lib/core/extensions/extension-service";
import { apiSuccess, withErrorHandler, validate, apiError } from "@/lib/core/api-helpers";

const schema = z.object({
  organizationId: z.string().min(1),
  config: z.record(z.string(), z.any()).optional(),
  mode: z.enum(["TEST", "LIVE"]).default("TEST"),
});

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  try {
    const installId = await extensionService.install(id, input.organizationId, input.config, input.mode);
    return apiSuccess({ installId }, 201);
  } catch (e) {
    return apiError("INSTALL_ERROR", e instanceof Error ? e.message : "Install failed", 400);
  }
}

export const POST = withErrorHandler(handlePost);
