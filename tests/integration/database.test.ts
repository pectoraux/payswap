import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const VALID_KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";

describe("Database Connection", () => {
  test("health endpoint reports database as connected", async () => {
    const res = await fetch(`${BASE}/health`);
    const body = await res.json();
    expect(body.services.database).toBe("connected");
  });

  test("intents can be persisted and retrieved (read/write works)", async () => {
    // Write
    const createRes = await fetch(`${BASE}/intents`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "PAYOUT",
        metadata: { dbTest: true, ts: Date.now() },
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    const newId = created.data.id;

    // Read back
    const getRes = await fetch(`${BASE}/intents/${newId}`, {
      headers: { Authorization: `Bearer ${VALID_KEY}` },
    });
    expect(getRes.status).toBe(200);
    const fetched = await getRes.json();
    expect(fetched.data.id).toBe(newId);
    expect(fetched.data.type).toBe("PAYOUT");
    expect(fetched.data.metadata.dbTest).toBe(true);
  });

  test("audit logs are persisted on privileged actions", async () => {
    // Creating an API key writes an audit log
    const createRes = await fetch(`${BASE}/api-keys`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ environment: "TEST" }),
    });
    expect(createRes.status).toBe(201);

    // Audit logs should now contain an api_key.created entry
    const auditRes = await fetch(`${BASE}/audit-logs`, {
      headers: { Authorization: `Bearer ${VALID_KEY}` },
    });
    const audit = await auditRes.json();
    expect(audit.success).toBe(true);
    expect(audit.data.some((l: { action: string }) => l.action === "api_key.created")).toBe(true);
  });
});
