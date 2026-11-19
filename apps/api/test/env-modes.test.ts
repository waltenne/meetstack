import { describe, expect, it } from "vitest";
import { envSchema } from "../src/env.js";

const localBucket = {
  STORAGE_MODE: "local",
  S3_ENDPOINT: "http://127.0.0.1:9000",
  S3_BUCKET: "meetstack",
};

function expectRejected(input: Record<string, unknown>, path: string): void {
  const result = envSchema.safeParse(input);
  expect(result.success).toBe(false);
  if (!result.success)
    expect(result.error.issues.map((issue) => issue.path.join("."))).toContain(
      path,
    );
}

describe("API mode defaults", () => {
  it("keeps every service local and storage disabled without configuration", () => {
    const env = envSchema.parse({});
    expect(env).toMatchObject({
      DATABASE_MODE: "local",
      REDIS_MODE: "local",
      STORAGE_MODE: "off",
      TUNNEL_MODE: "off",
      S3_REGION: "us-east-1",
      DATABASE_POOL_MAX: 10,
      DATABASE_CONNECTION_TIMEOUT_MS: 3000,
      DATABASE_IDLE_TIMEOUT_MS: 30000,
      DATABASE_STATEMENT_TIMEOUT_MS: 10000,
      REDIS_CONNECT_TIMEOUT_MS: 3000,
      REDIS_COMMAND_TIMEOUT_MS: 1000,
    });
    expect(env.REDIS_STRICT_MODE).toBeUndefined();
    expect(env.S3_ENDPOINT).toBeUndefined();
    expect(env.S3_FORCE_PATH_STYLE).toBeUndefined();
  });

  it("treats blank optional variables as absent", () => {
    const env = envSchema.parse({
      REDIS_STRICT_MODE: "",
      S3_FORCE_PATH_STYLE: "",
      S3_ENDPOINT: "",
    });
    expect(env.REDIS_STRICT_MODE).toBeUndefined();
    expect(env.S3_FORCE_PATH_STYLE).toBeUndefined();
    expect(env.S3_ENDPOINT).toBeUndefined();
  });

  it("rejects values outside each mode enum", () => {
    expectRejected({ DATABASE_MODE: "cloud" }, "DATABASE_MODE");
    expectRejected({ REDIS_MODE: "managed" }, "REDIS_MODE");
    expectRejected({ STORAGE_MODE: "remote" }, "STORAGE_MODE");
    expectRejected({ TUNNEL_MODE: "always" }, "TUNNEL_MODE");
  });

  it("bounds numeric timeouts and pool sizes", () => {
    for (const value of ["0", "120001", "1.5"]) {
      expectRejected(
        { REDIS_CONNECT_TIMEOUT_MS: value },
        "REDIS_CONNECT_TIMEOUT_MS",
      );
      expectRejected(
        { REDIS_COMMAND_TIMEOUT_MS: value },
        "REDIS_COMMAND_TIMEOUT_MS",
      );
      expectRejected(
        { DATABASE_CONNECTION_TIMEOUT_MS: value },
        "DATABASE_CONNECTION_TIMEOUT_MS",
      );
    }
    for (const value of ["1", "120000"]) {
      expect(
        envSchema.safeParse({ REDIS_CONNECT_TIMEOUT_MS: value }).success,
      ).toBe(true);
      expect(
        envSchema.safeParse({ REDIS_COMMAND_TIMEOUT_MS: value }).success,
      ).toBe(true);
      expect(
        envSchema.safeParse({ DATABASE_CONNECTION_TIMEOUT_MS: value }).success,
      ).toBe(true);
    }
    expectRejected({ DATABASE_POOL_MAX: "101" }, "DATABASE_POOL_MAX");
    for (const value of ["1", "100"]) {
      expect(envSchema.safeParse({ DATABASE_POOL_MAX: value }).success).toBe(
        true,
      );
    }
    expectRejected(
      { DATABASE_STATEMENT_TIMEOUT_MS: "0" },
      "DATABASE_STATEMENT_TIMEOUT_MS",
    );
    expectRejected(
      { DATABASE_STATEMENT_TIMEOUT_MS: "3600001" },
      "DATABASE_STATEMENT_TIMEOUT_MS",
    );
    expectRejected(
      { DATABASE_IDLE_TIMEOUT_MS: "3600001" },
      "DATABASE_IDLE_TIMEOUT_MS",
    );
    expect(envSchema.safeParse({ DATABASE_IDLE_TIMEOUT_MS: "0" }).success).toBe(
      true,
    );
    expect(
      envSchema.safeParse({ DATABASE_STATEMENT_TIMEOUT_MS: "3600000" }).success,
    ).toBe(true);
  });
});

describe("storage mode gating", () => {
  it("skips bucket and credential rules while storage is off", () => {
    const result = envSchema.safeParse({
      STORAGE_MODE: "off",
      S3_BUCKET: "Bad_Bucket",
      S3_SECRET_ACCESS_KEY: "unpaired",
      S3_SESSION_TOKEN: "orphan",
    });
    expect(result.success).toBe(true);
  });

  it("still validates supplied storage URLs while storage is off", () => {
    expectRejected(
      { STORAGE_MODE: "off", S3_ENDPOINT: "ftp://example.com" },
      "S3_ENDPOINT",
    );
    expectRejected(
      { STORAGE_MODE: "off", S3_PUBLIC_URL: "https://user:pass@example.com" },
      "S3_PUBLIC_URL",
    );
    expectRejected(
      {
        STORAGE_MODE: "off",
        S3_PUBLIC_ENDPOINT: "https://example.com?token=1",
      },
      "S3_PUBLIC_ENDPOINT",
    );
  });

  it("accepts plain HTTP endpoints for local storage only", () => {
    expect(envSchema.safeParse(localBucket).success).toBe(true);
    expectRejected({ ...localBucket, STORAGE_MODE: "external" }, "S3_ENDPOINT");
    expectRejected(
      { STORAGE_MODE: "local", S3_BUCKET: "meetstack" },
      "S3_ENDPOINT",
    );
  });

  it("requires HTTPS endpoints and public URLs for external storage", () => {
    const external = {
      STORAGE_MODE: "external",
      S3_BUCKET: "meetstack",
      S3_ENDPOINT: "https://s3.example.com",
    };
    expect(envSchema.safeParse(external).success).toBe(true);
    expectRejected(
      { ...external, S3_PUBLIC_URL: "http://cdn.example.com" },
      "S3_PUBLIC_URL",
    );
  });

  it("rejects storage URLs with embedded credentials, query or fragment", () => {
    for (const endpoint of [
      "https://user:pass@example.com",
      "https://example.com/path?token=1",
      "https://example.com#fragment",
    ])
      expectRejected({ S3_ENDPOINT: endpoint }, "S3_ENDPOINT");
  });

  it("enforces the bucket naming matrix", () => {
    for (const bucket of [
      "ab",
      "a",
      "a".repeat(64),
      "Bad_Bucket",
      "-invalid",
      "invalid-",
      "invalid.",
    ])
      expectRejected({ ...localBucket, S3_BUCKET: bucket }, "S3_BUCKET");
    for (const bucket of [
      "abc",
      "9lives",
      "meetstack-local",
      "meetstack.dev",
      "a".repeat(63),
    ])
      expect(
        envSchema.safeParse({ ...localBucket, S3_BUCKET: bucket }).success,
      ).toBe(true);
  });

  it("requires access key and secret to be supplied together", () => {
    expectRejected(
      { ...localBucket, S3_ACCESS_KEY_ID: "id" },
      "S3_ACCESS_KEY_ID",
    );
    expectRejected(
      { ...localBucket, S3_SECRET_ACCESS_KEY: "secret" },
      "S3_ACCESS_KEY_ID",
    );
    expectRejected(
      { ...localBucket, S3_SESSION_TOKEN: "token" },
      "S3_SESSION_TOKEN",
    );
    expect(
      envSchema.safeParse({
        ...localBucket,
        S3_ACCESS_KEY_ID: "id",
        S3_SECRET_ACCESS_KEY: "secret",
      }).success,
    ).toBe(true);
    expect(
      envSchema.safeParse({
        ...localBucket,
        S3_ACCESS_KEY_ID: "id",
        S3_SECRET_ACCESS_KEY: "secret",
        S3_SESSION_TOKEN: "token",
      }).success,
    ).toBe(true);
  });
});

describe("connection URL validation", () => {
  it("rejects Redis URLs without a supported scheme", () => {
    for (const url of [
      "localhost:6379",
      "http://localhost:6379",
      "redis://localhost:6379?db=1",
      "redis://localhost:6379#fragment",
      "REDIS://localhost:6379",
    ])
      expectRejected({ REDIS_URL: url }, "REDIS_URL");
  });

  it("accepts Redis URLs with auth, database index and TLS", () => {
    for (const url of [
      "redis://localhost:6379",
      "redis://:password@localhost:6379/0",
      "redis://localhost:6379/3",
      "rediss://example.com:6380",
    ])
      expect(envSchema.safeParse({ REDIS_URL: url }).success).toBe(true);
    expect(
      envSchema.safeParse({
        REDIS_MODE: "external",
        REDIS_URL: "rediss://example.com:6380",
      }).success,
    ).toBe(true);
  });

  it("rejects non-PostgreSQL database URLs", () => {
    expectRejected({ DATABASE_URL: "mysql://localhost/db" }, "DATABASE_URL");
    expectRejected({ DATABASE_URL: "https://example.com/db" }, "DATABASE_URL");
    expectRejected({ DATABASE_URL: "definitely not a url" }, "DATABASE_URL");
  });
});
