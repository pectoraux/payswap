"use client";

/**
 * AuthContext — client-side session management.
 *
 * Stores access + refresh tokens in localStorage, exposes the current identity,
 * and provides login / register / demoLogin / logout actions. The dashboard is
 * gated behind `session` — if there is no session, the user must sign in.
 */

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { apiPostRaw, apiGet } from "@/lib/api-client";

export interface SessionIdentity {
  identityId: string;
  email: string;
  name: string;
  role: string;
  identityType: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  avatar?: string | null;
}

interface AuthState {
  session: SessionIdentity | null;
  loading: boolean;
  error: string | null;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<{ mfaRequired?: boolean }>;
  register: (input: { email: string; password: string; name: string }) => Promise<void>;
  demoLogin: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshIdentity: () => Promise<void>;
  clearError: () => void;
}

const ACCESS_KEY = "payswap_access_token";
const REFRESH_KEY = "payswap_refresh_token";
const IDENTITY_KEY = "payswap_identity";

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionIdentity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clearStoredSession = useCallback(() => {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(IDENTITY_KEY);
  }, []);

  const tryRefresh = useCallback(async (): Promise<boolean> => {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    if (!refreshToken) return false;
    const env = await apiPostRaw<{ accessToken: string; refreshToken: string }>(
      "/auth/refresh",
      { refreshToken }
    );
    if (env.success && env.data) {
      localStorage.setItem(ACCESS_KEY, env.data.accessToken);
      localStorage.setItem(REFRESH_KEY, env.data.refreshToken);
      try {
        const identity = await apiGet<SessionIdentity>("/auth/me");
        setSession(identity);
        localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }, []);

  // Hydrate from localStorage on mount and validate the session
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = localStorage.getItem(ACCESS_KEY);
      const stored = localStorage.getItem(IDENTITY_KEY);
      if (token && stored) {
        try {
          const identity = await apiGet<SessionIdentity>("/auth/me");
          if (!cancelled) setSession(identity);
        } catch {
          const refreshed = await tryRefresh();
          if (!refreshed) {
            clearStoredSession();
          }
        }
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [tryRefresh, clearStoredSession]);

  const persistSession = useCallback(
    (
      tokens: { accessToken: string; refreshToken: string },
      identity?: SessionIdentity
    ) => {
      localStorage.setItem(ACCESS_KEY, tokens.accessToken);
      localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
      if (identity) {
        localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
        setSession(identity);
      }
    },
    []
  );

  const login = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ mfaRequired?: boolean }> => {
      setError(null);
      const env = await apiPostRaw<
        | { identityId: string; accessToken: string; refreshToken: string }
        | { mfaRequired: boolean; identityId: string }
      >("/auth/login", { email, password });
      if (!env.success) {
        setError(env.error?.message ?? "Login failed");
        throw new Error(env.error?.message ?? "Login failed");
      }
      const data = env.data;
      if (data && "mfaRequired" in data && data.mfaRequired) {
        return { mfaRequired: true };
      }
      if (data && "accessToken" in data) {
        persistSession({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        });
        try {
          const identity = await apiGet<SessionIdentity>("/auth/me");
          persistSession(
            {
              accessToken: data.accessToken,
              refreshToken: data.refreshToken,
            },
            identity
          );
        } catch {
          // Even if /me fails, the session tokens are persisted
        }
      }
      return {};
    },
    [persistSession]
  );

  const register = useCallback(
    async (input: { email: string; password: string; name: string }) => {
      setError(null);
      const env = await apiPostRaw<{
        identityId: string;
        accessToken: string;
        refreshToken: string;
      }>("/auth/register", input);
      if (!env.success) {
        setError(env.error?.message ?? "Registration failed");
        throw new Error(env.error?.message ?? "Registration failed");
      }
      const data = env.data;
      if (data) {
        persistSession({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        });
        try {
          const identity = await apiGet<SessionIdentity>("/auth/me");
          persistSession(
            {
              accessToken: data.accessToken,
              refreshToken: data.refreshToken,
            },
            identity
          );
        } catch {
          // ignore
        }
      }
    },
    [persistSession]
  );

  const demoLogin = useCallback(
    async (email: string) => {
      setError(null);
      const env = await apiPostRaw<{
        identityId: string;
        accessToken: string;
        refreshToken: string;
        name: string;
        email: string;
        role: string;
      }>("/auth/demo-login", { email });
      if (!env.success) {
        setError(env.error?.message ?? "Demo login failed");
        throw new Error(env.error?.message ?? "Demo login failed");
      }
      const data = env.data;
      if (data) {
        const identity: SessionIdentity = {
          identityId: data.identityId,
          email: data.email,
          name: data.name,
          role: data.role,
          identityType: "USER",
          emailVerified: true,
          mfaEnabled: false,
        };
        persistSession(
          {
            accessToken: data.accessToken,
            refreshToken: data.refreshToken,
          },
          identity
        );
        // Auto-inject demo API key so the dashboard is immediately usable
        // without requiring the user to visit Settings → "Use demo key"
        if (typeof window !== "undefined") {
          const DEMO_KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
          if (!localStorage.getItem("payswap_api_key")) {
            localStorage.setItem("payswap_api_key", DEMO_KEY);
          }
          // Demo accounts always start in Test mode
          localStorage.setItem("payswap_dev_mode", "TEST");
        }
      }
    },
    [persistSession]
  );

  const logout = useCallback(async () => {
    const token = localStorage.getItem(ACCESS_KEY);
    if (token) {
      try {
        await apiPostRaw("/auth/logout", { accessToken: token });
      } catch {
        // ignore — clear local state regardless
      }
    }
    clearStoredSession();
    setSession(null);
  }, [clearStoredSession]);

  const refreshIdentity = useCallback(async () => {
    try {
      const identity = await apiGet<SessionIdentity>("/auth/me");
      setSession(identity);
      localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
    } catch {
      // ignore
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        error,
        login,
        register,
        demoLogin,
        logout,
        refreshIdentity,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export const DEMO_ACCOUNTS = [
  { email: "admin@payswap.io", role: "Admin", description: "Full platform access" },
  { email: "merchant@payswap.io", role: "Merchant", description: "Accept payments, view settlements" },
  { email: "developer@payswap.io", role: "Developer", description: "API keys, webhooks, sandbox" },
  { email: "customer@payswap.io", role: "Customer", description: "Wallet, send/receive money" },
  { email: "compliance@payswap.io", role: "Compliance", description: "KYC, AML, sanctions screening" },
  { email: "treasury@payswap.io", role: "Treasury", description: "Liquidity, reserves, settlement" },
];
