import { describe, it, expect, vi } from "vitest";
import { validateEnv, envSchema } from "../src/env.js";

describe("API Environment Validation", () => {
  it("validates external connections and rejects TLS downgrades or missing dependencies", () => {
    for (const input of [
      { DATABASE_MODE: "external" },
      {
        DATABASE_MODE: "external",
        DATABASE_URL: "postgres://example.com/db?sslmode=disable",
      },
      { REDIS_MODE: "external" },
      { REDIS_MODE: "external", REDIS_URL: "redis://example.com" },
      {
        REDIS_MODE: "external",
        REDIS_URL: "rediss://example.com",
        REDIS_STRICT_MODE: "false",
      },
      { REDIS_STRICT_MODE: "true" },
      { STORAGE_MODE: "local", S3_BUCKET: "bucket" },
      {
        STORAGE_MODE: "external",
        S3_BUCKET: "bucket",
        S3_ENDPOINT: "http://example.com",
      },
      {
        STORAGE_MODE: "external",
        S3_BUCKET: "bucket",
        S3_ACCESS_KEY_ID: "unpaired",
      },
      {
        STORAGE_MODE: "external",
        S3_BUCKET: "bucket",
        S3_PUBLIC_URL: "https://example.com?token=private",
      },
    ])
      expect(envSchema.safeParse(input).success).toBe(false);
    expect(
      envSchema.safeParse({
        DATABASE_MODE: "external",
        DATABASE_URL: "postgresql://example.com/db?sslmode=require",
        REDIS_MODE: "external",
        REDIS_URL: "rediss://example.com",
        STORAGE_MODE: "external",
        S3_BUCKET: "bucket",
      }).success,
    ).toBe(true);
  });

  it("parses boolean flags explicitly and redacts invalid values in diagnostics", () => {
    const env = validateEnv({
      REDIS_STRICT_MODE: "false",
      S3_FORCE_PATH_STYLE: "false",
    });
    expect(env.REDIS_STRICT_MODE).toBe(false);
    expect(env.S3_FORCE_PATH_STYLE).toBe(false);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect(() => validateEnv({ NODE_ENV: "sensitive-value" })).toThrow(
        "invalid configuration",
      );
      expect(JSON.stringify(log.mock.calls)).not.toContain("sensitive-value");
    } finally {
      log.mockRestore();
    }
  });
  it("uses sensible defaults when optional env vars are omitted", () => {
    const config = validateEnv({
      NODE_ENV: "test",
    });

    expect(config.PORT).toBe(3001);
    expect(config.HOST).toBe("0.0.0.0");
    expect(config.NODE_ENV).toBe("test");
    expect(config.TUNNEL_MODE).toBe("off");
    expect(config.CORS_ORIGIN).toBe("*");
  });

  it("coerces PORT from string to number", () => {
    const config = validateEnv({
      PORT: "8080",
    });

    expect(config.PORT).toBe(8080);
  });

  it("throws validation error for invalid URL", () => {
    expect(() =>
      validateEnv({
        PUBLIC_URL: "not-a-valid-url",
      }),
    ).toThrow(/Environment validation failed/);
  });

  it("validates valid tunnel modes", () => {
    const config = validateEnv({
      TUNNEL_MODE: "quick",
    });
    expect(config.TUNNEL_MODE).toBe("quick");
  });

  it("handles empty strings for optional URL variables gracefully", () => {
    const config = validateEnv({
      TUNNEL_URL: "",
      PUBLIC_URL: "",
      DATABASE_URL: "",
      REDIS_URL: "",
      TUNNEL_TOKEN: "",
    });
    expect(config.TUNNEL_URL).toBeUndefined();
    expect(config.PUBLIC_URL).toBeUndefined();
    expect(config.DATABASE_URL).toBeUndefined();
    expect(config.REDIS_URL).toBeUndefined();
    expect(config.TUNNEL_TOKEN).toBeUndefined();
  });
});
