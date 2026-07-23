import { describe, test, expect } from "bun:test";
import { iamService } from "../../src/lib/core/iam/iam-service";

const T = `m13_${Date.now()}`;

describe("M13: IAM Registration & Login", () => {
  test("register creates identity", async () => {
    const result = await iamService.register({ email: `${T}_reg@test.com`, password: "TestPassword123!", name: "Test User" });
    expect(result.identityId).toBeTruthy();
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
  });

  test("register rejects duplicate email", async () => {
    const email = `${T}_dup@test.com`;
    await iamService.register({ email, password: "TestPassword123!" });
    await expect(iamService.register({ email, password: "TestPassword123!" })).rejects.toThrow("already registered");
  });

  test("login with valid credentials", async () => {
    const email = `${T}_login@test.com`;
    await iamService.register({ email, password: "TestPassword123!" });
    const result = await iamService.login({ email, password: "TestPassword123!" });
    expect(result.identityId).toBeTruthy();
    expect(result.accessToken).toBeTruthy();
  });

  test("login with invalid password fails", async () => {
    const email = `${T}_fail@test.com`;
    await iamService.register({ email, password: "TestPassword123!" });
    await expect(iamService.login({ email, password: "WrongPassword!" })).rejects.toThrow("Invalid credentials");
  });

  test("login with non-existent email fails", async () => {
    await expect(iamService.login({ email: `nonexistent_${T}@test.com`, password: "TestPassword123!" })).rejects.toThrow("Invalid credentials");
  });
});

describe("M13: IAM Sessions", () => {
  test("getSession returns session for valid token", async () => {
    const result = await iamService.register({ email: `${T}_session@test.com`, password: "TestPassword123!" });
    const session = await iamService.getSession(result.accessToken);
    expect(session).toBeTruthy();
    expect(session!.identity.email).toBe(`${T}_session@test.com`);
  });

  test("getSession returns null for invalid token", async () => {
    const session = await iamService.getSession("invalid_token");
    expect(session).toBeNull();
  });

  test("listSessions returns sessions", async () => {
    const result = await iamService.register({ email: `${T}_list_sessions@test.com`, password: "TestPassword123!" });
    const sessions = await iamService.listSessions(result.identityId);
    expect(sessions.length).toBeGreaterThan(0);
  });

  test("revokeSession changes status", async () => {
    const result = await iamService.register({ email: `${T}_revoke@test.com`, password: "TestPassword123!" });
    const sessions = await iamService.listSessions(result.identityId);
    await iamService.revokeSession(sessions[0].id, "Test revocation");
    const after = await iamService.listSessions(result.identityId);
    expect(after.length).toBe(0);
  });

  test("logout revokes session", async () => {
    const result = await iamService.register({ email: `${T}_logout@test.com`, password: "TestPassword123!" });
    await iamService.logout(result.accessToken);
    const session = await iamService.getSession(result.accessToken);
    expect(session).toBeNull();
  });
});

describe("M13: IAM Refresh Tokens", () => {
  test("refresh creates new tokens", async () => {
    const result = await iamService.register({ email: `${T}_refresh@test.com`, password: "TestPassword123!" });
    const refreshed = await iamService.refresh(result.refreshToken);
    expect(refreshed.accessToken).toBeTruthy();
    expect(refreshed.refreshToken).toBeTruthy();
    expect(refreshed.accessToken).not.toBe(result.accessToken);
  });

  test("refresh with invalid token fails", async () => {
    await expect(iamService.refresh("invalid_refresh_token")).rejects.toThrow("Invalid or expired");
  });
});

describe("M13: IAM Password Management", () => {
  test("requestPasswordReset creates reset token", async () => {
    const email = `${T}_reset@test.com`;
    await iamService.register({ email, password: "TestPassword123!" });
    const token = await iamService.requestPasswordReset(email);
    expect(token).toBeTruthy();
  });

  test("resetPassword changes password", async () => {
    const email = `${T}_reset2@test.com`;
    await iamService.register({ email, password: "TestPassword123!" });
    const token = await iamService.requestPasswordReset(email);
    await iamService.resetPassword(token, "NewPassword456!");
    const result = await iamService.login({ email, password: "NewPassword456!" });
    expect(result.identityId).toBeTruthy();
  });

  test("changePassword with correct current password", async () => {
    const email = `${T}_change@test.com`;
    const result = await iamService.register({ email, password: "TestPassword123!" });
    await iamService.changePassword(result.identityId, "TestPassword123!", "NewPassword789!");
    const loginResult = await iamService.login({ email, password: "NewPassword789!" });
    expect(loginResult.identityId).toBeTruthy();
  });

  test("changePassword with wrong current password fails", async () => {
    const result = await iamService.register({ email: `${T}_change_fail@test.com`, password: "TestPassword123!" });
    await expect(iamService.changePassword(result.identityId, "WrongPassword!", "NewPassword!")).rejects.toThrow("Current password incorrect");
  });
});

describe("M13: IAM Email Verification", () => {
  test("verifyEmail marks email as verified", async () => {
    const result = await iamService.register({ email: `${T}_verify@test.com`, password: "TestPassword123!" });
    // Get verification token from DB (mock)
    const { db } = await import("../../src/lib/db");
    const verification = await db.emailVerification.findFirst({ where: { identityId: result.identityId } });
    expect(verification).toBeTruthy();
    await iamService.verifyEmail(verification!.token);
    const identity = await db.identity.findUnique({ where: { id: result.identityId } });
    expect(identity!.emailVerified).toBe(true);
  });
});

describe("M13: IAM MFA", () => {
  test("setupMFA returns secret and QR URL", async () => {
    const result = await iamService.register({ email: `${T}_mfa@test.com`, password: "TestPassword123!" });
    const mfa = await iamService.setupMFA(result.identityId, "TOTP");
    expect(mfa.secret).toBeTruthy();
    expect(mfa.qrUrl).toContain("otpauth://totp/");
  });

  test("verifyMFA with 6-digit code enables MFA", async () => {
    const result = await iamService.register({ email: `${T}_mfa_verify@test.com`, password: "TestPassword123!" });
    await iamService.setupMFA(result.identityId, "TOTP");
    const verified = await iamService.verifyMFA(result.identityId, "123456");
    expect(verified).toBe(true);
    const { db } = await import("../../src/lib/db");
    const identity = await db.identity.findUnique({ where: { id: result.identityId } });
    expect(identity!.mfaEnabled).toBe(true);
  });

  test("verifyMFA with invalid code fails", async () => {
    const result = await iamService.register({ email: `${T}_mfa_fail@test.com`, password: "TestPassword123!" });
    await iamService.setupMFA(result.identityId, "TOTP");
    const verified = await iamService.verifyMFA(result.identityId, "abc");
    expect(verified).toBe(false);
  });

  test("disableMFA turns off MFA", async () => {
    const result = await iamService.register({ email: `${T}_mfa_disable@test.com`, password: "TestPassword123!" });
    await iamService.setupMFA(result.identityId, "TOTP");
    await iamService.verifyMFA(result.identityId, "123456");
    await iamService.disableMFA(result.identityId);
    const { db } = await import("../../src/lib/db");
    const identity = await db.identity.findUnique({ where: { id: result.identityId } });
    expect(identity!.mfaEnabled).toBe(false);
  });
});

describe("M13: IAM Organizations", () => {
  test("joinOrganization creates membership", async () => {
    const result = await iamService.register({ email: `${T}_org@test.com`, password: "TestPassword123!" });
    const memberId = await iamService.joinOrganization(result.identityId, "test_org_id", "DEVELOPER");
    expect(memberId).toBeTruthy();
  });

  test("joinOrganization rejects duplicate membership", async () => {
    const result = await iamService.register({ email: `${T}_org_dup@test.com`, password: "TestPassword123!" });
    await iamService.joinOrganization(result.identityId, "test_org_dup_id", "DEVELOPER");
    await expect(iamService.joinOrganization(result.identityId, "test_org_dup_id", "ADMIN")).rejects.toThrow("Already a member");
  });

  test("listOrganizations returns memberships", async () => {
    const result = await iamService.register({ email: `${T}_org_list@test.com`, password: "TestPassword123!" });
    await iamService.joinOrganization(result.identityId, "test_org_list_id", "ADMIN");
    const orgs = await iamService.listOrganizations(result.identityId);
    expect(orgs.length).toBe(1);
  });
});

describe("M13: IAM Invitations", () => {
  test("createInvitation creates invite", async () => {
    const inviter = await iamService.register({ email: `${T}_inviter@test.com`, password: "TestPassword123!" });
    const inviteId = await iamService.createInvitation({ organizationId: "test_org_invite", email: `${T}_invitee@test.com`, role: "DEVELOPER", inviterId: inviter.identityId });
    expect(inviteId).toBeTruthy();
  });

  test("acceptInvitation creates membership", async () => {
    const inviter = await iamService.register({ email: `${T}_inviter2@test.com`, password: "TestPassword123!" });
    const invitee = await iamService.register({ email: `${T}_invitee2@test.com`, password: "TestPassword123!" });
    const inviteId = await iamService.createInvitation({ organizationId: "test_org_accept", email: `${T}_invitee2@test.com`, role: "MERCHANT", inviterId: inviter.identityId });
    const { db } = await import("../../src/lib/db");
    const invite = await db.invitation.findUnique({ where: { id: inviteId } });
    await iamService.acceptInvitation(invite!.token, invitee.identityId);
    const orgs = await iamService.listOrganizations(invitee.identityId);
    expect(orgs.length).toBe(1);
    expect(orgs[0].role).toBe("MERCHANT");
  });

  test("listInvitations returns invitations", async () => {
    const inviter = await iamService.register({ email: `${T}_inviter3@test.com`, password: "TestPassword123!" });
    await iamService.createInvitation({ organizationId: "test_org_list_inv", email: `${T}_list@test.com`, role: "DEVELOPER", inviterId: inviter.identityId });
    const invites = await iamService.listInvitations("test_org_list_inv");
    expect(invites.length).toBeGreaterThan(0);
  });
});

describe("M13: IAM Security Policies", () => {
  test("createSecurityPolicy creates policy", async () => {
    const id = await iamService.createSecurityPolicy({ organizationId: "test_org_policy", requireMfa: true, passwordMinLength: 12, maxSessions: 3 });
    expect(id).toBeTruthy();
  });

  test("createSecurityPolicy with allowed countries", async () => {
    const id = await iamService.createSecurityPolicy({ organizationId: "test_org_geo", allowedCountries: ["GH", "NG", "KE"] });
    expect(id).toBeTruthy();
  });
});

describe("M13: IAM Audit", () => {
  test("listAuditLogs returns logs", async () => {
    // Login creates audit log
    const email = `${T}_audit@test.com`;
    await iamService.register({ email, password: "TestPassword123!" });
    await iamService.login({ email, password: "TestPassword123!" });
    const logs = await iamService.listAuditLogs({ action: "LOGIN" });
    expect(logs.length).toBeGreaterThan(0);
  });

  test("listAuditLogs filters by result", async () => {
    const success = await iamService.listAuditLogs({ result: "SUCCESS" });
    expect(success.every((l) => l.result === "SUCCESS")).toBe(true);
  });
});

describe("M13: IAM Stats", () => {
  test("getStats returns all fields", async () => {
    const stats = await iamService.getStats();
    expect(stats).toHaveProperty("identities");
    expect(stats).toHaveProperty("activeSessions");
    expect(stats).toHaveProperty("mfaEnabled");
    expect(stats).toHaveProperty("orgMemberships");
    expect(stats).toHaveProperty("pendingInvites");
    expect(stats).toHaveProperty("loginAttempts");
    expect(stats).toHaveProperty("failedLogins");
    expect(stats).toHaveProperty("trustedDevices");
    expect(stats).toHaveProperty("securityPolicies");
    expect(stats).toHaveProperty("auditLogs");
  });
});

describe("M13: IAM Demo Accounts", () => {
  test("createDemoAccounts creates all demo users", async () => {
    await iamService.createDemoAccounts();
    const { db } = await import("../../src/lib/db");
    const admin = await db.identity.findUnique({ where: { email: "admin@payswap.io" } });
    expect(admin).toBeTruthy();
    const merchant = await db.identity.findUnique({ where: { email: "merchant@payswap.io" } });
    expect(merchant).toBeTruthy();
    const developer = await db.identity.findUnique({ where: { email: "developer@payswap.io" } });
    expect(developer).toBeTruthy();
    const customer = await db.identity.findUnique({ where: { email: "customer@payswap.io" } });
    expect(customer).toBeTruthy();
    const compliance = await db.identity.findUnique({ where: { email: "compliance@payswap.io" } });
    expect(compliance).toBeTruthy();
    const treasury = await db.identity.findUnique({ where: { email: "treasury@payswap.io" } });
    expect(treasury).toBeTruthy();
  });

  test("demoLogin returns session for admin", async () => {
    await iamService.createDemoAccounts();
    const result = await iamService.demoLogin("admin@payswap.io");
    expect(result).toBeTruthy();
    expect(result!.role).toBe("ADMIN");
    expect(result!.accessToken).toBeTruthy();
  });

  test("demoLogin returns session for merchant", async () => {
    await iamService.createDemoAccounts();
    const result = await iamService.demoLogin("merchant@payswap.io");
    expect(result!.role).toBe("MERCHANT");
  });

  test("demoLogin returns session for developer", async () => {
    await iamService.createDemoAccounts();
    const result = await iamService.demoLogin("developer@payswap.io");
    expect(result!.role).toBe("DEVELOPER");
  });

  test("demoLogin returns session for customer", async () => {
    await iamService.createDemoAccounts();
    const result = await iamService.demoLogin("customer@payswap.io");
    expect(result!.role).toBe("CUSTOMER");
  });

  test("demoLogin returns session for compliance", async () => {
    await iamService.createDemoAccounts();
    const result = await iamService.demoLogin("compliance@payswap.io");
    expect(result!.role).toBe("COMPLIANCE_OFFICER");
  });

  test("demoLogin returns session for treasury", async () => {
    await iamService.createDemoAccounts();
    const result = await iamService.demoLogin("treasury@payswap.io");
    expect(result!.role).toBe("TREASURY_MANAGER");
  });

  test("demoLogin returns null for non-existent email", async () => {
    const result = await iamService.demoLogin("nonexistent@payswap.io");
    expect(result).toBeNull();
  });
});
