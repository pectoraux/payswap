import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const VALID_KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";

describe("Intents API", () => {
  test("POST /intents creates a PAYMENT intent", async () => {
    const res = await fetch(`${BASE}/intents`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "PAYMENT",
        metadata: { source: "integration-test", amount: 5000 },
      }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.type).toBe("PAYMENT");
    expect(body.data.status).toBe("CREATED");
    expect(body.data.id).toMatch(/^cm/);
    expect(body.data.metadata.source).toBe("integration-test");
  });

  test("POST /intents validates type field", async () => {
    const res = await fetch(`${BASE}/intents`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ type: "INVALID_TYPE" }),
    });

    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  test("POST /intents requires type field", async () => {
    const res = await fetch(`${BASE}/intents`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ metadata: {} }),
    });

    expect(res.status).toBe(422);
  });

  test("GET /intents returns list scoped to organization", async () => {
    const res = await fetch(`${BASE}/intents`, {
      headers: { Authorization: `Bearer ${VALID_KEY}` },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThan(0);
    // Every intent must belong to the same org
    const orgIds = new Set(body.data.map((i: { organizationId: string }) => i.organizationId));
    expect(orgIds.size).toBe(1);
  });

  test("GET /intents/:id returns a single intent", async () => {
    // First list to get an id
    const listRes = await fetch(`${BASE}/intents`, {
      headers: { Authorization: `Bearer ${VALID_KEY}` },
    });
    const list = await listRes.json();
    const id = list.data[0].id;

    const res = await fetch(`${BASE}/intents/${id}`, {
      headers: { Authorization: `Bearer ${VALID_KEY}` },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.id).toBe(id);
  });

  test("GET /intents/:id returns 404 for non-existent id", async () => {
    const res = await fetch(`${BASE}/intents/nonexistent_id_12345`, {
      headers: { Authorization: `Bearer ${VALID_KEY}` },
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("NOT_FOUND");
  });
});
