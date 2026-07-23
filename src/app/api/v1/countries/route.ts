/**
 * Countries API
 * GET  /api/v1/countries  — list active countries + configs
 * POST /api/v1/countries  — enable a country
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { countryAdapterService, COUNTRY_CONFIGS } from "@/lib/core/country/country-adapter-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { CountryCode } from "@/lib/packages/shared";

const enableSchema = z.object({
  country: z.nativeEnum(CountryCode),
  action: z.enum(["enable", "disable"]).default("enable"),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const active = await countryAdapterService.listActiveCountries();
  // Merge static configs for a full matrix
  const matrix = Object.keys(COUNTRY_CONFIGS).map((code) => {
    const config = COUNTRY_CONFIGS[code];
    const activeRecord = active.find((a) => a.country === code);
    return {
      country: code,
      isActive: !!activeRecord,
      currency: config.currency,
      timezone: config.timezone,
      supportedProducts: config.supportedProducts,
      mobileMoney: config.mobileMoney,
      bankRails: config.bankRails,
      liquidityProviders: config.liquidityProviders,
    };
  });
  return apiSuccess(matrix);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(enableSchema, body);
  if (input.action === "enable") {
    await countryAdapterService.enable(input.country);
  } else {
    await countryAdapterService.disable(input.country);
  }
  return apiSuccess({ country: input.country, action: input.action });
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
