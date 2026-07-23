import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M2: Countries API", () => {
  test("GET /countries returns support matrix", async () => {
    const res = await fetch(`${BASE}/countries`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(3);
    const codes = body.data.map((c: { country: string }) => c.country);
    expect(codes).toContain("GH");
    expect(codes).toContain("NG");
    expect(codes).toContain("KE");
  });

  test("Ghana matrix includes mobile money", async () => {
    const res = await fetch(`${BASE}/countries`, { headers });
    const body = await res.json();
    const ghana = body.data.find((c: { country: string }) => c.country === "GH");
    expect(ghana.mobileMoney).toContain("MTN_MOMO");
    expect(ghana.currency).toBe("GHS");
  });

  test("Nigeria matrix includes bank rails", async () => {
    const res = await fetch(`${BASE}/countries`, { headers });
    const body = await res.json();
    const nigeria = body.data.find((c: { country: string }) => c.country === "NG");
    expect(nigeria.bankRails).toContain("NIBSS");
    expect(nigeria.currency).toBe("NGN");
  });
});

describe("M2: Merchants API", () => {
  test("GET /merchants returns seeded merchant", async () => {
    const res = await fetch(`${BASE}/merchants`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    expect(body.data[0].businessName).toBeTruthy();
    expect(body.data[0].status).toBe("ACTIVE");
  });

  test("GET /merchants/:id returns a merchant", async () => {
    const list = await (await fetch(`${BASE}/merchants`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/merchants/${id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(id);
    expect(body.data.verificationLevel).toBe("FULL");
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/merchants`);
    expect(res.status).toBe(401);
  });
});
