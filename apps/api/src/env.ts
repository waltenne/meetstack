import { z } from "zod";
import {
  databaseEnvShape,
  databaseOptionsFromEnv,
  validateRedisConnectionUrl,
} from "@meetstack/core/server";

const emptyToUndefined = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

const optionalText = z.preprocess(emptyToUndefined, z.string().optional());
const optionalBoolean = z.preprocess(
  emptyToUndefined,
  z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
);

export const envSchema = z
  .object({
    ...databaseEnvShape,
    PORT: z.coerce.number().int().positive().default(3001),
    HOST: z.string().default("0.0.0.0"),
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
    REDIS_MODE: z.enum(["local", "external"]).default("local"),
    REDIS_STRICT_MODE: optionalBoolean,
    REDIS_TLS_CA: optionalText,
    REDIS_CONNECT_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1)
      .max(120000)
      .default(3000),
    REDIS_COMMAND_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1)
      .max(120000)
      .default(1000),
    STORAGE_MODE: z.enum(["off", "local", "external"]).default("off"),
    S3_ENDPOINT: optionalText,
    S3_REGION: z.string().min(1).default("us-east-1"),
    S3_BUCKET: optionalText,
    S3_ACCESS_KEY_ID: optionalText,
    S3_SECRET_ACCESS_KEY: optionalText,
    S3_SESSION_TOKEN: optionalText,
    S3_FORCE_PATH_STYLE: optionalBoolean,
    S3_PUBLIC_URL: optionalText,
    S3_PUBLIC_ENDPOINT: optionalText,
    REDIS_URL: z
      .preprocess(emptyToUndefined, z.string().optional())
      .describe("Redis connection string"),
    PUBLIC_URL: z
      .preprocess(emptyToUndefined, z.string().url().optional())
      .describe(
        "Canonical public base URL (e.g. https://meetstack.example.com)",
      ),
    LAN_URL: z
      .preprocess(emptyToUndefined, z.string().url().optional())
      .describe("Private LAN base URL for participants on same local network"),
    TUNNEL_MODE: z.enum(["auto", "quick", "named", "off"]).default("off"),
    TUNNEL_TOKEN: z
      .preprocess(emptyToUndefined, z.string().optional())
      .describe("Cloudflare Tunnel named tunnel token"),
    TUNNEL_URL: z
      .preprocess(emptyToUndefined, z.string().url().optional())
      .describe("Cloudflare tunnel assigned public URL"),
    CORS_ORIGIN: z.string().default("*"),
  })
  .superRefine((env, context) => {
    const invalid = (path: string, message: string) =>
      context.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    try {
      databaseOptionsFromEnv(env);
    } catch {
      invalid("DATABASE_URL", "Invalid database configuration");
    }
    if (env.REDIS_URL) {
      try {
        validateRedisConnectionUrl(
          env.REDIS_URL,
          env.REDIS_MODE === "external",
        );
      } catch {
        invalid("REDIS_URL", "Invalid Redis URL");
      }
    }
    if (
      (env.REDIS_MODE === "external" || env.REDIS_STRICT_MODE) &&
      !env.REDIS_URL
    )
      invalid("REDIS_URL", "Redis connection required");
    if (env.REDIS_MODE === "external" && env.REDIS_STRICT_MODE === false)
      invalid("REDIS_STRICT_MODE", "External Redis requires strict mode");
    for (const field of [
      "S3_ENDPOINT",
      "S3_PUBLIC_URL",
      "S3_PUBLIC_ENDPOINT",
    ] as const) {
      if (!env[field]) continue;
      try {
        const url = new URL(env[field]);
        if (
          !["http:", "https:"].includes(url.protocol) ||
          url.username ||
          url.password ||
          url.search ||
          url.hash
        )
          invalid(field, "Invalid storage URL");
        if (env.STORAGE_MODE === "external" && url.protocol !== "https:")
          invalid(field, "External storage requires HTTPS");
      } catch {
        invalid(field, "Invalid storage URL");
      }
    }
    if (env.STORAGE_MODE !== "off") {
      if (
        !env.S3_BUCKET ||
        !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(env.S3_BUCKET)
      )
        invalid("S3_BUCKET", "Valid bucket required");
      if (env.STORAGE_MODE === "local" && !env.S3_ENDPOINT)
        invalid("S3_ENDPOINT", "Local storage requires endpoint");
      if (Boolean(env.S3_ACCESS_KEY_ID) !== Boolean(env.S3_SECRET_ACCESS_KEY))
        invalid("S3_ACCESS_KEY_ID", "Storage credentials must be paired");
      if (env.S3_SESSION_TOKEN && !env.S3_ACCESS_KEY_ID)
        invalid(
          "S3_SESSION_TOKEN",
          "Session token requires explicit credentials",
        );
    }
  });

export type EnvConfig = z.infer<typeof envSchema>;

let cachedEnv: EnvConfig | null = null;

export function validateEnv(
  customEnv?: Record<string, string | undefined>,
): EnvConfig {
  const source = customEnv || process.env;
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const errorDetails = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: invalid configuration`)
      .join("\n");
    const errorMessage = `[MeetStack API] Environment validation failed:\n${errorDetails}\nPlease check your .env configuration.`;
    console.error(errorMessage);
    throw new Error(errorMessage);
  }

  cachedEnv = result.data;
  return result.data;
}

export function getEnv(): EnvConfig {
  if (!cachedEnv) {
    return validateEnv();
  }
  return cachedEnv;
}
