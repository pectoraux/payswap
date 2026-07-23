import { describe, test, expect } from "bun:test";
import {
  encrypt,
  decrypt,
  hashPassword,
  verifyPassword,
  generateApiKey,
  hashApiKey,
  generateSessionToken,
} from "../../src/lib/packages/security";

describe("Security", () => {
  test("encrypt/decrypt round-trip", () => {
    const plaintext = "sensitive data 12345";
    const encrypted = encrypt(plaintext);
    expect(encrypted.iv).toBeTruthy();
    expect(encrypted.tag).toBeTruthy();
    expect(encrypted.ciphertext).toBeTruthy();
    expect(encrypted.ciphertext).not.toBe(plaintext);
    expect(decrypt(encrypted)).toBe(plaintext);
  });

  test("encryption produces different ciphertexts for same input (random IV)", () => {
    const a = encrypt("same");
    const b = encrypt("same");
    expect(a.ciphertext).not.toBe(b.ciphertext);
    expect(a.iv).not.toBe(b.iv);
  });

  test("password hashing and verification", async () => {
    const password = "mySecretPass123!";
    const hash = await hashPassword(password);
    expect(hash).not.toBe(password);
    expect(await verifyPassword(password, hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });

  test("API key generation - TEST environment", () => {
    const { fullKey, keyHash, prefix } = generateApiKey("TEST");
    expect(fullKey).toMatch(/^psk_test_[a-f0-9]+$/);
    expect(prefix).toMatch(/^psk_test_/);
    expect(keyHash).toHaveLength(64); // SHA-256 hex
    expect(hashApiKey(fullKey)).toBe(keyHash);
  });

  test("API key generation - LIVE environment", () => {
    const { fullKey, keyHash, prefix } = generateApiKey("LIVE");
    expect(fullKey).toMatch(/^psk_live_[a-f0-9]+$/);
    expect(prefix).toMatch(/^psk_live_/);
    expect(keyHash).toHaveLength(64);
  });

  test("each generated API key is unique", () => {
    const a = generateApiKey("TEST");
    const b = generateApiKey("TEST");
    expect(a.fullKey).not.toBe(b.fullKey);
    expect(a.keyHash).not.toBe(b.keyHash);
  });

  test("session token format", () => {
    const token = generateSessionToken();
    expect(token).toMatch(/^sess_[a-f0-9]+$/);
    expect(token.length).toBeGreaterThan(20);
  });
});
