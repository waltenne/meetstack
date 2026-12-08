import { describe, expect, it } from "vitest";
import {
  databaseOptionsFromEnv,
  resolveDatabaseConfig,
} from "../src/db/config.js";

describe("database mode resolution", () => {
  it("reports each rejection with a specific reason", () => {
    expect(() =>
      resolveDatabaseConfig({ mode: "cloud" as unknown as "local" }),
    ).toThrow("Invalid database mode");
    expect(() =>
      resolveDatabaseConfig({ connectionString: "mysql://localhost/db" }),
    ).toThrow("Invalid PostgreSQL protocol");
    expect(() =>
      resolveDatabaseConfig({ connectionString: "https://example.com/db" }),
    ).toThrow("Invalid PostgreSQL protocol");
    expect(() =>
      resolveDatabaseConfig({ connectionString: "not a url" }),
    ).toThrow("Invalid PostgreSQL connection configuration");
    expect(() => databaseOptionsFromEnv({ DATABASE_MODE: "external" })).toThrow(
      "External PostgreSQL requires DATABASE_URL",
    );
  });

  it("applies the documented pool defaults", () => {
    expect(resolveDatabaseConfig({})).toMatchObject({
      max: 10,
      connectionTimeoutMillis: 3000,
      idleTimeoutMillis: 30000,
      statement_timeout: 10000,
      keepAlive: true,
    });
    const options = databaseOptionsFromEnv({
      DATABASE_URL: "postgresql://localhost/test",
    });
    expect(options).toMatchObject({
      max: 10,
      connectionTimeoutMillis: 3000,
      idleTimeoutMillis: 30000,
      statement_timeout: 10000,
      keepAlive: true,
    });
    expect(options?.ssl).toBeUndefined();
  });

  it("accepts the outer boundary of every pool setting", () => {
    const options = databaseOptionsFromEnv({
      DATABASE_URL: "postgresql://localhost/test",
      DATABASE_POOL_MAX: "100",
      DATABASE_CONNECTION_TIMEOUT_MS: "120000",
      DATABASE_IDLE_TIMEOUT_MS: "0",
      DATABASE_STATEMENT_TIMEOUT_MS: "3600000",
    });
    expect(options).toMatchObject({
      max: 100,
      connectionTimeoutMillis: 120000,
      idleTimeoutMillis: 0,
      statement_timeout: 3600000,
    });
  });

  it("rejects values past each pool boundary", () => {
    const base = { DATABASE_URL: "postgresql://localhost/test" };
    for (const source of [
      { ...base, DATABASE_POOL_MAX: "101" },
      { ...base, DATABASE_CONNECTION_TIMEOUT_MS: "120001" },
      { ...base, DATABASE_STATEMENT_TIMEOUT_MS: "0" },
      { ...base, DATABASE_STATEMENT_TIMEOUT_MS: "3600001" },
      { ...base, DATABASE_IDLE_TIMEOUT_MS: "3600001" },
    ])
      expect(() => databaseOptionsFromEnv(source)).toThrow();
  });

  it("moves local TLS material into ssl options and strips libpq parameters", () => {
    const options = databaseOptionsFromEnv({
      DATABASE_URL:
        "postgresql://localhost/test?sslmode=require&uselibpqcompat=true&application_name=meetstack",
      DATABASE_SSL_CA: "line1\\nline2",
    });
    expect(options?.ssl).toEqual({
      ca: "line1\nline2",
      rejectUnauthorized: true,
    });
    const url = new URL(options!.connectionString!);
    expect(url.searchParams.has("sslmode")).toBe(false);
    expect(url.searchParams.has("uselibpqcompat")).toBe(false);
    expect(url.searchParams.get("application_name")).toBe("meetstack");
    expect(resolveDatabaseConfig(options!).ssl).toEqual(options?.ssl);
  });

  it("forces verified TLS when resolving an external host", () => {
    const options = resolveDatabaseConfig({
      mode: "external",
      host: "db.example.com",
      port: 5432,
    });
    expect(options.ssl).toEqual({ rejectUnauthorized: true });
    expect(options.max).toBe(10);
  });
});
