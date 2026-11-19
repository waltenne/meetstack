import { describe, expect, it } from "vitest";
import {
  databaseOptionsFromEnv,
  resolveDatabaseConfig,
} from "../src/db/config.js";

describe("PostgreSQL hybrid configuration", () => {
  it("preserves optional local mode and advanced pool parameters", () => {
    expect(databaseOptionsFromEnv({})).toBeUndefined();
    const options = databaseOptionsFromEnv({
      DATABASE_URL: "postgresql://localhost/test",
      DATABASE_POOL_MAX: "4",
      DATABASE_CONNECTION_TIMEOUT_MS: "4500",
      DATABASE_STATEMENT_TIMEOUT_MS: "9000",
    });
    expect(options).toMatchObject({
      max: 4,
      connectionTimeoutMillis: 4500,
      statement_timeout: 9000,
    });
    expect(options?.ssl).toBeUndefined();
    expect(
      resolveDatabaseConfig({ maxUses: 100, application_name: "test" }),
    ).toMatchObject({ maxUses: 100, application_name: "test" });
  });

  it("enforces certificate verification despite provider URL SSL parameters", () => {
    const options = databaseOptionsFromEnv({
      DATABASE_MODE: "external",
      DATABASE_URL:
        "postgresql://example.com/test?sslmode=require&application_name=test",
      DATABASE_SSL_CA: "test\\nca",
    });
    expect(options?.ssl).toEqual({ ca: "test\nca", rejectUnauthorized: true });
    expect(options?.connectionString).not.toContain("sslmode");
    expect(options?.connectionString).toContain("application_name=test");
    expect(resolveDatabaseConfig(options!).ssl).toEqual(options?.ssl);
  });

  it("rejects missing connections, malformed protocols and TLS downgrades", () => {
    expect(() =>
      databaseOptionsFromEnv({ DATABASE_MODE: "external" }),
    ).toThrow();
    for (const connectionString of [
      "broken",
      "https://example.com",
      "postgresql://example.com/db?sslmode=disable",
      "postgresql://example.com/db?ssl=false",
      "postgresql://example.com/db?sslrootcert=path",
    ]) {
      expect(() =>
        resolveDatabaseConfig({ mode: "external", connectionString }),
      ).toThrow();
    }
    expect(() =>
      resolveDatabaseConfig({
        mode: "external",
        host: "example.com",
        ssl: false,
      }),
    ).toThrow();
    expect(() =>
      resolveDatabaseConfig({
        mode: "external",
        host: "example.com",
        ssl: { rejectUnauthorized: false },
      }),
    ).toThrow();
    expect(() => databaseOptionsFromEnv({ DATABASE_POOL_MAX: "0" })).toThrow();
  });
});
