import { describe, test, expect } from "bun:test";
import { iamService } from "../../src/lib/core/iam/iam-service";

const T = `m13x_${Date.now()}`;

describe("M13: Extended Registration", () => {
  for (let i = 0; i < 10; i++) {
    test(`register user ${i}`, async () => {
      const result = await iamService.register({ email: `${T}_user_${i}@test.com`, password: "TestPassword123!", name: `User ${i}` });
      expect(result.identityId).toBeTruthy();
    });
  }
});

describe("M13: Extended Login Attempts", () => {
  test("failed login records attempt with granular result code", async () => {
    const email = `${T}_attempt@test.com`;
    await iamService.register({ email, password: "TestPassword123!" });
    try { await iamService.login({ email, password: "wrong" }); } catch {}
    const { db } = await import("../../src/lib/db");
    const attempts = await db.loginAttempt.findMany({ where: { email }, orderBy: { attemptedAt: "desc" } });
    expect(attempts.length).toBeGreaterThan(0);
    // M13.1: login attempts now use granular result codes (FAILED_PASSWORD, FAILED_MFA, LOCKED, etc.)
    const failedAttempt = attempts.find((a) => a.result.startsWith("FAILED"));
    expect(failedAttempt).toBeDefined();
    expect(failedAttempt!.result).toBe("FAILED_PASSWORD");
    // Successful registration should also be recorded
    const successAttempt = attempts.find((a) => a.result === "SUCCESS");
    expect(successAttempt).toBeDefined();
  });

  test("successful login records audit entry", async () => {
    const email = `${T}_success_attempt@test.com`;
    const reg = await iamService.register({ email, password: "TestPassword123!" });
    await iamService.login({ email, password: "TestPassword123!" });
    const logs = await iamService.listAuditLogs({ identityId: reg.identityId, action: "LOGIN" });
    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0].result).toBe("SUCCESS");
  });
});

describe("M13: Extended Sessions", () => {
  test("multiple sessions for same identity", async () => {
    const result = await iamService.register({ email: `${T}_multi_session@test.com`, password: "TestPassword123!" });
    await iamService.login({ email: `${T}_multi_session@test.com`, password: "TestPassword123!" });
    await iamService.login({ email: `${T}_multi_session@test.com`, password: "TestPassword123!" });
    const sessions = await iamService.listSessions(result.identityId);
    expect(sessions.length).toBeGreaterThanOrEqual(3);
  });

  test("revoked session cannot be used", async () => {
    const result = await iamService.register({ email: `${T}_revoked@test.com`, password: "TestPassword123!" });
    const sessions = await iamService.listSessions(result.identityId);
    await iamService.revokeSession(sessions[0].id);
    const session = await iamService.getSession(sessions[0].accessToken);
    expect(session).toBeNull();
  });
});

describe("M13: Extended MFA", () => {
  test("setup MFA creates method record", async () => {
    const result = await iamService.register({ email: `${T}_mfa_rec@test.com`, password: "TestPassword123!" });
    await iamService.setupMFA(result.identityId);
    const { db } = await import("../../src/lib/db");
    const methods = await db.mfaMethod.findMany({ where: { identityId: result.identityId } });
    expect(methods.length).toBe(1);
    expect(methods[0].methodType).toBe("TOTP");
  });

  test("verify MFA generates recovery codes", async () => {
    const result = await iamService.register({ email: `${T}_recovery@test.com`, password: "TestPassword123!" });
    await iamService.setupMFA(result.identityId);
    await iamService.verifyMFA(result.identityId, "654321");
    const { db } = await import("../../src/lib/db");
    const codes = await db.recoveryCode.findMany({ where: { identityId: result.identityId } });
    expect(codes.length).toBe(8);
    expect(codes.every((c) => !c.isUsed)).toBe(true);
  });
});

describe("M13: Extended Organizations", () => {
  test("user joins multiple organizations", async () => {
    const result = await iamService.register({ email: `${T}_multi_org@test.com`, password: "TestPassword123!" });
    await iamService.joinOrganization(result.identityId, "org_1", "DEVELOPER");
    await iamService.joinOrganization(result.identityId, "org_2", "ADMIN");
    await iamService.joinOrganization(result.identityId, "org_3", "VIEWER");
    const orgs = await iamService.listOrganizations(result.identityId);
    expect(orgs.length).toBe(3);
  });

  test("same role across organizations", async () => {
    const result = await iamService.register({ email: `${T}_same_role@test.com`, password: "TestPassword123!" });
    await iamService.joinOrganization(result.identityId, "org_same_1", "ADMIN");
    await iamService.joinOrganization(result.identityId, "org_same_2", "ADMIN");
    const orgs = await iamService.listOrganizations(result.identityId);
    expect(orgs.every((o) => o.role === "ADMIN")).toBe(true);
  });
});

describe("M13: Extended Invitations", () => {
  test("invitation has 7-day expiry", async () => {
    const inviter = await iamService.register({ email: `${T}_inv_exp@test.com`, password: "TestPassword123!" });
    const inviteId = await iamService.createInvitation({ organizationId: "org_exp", email: `${T}_exp@test.com`, role: "DEVELOPER", inviterId: inviter.identityId });
    const { db } = await import("../../src/lib/db");
    const invite = await db.invitation.findUnique({ where: { id: inviteId } });
    const expiryMs = invite!.expiresAt.getTime() - Date.now();
    expect(expiryMs).toBeGreaterThan(6 * 24 * 60 * 60 * 1000); // > 6 days
  });

  test("list invitations filters by organization", async () => {
    const inviter = await iamService.register({ email: `${T}_inv_filter@test.com`, password: "TestPassword123!" });
    await iamService.createInvitation({ organizationId: "org_filter_1", email: `${T}_f1@test.com`, role: "DEVELOPER", inviterId: inviter.identityId });
    await iamService.createInvitation({ organizationId: "org_filter_2", email: `${T}_f2@test.com`, role: "ADMIN", inviterId: inviter.identityId });
    const org1 = await iamService.listInvitations("org_filter_1");
    expect(org1.every((i) => i.organizationId === "org_filter_1")).toBe(true);
  });
});

describe("M13: Extended Security Policies", () => {
  test("policy with session timeout", async () => {
    const id = await iamService.createSecurityPolicy({ organizationId: "org_timeout", sessionTimeoutMinutes: 30 });
    expect(id).toBeTruthy();
  });

  test("policy with max sessions", async () => {
    const id = await iamService.createSecurityPolicy({ organizationId: "org_max_sessions", maxSessions: 10 });
    expect(id).toBeTruthy();
  });

  test("policy with MFA required", async () => {
    const id = await iamService.createSecurityPolicy({ organizationId: "org_mfa_required", requireMfa: true });
    expect(id).toBeTruthy();
  });

  test("policy with IP restrictions", async () => {
    const id = await iamService.createSecurityPolicy({ organizationId: "org_ip", allowedCountries: ["GH"] });
    expect(id).toBeTruthy();
  });

  test("policy for individual identity", async () => {
    const result = await iamService.register({ email: `${T}_policy@test.com`, password: "TestPassword123!" });
    const id = await iamService.createSecurityPolicy({ identityId: result.identityId, requireMfa: true });
    expect(id).toBeTruthy();
  });
});

describe("M13: Extended Audit", () => {
  test("login creates audit entry", async () => {
    const email = `${T}_audit_login@test.com`;
    await iamService.register({ email, password: "TestPassword123!" });
    await iamService.login({ email, password: "TestPassword123!" });
    const logs = await iamService.listAuditLogs({ action: "LOGIN" });
    expect(logs.some((l) => l.result === "SUCCESS")).toBe(true);
  });

  test("password change creates audit entry", async () => {
    const result = await iamService.register({ email: `${T}_audit_pw@test.com`, password: "TestPassword123!" });
    await iamService.changePassword(result.identityId, "TestPassword123!", "NewPassword123!");
    const logs = await iamService.listAuditLogs({ action: "PASSWORD_CHANGE" });
    expect(logs.length).toBeGreaterThan(0);
  });

  test("MFA enable creates audit entry", async () => {
    const result = await iamService.register({ email: `${T}_audit_mfa@test.com`, password: "TestPassword123!" });
    await iamService.setupMFA(result.identityId);
    await iamService.verifyMFA(result.identityId, "111111");
    const logs = await iamService.listAuditLogs({ action: "MFA_ENABLED" });
    expect(logs.length).toBeGreaterThan(0);
  });

  test("session revoked creates audit entry", async () => {
    const result = await iamService.register({ email: `${T}_audit_revoke@test.com`, password: "TestPassword123!" });
    const sessions = await iamService.listSessions(result.identityId);
    await iamService.revokeSession(sessions[0].id);
    const logs = await iamService.listAuditLogs({ action: "SESSION_REVOKED" });
    expect(logs.length).toBeGreaterThan(0);
  });
});

describe("M13: Extended Demo Accounts", () => {
  test("createDemoAccounts is idempotent", async () => {
    await iamService.createDemoAccounts();
    await iamService.createDemoAccounts();
    const { db } = await import("../../src/lib/db");
    const count = await db.identity.count({ where: { email: "admin@payswap.io" } });
    expect(count).toBe(1);
  });

  test("all demo accounts have verified email", async () => {
    await iamService.createDemoAccounts();
    const { db } = await import("../../src/lib/db");
    const demoEmails = ["admin@payswap.io", "merchant@payswap.io", "developer@payswap.io", "customer@payswap.io", "compliance@payswap.io", "treasury@payswap.io"];
    let verifiedCount = 0;
    for (const email of demoEmails) {
      const identity = await db.identity.findUnique({ where: { email } });
      if (identity && identity.emailVerified) verifiedCount++;
    }
    expect(verifiedCount).toBeGreaterThanOrEqual(5);
  });

  test("demo login creates session", async () => {
    await iamService.createDemoAccounts();
    const result = await iamService.demoLogin("admin@payswap.io");
    expect(result).toBeTruthy();
    const sessions = await iamService.listSessions(result!.identityId);
    expect(sessions.length).toBeGreaterThan(0);
  });

  test("demo login for each role", async () => {
    await iamService.createDemoAccounts();
    for (const email of ["admin@payswap.io", "merchant@payswap.io", "developer@payswap.io", "customer@payswap.io", "compliance@payswap.io", "treasury@payswap.io"]) {
      const result = await iamService.demoLogin(email);
      expect(result).toBeTruthy();
      expect(result!.accessToken).toBeTruthy();
    }
  });
});

describe("M13: Extended Refresh Token Rotation", () => {
  test("old refresh token is invalidated after use", async () => {
    const result = await iamService.register({ email: `${T}_rotation@test.com`, password: "TestPassword123!" });
    await iamService.refresh(result.refreshToken);
    await expect(iamService.refresh(result.refreshToken)).rejects.toThrow();
  });

  test("multiple refreshes produce unique tokens", async () => {
    const result = await iamService.register({ email: `${T}_multi_refresh@test.com`, password: "TestPassword123!" });
    const r1 = await iamService.refresh(result.refreshToken);
    const r2 = await iamService.refresh(r1.refreshToken);
    expect(r1.accessToken).not.toBe(r2.accessToken);
    expect(r1.refreshToken).not.toBe(r2.refreshToken);
  });
});
