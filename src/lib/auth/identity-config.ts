/**
 * Identity Platform configuration.
 *
 * Centralizes feature flags for the identity platform so individual providers
 * can be enabled/disabled per environment.
 */

export const identityConfig = {
  /** Demo Identity Provider — allows /auth/demo-login. Disable in production. */
  demoProviderEnabled:
    process.env.DEMO_IDENTITY_PROVIDER_ENABLED !== "false",

  /** OAuth providers (mock — no real OAuth flow yet). */
  oauthEnabled: true,

  /** Passkey / WebAuthn registration (mock crypto). */
  passkeysEnabled: true,

  /** Service Account authentication. */
  serviceAccountsEnabled: true,

  /** Impersonation — should be restricted to support staff in production. */
  impersonationEnabled: true,

  /** Session TTLs (minutes). */
  accessTokenTtlMinutes: 15,
  refreshTokenTtlDays: 30,
};

export function isDemoProviderEnabled(): boolean {
  return identityConfig.demoProviderEnabled;
}
