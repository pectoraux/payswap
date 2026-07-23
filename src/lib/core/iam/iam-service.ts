/**
 * IAMService — Identity, Authentication & Access Management
 *
 * Handles: registration, login, logout, refresh, password reset, email verification,
 * sessions, MFA, organizations, invitations, RBAC, permissions, security policies, audit.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import crypto from "crypto";
import { hashPassword, verifyPassword, generateSessionToken } from "../../packages/security";
import { auditService } from "../audit/audit-service";

const ACCESS_TOKEN_TTL_MIN = 15;
const REFRESH_TOKEN_TTL_DAYS = 30;

function generateToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export class IAMService {
  // ===== REGISTRATION =====
  async register(input: { email: string; password: string; name?: string }): Promise<{ identityId: string; accessToken: string; refreshToken: string }> {
    const existing = await db.identity.findUnique({ where: { email: input.email } });
    if (existing) throw new Error("Email already registered");

    const passwordHash = await hashPassword(input.password);
    const identity = await db.identity.create({
      data: { email: input.email, name: input.name ?? null, passwordHash, identityType: "USER" },
    });

    // Create email verification
    await db.emailVerification.create({
      data: { identityId: identity.id, token: generateToken(), email: input.email, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
    });

    // Create session + refresh token
    const { accessToken, refreshToken } = await this.createSession(identity.id, input.email);

    // Record the registration-as-login attempt
    await this.recordLoginAttempt(identity.id, input.email, undefined, undefined, "SUCCESS", "Registration");
    await this.audit(identity.id, "LOGIN", "SUCCESS", { method: "PASSWORD", firstLogin: true });
    return { identityId: identity.id, accessToken, refreshToken };
  }

  // ===== LOGIN =====
  async login(input: { email: string; password: string; ipAddress?: string; userAgent?: string }): Promise<{ identityId: string; accessToken: string; refreshToken: string } | { mfaRequired: boolean; identityId: string }> {
    const identity = await db.identity.findUnique({ where: { email: input.email } });
    if (!identity || !identity.passwordHash) {
      await this.recordLoginAttempt(null, input.email, input.ipAddress, input.userAgent, "FAILED_PASSWORD", "Invalid credentials");
      throw new Error("Invalid credentials");
    }

    const valid = await verifyPassword(input.password, identity.passwordHash);
    if (!valid) {
      await this.recordLoginAttempt(identity.id, input.email, input.ipAddress, input.userAgent, "FAILED_PASSWORD", "Invalid password");
      throw new Error("Invalid credentials");
    }

    if (identity.status !== "ACTIVE") {
      await this.recordLoginAttempt(identity.id, input.email, input.ipAddress, input.userAgent, "LOCKED", "Account not active");
      throw new Error("Account not active");
    }

    // Check MFA
    if (identity.mfaEnabled) {
      // Record the successful password step; MFA still pending
      await this.recordLoginAttempt(identity.id, input.email, input.ipAddress, input.userAgent, "SUCCESS", "Password OK — MFA required", "MFA_PENDING");
      await this.audit(identity.id, "LOGIN", "SUCCESS", { method: "PASSWORD", stage: "MFA_REQUIRED", ip: input.ipAddress });
      return { mfaRequired: true, identityId: identity.id };
    }

    const { accessToken, refreshToken } = await this.createSession(identity.id, input.email, input.ipAddress, input.userAgent);

    // Update last login
    await db.identity.update({ where: { id: identity.id }, data: { lastLoginAt: new Date(), lastLoginIp: input.ipAddress ?? null } });

    // Record the fully-successful login attempt
    await this.recordLoginAttempt(identity.id, input.email, input.ipAddress, input.userAgent, "SUCCESS", "Login successful");
    await this.audit(identity.id, "LOGIN", "SUCCESS", { method: "PASSWORD", ip: input.ipAddress });
    return { identityId: identity.id, accessToken, refreshToken };
  }

  // ===== LOGOUT =====
  async logout(accessToken: string): Promise<void> {
    const session = await db.session.findUnique({ where: { accessToken } });
    if (session) {
      await db.session.update({ where: { id: session.id }, data: { status: "REVOKED", revokedAt: new Date(), revokedReason: "User logout" } });
      await db.refreshToken.updateMany({ where: { identityId: session.identityId, status: "ACTIVE" }, data: { status: "REVOKED", revokedAt: new Date() } });
      await this.audit(session.identityId, "LOGOUT", "SUCCESS", {});
    }
  }

  // ===== REFRESH =====
  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const token = await db.refreshToken.findUnique({ where: { token: refreshToken } });
    if (!token || token.status !== "ACTIVE" || token.expiresAt < new Date()) {
      throw new Error("Invalid or expired refresh token");
    }

    // Rotate: mark old token as used
    await db.refreshToken.update({ where: { id: token.id }, data: { status: "USED", usedAt: new Date() } });

    // Create new session tokens
    const result = await this.createSession(token.identityId, undefined);
    return { accessToken: result.accessToken, refreshToken: result.refreshToken };
  }

  // ===== SESSION MANAGEMENT =====
  private async createSession(identityId: string, email?: string, ipAddress?: string, userAgent?: string): Promise<{ accessToken: string; refreshToken: string }> {
    const accessToken = generateToken();
    const refreshToken = generateToken();
    const now = new Date();

    await db.session.create({
      data: {
        identityId, accessToken, ipAddress: ipAddress ?? null, userAgent: userAgent ?? null,
        status: "ACTIVE", expiresAt: new Date(now.getTime() + ACCESS_TOKEN_TTL_MIN * 60 * 1000),
      },
    });

    await db.refreshToken.create({
      data: { identityId, token: refreshToken, status: "ACTIVE", expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000) },
    });

    return { accessToken, refreshToken };
  }

  async getSession(accessToken: string) {
    const session = await db.session.findUnique({ where: { accessToken }, include: { identity: true } });
    if (!session || session.status !== "ACTIVE" || session.expiresAt < new Date()) return null;
    // Update last activity
    await db.session.update({ where: { id: session.id }, data: { lastActivityAt: new Date() } });
    return session;
  }

  async listSessions(identityId: string) {
    return db.session.findMany({ where: { identityId, status: "ACTIVE" }, orderBy: { createdAt: "desc" }, take: 20 });
  }

  async revokeSession(sessionId: string, reason?: string): Promise<void> {
    await db.session.update({ where: { id: sessionId }, data: { status: "REVOKED", revokedAt: new Date(), revokedReason: reason ?? "Revoked" } });
    await this.audit(undefined, "SESSION_REVOKED", "SUCCESS", { sessionId, reason });
  }

  // ===== PASSWORD =====
  async requestPasswordReset(email: string): Promise<string> {
    const identity = await db.identity.findUnique({ where: { email } });
    if (!identity) return ""; // don't leak existence
    const token = generateToken();
    await db.passwordReset.create({ data: { identityId: identity.id, token, expiresAt: new Date(Date.now() + 60 * 60 * 1000) } });
    return token;
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const reset = await db.passwordReset.findUnique({ where: { token } });
    if (!reset || reset.isUsed || reset.expiresAt < new Date()) throw new Error("Invalid or expired reset token");
    const passwordHash = await hashPassword(newPassword);
    await db.identity.update({ where: { id: reset.identityId }, data: { passwordHash } });
    await db.passwordReset.update({ where: { id: reset.id }, data: { isUsed: true, usedAt: new Date() } });
    // Revoke all sessions
    await db.session.updateMany({ where: { identityId: reset.identityId, status: "ACTIVE" }, data: { status: "REVOKED", revokedAt: new Date(), revokedReason: "Password reset" } });
    await this.audit(reset.identityId, "PASSWORD_RESET", "SUCCESS", {});
  }

  async changePassword(identityId: string, currentPassword: string, newPassword: string): Promise<void> {
    const identity = await db.identity.findUnique({ where: { id: identityId } });
    if (!identity || !identity.passwordHash) throw new Error("Identity not found");
    const valid = await verifyPassword(currentPassword, identity.passwordHash);
    if (!valid) throw new Error("Current password incorrect");
    const passwordHash = await hashPassword(newPassword);
    await db.identity.update({ where: { id: identityId }, data: { passwordHash } });
    await this.audit(identityId, "PASSWORD_CHANGE", "SUCCESS", {});
  }

  // ===== EMAIL VERIFICATION =====
  async verifyEmail(token: string): Promise<void> {
    const verification = await db.emailVerification.findUnique({ where: { token } });
    if (!verification || verification.isVerified || verification.expiresAt < new Date()) throw new Error("Invalid or expired verification token");
    await db.emailVerification.update({ where: { id: verification.id }, data: { isVerified: true, verifiedAt: new Date() } });
    await db.identity.update({ where: { id: verification.identityId }, data: { emailVerified: true } });
  }

  // ===== MFA =====
  async setupMFA(identityId: string, methodType: string = "TOTP"): Promise<{ secret: string; qrUrl: string }> {
    const secret = crypto.randomBytes(20).toString("hex").toUpperCase();
    const mfa = await db.mfaMethod.create({ data: { identityId, methodType, secret, isVerified: false, isEnabled: false } });
    const qrUrl = `otpauth://totp/PaySwap:${identityId}?secret=${secret}&issuer=PaySwap`;
    return { secret, qrUrl };
  }

  async verifyMFA(identityId: string, code: string): Promise<boolean> {
    // Mock: accept any 6-digit code
    if (!/^\d{6}$/.test(code)) return false;
    const mfa = await db.mfaMethod.findFirst({ where: { identityId, methodType: "TOTP", isVerified: false } });
    if (!mfa) return false;
    await db.mfaMethod.update({ where: { id: mfa.id }, data: { isVerified: true, isEnabled: true, lastUsedAt: new Date() } });
    await db.identity.update({ where: { id: identityId }, data: { mfaEnabled: true, mfaEnforcedAt: new Date() } });
    // Generate recovery codes
    for (let i = 0; i < 8; i++) {
      const code = generateToken().slice(0, 10).toUpperCase();
      await db.recoveryCode.create({ data: { identityId, codeHash: crypto.createHash("sha256").update(code).digest("hex") } });
    }
    await this.audit(identityId, "MFA_ENABLED", "SUCCESS", { method: "TOTP" });
    return true;
  }

  async disableMFA(identityId: string): Promise<void> {
    await db.mfaMethod.updateMany({ where: { identityId, isEnabled: true }, data: { isEnabled: false } });
    await db.identity.update({ where: { id: identityId }, data: { mfaEnabled: false } });
    await this.audit(identityId, "MFA_DISABLED", "SUCCESS", {});
  }

  // ===== ORGANIZATIONS =====
  async joinOrganization(identityId: string, organizationId: string, role: string): Promise<string> {
    const existing = await db.organizationUser.findUnique({ where: { identityId_organizationId: { identityId, organizationId } } });
    if (existing) throw new Error("Already a member");
    const membership = await db.organizationUser.create({ data: { identityId, organizationId, role } });
    return membership.id;
  }

  async listOrganizations(identityId: string) {
    return db.organizationUser.findMany({ where: { identityId, status: "ACTIVE" } });
  }

  // ===== INVITATIONS =====
  async createInvitation(input: { organizationId: string; email: string; role: string; inviterId: string }): Promise<string> {
    const token = generateToken();
    const invite = await db.invitation.create({ data: { organizationId: input.organizationId, email: input.email, role: input.role, inviterId: input.inviterId, token, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) } });
    return invite.id;
  }

  async acceptInvitation(token: string, identityId: string): Promise<void> {
    const invite = await db.invitation.findUnique({ where: { token } });
    if (!invite || invite.status !== "PENDING" || invite.expiresAt < new Date()) throw new Error("Invalid or expired invitation");
    await db.invitation.update({ where: { id: invite.id }, data: { status: "ACCEPTED", acceptedAt: new Date(), inviteeId: identityId } });
    await db.organizationUser.create({ data: { identityId, organizationId: invite.organizationId, role: invite.role } });
    await this.audit(identityId, "INVITE_ACCEPTED", "SUCCESS", { organizationId: invite.organizationId, role: invite.role });
  }

  async listInvitations(organizationId?: string) {
    return db.invitation.findMany({ where: organizationId ? { organizationId } : {}, orderBy: { createdAt: "desc" }, take: 50 });
  }

  // ===== ROLES & PERMISSIONS =====
  async listRoles() { return db.role.findMany({ include: { permissions: { include: { permission: true } } } }); }
  async listPermissions() { return db.permission.findMany({ orderBy: { category: "asc" } }); }
  async createRole(input: { name: string; displayName: string; description?: string }): Promise<string> {
    const role = await db.role.create({ data: { name: input.name, displayName: input.displayName, description: input.description ?? "" } });
    return role.id;
  }
  async assignPermissionToRole(roleId: string, permissionId: string): Promise<void> {
    await db.rolePermission.create({ data: { roleId, permissionId } });
  }
  async getIdentityPermissions(identityId: string): Promise<string[]> {
    const memberships = await db.organizationUser.findMany({ where: { identityId, status: "ACTIVE" } });
    const roles = memberships.map((m) => m.role);
    const roleRecords = await db.role.findMany({ where: { name: { in: roles } }, include: { permissions: { include: { permission: true } } } });
    const permissions = new Set<string>();
    for (const role of roleRecords) { for (const rp of role.permissions) { permissions.add(rp.permission.name); } }
    return Array.from(permissions);
  }

  // ===== SECURITY POLICIES =====
  async createSecurityPolicy(input: { organizationId?: string; identityId?: string; requireMfa?: boolean; passwordMinLength?: number; sessionTimeoutMinutes?: number; maxSessions?: number; allowedCountries?: string[] }): Promise<string> {
    const policy = await db.securityPolicy.create({ data: { organizationId: input.organizationId ?? null, identityId: input.identityId ?? null, requireMfa: input.requireMfa ?? false, passwordMinLength: input.passwordMinLength ?? 8, sessionTimeoutMinutes: input.sessionTimeoutMinutes ?? 60, maxSessions: input.maxSessions ?? 5, allowedCountries: safeJsonStringify(input.allowedCountries ?? []) } });
    return policy.id;
  }

  // ===== AUTH AUDIT =====
  async listAuditLogs(filters?: { identityId?: string; action?: string; result?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.identityId) where.identityId = filters.identityId;
    if (filters?.action) where.action = filters.action;
    if (filters?.result) where.result = filters.result;
    return db.authAuditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }

  // ===== STATS =====
  async getStats() {
    const identities = await db.identity.count();
    const activeSessions = await db.session.count({ where: { status: "ACTIVE" } });
    const mfaEnabled = await db.identity.count({ where: { mfaEnabled: true } });
    const orgMemberships = await db.organizationUser.count();
    const pendingInvites = await db.invitation.count({ where: { status: "PENDING" } });
    const loginAttempts = await db.loginAttempt.count();
    const failedLogins = await db.loginAttempt.count({ where: { result: "FAILED" } });
    const trustedDevices = await db.trustedDevice.count();
    const securityPolicies = await db.securityPolicy.count({ where: { isActive: true } });
    const auditLogs = await db.authAuditLog.count();
    // M13.1-B extensions
    const serviceAccounts = await db.serviceAccount.count();
    const apiClients = await db.apiClient.count();
    const activeConsents = await db.consent.count({ where: { status: "ACTIVE" } });
    const activeDelegations = await db.delegatedAccess.count({ where: { status: "ACTIVE" } });
    const activeImpersonations = await db.impersonationSession.count({ where: { status: "ACTIVE" } });
    const identityRelationships = await db.identityRelationship.count();
    const oidcProviders = await db.oidcProvider.count({ where: { isActive: true } });
    return {
      identities,
      activeSessions,
      mfaEnabled,
      orgMemberships,
      pendingInvites,
      loginAttempts,
      failedLogins,
      trustedDevices,
      securityPolicies,
      auditLogs,
      serviceAccounts,
      apiClients,
      activeConsents,
      activeDelegations,
      activeImpersonations,
      identityRelationships,
      oidcProviders,
    };
  }

  // ===== HELPERS =====
  /**
   * Records EVERY authentication attempt (success + failure) with a granular
   * result code. This supports brute-force detection, anomaly detection,
   * compliance reporting, and forensic investigations.
   *
   * Result codes:
   *  - SUCCESS            — fully authenticated
   *  - FAILED_PASSWORD    — wrong password / unknown email
   *  - FAILED_MFA         — wrong MFA code
   *  - LOCKED             — account suspended/deleted
   *  - RATE_LIMITED       — too many attempts
   *  - BLOCKED_COUNTRY    — geo restriction
   *  - BLOCKED_POLICY     — security policy block
   */
  private async recordLoginAttempt(
    identityId: string | null,
    email: string | null,
    ipAddress?: string,
    userAgent?: string,
    result: string = "FAILED",
    reason?: string,
    method?: string,
  ): Promise<void> {
    const details: Record<string, unknown> = { method: method ?? "PASSWORD" };
    await db.loginAttempt.create({
      data: {
        identityId,
        email,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        result,
        reason,
        riskScore: 0,
        details: safeJsonStringify(details),
      },
    });
  }

  private async audit(identityId: string | undefined, action: string, result: string, details: Record<string, unknown>): Promise<void> {
    await db.authAuditLog.create({ data: { identityId: identityId ?? null, action, result, details: safeJsonStringify(details) } });
  }

  // ===== DEMO ACCOUNTS =====
  async createDemoAccounts(): Promise<void> {
    const demoUsers = [
      { email: "admin@payswap.io", password: "DemoAdmin123!", name: "Admin User", role: "ADMIN" },
      { email: "merchant@payswap.io", password: "DemoMerchant123!", name: "Merchant User", role: "MERCHANT" },
      { email: "developer@payswap.io", password: "DemoDeveloper123!", name: "Developer User", role: "DEVELOPER" },
      { email: "customer@payswap.io", password: "DemoCustomer123!", name: "Customer User", role: "CUSTOMER" },
      { email: "compliance@payswap.io", password: "DemoCompliance123!", name: "Compliance Officer", role: "COMPLIANCE_OFFICER" },
      { email: "treasury@payswap.io", password: "DemoTreasury123!", name: "Treasury Manager", role: "TREASURY_MANAGER" },
    ];

    // Ensure a default demo organization exists so demo accounts get a role-bearing membership
    let demoOrgId: string | null = null;
    try {
      const existingOrg = await db.organization.findFirst({ where: { name: "PaySwap Demo" } });
      if (existingOrg) {
        demoOrgId = existingOrg.id;
      } else {
        const org = await db.organization.create({ data: { name: "PaySwap Demo", type: "PLATFORM" } });
        demoOrgId = org.id;
      }
    } catch {
      // Organization model may not exist in some test contexts — skip membership
    }

    for (const u of demoUsers) {
      const existing = await db.identity.findUnique({ where: { email: u.email } });
      if (!existing) {
        const passwordHash = await hashPassword(u.password);
        await db.identity.create({ data: { email: u.email, name: u.name, passwordHash, identityType: "USER", emailVerified: true } });
      }
      // Ensure org membership exists with the right role
      if (demoOrgId) {
        try {
          const identity = await db.identity.findUnique({ where: { email: u.email } });
          if (identity) {
            const existingMembership = await db.organizationUser.findUnique({
              where: { identityId_organizationId: { identityId: identity.id, organizationId: demoOrgId } },
            });
            if (!existingMembership) {
              await db.organizationUser.create({ data: { identityId: identity.id, organizationId: demoOrgId, role: u.role } });
            }
          }
        } catch {
          // ignore membership errors
        }
      }
    }
  }

  async demoLogin(email: string): Promise<{ identityId: string; accessToken: string; refreshToken: string; name: string; email: string; role: string } | null> {
    const identity = await db.identity.findUnique({ where: { email } });
    if (!identity) {
      // Record failed demo-login attempt
      await this.recordLoginAttempt(null, email, undefined, undefined, "FAILED_PASSWORD", "Demo account not found");
      return null;
    }
    const { accessToken, refreshToken } = await this.createSession(identity.id, email);
    await db.identity.update({ where: { id: identity.id }, data: { lastLoginAt: new Date() } });
    const role = email.includes("admin") ? "ADMIN" : email.includes("merchant") ? "MERCHANT" : email.includes("developer") ? "DEVELOPER" : email.includes("compliance") ? "COMPLIANCE_OFFICER" : email.includes("treasury") ? "TREASURY_MANAGER" : "CUSTOMER";
    // Record successful demo login attempt
    await this.recordLoginAttempt(identity.id, email, undefined, undefined, "SUCCESS", "Demo login", "DEMO");
    await this.audit(identity.id, "LOGIN", "SUCCESS", { method: "DEMO", email });
    return { identityId: identity.id, accessToken, refreshToken, name: identity.name ?? "User", email: identity.email!, role };
  }

  // ============================================================================
  // M13.1-B — IDENTITY PLATFORM FEATURES
  // Service Accounts, API Key Scopes, Consent, Delegated Access, Impersonation,
  // Session Intelligence, Risk-Based Auth, Identity Graph, OIDC, API Clients,
  // OAuth Linking, Passkeys.
  // ============================================================================

  // ===== SERVICE ACCOUNTS =====
  async createServiceAccount(input: {
    name: string;
    description?: string;
    scopes?: string[];
    createdBy?: string;
    expiresAt?: Date;
  }): Promise<{ id: string; clientId: string; clientSecret: string }> {
    // Generate credentials
    const clientId = `sa_${crypto.randomBytes(12).toString("hex")}`;
    const clientSecret = `sa_secret_${crypto.randomBytes(24).toString("hex")}`;
    const clientSecretHash = await hashPassword(clientSecret);

    // Create a SERVICE_ACCOUNT identity (email is null — service accounts have no email)
    const identity = await db.identity.create({
      data: {
        identityType: "SERVICE_ACCOUNT",
        name: input.name,
        status: "ACTIVE",
      },
    });

    // Create the ServiceAccount record
    const sa = await db.serviceAccount.create({
      data: {
        identityId: identity.id,
        name: input.name,
        description: input.description ?? "",
        clientId,
        clientSecretHash,
        scopes: safeJsonStringify(input.scopes ?? []),
        status: "ACTIVE",
        expiresAt: input.expiresAt ?? null,
        createdBy: input.createdBy ?? null,
      },
    });

    await this.audit(identity.id, "SERVICE_ACCOUNT_CREATED", "SUCCESS", { name: input.name, clientId });
    return { id: sa.id, clientId, clientSecret };
  }

  async authenticateServiceAccount(
    clientId: string,
    clientSecret: string,
  ): Promise<{ identityId: string; scopes: string[] } | null> {
    const sa = await db.serviceAccount.findUnique({ where: { clientId } });
    if (!sa) return null;
    if (sa.status !== "ACTIVE") return null;
    if (sa.expiresAt && sa.expiresAt < new Date()) return null;

    const valid = await verifyPassword(clientSecret, sa.clientSecretHash);
    if (!valid) {
      await this.recordLoginAttempt(sa.identityId, null, undefined, undefined, "FAILED_PASSWORD", "Invalid service account secret", "SERVICE_ACCOUNT");
      return null;
    }

    // Update last used
    await db.serviceAccount.update({ where: { id: sa.id }, data: { lastUsedAt: new Date() } });
    await this.recordLoginAttempt(sa.identityId, null, undefined, undefined, "SUCCESS", "Service account authenticated", "SERVICE_ACCOUNT");
    await this.audit(sa.identityId, "LOGIN", "SUCCESS", { method: "SERVICE_ACCOUNT", clientId });

    const scopes = parseJsonField<string[]>(sa.scopes, []);
    return { identityId: sa.identityId, scopes };
  }

  async listServiceAccounts(identityId?: string) {
    return db.serviceAccount.findMany({
      where: identityId ? { createdBy: identityId } : {},
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async getServiceAccount(id: string) {
    return db.serviceAccount.findUnique({ where: { id } });
  }

  async disableServiceAccount(id: string): Promise<void> {
    const sa = await db.serviceAccount.findUnique({ where: { id } });
    if (!sa) throw new Error("Service account not found");
    await db.serviceAccount.update({ where: { id }, data: { status: "DISABLED" } });
    // Also disable the underlying identity so it can no longer act
    await db.identity.update({ where: { id: sa.identityId }, data: { status: "SUSPENDED" } });
    await this.audit(sa.identityId, "SERVICE_ACCOUNT_DISABLED", "SUCCESS", { id });
  }

  // ===== API KEY SCOPES =====
  async grantApiKeyScope(apiKeyId: string, scope: string, grantedBy?: string): Promise<void> {
    // Idempotent: if exists, do nothing
    const existing = await db.apiKeyScope.findUnique({
      where: { apiKeyId_scope: { apiKeyId, scope } },
    });
    if (existing) return;
    await db.apiKeyScope.create({
      data: { apiKeyId, scope, grantedBy: grantedBy ?? null },
    });
  }

  async revokeApiKeyScope(apiKeyId: string, scope: string): Promise<void> {
    await db.apiKeyScope.deleteMany({ where: { apiKeyId, scope } });
  }

  async listApiKeyScopes(apiKeyId: string): Promise<string[]> {
    const rows = await db.apiKeyScope.findMany({ where: { apiKeyId }, orderBy: { scope: "asc" } });
    return rows.map((r) => r.scope);
  }

  // ===== CONSENT MANAGEMENT =====
  async createConsent(input: {
    identityId: string;
    purpose: string;
    title: string;
    description?: string;
    legalBasis?: string;
    policyUri?: string;
    text: string;
  }): Promise<string> {
    const consent = await db.consent.create({
      data: {
        identityId: input.identityId,
        purpose: input.purpose,
        title: input.title,
        description: input.description ?? "",
        status: "ACTIVE",
        version: 1,
        legalBasis: input.legalBasis ?? "CONSENT",
        policyUri: input.policyUri ?? null,
      },
    });

    // Create version 1 of the consent text
    await db.consentVersion.create({
      data: {
        consentId: consent.id,
        version: 1,
        text: input.text,
        policyUri: input.policyUri ?? null,
      },
    });

    // Auto-grant the first ConsentGrant at v1
    await db.consentGrant.create({
      data: {
        consentId: consent.id,
        identityId: input.identityId,
        version: 1,
      },
    });

    await this.audit(input.identityId, "CONSENT_CREATED", "SUCCESS", { consentId: consent.id, purpose: input.purpose });
    return consent.id;
  }

  async grantConsent(consentId: string, identityId: string, ipAddress?: string, userAgent?: string): Promise<void> {
    const consent = await db.consent.findUnique({ where: { id: consentId } });
    if (!consent) throw new Error("Consent not found");

    await db.consentGrant.create({
      data: {
        consentId,
        identityId,
        version: consent.version,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
      },
    });

    // If consent was revoked, re-activate it
    if (consent.status !== "ACTIVE") {
      await db.consent.update({
        where: { id: consentId },
        data: { status: "ACTIVE", grantedAt: new Date(), revokedAt: null },
      });
    }
    await this.audit(identityId, "CONSENT_GRANTED", "SUCCESS", { consentId, version: consent.version });
  }

  async revokeConsent(consentId: string): Promise<void> {
    const consent = await db.consent.findUnique({ where: { id: consentId } });
    if (!consent) throw new Error("Consent not found");
    await db.consent.update({
      where: { id: consentId },
      data: { status: "REVOKED", revokedAt: new Date() },
    });
    // Revoke all active grants
    await db.consentGrant.updateMany({
      where: { consentId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.audit(consent.identityId, "CONSENT_REVOKED", "SUCCESS", { consentId });
  }

  async listConsents(identityId: string) {
    return db.consent.findMany({
      where: { identityId },
      orderBy: { createdAt: "desc" },
      include: { versions: { orderBy: { version: "desc" } } },
      take: 100,
    });
  }

  async getConsent(id: string) {
    return db.consent.findUnique({
      where: { id },
      include: {
        versions: { orderBy: { version: "desc" } },
        grants: { orderBy: { grantedAt: "desc" } },
      },
    });
  }

  // ===== DELEGATED ACCESS =====
  async createDelegation(input: {
    granterIdentityId: string;
    delegateeIdentityId: string;
    organizationId?: string;
    scopes?: string[];
    maxDepth?: number;
    expiresAt?: Date;
    reason?: string;
  }): Promise<string> {
    const delegation = await db.delegatedAccess.create({
      data: {
        granterIdentityId: input.granterIdentityId,
        delegateeIdentityId: input.delegateeIdentityId,
        organizationId: input.organizationId ?? null,
        scopes: safeJsonStringify(input.scopes ?? []),
        status: "ACTIVE",
        maxDepth: input.maxDepth ?? 3,
        currentDepth: 0,
        expiresAt: input.expiresAt ?? null,
        reason: input.reason ?? "",
      },
    });
    await this.audit(input.granterIdentityId, "DELEGATION_CREATED", "SUCCESS", {
      delegationId: delegation.id,
      delegateeIdentityId: input.delegateeIdentityId,
    });
    return delegation.id;
  }

  async revokeDelegation(delegationId: string): Promise<void> {
    const delegation = await db.delegatedAccess.findUnique({ where: { id: delegationId } });
    if (!delegation) throw new Error("Delegation not found");
    await db.delegatedAccess.update({
      where: { id: delegationId },
      data: { status: "REVOKED", revokedAt: new Date() },
    });
    await this.audit(delegation.granterIdentityId, "DELEGATION_REVOKED", "SUCCESS", { delegationId });
  }

  async listDelegations(identityId: string) {
    return db.delegatedAccess.findMany({
      where: {
        OR: [{ granterIdentityId: identityId }, { delegateeIdentityId: identityId }],
      },
      orderBy: { grantedAt: "desc" },
      take: 100,
    });
  }

  async checkDelegation(granterIdentityId: string, delegateeIdentityId: string, scope: string): Promise<boolean> {
    const now = new Date();
    const delegations = await db.delegatedAccess.findMany({
      where: {
        granterIdentityId,
        delegateeIdentityId,
        status: "ACTIVE",
      },
    });
    for (const d of delegations) {
      if (d.expiresAt && d.expiresAt < now) continue;
      const scopes = parseJsonField<string[]>(d.scopes, []);
      if (scopes.includes(scope) || scopes.includes("*")) return true;
    }
    return false;
  }

  // ===== IMPERSONATION =====
  async startImpersonation(input: {
    impersonatorIdentityId: string;
    targetIdentityId: string;
    readOnly?: boolean;
    durationMinutes: number;
    reason: string;
    approvedBy?: string;
  }): Promise<{ impersonationId: string; accessToken: string }> {
    // Validate that the target identity exists (Session.identityId has a FK constraint)
    const target = await db.identity.findUnique({ where: { id: input.targetIdentityId } });
    if (!target) throw new Error("Target identity not found");

    const readOnly = input.readOnly ?? true;
    const expiresAt = new Date(Date.now() + input.durationMinutes * 60 * 1000);

    const session = await db.impersonationSession.create({
      data: {
        impersonatorIdentityId: input.impersonatorIdentityId,
        targetIdentityId: input.targetIdentityId,
        readOnly,
        expiresAt,
        reason: input.reason,
        approvedBy: input.approvedBy ?? null,
        status: "ACTIVE",
        startedAt: new Date(),
      },
    });

    // Create a session for the TARGET identity — the staff member acts as the target.
    const { accessToken } = await this.createSession(
      input.targetIdentityId,
      undefined,
      undefined,
      `Impersonation by ${input.impersonatorIdentityId}`,
    );

    await this.audit(input.impersonatorIdentityId, "IMPERSONATION_STARTED", "SUCCESS", {
      impersonationId: session.id,
      targetIdentityId: input.targetIdentityId,
      readOnly,
      reason: input.reason,
    });
    return { impersonationId: session.id, accessToken };
  }

  async endImpersonation(impersonationId: string, endReason?: string): Promise<void> {
    const session = await db.impersonationSession.findUnique({ where: { id: impersonationId } });
    if (!session) throw new Error("Impersonation session not found");

    await db.impersonationSession.update({
      where: { id: impersonationId },
      data: {
        status: "ENDED",
        endedAt: new Date(),
        endReason: endReason ?? "Ended by user",
      },
    });

    // Revoke active sessions for the target created during this window (best-effort)
    try {
      await db.session.updateMany({
        where: {
          identityId: session.targetIdentityId,
          status: "ACTIVE",
          userAgent: `Impersonation by ${session.impersonatorIdentityId}`,
        },
        data: { status: "REVOKED", revokedAt: new Date(), revokedReason: `Impersonation ended: ${impersonationId}` },
      });
    } catch {
      // ignore
    }

    await this.audit(session.impersonatorIdentityId, "IMPERSONATION_ENDED", "SUCCESS", {
      impersonationId,
      endReason: endReason ?? "Ended by user",
    });
  }

  async listImpersonations(filters?: {
    impersonatorIdentityId?: string;
    targetIdentityId?: string;
    status?: string;
  }) {
    const where: Record<string, unknown> = {};
    if (filters?.impersonatorIdentityId) where.impersonatorIdentityId = filters.impersonatorIdentityId;
    if (filters?.targetIdentityId) where.targetIdentityId = filters.targetIdentityId;
    if (filters?.status) where.status = filters.status;
    return db.impersonationSession.findMany({
      where,
      orderBy: { startedAt: "desc" },
      take: 100,
    });
  }

  // ===== SESSION INTELLIGENCE =====
  parseUserAgent(ua: string): { browser: string; os: string } {
    let browser = "Unknown";
    let os = "Unknown";

    // Browser detection (order matters — Edge contains Chrome, etc.)
    if (/Edg\//i.test(ua)) browser = "Edge";
    else if (/OPR\//i.test(ua)) browser = "Opera";
    else if (/Firefox\//i.test(ua)) browser = "Firefox";
    else if (/Chrome\//i.test(ua)) browser = "Chrome";
    else if (/Safari\//i.test(ua)) browser = "Safari";

    // OS detection
    if (/Windows NT/i.test(ua)) os = "Windows";
    else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
    else if (/Mac OS X/i.test(ua)) os = "Mac";
    else if (/Android/i.test(ua)) os = "Android";
    else if (/Linux/i.test(ua)) os = "Linux";

    return { browser, os };
  }

  assessSessionRisk(input: { country?: string; knownDevice?: boolean; hour?: number }): number {
    let score = 0;
    // Unknown country: missing OR not in the known allowlist
    const KNOWN_COUNTRIES = ["GH", "NG", "KE", "US", "GB", "CA", "DE", "FR", "ZA", "EG"];
    const country = (input.country ?? "").toUpperCase();
    if (!country || !KNOWN_COUNTRIES.includes(country)) score += 30;
    // New device
    if (input.knownDevice === false) score += 20;
    // Off-hours: 22:00–06:00
    const hour = input.hour ?? new Date().getHours();
    if (hour < 6 || hour >= 22) score += 10;
    return Math.min(100, score);
  }

  async enrichSession(sessionId: string, request: { ipAddress?: string; userAgent?: string }): Promise<void> {
    const session = await db.session.findUnique({ where: { id: sessionId } });
    if (!session) throw new Error("Session not found");

    const { browser, os } = this.parseUserAgent(request.userAgent ?? "");

    // Mock geo lookup — returns "GH" for any IP (placeholder for real GeoIP)
    const country = request.ipAddress ? "GH" : null;

    // Check if device is known — look up TrustedDevice by ipAddress+identityId
    let knownDevice = true;
    if (request.ipAddress) {
      const trusted = await db.trustedDevice.findFirst({
        where: { identityId: session.identityId, ipAddress: request.ipAddress },
      });
      knownDevice = !!trusted;
    }

    const riskScore = this.assessSessionRisk({
      country: country ?? undefined,
      knownDevice,
      hour: new Date().getHours(),
    });

    await db.session.update({
      where: { id: sessionId },
      data: {
        browser,
        os,
        country,
        riskScore,
        ipAddress: request.ipAddress ?? session.ipAddress,
        userAgent: request.userAgent ?? session.userAgent,
      },
    });
  }

  // ===== RISK-BASED AUTHENTICATION =====
  async assessLoginRisk(input: {
    identityId: string;
    ipAddress?: string;
    userAgent?: string;
    country?: string;
  }): Promise<{ score: number; requiresMfa: boolean; requiresApproval: boolean; reasons: string[] }> {
    let score = 0;
    const reasons: string[] = [];

    // Look up past sessions/IPs/countries for the identity
    const pastSessions = await db.session.findMany({
      where: { identityId: input.identityId },
      select: { ipAddress: true, country: true },
      take: 50,
    });
    const knownIps = new Set(pastSessions.map((s) => s.ipAddress).filter(Boolean) as string[]);
    const knownCountries = new Set(pastSessions.map((s) => s.country).filter(Boolean) as string[]);

    // Unknown country: +30
    if (input.country && !knownCountries.has(input.country)) {
      score += 30;
      reasons.push("Unknown country");
    } else if (!input.country) {
      // No country provided — treat as unknown
      score += 30;
      reasons.push("Country unknown");
    }

    // New IP: +20
    if (input.ipAddress && !knownIps.has(input.ipAddress)) {
      score += 20;
      reasons.push("New IP address");
    }

    // High-risk hour (2-5am): +15
    const hour = new Date().getHours();
    if (hour >= 2 && hour < 5) {
      score += 15;
      reasons.push("High-risk hour (2–5am)");
    }

    // Prior failed attempts in the last hour: +10 per failure
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const failedAttempts = await db.loginAttempt.count({
      where: {
        identityId: input.identityId,
        result: { in: ["FAILED_PASSWORD", "FAILED_MFA"] },
        attemptedAt: { gt: oneHourAgo },
      },
    });
    if (failedAttempts > 0) {
      score += failedAttempts * 10;
      reasons.push(`${failedAttempts} prior failed attempt(s) in the last hour`);
    }

    score = Math.min(100, score);

    return {
      score,
      requiresMfa: score >= 50,
      requiresApproval: score >= 80,
      reasons,
    };
  }

  // ===== IDENTITY GRAPH =====
  async addRelationship(input: {
    fromIdentityId: string;
    type: string;
    toIdentityId?: string;
    resourceType?: string;
    resourceId?: string;
    metadata?: Record<string, unknown>;
    source?: string;
  }): Promise<string> {
    const rel = await db.identityRelationship.create({
      data: {
        fromIdentityId: input.fromIdentityId,
        type: input.type,
        toIdentityId: input.toIdentityId ?? null,
        resourceType: input.resourceType ?? null,
        resourceId: input.resourceId ?? null,
        metadata: safeJsonStringify(input.metadata ?? {}),
        source: input.source ?? "SYSTEM",
      },
    });
    return rel.id;
  }

  async getRelationships(identityId: string, direction: "outgoing" | "incoming" | "both" = "both") {
    const where: Record<string, unknown> = {};
    if (direction === "outgoing") where.fromIdentityId = identityId;
    else if (direction === "incoming") where.toIdentityId = identityId;
    else where.OR = [{ fromIdentityId: identityId }, { toIdentityId: identityId }];
    return db.identityRelationship.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  }

  async getIdentityGraph(identityId: string, depth: number = 2): Promise<{ nodes: Array<{ id: string; type: string; email: string | null; name: string | null }>; edges: Array<Record<string, unknown>> }> {
    const nodesMap = new Map<string, { id: string; type: string; email: string | null; name: string | null }>();
    const edges: Array<Record<string, unknown>> = [];
    const visited = new Set<string>();
    const queue: Array<{ id: string; depth: number }> = [{ id: identityId, depth: 0 }];

    // Seed the root node
    const root = await db.identity.findUnique({
      where: { id: identityId },
      select: { id: true, identityType: true, email: true, name: true },
    });
    if (root) {
      nodesMap.set(root.id, { id: root.id, type: root.identityType, email: root.email, name: root.name });
    }

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current.id)) continue;
      visited.add(current.id);
      if (current.depth >= depth) continue;

      // Find all edges where this identity is from or to
      const rels = await db.identityRelationship.findMany({
        where: { OR: [{ fromIdentityId: current.id }, { toIdentityId: current.id }] },
      });

      for (const rel of rels) {
        edges.push({
          id: rel.id,
          from: rel.fromIdentityId,
          to: rel.toIdentityId,
          type: rel.type,
          resourceType: rel.resourceType,
          resourceId: rel.resourceId,
          metadata: parseJsonField(rel.metadata, {}),
          source: rel.source,
          createdAt: rel.createdAt,
        });

        // Add neighbor identities to the queue
        const neighborIds: string[] = [];
        if (rel.fromIdentityId === current.id && rel.toIdentityId) neighborIds.push(rel.toIdentityId);
        if (rel.toIdentityId === current.id) neighborIds.push(rel.fromIdentityId);

        for (const neighborId of neighborIds) {
          if (!nodesMap.has(neighborId)) {
            const neighbor = await db.identity.findUnique({
              where: { id: neighborId },
              select: { id: true, identityType: true, email: true, name: true },
            });
            if (neighbor) {
              nodesMap.set(neighbor.id, { id: neighbor.id, type: neighbor.identityType, email: neighbor.email, name: neighbor.name });
            }
          }
          if (!visited.has(neighborId)) {
            queue.push({ id: neighborId, depth: current.depth + 1 });
          }
        }
      }
    }

    return { nodes: Array.from(nodesMap.values()), edges };
  }

  // ===== OIDC PROVIDERS =====
  async createOidcProvider(input: {
    name: string;
    displayName: string;
    providerType?: string;
    issuerUrl?: string;
    clientId?: string;
    clientSecret?: string;
    scopes?: string;
    emailDomains?: string[];
  }): Promise<string> {
    const provider = await db.oidcProvider.create({
      data: {
        name: input.name,
        displayName: input.displayName,
        providerType: input.providerType ?? "OIDC",
        issuerUrl: input.issuerUrl ?? null,
        clientId: input.clientId ?? null,
        clientSecret: input.clientSecret ?? null,
        scopes: input.scopes ?? "openid profile email",
        emailDomains: safeJsonStringify(input.emailDomains ?? []),
        isActive: true,
      },
    });
    return provider.id;
  }

  async listOidcProviders(activeOnly: boolean = false) {
    return db.oidcProvider.findMany({
      where: activeOnly ? { isActive: true } : {},
      orderBy: { createdAt: "desc" },
    });
  }

  async getOidcProviderByName(name: string) {
    return db.oidcProvider.findUnique({ where: { name } });
  }

  // ===== API CLIENTS =====
  async createApiClient(input: {
    name: string;
    description?: string;
    scopes?: string[];
    redirectUris?: string[];
    isPublic?: boolean;
    createdBy?: string;
  }): Promise<{ id: string; clientId: string; clientSecret: string }> {
    const clientId = `cl_${crypto.randomBytes(12).toString("hex")}`;
    const clientSecret = `cl_secret_${crypto.randomBytes(24).toString("hex")}`;
    const clientSecretHash = await hashPassword(clientSecret);

    const identity = await db.identity.create({
      data: {
        identityType: "API_CLIENT",
        name: input.name,
        status: "ACTIVE",
      },
    });

    const client = await db.apiClient.create({
      data: {
        identityId: identity.id,
        name: input.name,
        description: input.description ?? "",
        clientId,
        clientSecretHash,
        scopes: safeJsonStringify(input.scopes ?? []),
        redirectUris: safeJsonStringify(input.redirectUris ?? []),
        status: "ACTIVE",
        isPublic: input.isPublic ?? false,
        tokenTtlSeconds: 3600,
        refreshTokenTtlSeconds: 2592000,
        createdBy: input.createdBy ?? null,
      },
    });

    await this.audit(identity.id, "API_CLIENT_CREATED", "SUCCESS", { name: input.name, clientId });
    return { id: client.id, clientId, clientSecret };
  }

  async authenticateApiClient(
    clientId: string,
    clientSecret: string,
  ): Promise<{ identityId: string; scopes: string[] } | null> {
    const client = await db.apiClient.findUnique({ where: { clientId } });
    if (!client) return null;
    if (client.status !== "ACTIVE") return null;

    // Public clients (SPA/mobile) don't have a secret to verify
    if (!client.isPublic) {
      const valid = await verifyPassword(clientSecret, client.clientSecretHash);
      if (!valid) {
        await this.recordLoginAttempt(client.identityId, null, undefined, undefined, "FAILED_PASSWORD", "Invalid API client secret", "API_KEY");
        return null;
      }
    }

    await this.recordLoginAttempt(client.identityId, null, undefined, undefined, "SUCCESS", "API client authenticated", "API_KEY");
    await this.audit(client.identityId, "LOGIN", "SUCCESS", { method: "API_CLIENT", clientId });

    const scopes = parseJsonField<string[]>(client.scopes, []);
    return { identityId: client.identityId, scopes };
  }

  async listApiClients() {
    return db.apiClient.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  }

  // ===== OAUTH ACCOUNT LINKING =====
  async linkOAuthAccount(input: {
    identityId: string;
    provider: string;
    providerAccountId: string;
    email?: string;
    name?: string;
    avatar?: string;
  }): Promise<string> {
    // Idempotent — if already linked, return the existing record id
    const existing = await db.oAuthAccount.findUnique({
      where: { provider_providerAccountId: { provider: input.provider, providerAccountId: input.providerAccountId } },
    });
    if (existing) {
      // Ensure it belongs to this identity (update if previously linked elsewhere)
      if (existing.identityId !== input.identityId) {
        await db.oAuthAccount.update({ where: { id: existing.id }, data: { identityId: input.identityId } });
      }
      return existing.id;
    }

    const account = await db.oAuthAccount.create({
      data: {
        identityId: input.identityId,
        provider: input.provider,
        providerAccountId: input.providerAccountId,
        email: input.email ?? null,
        name: input.name ?? null,
        avatar: input.avatar ?? null,
      },
    });
    await this.audit(input.identityId, "OAUTH_LINKED", "SUCCESS", { provider: input.provider, providerAccountId: input.providerAccountId });
    return account.id;
  }

  async listOAuthAccounts(identityId: string) {
    return db.oAuthAccount.findMany({ where: { identityId }, orderBy: { createdAt: "desc" } });
  }

  async unlinkOAuthAccount(identityId: string, provider: string): Promise<void> {
    await db.oAuthAccount.deleteMany({ where: { identityId, provider } });
    await this.audit(identityId, "OAUTH_UNLINKED", "SUCCESS", { provider });
  }

  // ===== PASSKEYS =====
  async registerPasskey(input: {
    identityId: string;
    credentialId: string;
    publicKey: string;
    deviceType?: string;
    platform?: string;
    name?: string;
  }): Promise<string> {
    const passkey = await db.passkey.create({
      data: {
        identityId: input.identityId,
        credentialId: input.credentialId,
        publicKey: input.publicKey,
        deviceType: input.deviceType ?? null,
        platform: input.platform ?? null,
        name: input.name ?? "Passkey",
        isActive: true,
      },
    });
    await this.audit(input.identityId, "PASSKEY_REGISTERED", "SUCCESS", { credentialId: input.credentialId });
    return passkey.id;
  }

  async listPasskeys(identityId: string) {
    return db.passkey.findMany({ where: { identityId, isActive: true }, orderBy: { createdAt: "desc" } });
  }

  async authenticatePasskey(credentialId: string): Promise<{ identityId: string } | null> {
    const passkey = await db.passkey.findUnique({ where: { credentialId } });
    if (!passkey || !passkey.isActive) return null;

    await db.passkey.update({
      where: { id: passkey.id },
      data: { lastUsedAt: new Date(), counter: { increment: 1 } },
    });

    await this.recordLoginAttempt(passkey.identityId, null, undefined, undefined, "SUCCESS", "Passkey authentication", "PASSKEY");
    await this.audit(passkey.identityId, "LOGIN", "SUCCESS", { method: "PASSKEY", credentialId });
    return { identityId: passkey.identityId };
  }

  // ===== UPDATED STATS =====
  // Note: getStats is defined above (extended with new identity platform metrics).
}

export const iamService = new IAMService();
