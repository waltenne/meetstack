import type { PoolConfig } from "pg";
import { z } from "zod";

const optionalText = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().optional(),
);
export const databaseEnvShape = {
  DATABASE_MODE: z.enum(["local", "external"]).default("local"),
  DATABASE_URL: optionalText,
  DATABASE_SSL_CA: optionalText,
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DATABASE_CONNECTION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1)
    .max(120000)
    .default(3000),
  DATABASE_IDLE_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(0)
    .max(3600000)
    .default(30000),
  DATABASE_STATEMENT_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1)
    .max(3600000)
    .default(10000),
};

export interface DatabaseOptions extends PoolConfig {
  mode?: "local" | "external";
}

export function resolveDatabaseConfig(config: DatabaseOptions): PoolConfig {
  const { mode = "local", ...options } = config;
  if (mode !== "local" && mode !== "external")
    throw new Error("Invalid database mode");
  if (options.connectionString) {
    let url: URL;
    try {
      url = new URL(options.connectionString);
    } catch {
      throw new Error("Invalid PostgreSQL connection configuration");
    }
    if (!["postgres:", "postgresql:"].includes(url.protocol))
      throw new Error("Invalid PostgreSQL protocol");
    if (
      mode === "external" ||
      (typeof options.ssl === "object" && options.ssl !== null)
    ) {
      if (
        mode === "external" &&
        (url.searchParams.get("ssl") === "false" ||
          ["disable", "no-verify", "allow", "prefer"].includes(
            url.searchParams.get("sslmode") ?? "",
          ))
      )
        throw new Error("External PostgreSQL requires verified TLS");
      if (
        ["sslcert", "sslkey", "sslrootcert"].some((key) =>
          url.searchParams.has(key),
        )
      )
        throw new Error(
          "Configure PostgreSQL certificates through ssl options",
        );
      for (const key of ["ssl", "sslmode", "uselibpqcompat"])
        url.searchParams.delete(key);
      options.connectionString = url.toString();
    }
  }
  if (mode === "external") {
    if (!options.connectionString && !options.host)
      throw new Error("External PostgreSQL requires a connection");
    if (
      options.ssl === false ||
      (typeof options.ssl === "object" &&
        options.ssl?.rejectUnauthorized === false)
    )
      throw new Error("External PostgreSQL requires verified TLS");
    options.ssl = {
      ...(typeof options.ssl === "object" ? options.ssl : {}),
      rejectUnauthorized: true,
    };
  }
  return {
    max: 10,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 30000,
    statement_timeout: 10000,
    idle_in_transaction_session_timeout: 30000,
    query_timeout: 15000,
    lock_timeout: 5000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
    ...options,
  };
}

export function databaseOptionsFromEnv(
  source: Record<string, unknown>,
): DatabaseOptions | undefined {
  const env = z.object(databaseEnvShape).parse(source);
  if (!env.DATABASE_URL) {
    if (env.DATABASE_MODE === "external")
      throw new Error("External PostgreSQL requires DATABASE_URL");
    return undefined;
  }
  return resolveDatabaseConfig({
    mode: env.DATABASE_MODE,
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX,
    connectionTimeoutMillis: env.DATABASE_CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: env.DATABASE_IDLE_TIMEOUT_MS,
    statement_timeout: env.DATABASE_STATEMENT_TIMEOUT_MS,
    ...(env.DATABASE_SSL_CA
      ? {
          ssl: {
            ca: env.DATABASE_SSL_CA.replaceAll("\\n", "\n"),
            rejectUnauthorized: true,
          },
        }
      : {}),
  });
}
