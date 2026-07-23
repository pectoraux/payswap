/**
 * M13.1 — Identity Platform Hardening tests.
 *
 * Covers: Service Accounts, API Key Scopes, Consent, Delegated Access,
 * Impersonation, Session Intelligence, Risk-Based Auth, Identity Graph,
 * OIDC Providers, API Clients, OAuth Linking, Passkeys.
 */

import { describe, test, expect } from "bun:test";
import { iamService } from "../../src/lib/core/iam/iam-service";
import { db } from "../../src/lib/db";

const T = `m131_${Date.now()}`;

// Helper: register a fresh identity and return { identityId, email }
async function freshIdentity(suffix: string = "u") {
  const email = `${T}_${suffix}_${Math.random().toString(36).slice(2, 8)}@test.com`;
  const result = await iamService.register({ email, password: "TestPassword123!", name: `Test ${suffix}` });
  return { identityId: result.identityId, email };
}

// ============================================================================
// SERVICE ACCOUNTS
// ============================================================================

describe("M13.1: Service Accounts", () => {
  test("createServiceAccount returns credentials with sa_ prefix", async () => {
    const { identityId } = await freshIdentity("sa_creator");
    const result = await iamService.createServiceAccount({
      name: "Liquidity Agent",
      description: "AI liquidity agent",
      scopes: ["liquidity:read", "liquidity:write"],
      createdBy: identityId,
    });
    expect(result.id).toBeTruthy();
    expect(result.clientId).toMatch(/^sa_/);
    expect(result.clientSecret).toMatch(/^sa_secret_/);
  });

  test("authenticateServiceAccount validates credentials", async () => {
    const { identityId } = await freshIdentity("sa_auth");
    const created = await iamService.createServiceAccount({
      name: "Settlement Agent",
      scopes: ["settlement:execute"],
      createdBy: identityId,
    });
    const auth = await iamService.authenticateServiceAccount(created.clientId, created.clientSecret);
    expect(auth).not.toBeNull();
    expect(auth!.identityId).toBeTruthy();
    expect(auth!.scopes).toContain("settlement:execute");
  });

  test("authenticateServiceAccount rejects wrong secret", async () => {
    const { identityId } = await freshIdentity("sa_wrong");
    const created = await iamService.createServiceAccount({
      name: "Fraud Agent",
      scopes: ["fraud:read"],
      createdBy: identityId,
    });
    const auth = await iamService.authenticateServiceAccount(created.clientId, "wrong_secret");
    expect(auth).toBeNull();
  });

  test("listServiceAccounts returns created accounts", async () => {
    const { identityId } = await freshIdentity("sa_list");
    await iamService.createServiceAccount({ name: "Agent 1", createdBy: identityId });
    await iamService.createServiceAccount({ name: "Agent 2", createdBy: identityId });
    const list = await iamService.listServiceAccounts(identityId);
    expect(list.length).toBeGreaterThanOrEqual(2);
  });

  test("disabled service account cannot authenticate", async () => {
    const { identityId } = await freshIdentity("sa_disable");
    const created = await iamService.createServiceAccount({ name: "Insurance Agent", createdBy: identityId });
    await iamService.disableServiceAccount(created.id);
    const auth = await iamService.authenticateServiceAccount(created.clientId, created.clientSecret);
    expect(auth).toBeNull();
  });
});

// ============================================================================
// API KEY SCOPES
// ============================================================================

describe("M13.1: API Key Scopes", () => {
  test("grant and list scopes", async () => {
    // Use a fake apiKeyId — ApiKeyScope has no FK constraint to ApiKey
    const apiKeyId = `ak_${T}_scope_test`;
    await iamService.grantApiKeyScope(apiKeyId, "payments:write", "creator-id");
    await iamService.grantApiKeyScope(apiKeyId, "wallets:read", "creator-id");
    const scopes = await iamService.listApiKeyScopes(apiKeyId);
    expect(scopes).toContain("payments:write");
    expect(scopes).toContain("wallets:read");
  });

  test("grant is idempotent", async () => {
    const apiKeyId = `ak_${T}_idempotent`;
    await iamService.grantApiKeyScope(apiKeyId, "ledger:read");
    await iamService.grantApiKeyScope(apiKeyId, "ledger:read");
    const scopes = await iamService.listApiKeyScopes(apiKeyId);
    expect(scopes.filter((s) => s === "ledger:read").length).toBe(1);
  });

  test("revoke removes scope", async () => {
    const apiKeyId = `ak_${T}_revoke`;
    await iamService.grantApiKeyScope(apiKeyId, "claims:vote");
    await iamService.revokeApiKeyScope(apiKeyId, "claims:vote");
    const scopes = await iamService.listApiKeyScopes(apiKeyId);
    expect(scopes).not.toContain("claims:vote");
  });
});

// ============================================================================
// CONSENT MANAGEMENT
// ============================================================================

describe("M13.1: Consent Management", () => {
  test("createConsent creates consent + version + grant", async () => {
    const { identityId } = await freshIdentity("consent_create");
    const consentId = await iamService.createConsent({
      identityId,
      purpose: "data_processing",
      title: "Data Processing Consent",
      description: "We process your data for payment operations",
      text: "I agree to the processing of my data...",
    });
    expect(consentId).toBeTruthy();

    const consent = await iamService.getConsent(consentId);
    expect(consent).toBeTruthy();
    expect(consent!.purpose).toBe("data_processing");
    expect(consent!.status).toBe("ACTIVE");
    expect(consent!.version).toBe(1);
  });

  test("grantConsent creates a new grant", async () => {
    const { identityId } = await freshIdentity("consent_grant");
    const consentId = await iamService.createConsent({
      identityId,
      purpose: "marketing",
      title: "Marketing Emails",
      text: "I agree to receive marketing emails",
    });
    await iamService.grantConsent(consentId, identityId, "127.0.0.1", "TestAgent");
    const list = await iamService.listConsents(identityId);
    expect(list.length).toBeGreaterThanOrEqual(1);
  });

  test("revokeConsent sets status to REVOKED", async () => {
    const { identityId } = await freshIdentity("consent_revoke");
    const consentId = await iamService.createConsent({
      identityId,
      purpose: "third_party_sharing",
      title: "Third Party Sharing",
      text: "I agree to share data with partners",
    });
    await iamService.revokeConsent(consentId);
    const consent = await iamService.getConsent(consentId);
    expect(consent!.status).toBe("REVOKED");
    expect(consent!.revokedAt).toBeTruthy();
  });
});

// ============================================================================
// DELEGATED ACCESS
// ============================================================================

describe("M13.1: Delegated Access", () => {
  test("createDelegation and checkDelegation", async () => {
    const granter = await freshIdentity("delegate_granter");
    const delegatee = await freshIdentity("delegate_delegatee");
    const delegationId = await iamService.createDelegation({
      granterIdentityId: granter.identityId,
      delegateeIdentityId: delegatee.identityId,
      scopes: ["payments:read", "wallets:read"],
      maxDepth: 3,
      reason: "Treasury delegation",
    });
    expect(delegationId).toBeTruthy();

    const hasAccess = await iamService.checkDelegation(granter.identityId, delegatee.identityId, "payments:read");
    expect(hasAccess).toBe(true);

    const noAccess = await iamService.checkDelegation(granter.identityId, delegatee.identityId, "payments:write");
    expect(noAccess).toBe(false);
  });

  test("revokeDelegation removes access", async () => {
    const granter = await freshIdentity("delegate_revoke_g");
    const delegatee = await freshIdentity("delegate_revoke_d");
    const delegationId = await iamService.createDelegation({
      granterIdentityId: granter.identityId,
      delegateeIdentityId: delegatee.identityId,
      scopes: ["ledger:read"],
    });
    await iamService.revokeDelegation(delegationId);
    const hasAccess = await iamService.checkDelegation(granter.identityId, delegatee.identityId, "ledger:read");
    expect(hasAccess).toBe(false);
  });

  test("listDelegations returns delegations for identity", async () => {
    const granter = await freshIdentity("delegate_list_g");
    const delegatee = await freshIdentity("delegate_list_d");
    await iamService.createDelegation({
      granterIdentityId: granter.identityId,
      delegateeIdentityId: delegatee.identityId,
      scopes: ["wallets:read"],
    });
    const asGranter = await iamService.listDelegations(granter.identityId);
    const asDelegatee = await iamService.listDelegations(delegatee.identityId);
    expect(asGranter.length).toBeGreaterThanOrEqual(1);
    expect(asDelegatee.length).toBeGreaterThanOrEqual(1);
  });
});

// ============================================================================
// IMPERSONATION
// ============================================================================

describe("M13.1: Impersonation", () => {
  test("startImpersonation creates session for target", async () => {
    const staff = await freshIdentity("imp_staff");
    const merchant = await freshIdentity("imp_merchant");
    const result = await iamService.startImpersonation({
      impersonatorIdentityId: staff.identityId,
      targetIdentityId: merchant.identityId,
      readOnly: true,
      durationMinutes: 30,
      reason: "Support ticket #1234",
    });
    expect(result.impersonationId).toBeTruthy();
    expect(result.accessToken).toBeTruthy();

    // The session should be for the merchant identity
    const session = await iamService.getSession(result.accessToken);
    expect(session).toBeTruthy();
    expect(session!.identityId).toBe(merchant.identityId);
  });

  test("startImpersonation rejects non-existent target", async () => {
    const staff = await freshIdentity("imp_bad_staff");
    await expect(
      iamService.startImpersonation({
        impersonatorIdentityId: staff.identityId,
        targetIdentityId: "nonexistent_identity_id",
        durationMinutes: 30,
        reason: "test",
      })
    ).rejects.toThrow("Target identity not found");
  });

  test("endImpersonation revokes session and sets ENDED", async () => {
    const staff = await freshIdentity("imp_end_staff");
    const merchant = await freshIdentity("imp_end_merchant");
    const result = await iamService.startImpersonation({
      impersonatorIdentityId: staff.identityId,
      targetIdentityId: merchant.identityId,
      durationMinutes: 15,
      reason: "Debugging",
    });
    await iamService.endImpersonation(result.impersonationId, "Investigation complete");

    // Session should be revoked
    const session = await iamService.getSession(result.accessToken);
    expect(session).toBeNull();

    // Impersonation record should be ENDED
    const list = await iamService.listImpersonations({ targetIdentityId: merchant.identityId });
    const record = list.find((r) => r.id === result.impersonationId);
    expect(record!.status).toBe("ENDED");
    expect(record!.endedAt).toBeTruthy();
  });

  test("listImpersonations filters by status", async () => {
    const staff = await freshIdentity("imp_list_staff");
    const merchant = await freshIdentity("imp_list_merchant");
    await iamService.startImpersonation({
      impersonatorIdentityId: staff.identityId,
      targetIdentityId: merchant.identityId,
      durationMinutes: 10,
      reason: "test",
    });
    const active = await iamService.listImpersonations({ status: "ACTIVE" });
    expect(active.length).toBeGreaterThanOrEqual(1);
    expect(active.every((r) => r.status === "ACTIVE")).toBe(true);
  });
});

// ============================================================================
// SESSION INTELLIGENCE
// ============================================================================

describe("M13.1: Session Intelligence", () => {
  test("parseUserAgent extracts browser and os", () => {
    const chrome = iamService.parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36");
    expect(chrome.browser).toBe("Chrome");
    expect(chrome.os).toBe("Windows");

    const safari = iamService.parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1");
    expect(safari.browser).toBe("Safari");
    expect(safari.os).toBe("iOS");

    const firefox = iamService.parseUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:121.0) Gecko/20100101 Firefox/121.0");
    expect(firefox.browser).toBe("Firefox");
    expect(firefox.os).toBe("Mac");
  });

  test("assessSessionRisk returns higher score for unknown country", () => {
    const knownCountry = iamService.assessSessionRisk({ country: "GH", knownDevice: true, hour: 14 });
    const unknownCountry = iamService.assessSessionRisk({ country: "XX", knownDevice: false, hour: 3 });
    expect(unknownCountry).toBeGreaterThan(knownCountry);
    expect(unknownCountry).toBeGreaterThanOrEqual(50);
  });

  test("enrichSession populates browser, os, country, riskScore", async () => {
    const email = `${T}_session_enrich@test.com`;
    const reg = await iamService.register({ email, password: "TestPassword123!" });
    // Create a session by logging in
    const loginResult = await iamService.login({ email, password: "TestPassword123!" });
    const session = await db.session.findUnique({ where: { accessToken: loginResult.accessToken } });
    expect(session).toBeTruthy();

    await iamService.enrichSession(session!.id, {
      ipAddress: "41.215.1.1",
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36",
    });

    const enriched = await db.session.findUnique({ where: { id: session!.id } });
    expect(enriched!.browser).toBe("Chrome");
    expect(enriched!.os).toBe("Windows");
    expect(enriched!.country).toBeTruthy();
    expect(enriched!.riskScore).toBeGreaterThanOrEqual(0);
    // Silence unused var warning
    void reg;
  });
});

// ============================================================================
// RISK-BASED AUTHENTICATION
// ============================================================================

describe("M13.1: Risk-Based Authentication", () => {
  test("assessLoginRisk returns score and recommendations", async () => {
    const { identityId } = await freshIdentity("risk_assess");
    const assessment = await iamService.assessLoginRisk({
      identityId,
      ipAddress: "41.215.1.1",
      userAgent: "Mozilla/5.0 Chrome/120",
      country: "GH",
    });
    expect(assessment.score).toBeGreaterThanOrEqual(0);
    expect(assessment.score).toBeLessThanOrEqual(100);
    expect(typeof assessment.requiresMfa).toBe("boolean");
    expect(typeof assessment.requiresApproval).toBe("boolean");
    expect(Array.isArray(assessment.reasons)).toBe(true);
  });

  test("assessLoginRisk flags unknown country", async () => {
    const { identityId } = await freshIdentity("risk_unknown_country");
    const assessment = await iamService.assessLoginRisk({
      identityId,
      ipAddress: "203.0.113.1",
      country: "XX",
    });
    expect(assessment.score).toBeGreaterThan(0);
    expect(assessment.reasons.length).toBeGreaterThan(0);
  });
});

// ============================================================================
// IDENTITY GRAPH
// ============================================================================

describe("M13.1: Identity Graph", () => {
  test("addRelationship creates an edge", async () => {
    const { identityId } = await freshIdentity("graph_add");
    const relId = await iamService.addRelationship({
      fromIdentityId: identityId,
      type: "OWNS",
      resourceType: "Wallet",
      resourceId: `wallet_${T}_1`,
    });
    expect(relId).toBeTruthy();
  });

  test("getRelationships returns edges", async () => {
    const { identityId } = await freshIdentity("graph_get");
    await iamService.addRelationship({
      fromIdentityId: identityId,
      type: "OWNS",
      resourceType: "Wallet",
      resourceId: `wallet_${T}_2`,
    });
    await iamService.addRelationship({
      fromIdentityId: identityId,
      type: "CREATED",
      resourceType: "ApiKey",
      resourceId: `apikey_${T}_2`,
    });
    const rels = await iamService.getRelationships(identityId, "outgoing");
    expect(rels.length).toBeGreaterThanOrEqual(2);
  });

  test("getIdentityGraph returns nodes and edges", async () => {
    const a = await freshIdentity("graph_a");
    const b = await freshIdentity("graph_b");
    await iamService.addRelationship({
      fromIdentityId: a.identityId,
      type: "OWNS",
      resourceType: "Wallet",
      resourceId: `wallet_${T}_3`,
    });
    await iamService.addRelationship({
      fromIdentityId: a.identityId,
      type: "DELEGATED_TO",
      toIdentityId: b.identityId,
    });
    const graph = await iamService.getIdentityGraph(a.identityId, 2);
    expect(graph.nodes).toBeDefined();
    expect(graph.edges).toBeDefined();
    expect(graph.nodes.length).toBeGreaterThanOrEqual(1);
    expect(graph.edges.length).toBeGreaterThanOrEqual(1);
  });
});

// ============================================================================
// OIDC PROVIDERS
// ============================================================================

describe("M13.1: OIDC Providers", () => {
  test("createOidcProvider and listOidcProviders", async () => {
    const name = `test_provider_${T}`;
    const providerId = await iamService.createOidcProvider({
      name,
      displayName: "Test Provider",
      issuerUrl: "https://test.provider.com",
      clientId: "test_client_id",
      clientSecret: "test_client_secret",
      scopes: "openid profile email",
      emailDomains: ["test.com"],
    });
    expect(providerId).toBeTruthy();

    const list = await iamService.listOidcProviders(false);
    expect(list.find((p) => p.id === providerId)).toBeTruthy();
  });

  test("getOidcProviderByName finds provider", async () => {
    const name = `lookup_provider_${T}`;
    await iamService.createOidcProvider({
      name,
      displayName: "Lookup Provider",
      issuerUrl: "https://lookup.provider.com",
    });
    const provider = await iamService.getOidcProviderByName(name);
    expect(provider).toBeTruthy();
    expect(provider!.displayName).toBe("Lookup Provider");
  });
});

// ============================================================================
// API CLIENTS
// ============================================================================

describe("M13.1: API Clients", () => {
  test("createApiClient returns credentials with cl_ prefix", async () => {
    const { identityId } = await freshIdentity("client_creator");
    const result = await iamService.createApiClient({
      name: "Test Client",
      scopes: ["payments:read"],
      redirectUris: ["https://app.test.com/callback"],
      createdBy: identityId,
    });
    expect(result.id).toBeTruthy();
    expect(result.clientId).toMatch(/^cl_/);
    expect(result.clientSecret).toMatch(/^cl_secret_/);
  });

  test("authenticateApiClient validates credentials", async () => {
    const { identityId } = await freshIdentity("client_auth");
    const created = await iamService.createApiClient({
      name: "Auth Client",
      scopes: ["wallets:read"],
      createdBy: identityId,
    });
    const auth = await iamService.authenticateApiClient(created.clientId, created.clientSecret);
    expect(auth).not.toBeNull();
    expect(auth!.identityId).toBeTruthy();
    expect(auth!.scopes).toContain("wallets:read");
  });

  test("authenticateApiClient rejects wrong secret", async () => {
    const { identityId } = await freshIdentity("client_wrong");
    const created = await iamService.createApiClient({ name: "Wrong Client", createdBy: identityId });
    const auth = await iamService.authenticateApiClient(created.clientId, "wrong_secret");
    expect(auth).toBeNull();
  });
});

// ============================================================================
// OAUTH LINKING
// ============================================================================

describe("M13.1: OAuth Account Linking", () => {
  test("linkOAuthAccount and listOAuthAccounts", async () => {
    const { identityId } = await freshIdentity("oauth_link");
    await iamService.linkOAuthAccount({
      identityId,
      provider: "google",
      providerAccountId: `google_${T}_1`,
      email: `${T}_google@test.com`,
      name: "Google User",
    });
    const list = await iamService.listOAuthAccounts(identityId);
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list.find((a) => a.provider === "google")).toBeTruthy();
  });

  test("unlinkOAuthAccount removes the link", async () => {
    const { identityId } = await freshIdentity("oauth_unlink");
    await iamService.linkOAuthAccount({
      identityId,
      provider: "github",
      providerAccountId: `github_${T}_1`,
    });
    await iamService.unlinkOAuthAccount(identityId, "github");
    const list = await iamService.listOAuthAccounts(identityId);
    expect(list.find((a) => a.provider === "github")).toBeFalsy();
  });
});

// ============================================================================
// PASSKEYS
// ============================================================================

describe("M13.1: Passkeys", () => {
  test("registerPasskey and listPasskeys", async () => {
    const { identityId } = await freshIdentity("passkey_reg");
    const passkeyId = await iamService.registerPasskey({
      identityId,
      credentialId: `cred_${T}_1`,
      publicKey: `pubkey_${T}_1`,
      deviceType: "phone",
      platform: "iOS",
      name: "iPhone Face ID",
    });
    expect(passkeyId).toBeTruthy();

    const list = await iamService.listPasskeys(identityId);
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list.find((p) => p.name === "iPhone Face ID")).toBeTruthy();
  });

  test("authenticatePasskey returns identity and updates counter", async () => {
    const { identityId } = await freshIdentity("passkey_auth");
    const credentialId = `cred_${T}_2`;
    await iamService.registerPasskey({
      identityId,
      credentialId,
      publicKey: `pubkey_${T}_2`,
      name: "MacBook Touch ID",
    });
    const before = await db.passkey.findUnique({ where: { credentialId } });
    const result = await iamService.authenticatePasskey(credentialId);
    expect(result).not.toBeNull();
    expect(result!.identityId).toBe(identityId);
    const after = await db.passkey.findUnique({ where: { credentialId } });
    expect(after!.counter).toBeGreaterThan(before!.counter);
    expect(after!.lastUsedAt).toBeTruthy();
  });

  test("authenticatePasskey returns null for unknown credential", async () => {
    const result = await iamService.authenticatePasskey("nonexistent_credential_id");
    expect(result).toBeNull();
  });
});

// ============================================================================
// EXTENDED STATS
// ============================================================================

describe("M13.1: Extended Stats", () => {
  test("getStats includes new identity platform metrics", async () => {
    const stats = await iamService.getStats();
    expect(stats).toHaveProperty("serviceAccounts");
    expect(stats).toHaveProperty("apiClients");
    expect(stats).toHaveProperty("activeConsents");
    expect(stats).toHaveProperty("activeDelegations");
    expect(stats).toHaveProperty("activeImpersonations");
    expect(stats).toHaveProperty("identityRelationships");
    expect(stats).toHaveProperty("oidcProviders");
    expect(typeof stats.serviceAccounts).toBe("number");
    expect(typeof stats.identityRelationships).toBe("number");
  });
});
