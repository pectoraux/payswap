import { describe, test, expect, beforeEach } from "bun:test";
import { config, getConfig } from "../../src/lib/packages/config";

describe("Config", () => {
  test("getConfig returns cached config", () => {
    const a = getConfig();
    const b = getConfig();
    expect(a).toBe(b);
  });

  test("config has required fields", () => {
    expect(typeof config.databaseUrl).toBe("string");
    expect(typeof config.authSecret).toBe("string");
    expect(typeof config.apiUrl).toBe("string");
    expect(typeof config.frontendUrl).toBe("string");
    expect(typeof config.encryptionKey).toBe("string");
  });

  test("config has boolean environment flags", () => {
    expect(typeof config.isProduction).toBe("boolean");
    expect(typeof config.isDevelopment).toBe("boolean");
  });

  test("config has rate limit settings", () => {
    expect(typeof config.rateLimitWindowMs).toBe("number");
    expect(typeof config.rateLimitMax).toBe("number");
    expect(config.rateLimitWindowMs).toBeGreaterThan(0);
    expect(config.rateLimitMax).toBeGreaterThan(0);
  });

  test("config nodeEnv is a valid value", () => {
    expect(["development", "production", "test"]).toContain(config.nodeEnv);
  });
});
