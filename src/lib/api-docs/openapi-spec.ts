/**
 * OpenAPI Specification — PaySwap API v1
 *
 * Serves the spec at /api/v1/docs (JSON) and /docs (HTML UI).
 */

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "PaySwap API",
    version: "1.0.0",
    description:
      "PaySwap — Global payment infrastructure platform. Stripe-like API for multi-country payments, blockchain-ready settlement, and Twin Token architecture.",
    contact: { name: "PaySwap", email: "dev@payswap.io" },
  },
  servers: [
    { url: "/api/v1", description: "API v1" },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        description: "API key in format: psk_test_... or psk_live_...",
      },
    },
    schemas: {
      ApiResponse: {
        type: "object",
        properties: {
          success: { type: "boolean" },
          data: {},
          error: {
            type: "object",
            properties: {
              code: { type: "string" },
              message: { type: "string" },
              details: {},
            },
          },
          meta: {
            type: "object",
            properties: {
              requestId: { type: "string" },
              timestamp: { type: "string", format: "date-time" },
            },
          },
        },
      },
      Health: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["ok", "degraded"] },
          version: { type: "string" },
          timestamp: { type: "string", format: "date-time" },
          services: {
            type: "object",
            properties: {
              database: { type: "string", enum: ["connected", "disconnected"] },
              eventBus: { type: "string", enum: ["ready"] },
            },
          },
        },
      },
      Intent: {
        type: "object",
        properties: {
          id: { type: "string" },
          type: { type: "string", enum: ["PAYMENT", "PAYOUT", "SETTLEMENT", "CONVERSION"] },
          status: {
            type: "string",
            enum: ["CREATED", "PROCESSING", "COMPLETED", "FAILED", "REVERSED"],
          },
          organizationId: { type: "string", nullable: true },
          metadata: { type: "object" },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      CreateIntentRequest: {
        type: "object",
        required: ["type"],
        properties: {
          type: { type: "string", enum: ["PAYMENT", "PAYOUT", "SETTLEMENT", "CONVERSION"] },
          metadata: { type: "object" },
        },
      },
      Organization: {
        type: "object",
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          type: { type: "string", enum: ["MERCHANT", "PLATFORM", "LIQUIDITY_PROVIDER"] },
          createdAt: { type: "string", format: "date-time" },
        },
      },
    },
  },
  paths: {
    "/health": {
      get: {
        summary: "Health check",
        tags: ["System"],
        responses: {
          "200": {
            description: "Service health",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Health" } } },
          },
        },
      },
    },
    "/intents": {
      get: {
        summary: "List intents",
        tags: ["Intents"],
        security: [{ BearerAuth: [] }],
        responses: {
          "200": { description: "List of intents" },
          "401": { description: "Unauthorized" },
        },
      },
      post: {
        summary: "Create intent",
        tags: ["Intents"],
        security: [{ BearerAuth: [] }],
        requestBody: {
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/CreateIntentRequest" } },
          },
        },
        responses: {
          "201": { description: "Intent created" },
          "401": { description: "Unauthorized" },
          "422": { description: "Validation error" },
        },
      },
    },
    "/intents/{id}": {
      get: {
        summary: "Get intent by ID",
        tags: ["Intents"],
        security: [{ BearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Intent" },
          "404": { description: "Not found" },
        },
      },
    },
    "/organizations": {
      get: {
        summary: "List organizations",
        tags: ["Organizations"],
        security: [{ BearerAuth: [] }],
        responses: { "200": { description: "List" } },
      },
    },
    "/api-keys": {
      get: {
        summary: "List API keys",
        tags: ["API Keys"],
        security: [{ BearerAuth: [] }],
        responses: { "200": { description: "List" } },
      },
      post: {
        summary: "Create API key",
        tags: ["API Keys"],
        security: [{ BearerAuth: [] }],
        responses: { "201": { description: "Created" } },
      },
    },
    "/audit-logs": {
      get: {
        summary: "List audit logs",
        tags: ["Audit"],
        security: [{ BearerAuth: [] }],
        responses: { "200": { description: "List" } },
      },
    },
    // ===== M2 =====
    "/liquidity-providers": {
      get: { summary: "List liquidity providers", tags: ["Liquidity"], security: [{ BearerAuth: [] }], responses: { "200": { description: "List" } } },
      post: { summary: "Create liquidity provider", tags: ["Liquidity"], security: [{ BearerAuth: [] }], responses: { "201": { description: "Created" } } },
    },
    "/liquidity-providers/{id}": {
      get: { summary: "Get liquidity provider", tags: ["Liquidity"], security: [{ BearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Provider" } } },
      patch: { summary: "Transition provider status", tags: ["Liquidity"], security: [{ BearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Updated" } } },
    },
    "/liquidity-providers/{id}/dashboard": {
      get: { summary: "Provider dashboard", tags: ["Liquidity"], security: [{ BearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Dashboard" } } },
    },
    "/liquidity-providers/{id}/health": {
      get: { summary: "Provider health", tags: ["Liquidity"], security: [{ BearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Health" } } },
    },
    "/liquidity-providers/{id}/verify": {
      post: { summary: "Verify liquidity (mock)", tags: ["Liquidity"], security: [{ BearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "201": { description: "Verification result" } } },
    },
    "/reserves": {
      get: { summary: "List reserves", tags: ["Reserves"], security: [{ BearerAuth: [] }], responses: { "200": { description: "List" } } },
      post: { summary: "Create reserve", tags: ["Reserves"], security: [{ BearerAuth: [] }], responses: { "201": { description: "Created" } } },
    },
    "/reserves/select": {
      post: { summary: "Routing engine — select best reserve", tags: ["Reserves"], security: [{ BearerAuth: [] }], responses: { "200": { description: "Selection with explanation" } } },
    },
    "/merchants": {
      get: { summary: "List merchants", tags: ["Merchants"], security: [{ BearerAuth: [] }], responses: { "200": { description: "List" } } },
      post: { summary: "Onboard merchant", tags: ["Merchants"], security: [{ BearerAuth: [] }], responses: { "201": { description: "Onboarded" } } },
    },
    "/merchants/{id}": {
      get: { summary: "Get merchant", tags: ["Merchants"], security: [{ BearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Merchant" } } },
      patch: { summary: "Verify / suspend / update preferences", tags: ["Merchants"], security: [{ BearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Updated" } } },
    },
    "/countries": {
      get: { summary: "Country support matrix", tags: ["Countries"], security: [{ BearerAuth: [] }], responses: { "200": { description: "Matrix" } } },
      post: { summary: "Enable/disable a country", tags: ["Countries"], security: [{ BearerAuth: [] }], responses: { "200": { description: "Done" } } },
    },
    "/cross-border/quote": {
      get: { summary: "List recent quotes", tags: ["Cross-Border"], security: [{ BearerAuth: [] }], responses: { "200": { description: "List" } } },
      post: { summary: "Generate cross-border routing quote", tags: ["Cross-Border"], security: [{ BearerAuth: [] }], responses: { "201": { description: "Routing plan" } } },
    },
    "/sandbox/simulate": {
      get: { summary: "List simulations", tags: ["Sandbox"], security: [{ BearerAuth: [] }], responses: { "200": { description: "List" } } },
      post: { summary: "Run sandbox simulation", tags: ["Sandbox"], security: [{ BearerAuth: [] }], responses: { "201": { description: "Simulation result with timeline" } } },
    },
    "/sandbox/{id}": {
      get: { summary: "Get simulation by id", tags: ["Sandbox"], security: [{ BearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Simulation" } } },
    },
  },
};
