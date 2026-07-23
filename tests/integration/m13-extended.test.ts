import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M13: Extended Auth API", () => {
  test("register 10 users", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_batch_${i}_${Date.now()}@test.com`, password: "TestPassword123!" }) });
      expect(res.status).toBe(201);
    }
  });

  test("login for each demo account", async () => {
    for (const email of ["admin@payswap.io", "merchant@payswap.io", "developer@payswap.io", "customer@payswap.io", "compliance@payswap.io", "treasury@payswap.io"]) {
      const res = await fetch(`${BASE}/auth/demo-login`, { method: "POST", headers, body: JSON.stringify({ email }) });
      expect(res.status).toBe(200);
    }
  });

  test("refresh token rotation", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_rot_${Date.now()}@test.com`, password: "TestPassword123!" }) })).json();
    const r1 = await (await fetch(`${BASE}/auth/refresh`, { method: "POST", headers, body: JSON.stringify({ refreshToken: reg.data.refreshToken }) })).json();
    const r2 = await (await fetch(`${BASE}/auth/refresh`, { method: "POST", headers, body: JSON.stringify({ refreshToken: r1.data.refreshToken }) })).json();
    expect(r1.data.accessToken).not.toBe(r2.data.accessToken);
  });

  test("me endpoint returns identity info", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_me_ext_${Date.now()}@test.com`, password: "TestPassword123!", name: "Extended Me" }) })).json();
    const me = await (await fetch(`${BASE}/auth/me`, { headers: { Authorization: `Bearer ${reg.data.accessToken}` } })).json();
    expect(me.data.name).toBe("Extended Me");
    expect(me.data.emailVerified).toBe(false);
  });

  test("MFA setup and verify flow", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_mfa_ext_${Date.now()}@test.com`, password: "TestPassword123!" }) })).json();
    const setup = await (await fetch(`${BASE}/auth/mfa/setup`, { method: "POST", headers, body: JSON.stringify({ identityId: reg.data.identityId }) })).json();
    expect(setup.data.secret).toBeTruthy();
    const verify = await (await fetch(`${BASE}/auth/mfa/verify`, { method: "POST", headers, body: JSON.stringify({ identityId: reg.data.identityId, code: "999999" }) })).json();
    expect(verify.data.verified).toBe(true);
  });

  test("organization invite flow", async () => {
    const inviter = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_inv_ext_${Date.now()}@test.com`, password: "TestPassword123!" }) })).json();
    const res = await fetch(`${BASE}/auth/organizations/org_ext/invite`, { method: "POST", headers, body: JSON.stringify({ email: `invitee_ext_${Date.now()}@test.com`, role: "DEVELOPER", inviterId: inviter.data.identityId }) });
    expect(res.status).toBe(201);
  });

  test("password reset flow", async () => {
    const email = `api_reset_ext_${Date.now()}@test.com`;
    await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email, password: "TestPassword123!" }) });
    const reset = await fetch(`${BASE}/auth/password/reset`, { method: "POST", headers, body: JSON.stringify({ email }) });
    expect(reset.status).toBe(200);
  });

  test("password change flow", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_change_ext_${Date.now()}@test.com`, password: "TestPassword123!" }) })).json();
    const res = await fetch(`${BASE}/auth/password/change`, { method: "POST", headers, body: JSON.stringify({ identityId: reg.data.identityId, currentPassword: "TestPassword123!", newPassword: "ChangedPassword123!" }) });
    expect(res.status).toBe(200);
  });

  test("logout invalidates session", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_logout_ext_${Date.now()}@test.com`, password: "TestPassword123!" }) })).json();
    await fetch(`${BASE}/auth/logout`, { method: "POST", headers, body: JSON.stringify({ accessToken: reg.data.accessToken }) });
    const me = await fetch(`${BASE}/auth/me`, { headers: { Authorization: `Bearer ${reg.data.accessToken}` } });
    expect(me.status).toBe(401);
  });
});
