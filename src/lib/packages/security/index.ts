/**
 * @payswap/security — Encryption, hashing, secrets management abstraction
 *
 * Uses Node.js crypto. No external key-management dependency,
 * but the SecretsManager interface allows future plug-in of
 * AWS KMS, GCP KMS, HashiCorp Vault, etc.
 */

import crypto from "crypto";
import { config } from "../config";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function getKey(): Buffer {
  const raw = config.encryptionKey || "0".repeat(64);
  const hex = raw.length === 64 ? raw : crypto.createHash("sha256").update(raw).digest("hex");
  return Buffer.from(hex, "hex");
}

// ============================================================================
// ENCRYPTION (symmetric, AES-256-GCM)
// ============================================================================

export interface EncryptedPayload {
  iv: string;
  tag: string;
  ciphertext: string;
}

export function encrypt(plaintext: string): EncryptedPayload {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString("hex"),
    tag: tag.toString("hex"),
    ciphertext: ciphertext.toString("hex"),
  };
}

export function decrypt(payload: EncryptedPayload): string {
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    getKey(),
    Buffer.from(payload.iv, "hex")
  );
  decipher.setAuthTag(Buffer.from(payload.tag, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

// ============================================================================
// HASHING (passwords)
// ============================================================================

const SALT_ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
  const bcrypt = await import("bcryptjs");
  return bcrypt.default.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const bcrypt = await import("bcryptjs");
  return bcrypt.default.compare(password, hash);
}

// ============================================================================
// API KEY GENERATION (Stripe-style)
// ============================================================================

export interface GeneratedApiKey {
  /** Full key — shown ONCE to the user */
  fullKey: string;
  /** Hashed key — stored in DB */
  keyHash: string;
  /** Public prefix — stored in DB for display */
  prefix: string;
}

function randomHex(bytes: number): string {
  return crypto.randomBytes(bytes).toString("hex");
}

/**
 * Generates a Stripe-style API key.
 * Format: psk_<env>_<random>
 *   - TEST: psk_test_...
 *   - LIVE: psk_live_...
 */
export function generateApiKey(environment: "TEST" | "LIVE" = "TEST"): GeneratedApiKey {
  const envPrefix = environment === "LIVE" ? "live" : "test";
  const random = randomHex(24);
  const fullKey = `psk_${envPrefix}_${random}`;
  const keyHash = hashApiKey(fullKey);
  const prefix = fullKey.slice(0, 16); // psk_test_abcdef12
  return { fullKey, keyHash, prefix };
}

export function hashApiKey(apiKey: string): string {
  return crypto.createHash("sha256").update(apiKey).digest("hex");
}

// ============================================================================
// SECRETS MANAGER (abstraction for future KMS integration)
// ============================================================================

export interface SecretsManager {
  getSecret(name: string): Promise<string>;
  setSecret(name: string, value: string): Promise<void>;
}

/**
 * In-memory secrets manager for development.
 * Replace with AWS KMS / GCP Secret Manager / Vault in production.
 */
export class InMemorySecretsManager implements SecretsManager {
  private store = new Map<string, string>();

  async getSecret(name: string): Promise<string> {
    const value = this.store.get(name);
    if (!value) throw new Error(`Secret not found: ${name}`);
    return value;
  }

  async setSecret(name: string, value: string): Promise<void> {
    this.store.set(name, value);
  }
}

export const secretsManager: SecretsManager = new InMemorySecretsManager();

// ============================================================================
// TOKEN GENERATION (sessions)
// ============================================================================

export function generateSessionToken(): string {
  return `sess_${randomHex(32)}`;
}
