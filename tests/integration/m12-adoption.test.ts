import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M12: Enterprise API", () => {
  test("POST /enterprise creates account", async () => {
    const res = await fetch(`${BASE}/enterprise`, { method: "POST", headers, body: JSON.stringify({ organizationId: `api_ent_${Date.now()}`, enterpriseType: "FINTECH" }) });
    expect(res.status).toBe(201);
  });

  test("GET /enterprise lists accounts", async () => {
    const res = await fetch(`${BASE}/enterprise`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("POST /enterprise/:id/members adds member", async () => {
    const ent = await (await fetch(`${BASE}/enterprise`, { method: "POST", headers, body: JSON.stringify({ organizationId: `api_ent_m_${Date.now()}`, enterpriseType: "BANK" }) })).json();
    const res = await fetch(`${BASE}/enterprise/${ent.data.id}/members`, { method: "POST", headers, body: JSON.stringify({ userId: `api_member_${Date.now()}`, role: "ADMIN" }) });
    expect(res.status).toBe(201);
  });

  test("GET /enterprise/:id/members lists members", async () => {
    const ent = await (await fetch(`${BASE}/enterprise`, { method: "POST", headers, body: JSON.stringify({ organizationId: `api_ent_lm_${Date.now()}`, enterpriseType: "NGO" }) })).json();
    await fetch(`${BASE}/enterprise/${ent.data.id}/members`, { method: "POST", headers, body: JSON.stringify({ userId: "api_lm_user", role: "DEVELOPER" }) });
    const res = await fetch(`${BASE}/enterprise/${ent.data.id}/members`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/enterprise`);
    expect(res.status).toBe(401);
  });
});

describe("M12: Merchant Network API", () => {
  test("POST /merchant-network creates profile", async () => {
    const res = await fetch(`${BASE}/merchant-network`, { method: "POST", headers, body: JSON.stringify({ merchantId: `api_mn_${Date.now()}`, category: "ECOMMERCE", description: "Test" }) });
    expect(res.status).toBe(201);
  });

  test("GET /merchant-network discovers merchants", async () => {
    const res = await fetch(`${BASE}/merchant-network`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /merchant-network?category=FOOD filters", async () => {
    await fetch(`${BASE}/merchant-network`, { method: "POST", headers, body: JSON.stringify({ merchantId: `api_food_${Date.now()}`, category: "FOOD" }) });
    const res = await fetch(`${BASE}/merchant-network?category=FOOD`, { headers });
    const body = await res.json();
    expect(body.data.every((m: { category: string }) => m.category === "FOOD")).toBe(true);
  });
});

describe("M12: Consumer Wallets API", () => {
  test("POST /consumer-wallets creates wallet", async () => {
    const res = await fetch(`${BASE}/consumer-wallets`, { method: "POST", headers, body: JSON.stringify({ userId: `api_cw_${Date.now()}`, walletType: "PERSONAL" }) });
    expect(res.status).toBe(201);
  });

  test("GET /consumer-wallets?userId=list lists wallets", async () => {
    const userId = `api_list_${Date.now()}`;
    await fetch(`${BASE}/consumer-wallets`, { method: "POST", headers, body: JSON.stringify({ userId }) });
    const res = await fetch(`${BASE}/consumer-wallets?userId=${userId}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});

describe("M12: Rewards API", () => {
  test("POST /rewards/award awards reward", async () => {
    const res = await fetch(`${BASE}/rewards/award`, { method: "POST", headers, body: JSON.stringify({ userId: `api_rw_${Date.now()}`, rewardType: "VOLUME", amount: "100", sourceType: "SYSTEM" }) });
    expect(res.status).toBe(201);
  });

  test("GET /rewards?userId= returns account", async () => {
    const userId = `api_get_rw_${Date.now()}`;
    await fetch(`${BASE}/rewards/award`, { method: "POST", headers, body: JSON.stringify({ userId, rewardType: "LIQUIDITY", amount: "50", sourceType: "SYSTEM" }) });
    const res = await fetch(`${BASE}/rewards?userId=${userId}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Number(body.data.totalRewards)).toBeGreaterThan(0);
  });

  test("POST /rewards/claim claims rewards", async () => {
    const userId = `api_claim_${Date.now()}`;
    await fetch(`${BASE}/rewards/award`, { method: "POST", headers, body: JSON.stringify({ userId, rewardType: "VOLUME", amount: "200", sourceType: "SYSTEM" }) });
    const res = await fetch(`${BASE}/rewards/claim`, { method: "POST", headers, body: JSON.stringify({ userId }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.claimed).toBe("200");
  });
});

describe("M12: Referrals API", () => {
  test("POST /referrals creates referral", async () => {
    const res = await fetch(`${BASE}/referrals`, { method: "POST", headers, body: JSON.stringify({ referrerId: `api_ref_${Date.now()}`, refereeId: `api_referee_${Date.now()}` }) });
    expect(res.status).toBe(201);
  });
});

describe("M12: Network Apps API", () => {
  test("POST /network-apps publishes app", async () => {
    const res = await fetch(`${BASE}/network-apps`, { method: "POST", headers, body: JSON.stringify({ developerId: `api_dev_${Date.now()}`, name: "API Test App", slug: `api-app-${Date.now()}`, category: "SAVINGS" }) });
    expect(res.status).toBe(201);
  });

  test("GET /network-apps lists apps", async () => {
    const res = await fetch(`${BASE}/network-apps`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("POST /network-apps/:id/permissions grants permission", async () => {
    const app = await (await fetch(`${BASE}/network-apps`, { method: "POST", headers, body: JSON.stringify({ developerId: `api_perm_dev_${Date.now()}`, name: "Perm App", slug: `perm-app-${Date.now()}` }) })).json();
    const res = await fetch(`${BASE}/network-apps/${app.data.id}/permissions`, { method: "POST", headers, body: JSON.stringify({ permissionType: "READ_WALLET", scope: "FULL" }) });
    expect(res.status).toBe(201);
  });
});

describe("M12: User Profile API", () => {
  test("GET /user-profile?userId= returns profile", async () => {
    const userId = `api_profile_${Date.now()}`;
    const res = await fetch(`${BASE}/user-profile?userId=${userId}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.payswapId).toBeTruthy();
  });
});

describe("M12: Growth API", () => {
  test("POST /growth creates opportunity", async () => {
    const res = await fetch(`${BASE}/growth`, { method: "POST", headers, body: JSON.stringify({ opportunityType: "MERCHANT_EXPANSION", title: "API Growth", targetCountry: "KE" }) });
    expect(res.status).toBe(201);
  });

  test("GET /growth lists opportunities", async () => {
    const res = await fetch(`${BASE}/growth`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});

describe("M12: Partnerships API", () => {
  test("POST /partnerships creates partnership", async () => {
    const res = await fetch(`${BASE}/partnerships`, { method: "POST", headers, body: JSON.stringify({ partnerType: "BANK", partnerName: "API Bank", country: "GH" }) });
    expect(res.status).toBe(201);
  });

  test("GET /partnerships lists partnerships", async () => {
    const res = await fetch(`${BASE}/partnerships`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });
});

describe("M12: Payment Preferences API", () => {
  test("POST /payment-preferences sets preferences", async () => {
    const res = await fetch(`${BASE}/payment-preferences`, { method: "POST", headers, body: JSON.stringify({ userId: `api_pp_${Date.now()}`, optimizeFor: "CHEAPEST" }) });
    expect(res.status).toBe(200);
  });

  test("GET /payment-preferences?userId= returns preferences", async () => {
    const userId = `api_get_pp_${Date.now()}`;
    await fetch(`${BASE}/payment-preferences`, { method: "POST", headers, body: JSON.stringify({ userId, optimizeFor: "FASTEST" }) });
    const res = await fetch(`${BASE}/payment-preferences?userId=${userId}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.optimizeFor).toBe("FASTEST");
  });
});

describe("M12: Adoption Stats API", () => {
  test("GET /adoption-stats returns stats", async () => {
    const res = await fetch(`${BASE}/adoption-stats`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveProperty("enterprises");
    expect(body.data).toHaveProperty("consumerWallets");
    expect(body.data).toHaveProperty("rewardAccounts");
    expect(body.data).toHaveProperty("networkApps");
  });
});

describe("M12: Authentication", () => {
  test("all M12 endpoints require authentication", async () => {
    const endpoints = ["/enterprise", "/merchant-network", "/consumer-wallets", "/rewards", "/network-apps", "/user-profile", "/growth", "/partnerships", "/adoption-stats", "/payment-preferences"];
    for (const ep of endpoints) {
      const res = await fetch(`${BASE}${ep}`);
      expect(res.status).toBe(401);
    }
  });
});
