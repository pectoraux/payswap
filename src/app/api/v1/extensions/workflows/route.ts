/** GET/POST /api/v1/extensions/workflows — list + create composable workflows */
import { NextRequest } from "next/server";
import { z } from "zod";
import { extensionService } from "@/lib/core/extensions/extension-service";
import { apiSuccess, withErrorHandler, validate, apiError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  organizationId: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  triggerEvent: z.string().min(1),
  nodes: z.array(z.object({
    extensionId: z.string().min(1),
    action: z.string().min(1),
    order: z.number().default(0),
    config: z.record(z.string(), z.any()).optional(),
    condition: z.string().optional(),
  })),
});

async function handleGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const organizationId = searchParams.get("organizationId");
  if (!organizationId) return apiError("VALIDATION_ERROR", "organizationId required", 422);
  const workflows = await extensionService.listWorkflows(organizationId);
  return apiSuccess(workflows);
}

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const id = await extensionService.createWorkflow(input);
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
