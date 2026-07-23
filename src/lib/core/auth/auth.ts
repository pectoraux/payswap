/**
 * Auth Foundation — session + API key authentication.
 *
 * Milestone 1: foundation only. Full NextAuth.js integration in Milestone 2.
 */

import { NextRequest } from "next/server";
import { db } from "../../db";
import { hashApiKey } from "../../packages/security";
import { ApiKeyEnvironment, UserRole } from "../../packages/shared";

// ============================================================================
// API KEY AUTH
// ============================================================================

export interface ApiKeyContext {
  organizationId: string;
  apiKeyId: string;
  environment: ApiKeyEnvironment;
  prefix: string;
}

export async function authenticateApiKey(
  req: NextRequest
): Promise<ApiKeyContext | null> {
  const auth = req.headers.get("authorization");
  if (!auth) return null;

  const match = auth.match(/^Bearer\s+(psk_(?:test|live)_[a-f0-9]+)$/i);
  if (!match) return null;

  const apiKey = match[1];
  const keyHash = hashApiKey(apiKey);

  const record = await db.apiKey.findUnique({
    where: { keyHash },
    include: { organization: true },
  });

  if (!record || record.revokedAt) return null;

  // Update last used (fire-and-forget)
  db.apiKey
    .update({ where: { id: record.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {});

  return {
    organizationId: record.organizationId,
    apiKeyId: record.id,
    environment: record.environment as ApiKeyEnvironment,
    prefix: record.prefix,
  };
}

// ============================================================================
// SESSION AUTH (placeholder)
// ============================================================================

export interface SessionContext {
  userId: string;
  role: UserRole;
}

export async function authenticateSession(
  req: NextRequest
): Promise<SessionContext | null> {
  const token = req.cookies.get("payswap_session")?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { token },
    include: { user: true },
  });

  if (!session) return null;
  if (session.expiresAt < new Date()) return null;

  return {
    userId: session.userId,
    role: session.user.role as UserRole,
  };
}

// ============================================================================
// ROLE CHECK
// ============================================================================

export function hasRole(role: UserRole, ...allowed: UserRole[]): boolean {
  return allowed.includes(role);
}
