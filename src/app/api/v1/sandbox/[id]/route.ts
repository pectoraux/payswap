/** GET /api/v1/sandbox/:id — fetch a simulation by id */
import { NextRequest } from "next/server";
import { sandboxSimulationService } from "@/lib/core/simulation/simulation-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const sim = await sandboxSimulationService.getById(id);
  if (!sim) throw new NotFoundError("Simulation");
  return apiSuccess(sim);
}

export const GET = withErrorHandler(handleGet);
