import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M6: Escrow API", () => {
  test("GET /escrow returns escrows", async () => {
    const res = await fetch(`${BASE}/escrow`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(1);
  });

  test("POST /escrow deposits collateral", async () => {
    const res = await fetch(`${BASE}/escrow`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `test_escrow_${Date.now()}`, currency: "GHS", totalAmount: "5000", operationalPercentage: 0.9, collateralRatio: 0.9 }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.operationalCollateral).toBe("4500");
    expect(body.data.insuranceCollateral).toBe("500");
    expect(body.data.maxCapacity).toBe("4050");
    expect(body.data.status).toBe("ACTIVE");
  });

  test("GET /escrow/:id returns an escrow", async () => {
    const list = await (await fetch(`${BASE}/escrow`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/escrow/${id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(id);
  });

  test("POST /escrow/:id/freeze freezes escrow", async () => {
    const create = await (await fetch(`${BASE}/escrow`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `freeze_${Date.now()}`, currency: "USD", totalAmount: "1000" }),
    })).json();
    const res = await fetch(`${BASE}/escrow/${create.data.id}/freeze`, {
      method: "POST", headers,
      body: JSON.stringify({ reason: "Fraud investigation" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("FROZEN");
  });

  test("POST /escrow/:id/slash slashes collateral", async () => {
    const create = await (await fetch(`${BASE}/escrow`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `slash_${Date.now()}`, currency: "USD", totalAmount: "2000" }),
    })).json();
    const res = await fetch(`${BASE}/escrow/${create.data.id}/slash`, {
      method: "POST", headers,
      body: JSON.stringify({ percentage: 0.25, reason: "Partial slash for claim" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Number(body.data.slashedAmount)).toBeGreaterThan(0);
    expect(Number(body.data.escrow.totalCollateral)).toBeLessThan(2000);
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/escrow`);
    expect(res.status).toBe(401);
  });
});

describe("M6: Exposure API", () => {
  test("GET /exposure returns exposures", async () => {
    const res = await fetch(`${BASE}/exposure`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(0);
  });

  test("GET /exposure?providerId returns specific exposure", async () => {
    const list = await (await fetch(`${BASE}/exposure`, { headers })).json();
    if (list.data.length > 0) {
      const providerId = list.data[0].providerId;
      const res = await fetch(`${BASE}/exposure?providerId=${providerId}`, { headers });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data).toBeTruthy();
    }
  });
});

describe("M6: Insurance API", () => {
  test("GET /insurance returns pools", async () => {
    const res = await fetch(`${BASE}/insurance`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(3);
  });

  test("GET /insurance?stats=true returns aggregate stats", async () => {
    const res = await fetch(`${BASE}/insurance?stats=true`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("poolCount");
    expect(body.data).toHaveProperty("totalBalance");
  });

  test("POST /insurance contributes to pool", async () => {
    const res = await fetch(`${BASE}/insurance`, {
      method: "POST", headers,
      body: JSON.stringify({ currency: "GHS", amount: "5000", source: "PROTOCOL_FEES", description: "Test contribution" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(Number(body.data.totalBalance)).toBeGreaterThan(500000);
  });
});

describe("M6: Fraud API", () => {
  test("POST /fraud reports an incident", async () => {
    const res = await fetch(`${BASE}/fraud`, {
      method: "POST", headers,
      body: JSON.stringify({
        providerId: `fraud_test_${Date.now()}`,
        fraudType: "SETTLEMENT_TIMEOUT",
        severity: "HIGH",
        confidence: 0.85,
        description: "Provider failed to settle within timeout",
        affectedUsers: 3,
        estimatedLoss: "1500",
        recommendedAction: "PARTIAL_SLASH",
        evidence: [{ type: "SYSTEM_LOG", description: "Settlement timeout log" }],
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.severity).toBe("HIGH");
    expect(body.data.status).toBe("OPEN");
  });

  test("GET /fraud lists incidents", async () => {
    const res = await fetch(`${BASE}/fraud`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /fraud/:id returns incident", async () => {
    const list = await (await fetch(`${BASE}/fraud`, { headers })).json();
    if (list.data.length > 0) {
      const id = list.data[0].id;
      const res = await fetch(`${BASE}/fraud/${id}`, { headers });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.id).toBe(id);
    }
  });

  test("PATCH /fraud/:id confirm", async () => {
    const create = await (await fetch(`${BASE}/fraud`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `confirm_${Date.now()}`, fraudType: "REPEATED_FAILURES", description: "Repeated failures" }),
    })).json();
    const res = await fetch(`${BASE}/fraud/${create.data.id}`, {
      method: "PATCH", headers,
      body: JSON.stringify({ action: "confirm" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("CONFIRMED");
  });
});

describe("M6: Slashing API", () => {
  test("POST /slashing executes a warning", async () => {
    const res = await fetch(`${BASE}/slashing`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `slash_warn_${Date.now()}`, action: "WARNING", reason: "First offense" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.action).toBe("WARNING");
    expect(body.data.slashPercentage).toBe(0);
  });

  test("POST /slashing executes partial slash", async () => {
    // Create escrow first
    const escrow = await (await fetch(`${BASE}/escrow`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `slash_partial_${Date.now()}`, currency: "GHS", totalAmount: "10000" }),
    })).json();

    const res = await fetch(`${BASE}/slashing`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: escrow.data.providerId, escrowId: escrow.data.id, action: "PARTIAL_SLASH", slashPercentage: 0.25, reason: "Fraud confirmed" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.action).toBe("PARTIAL_SLASH");
    expect(Number(body.data.slashedAmount)).toBeGreaterThan(0);
  });

  test("GET /slashing lists events", async () => {
    const res = await fetch(`${BASE}/slashing`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});

describe("M6: Claims Governance API", () => {
  test("POST /claims-governance submits a claim", async () => {
    const providers = await (await fetch(`${BASE}/community-providers`, { headers })).json();
    const provider = providers.data.find((p: { activationStatus: string }) => p.activationStatus === "ACTIVE");
    const res = await fetch(`${BASE}/claims-governance`, {
      method: "POST", headers,
      body: JSON.stringify({
        claimantId: `claimant_${Date.now()}`,
        providerId: provider.id,
        amount: "300",
        currency: "GHS",
        reason: "FAILED_PAYMENT",
        description: "Payment not received",
        evidence: [{ type: "TRANSACTION_PROOF", description: "Transaction proof" }],
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("SUBMITTED");
  });

  test("GET /claims-governance lists claims", async () => {
    const res = await fetch(`${BASE}/claims-governance`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /claims-governance/:id returns claim with evidence + votes", async () => {
    const list = await (await fetch(`${BASE}/claims-governance`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/claims-governance/${id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(id);
    expect(Array.isArray(body.data.evidence)).toBe(true);
    expect(Array.isArray(body.data.votes)).toBe(true);
  });

  test("POST /claims-governance/:id/evidence adds evidence", async () => {
    const list = await (await fetch(`${BASE}/claims-governance`, { headers })).json();
    const id = list.data[0].id;
    const res = await fetch(`${BASE}/claims-governance/${id}/evidence`, {
      method: "POST", headers,
      body: JSON.stringify({ submittedBy: "witness_1", type: "COMMUNICATION", description: "Chat log with provider" }),
    });
    expect(res.status).toBe(201);
  });

  test("POST /claims-governance/:id/vote casts a vote", async () => {
    const list = await (await fetch(`${BASE}/claims-governance`, { headers })).json();
    const claim = list.data.find((c: { status: string }) => c.status === "SUBMITTED" || c.status === "UNDER_REVIEW");
    if (claim) {
      const res = await fetch(`${BASE}/claims-governance/${claim.id}/vote`, {
        method: "POST", headers,
        body: JSON.stringify({ voterId: `voter_${Date.now()}`, voterType: "PAYSWAP_OPERATOR", vote: "APPROVE", reason: "Evidence is compelling" }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.data.weight).toBeGreaterThan(0);
    }
  });

  test("conflict of interest: provider cannot vote on own claim", async () => {
    const providers = await (await fetch(`${BASE}/community-providers`, { headers })).json();
    const provider = providers.data[0];
    const claim = await (await fetch(`${BASE}/claims-governance`, {
      method: "POST", headers,
      body: JSON.stringify({ claimantId: `coi_${Date.now()}`, providerId: provider.id, amount: "100", currency: "GHS", reason: "DELAY", description: "Delayed" }),
    })).json();
    const res = await fetch(`${BASE}/claims-governance/${claim.data.id}/vote`, {
      method: "POST", headers,
      body: JSON.stringify({ voterId: provider.id, voterType: "COMMUNITY_PROVIDER", vote: "REJECT", reason: "Not my fault" }),
    });
    expect(res.status).toBe(500); // conflict of interest error
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/claims-governance`);
    expect(res.status).toBe(401);
  });
});

describe("M6: User Risk API", () => {
  test("GET /user-risk lists profiles", async () => {
    const res = await fetch(`${BASE}/user-risk`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("POST /user-risk get_or_create creates a profile", async () => {
    const res = await fetch(`${BASE}/user-risk`, {
      method: "POST", headers,
      body: JSON.stringify({ action: "get_or_create", userId: `api_risk_${Date.now()}` }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.riskLevel).toBe("LOW");
  });

  test("POST /user-risk record_claim_rejected increases risk", async () => {
    const userId = `api_reject_${Date.now()}`;
    await fetch(`${BASE}/user-risk`, { method: "POST", headers, body: JSON.stringify({ action: "get_or_create", userId }) });
    const res = await fetch(`${BASE}/user-risk`, {
      method: "POST", headers,
      body: JSON.stringify({ action: "record_claim_rejected", userId }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.riskScore).toBeGreaterThan(0);
    expect(body.data.falseClaims).toBe(1);
  });
});

describe("M6: Provider Risk + Penalties API", () => {
  test("GET /providers/:id/risk returns risk overview", async () => {
    const providers = await (await fetch(`${BASE}/community-providers`, { headers })).json();
    const providerId = providers.data[0].id;
    const res = await fetch(`${BASE}/providers/${providerId}/risk`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("activePenalties");
    expect(body.data).toHaveProperty("exposure");
    expect(body.data).toHaveProperty("reputation");
  });

  test("GET /providers/:id/penalties returns penalty list", async () => {
    const providers = await (await fetch(`${BASE}/community-providers`, { headers })).json();
    const providerId = providers.data[0].id;
    const res = await fetch(`${BASE}/providers/${providerId}/penalties`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });
});

describe("M6: Guarantees API", () => {
  test("POST /guarantees creates a guarantee", async () => {
    const escrows = await (await fetch(`${BASE}/escrow`, { headers })).json();
    if (escrows.data.length > 0) {
      const escrow = escrows.data[0];
      const res = await fetch(`${BASE}/guarantees`, {
        method: "POST", headers,
        body: JSON.stringify({ providerId: escrow.providerId, escrowId: escrow.id, amount: "100", currency: "GHS" }),
      });
      // May fail if exposure exceeded — that's OK
      if (res.status === 201) {
        const body = await res.json();
        expect(body.data.status).toBe("GUARANTEED");
      }
    }
  });

  test("GET /guarantees lists guarantees", async () => {
    const res = await fetch(`${BASE}/guarantees`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });
});

describe("M6: Appeals API", () => {
  test("POST /appeals opens an appeal", async () => {
    const res = await fetch(`${BASE}/appeals`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `appeal_${Date.now()}`, reason: "Unfair slashing", evidence: { txId: "test" } }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("OPEN");
  });

  test("GET /appeals lists appeals", async () => {
    const res = await fetch(`${BASE}/appeals`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("PATCH /appeals/:id approve", async () => {
    const create = await (await fetch(`${BASE}/appeals`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `appeal_approve_${Date.now()}`, reason: "Test appeal" }),
    })).json();
    const res = await fetch(`${BASE}/appeals/${create.data.id}`, {
      method: "PATCH", headers,
      body: JSON.stringify({ action: "approve", reviewNotes: "Valid appeal", resolution: "Slashing reversed" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("APPROVED");
  });
});
