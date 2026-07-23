import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M12: Final Coverage", () => {
  test("adoption stats show activity", async () => {
    const res = await fetch(`${BASE}/adoption-stats`, { headers });
    const body = await res.json();
    expect(body.data.enterprises).toBeGreaterThan(0);
  });

  test("merchant network has profiles", async () => {
    const res = await fetch(`${BASE}/merchant-network`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("network apps exist", async () => {
    const res = await fetch(`${BASE}/network-apps`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("growth opportunities exist", async () => {
    const res = await fetch(`${BASE}/growth`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("partnerships exist", async () => {
    const res = await fetch(`${BASE}/partnerships`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("create multiple enterprise types", async () => {
    for (const type of ["MULTINATIONAL", "BANK", "NGO"]) {
      const res = await fetch(`${BASE}/enterprise`, { method: "POST", headers, body: JSON.stringify({ organizationId: `final_${type}_${Date.now()}`, enterpriseType: type }) });
      expect(res.status).toBe(201);
    }
  });

  test("create consumer wallets for multiple users", async () => {
    for (let i = 0; i < 3; i++) {
      const res = await fetch(`${BASE}/consumer-wallets`, { method: "POST", headers, body: JSON.stringify({ userId: `final_user_${i}_${Date.now()}`, walletType: "PERSONAL" }) });
      expect(res.status).toBe(201);
    }
  });

  test("award rewards to multiple users", async () => {
    for (let i = 0; i < 3; i++) {
      const res = await fetch(`${BASE}/rewards/award`, { method: "POST", headers, body: JSON.stringify({ userId: `final_rw_${i}_${Date.now()}`, rewardType: "VOLUME", amount: "50", sourceType: "SYSTEM" }) });
      expect(res.status).toBe(201);
    }
  });

  test("create referrals", async () => {
    for (let i = 0; i < 3; i++) {
      const res = await fetch(`${BASE}/referrals`, { method: "POST", headers, body: JSON.stringify({ referrerId: `final_ref_${i}_${Date.now()}`, refereeId: `final_referee_${i}_${Date.now()}` }) });
      expect(res.status).toBe(201);
    }
  });

  test("create growth opportunities for multiple countries", async () => {
    for (const country of ["GH", "NG", "KE"]) {
      const res = await fetch(`${BASE}/growth`, { method: "POST", headers, body: JSON.stringify({ opportunityType: "MERCHANT_EXPANSION", title: `Expand to ${country}`, targetCountry: country }) });
      expect(res.status).toBe(201);
    }
  });

  test("create partnerships for multiple types", async () => {
    for (const type of ["BANK", "FINTECH", "PSP"]) {
      const res = await fetch(`${BASE}/partnerships`, { method: "POST", headers, body: JSON.stringify({ partnerType: type, partnerName: `Final ${type}`, country: "GH" }) });
      expect(res.status).toBe(201);
    }
  });

  test("payment preferences work for multiple users", async () => {
    for (const opt of ["CHEAPEST", "FASTEST", "MOST_RELIABLE"]) {
      const res = await fetch(`${BASE}/payment-preferences`, { method: "POST", headers, body: JSON.stringify({ userId: `final_pp_${opt}_${Date.now()}`, optimizeFor: opt }) });
      expect(res.status).toBe(200);
    }
  });

  test("user profiles are created on first access", async () => {
    for (let i = 0; i < 3; i++) {
      const userId = `final_profile_${i}_${Date.now()}`;
      const res = await fetch(`${BASE}/user-profile?userId=${userId}`, { headers });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.payswapId).toContain("pswap_");
    }
  });
});
