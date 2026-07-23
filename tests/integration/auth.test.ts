import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const VALID_KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";

describe("API Authentication", () => {
  test("protected endpoint rejects requests without Authorization header", async () => {
    const res = await fetch(`${BASE}/intents`);
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("AUTHENTICATION_ERROR");
  });

  test("protected endpoint rejects malformed Authorization header", async () => {
    const res = await fetch(`${BASE}/intents`, {
      headers: { Authorization: "Bearer invalid_key" },
    });
    expect(res.status).toBe(401);
  });

  test("protected endpoint rejects non-prefixed keys", async () => {
    const res = await fetch(`${BASE}/intents`, {
      headers: { Authorization: "Bearer random_string_no_prefix" },
    });
    expect(res.status).toBe(401);
  });

  test("protected endpoint accepts valid API key", async () => {
    const res = await fetch(`${BASE}/intents`, {
      headers: { Authorization: `Bearer ${VALID_KEY}` },
    });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("api-keys endpoint requires authentication", async () => {
    const res = await fetch(`${BASE}/api-keys`);
    expect(res.status).toBe(401);
  });

  test("audit-logs endpoint requires authentication", async () => {
    const res = await fetch(`${BASE}/audit-logs`);
    expect(res.status).toBe(401);
  });

  test("organizations endpoint requires authentication", async () => {
    const res = await fetch(`${BASE}/organizations`);
    expect(res.status).toBe(401);
  });
});
