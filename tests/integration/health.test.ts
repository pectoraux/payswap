import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";

describe("GET /api/v1/health", () => {
  test("returns 200 with operational status", async () => {
    const res = await fetch(`${BASE}/health`);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.version).toBe("1.0.0");
    expect(body.service).toBe("payswap-api");
    expect(body.services.database).toBe("connected");
    expect(body.services.eventBus).toBe("ready");
    expect(body.timestamp).toBeTruthy();
  });
});

describe("GET /api/v1 (API root)", () => {
  test("returns endpoint index", async () => {
    const res = await fetch(`${BASE}`);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.name).toBe("PaySwap API");
    expect(body.version).toBe("1.0.0");
    expect(body.endpoints.health).toBe("/api/v1/health");
    expect(body.endpoints.intents).toBe("/api/v1/intents");
    expect(body.endpoints.organizations).toBe("/api/v1/organizations");
  });
});

describe("GET /api/v1/docs", () => {
  test("returns OpenAPI 3.0 spec", async () => {
    const res = await fetch(`${BASE}/docs`);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.openapi).toBe("3.0.3");
    expect(body.info.title).toBe("PaySwap API");
    expect(body.paths["/health"]).toBeTruthy();
    expect(body.paths["/intents"]).toBeTruthy();
  });
});
