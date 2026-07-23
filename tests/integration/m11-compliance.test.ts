import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M11: Compliance Identity API", () => {
  test("POST /compliance/identity creates identity", async () => {
    const res = await fetch(`${BASE}/compliance/identity`, { method: "POST", headers, body: JSON.stringify({ entityType: "USER", entityId: `api_id_${Date.now()}`, country: "GH" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.id).toBeTruthy();
  });

  test("GET /compliance/identity lists identities", async () => {
    const res = await fetch(`${BASE}/compliance/identity`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /compliance/identity filters by entityType", async () => {
    const res = await fetch(`${BASE}/compliance/identity?entityType=USER`, { headers });
    const body = await res.json();
    expect(body.data.every((i: { entityType: string }) => i.entityType === "USER")).toBe(true);
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/compliance/identity`);
    expect(res.status).toBe(401);
  });
});

describe("M11: Compliance KYC API", () => {
  test("POST /compliance/kyc runs KYC check", async () => {
    const identity = await (await fetch(`${BASE}/compliance/identity`, { method: "POST", headers, body: JSON.stringify({ entityType: "USER", entityId: `kyc_api_${Date.now()}`, country: "GH" }) })).json();
    const res = await fetch(`${BASE}/compliance/kyc`, { method: "POST", headers, body: JSON.stringify({ identityProfileId: identity.data.id, provider: "persona", checkType: "IDENTITY", screenedName: "API Test" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("CLEAR");
  });
});

describe("M11: Compliance KYB API", () => {
  test("POST /compliance/kyb runs KYB check", async () => {
    const identity = await (await fetch(`${BASE}/compliance/identity`, { method: "POST", headers, body: JSON.stringify({ entityType: "MERCHANT", entityId: `kyb_api_${Date.now()}`, country: "NG" }) })).json();
    const res = await fetch(`${BASE}/compliance/kyb`, { method: "POST", headers, body: JSON.stringify({ identityProfileId: identity.data.id, provider: "sumsub", businessName: "API Test Corp" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("CLEAR");
  });
});

describe("M11: Compliance Sanctions API", () => {
  test("POST /compliance/sanctions screens entity", async () => {
    const res = await fetch(`${BASE}/compliance/sanctions`, { method: "POST", headers, body: JSON.stringify({ entityType: "USER", entityId: `sanc_api_${Date.now()}`, screenedName: "API Test", listSource: "OFAC" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.matchStatus).toBe("NO_MATCH");
  });
});

describe("M11: Compliance AML API", () => {
  test("GET /compliance/aml lists alerts", async () => {
    const res = await fetch(`${BASE}/compliance/aml`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("GET /compliance/aml filters by status", async () => {
    const res = await fetch(`${BASE}/compliance/aml?status=OPEN`, { headers });
    const body = await res.json();
    expect(body.data.every((a: { status: string }) => a.status === "OPEN")).toBe(true);
  });
});

describe("M11: Compliance Investigations API", () => {
  test("POST /compliance/investigations creates case", async () => {
    const res = await fetch(`${BASE}/compliance/investigations`, { method: "POST", headers, body: JSON.stringify({ caseType: "AML", title: `API Case ${Date.now()}`, priority: "HIGH" }) });
    expect(res.status).toBe(201);
  });

  test("GET /compliance/investigations lists cases", async () => {
    const res = await fetch(`${BASE}/compliance/investigations`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});

describe("M11: Compliance Rules API", () => {
  test("POST /compliance/rules creates rule", async () => {
    const res = await fetch(`${BASE}/compliance/rules`, { method: "POST", headers, body: JSON.stringify({ name: `api_rule_${Date.now()}`, ruleType: "AMOUNT_LIMIT", action: "REVIEW_REQUIRED" }) });
    expect(res.status).toBe(201);
  });

  test("GET /compliance/rules lists rules", async () => {
    const res = await fetch(`${BASE}/compliance/rules`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});

describe("M11: Compliance Jurisdictions API", () => {
  test("POST /compliance/jurisdictions creates jurisdiction", async () => {
    const res = await fetch(`${BASE}/compliance/jurisdictions`, { method: "POST", headers, body: JSON.stringify({ country: `T3_${Date.now()}`, paymentLicenseRequired: true }) });
    expect(res.status).toBe(201);
  });

  test("GET /compliance/jurisdictions lists jurisdictions", async () => {
    const res = await fetch(`${BASE}/compliance/jurisdictions`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});

describe("M11: Compliance Licenses API", () => {
  test("POST /compliance/licenses creates license", async () => {
    const res = await fetch(`${BASE}/compliance/licenses`, { method: "POST", headers, body: JSON.stringify({ country: "GH", licenseType: "PAYMENT_PROVIDER", licenseNumber: "API/001" }) });
    expect(res.status).toBe(201);
  });

  test("GET /compliance/licenses lists licenses", async () => {
    const res = await fetch(`${BASE}/compliance/licenses`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});

describe("M11: Compliance Reports API", () => {
  test("POST /compliance/reports generates report", async () => {
    const res = await fetch(`${BASE}/compliance/reports`, { method: "POST", headers, body: JSON.stringify({ reportType: "SAR", period: "2024-05" }) });
    expect(res.status).toBe(201);
  });

  test("GET /compliance/reports lists reports", async () => {
    const res = await fetch(`${BASE}/compliance/reports`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});

describe("M11: Compliance Attestations API", () => {
  test("POST /compliance/attestations creates attestation", async () => {
    const res = await fetch(`${BASE}/compliance/attestations`, { method: "POST", headers, body: JSON.stringify({ currency: "GHS", totalReserves: "1000000", availableLiquidity: "800000", lockedCollateral: "100000", insuranceCoverage: "100000", settlementExposure: "300000" }) });
    expect(res.status).toBe(201);
  });

  test("GET /compliance/attestations lists attestations", async () => {
    const res = await fetch(`${BASE}/compliance/attestations`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});

describe("M11: Compliance Audit API", () => {
  test("GET /compliance/audit lists audit records", async () => {
    const res = await fetch(`${BASE}/compliance/audit`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });
});

describe("M11: Compliance Stats API", () => {
  test("GET /compliance/stats returns stats", async () => {
    const res = await fetch(`${BASE}/compliance/stats`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("identities");
    expect(body.data).toHaveProperty("kycChecks");
    expect(body.data).toHaveProperty("amlAlerts");
    expect(body.data).toHaveProperty("jurisdictions");
  });
});

describe("M11: Compliance Authentication", () => {
  test("all compliance endpoints require authentication", async () => {
    const endpoints = ["/compliance/identity", "/compliance/aml", "/compliance/investigations", "/compliance/rules", "/compliance/jurisdictions", "/compliance/licenses", "/compliance/reports", "/compliance/attestations", "/compliance/audit", "/compliance/stats"];
    for (const ep of endpoints) {
      const res = await fetch(`${BASE}${ep}`);
      expect(res.status).toBe(401);
    }
  });
});

describe("M11: Full Compliance Flow", () => {
  test("identity → KYC → sanctions → AML assessment", async () => {
    // 1. Create identity
    const identity = await (await fetch(`${BASE}/compliance/identity`, { method: "POST", headers, body: JSON.stringify({ entityType: "USER", entityId: `flow_${Date.now()}`, country: "GH" }) })).json();
    expect(identity.data.id).toBeTruthy();

    // 2. Run KYC
    const kyc = await (await fetch(`${BASE}/compliance/kyc`, { method: "POST", headers, body: JSON.stringify({ identityProfileId: identity.data.id, provider: "persona", checkType: "IDENTITY", screenedName: "Flow User" }) })).json();
    expect(kyc.data.status).toBe("CLEAR");

    // 3. Screen sanctions
    const sanctions = await (await fetch(`${BASE}/compliance/sanctions`, { method: "POST", headers, body: JSON.stringify({ entityType: "USER", entityId: identity.data.id, screenedName: "Flow User", listSource: "OFAC" }) })).json();
    expect(sanctions.data.matchStatus).toBe("NO_MATCH");

    // 4. Check stats
    const stats = await (await fetch(`${BASE}/compliance/stats`, { headers })).json();
    expect(stats.data.identities).toBeGreaterThan(0);
    expect(stats.data.kycChecks).toBeGreaterThan(0);
    expect(stats.data.sanctionsChecks).toBeGreaterThan(0);
  });
});
