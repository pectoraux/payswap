import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M13: Auth API", () => {
  test("POST /auth/register creates account", async () => {
    const res = await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_${Date.now()}@test.com`, password: "TestPassword123!", name: "API User" }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.identityId).toBeTruthy();
    expect(body.data.accessToken).toBeTruthy();
  });

  test("POST /auth/login authenticates", async () => {
    const email = `api_login_${Date.now()}@test.com`;
    await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email, password: "TestPassword123!" }) });
    const res = await fetch(`${BASE}/auth/login`, { method: "POST", headers, body: JSON.stringify({ email, password: "TestPassword123!" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.accessToken).toBeTruthy();
  });

  test("POST /auth/login fails with wrong password", async () => {
    const email = `api_fail_${Date.now()}@test.com`;
    await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email, password: "TestPassword123!" }) });
    const res = await fetch(`${BASE}/auth/login`, { method: "POST", headers, body: JSON.stringify({ email, password: "WrongPassword!" }) });
    expect(res.status).toBe(500);
  });

  test("POST /auth/logout revokes session", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_logout_${Date.now()}@test.com`, password: "TestPassword123!" }) })).json();
    const res = await fetch(`${BASE}/auth/logout`, { method: "POST", headers, body: JSON.stringify({ accessToken: reg.data.accessToken }) });
    expect(res.status).toBe(200);
  });

  test("POST /auth/refresh creates new tokens", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_refresh_${Date.now()}@test.com`, password: "TestPassword123!" }) })).json();
    const res = await fetch(`${BASE}/auth/refresh`, { method: "POST", headers, body: JSON.stringify({ refreshToken: reg.data.refreshToken }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.accessToken).toBeTruthy();
  });

  test("POST /auth/password/reset requests reset", async () => {
    const email = `api_reset_${Date.now()}@test.com`;
    await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email, password: "TestPassword123!" }) });
    const res = await fetch(`${BASE}/auth/password/reset`, { method: "POST", headers, body: JSON.stringify({ email }) });
    expect(res.status).toBe(200);
  });

  test("POST /auth/password/change changes password", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_change_${Date.now()}@test.com`, password: "TestPassword123!" }) })).json();
    const res = await fetch(`${BASE}/auth/password/change`, { method: "POST", headers, body: JSON.stringify({ identityId: reg.data.identityId, currentPassword: "TestPassword123!", newPassword: "NewPassword456!" }) });
    expect(res.status).toBe(200);
  });

  test("GET /auth/me returns identity", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_me_${Date.now()}@test.com`, password: "TestPassword123!", name: "Me User" }) })).json();
    const res = await fetch(`${BASE}/auth/me`, { headers: { ...headers, Authorization: `Bearer ${reg.data.accessToken}` } });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.email).toBeTruthy();
    expect(body.data.name).toBe("Me User");
  });

  test("GET /auth/me returns 401 without token", async () => {
    const res = await fetch(`${BASE}/auth/me`);
    expect(res.status).toBe(401);
  });
});

describe("M13: Auth MFA API", () => {
  test("POST /auth/mfa/setup returns secret", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_mfa_${Date.now()}@test.com`, password: "TestPassword123!" }) })).json();
    const res = await fetch(`${BASE}/auth/mfa/setup`, { method: "POST", headers, body: JSON.stringify({ identityId: reg.data.identityId }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.secret).toBeTruthy();
    expect(body.data.qrUrl).toContain("otpauth");
  });

  test("POST /auth/mfa/verify enables MFA", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_mfa_v_${Date.now()}@test.com`, password: "TestPassword123!" }) })).json();
    await fetch(`${BASE}/auth/mfa/setup`, { method: "POST", headers, body: JSON.stringify({ identityId: reg.data.identityId }) });
    const res = await fetch(`${BASE}/auth/mfa/verify`, { method: "POST", headers, body: JSON.stringify({ identityId: reg.data.identityId, code: "123456" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.verified).toBe(true);
  });
});

describe("M13: Auth Organizations API", () => {
  test("POST /auth/organizations/:id/invite creates invitation", async () => {
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email: `api_inv_${Date.now()}@test.com`, password: "TestPassword123!" }) })).json();
    const res = await fetch(`${BASE}/auth/organizations/test_org_api/invite`, { method: "POST", headers, body: JSON.stringify({ email: `invitee_${Date.now()}@test.com`, role: "DEVELOPER", inviterId: reg.data.identityId }) });
    expect(res.status).toBe(201);
  });
});

describe("M13: Auth Roles & Permissions API", () => {
  test("GET /auth/roles returns roles", async () => {
    const res = await fetch(`${BASE}/auth/roles`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("GET /auth/permissions returns permissions", async () => {
    const res = await fetch(`${BASE}/auth/permissions`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });
});

describe("M13: Demo Login API", () => {
  test("POST /auth/demo-login logs in admin", async () => {
    const res = await fetch(`${BASE}/auth/demo-login`, { method: "POST", headers, body: JSON.stringify({ email: "admin@payswap.io" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.role).toBe("ADMIN");
    expect(body.data.accessToken).toBeTruthy();
  });

  test("POST /auth/demo-login logs in merchant", async () => {
    const res = await fetch(`${BASE}/auth/demo-login`, { method: "POST", headers, body: JSON.stringify({ email: "merchant@payswap.io" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.role).toBe("MERCHANT");
  });

  test("POST /auth/demo-login logs in developer", async () => {
    const res = await fetch(`${BASE}/auth/demo-login`, { method: "POST", headers, body: JSON.stringify({ email: "developer@payswap.io" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.role).toBe("DEVELOPER");
  });

  test("POST /auth/demo-login logs in customer", async () => {
    const res = await fetch(`${BASE}/auth/demo-login`, { method: "POST", headers, body: JSON.stringify({ email: "customer@payswap.io" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.role).toBe("CUSTOMER");
  });

  test("POST /auth/demo-login logs in compliance officer", async () => {
    const res = await fetch(`${BASE}/auth/demo-login`, { method: "POST", headers, body: JSON.stringify({ email: "compliance@payswap.io" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.role).toBe("COMPLIANCE_OFFICER");
  });

  test("POST /auth/demo-login logs in treasury manager", async () => {
    const res = await fetch(`${BASE}/auth/demo-login`, { method: "POST", headers, body: JSON.stringify({ email: "treasury@payswap.io" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.role).toBe("TREASURY_MANAGER");
  });

  test("POST /auth/demo-login fails for non-existent", async () => {
    const res = await fetch(`${BASE}/auth/demo-login`, { method: "POST", headers, body: JSON.stringify({ email: "nonexistent@payswap.io" }) });
    expect(res.status).toBe(404);
  });
});

describe("M13: Full Auth Flow Integration", () => {
  test("register → login → get me → logout", async () => {
    const email = `api_flow_${Date.now()}@test.com`;
    // Register
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email, password: "FlowPassword123!", name: "Flow User" }) })).json();
    expect(reg.data.accessToken).toBeTruthy();

    // Get me
    const me = await (await fetch(`${BASE}/auth/me`, { headers: { Authorization: `Bearer ${reg.data.accessToken}` } })).json();
    expect(me.data.email).toBe(email);

    // Logout
    await fetch(`${BASE}/auth/logout`, { method: "POST", headers, body: JSON.stringify({ accessToken: reg.data.accessToken }) });

    // Verify session revoked
    const afterLogout = await fetch(`${BASE}/auth/me`, { headers: { Authorization: `Bearer ${reg.data.accessToken}` } });
    expect(afterLogout.status).toBe(401);
  });

  test("register → refresh → use new token", async () => {
    const email = `api_refresh_flow_${Date.now()}@test.com`;
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email, password: "FlowPassword123!" }) })).json();

    // Refresh
    const refreshed = await (await fetch(`${BASE}/auth/refresh`, { method: "POST", headers, body: JSON.stringify({ refreshToken: reg.data.refreshToken }) })).json();
    expect(refreshed.data.accessToken).toBeTruthy();
    expect(refreshed.data.accessToken).not.toBe(reg.data.accessToken);

    // Use new token
    const me = await fetch(`${BASE}/auth/me`, { headers: { Authorization: `Bearer ${refreshed.data.accessToken}` } });
    expect(me.status).toBe(200);
  });

  test("register → setup MFA → verify MFA → login requires MFA", async () => {
    const email = `api_mfa_flow_${Date.now()}@test.com`;
    const reg = await (await fetch(`${BASE}/auth/register`, { method: "POST", headers, body: JSON.stringify({ email, password: "FlowPassword123!" }) })).json();

    // Setup MFA
    await fetch(`${BASE}/auth/mfa/setup`, { method: "POST", headers, body: JSON.stringify({ identityId: reg.data.identityId }) });

    // Verify MFA
    await fetch(`${BASE}/auth/mfa/verify`, { method: "POST", headers, body: JSON.stringify({ identityId: reg.data.identityId, code: "123456" }) });

    // Login should require MFA
    const login = await (await fetch(`${BASE}/auth/login`, { method: "POST", headers, body: JSON.stringify({ email, password: "FlowPassword123!" }) })).json();
    expect(login.data.mfaRequired).toBe(true);
  });
});
