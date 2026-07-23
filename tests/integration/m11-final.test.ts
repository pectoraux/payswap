import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M11: Final Coverage", () => {
  test("compliance stats show activity", async () => {
    const res = await fetch(`${BASE}/compliance/stats`, { headers });
    const body = await res.json();
    expect(body.data.identities).toBeGreaterThan(0);
    expect(body.data.kycChecks).toBeGreaterThanOrEqual(0);
  });

  test("compliance audit has records", async () => {
    const res = await fetch(`${BASE}/compliance/audit`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("compliance rules exist", async () => {
    const res = await fetch(`${BASE}/compliance/rules`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("compliance jurisdictions exist", async () => {
    const res = await fetch(`${BASE}/compliance/jurisdictions`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("compliance licenses exist", async () => {
    const res = await fetch(`${BASE}/compliance/licenses`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("compliance reports exist", async () => {
    const res = await fetch(`${BASE}/compliance/reports`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("compliance attestations exist", async () => {
    const res = await fetch(`${BASE}/compliance/attestations`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});
