/**
 * PaySwap API Client — typed fetch wrapper for the frontend.
 * Uses relative paths so it works behind the gateway.
 *
 * Two auth modes are supported:
 *  - API key (psk_test_/psk_live_) — stored in localStorage as `payswap_api_key`
 *  - Session access token (hex)     — stored in localStorage as `payswap_access_token`
 * When both are present, the access token takes precedence for /auth/* routes.
 */

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string; details?: unknown };
  meta?: { requestId: string; timestamp: string };
}

const BASE = "/api/v1";

function getStoredKey(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("payswap_api_key");
}

function getStoredAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("payswap_access_token");
}

/** Resolve the Authorization header, preferring a session access token for /auth/* routes. */
function resolveAuth(path: string, apiKeyOverride?: string): string | null {
  // /auth/* routes use the session access token (never the API key)
  if (path.startsWith("/auth/") || path === "/auth") {
    return getStoredAccessToken();
  }
  return apiKeyOverride ?? getStoredKey();
}

export async function apiGet<T>(path: string, apiKey?: string): Promise<T> {
  const key = resolveAuth(path, apiKey);
  const headers: Record<string, string> = {};
  if (key) headers.Authorization = `Bearer ${key}`;

  const res = await fetch(`${BASE}${path}`, { headers });
  const json: ApiEnvelope<T> = await res.json();
  if (!json.success) {
    throw new Error(json.error?.message ?? "Request failed");
  }
  return json.data as T;
}

export async function apiPost<T>(
  path: string,
  body: unknown,
  apiKey?: string
): Promise<T> {
  const key = resolveAuth(path, apiKey);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (key) headers.Authorization = `Bearer ${key}`;

  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const json: ApiEnvelope<T> = await res.json();
  if (!json.success) {
    throw new Error(json.error?.message ?? "Request failed");
  }
  return json.data as T;
}

/** Raw POST that returns the full envelope (used by auth flows that need error codes). */
export async function apiPostRaw<T>(
  path: string,
  body: unknown
): Promise<ApiEnvelope<T>> {
  const key = resolveAuth(path);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (key) headers.Authorization = `Bearer ${key}`;

  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  return res.json().catch(() => ({
    success: false,
    error: { code: "NETWORK_ERROR", message: "Network error" },
  })) as Promise<ApiEnvelope<T>>;
}
