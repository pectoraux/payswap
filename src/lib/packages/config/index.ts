/**
 * @payswap/config — Environment configuration & validation
 *
 * Centralizes all environment access with validation.
 * Fails fast on missing required variables in production.
 */

type NodeEnv = "development" | "production" | "test";

interface AppConfig {
  nodeEnv: NodeEnv;
  databaseUrl: string;
  authSecret: string;
  nextAuthUrl: string;
  apiUrl: string;
  frontendUrl: string;
  encryptionKey: string;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  isProduction: boolean;
  isDevelopment: boolean;
}

function getEnv(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (value === undefined) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(`Missing required environment variable: ${key}`);
    }
    return "";
  }
  return value;
}

function parseInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

let cachedConfig: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cachedConfig) return cachedConfig;

  const nodeEnv = (getEnv("NODE_ENV", "development") as NodeEnv);

  cachedConfig = {
    nodeEnv,
    databaseUrl: getEnv("DATABASE_URL", "file:./db/custom.db"),
    authSecret: getEnv("AUTH_SECRET", "dev-secret-change-me"),
    nextAuthUrl: getEnv("NEXTAUTH_URL", "http://localhost:3000"),
    apiUrl: getEnv("API_URL", "http://localhost:3000/api/v1"),
    frontendUrl: getEnv("FRONTEND_URL", "http://localhost:3000"),
    encryptionKey: getEnv("ENCRYPTION_KEY", ""),
    rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 60_000),
    rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX, 100),
    isProduction: nodeEnv === "production",
    isDevelopment: nodeEnv === "development",
  };

  return cachedConfig;
}

export const config = getConfig();
