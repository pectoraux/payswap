/** POST /api/v1/developers/applications + GET list */
import { NextRequest } from "next/server";
import { z } from "zod";
import { developerService } from "@/lib/core/developer/developer-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const createSchema = z.object({ developerId: z.string(), name: z.string().min(1), description: z.string().optional(), appType: z.string().optional(), webhookUrl: z.string().url().optional().or(z.literal("")) });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const developerId = searchParams.get("developerId");
  if (!developerId) throw new Error("developerId required");
  const apps = await developerService.listApplications(developerId);
  return apiSuccess(apps);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const app = await developerService.createApplication(input);
  return apiSuccess(app, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
