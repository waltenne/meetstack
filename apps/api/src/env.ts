import { z } from "zod";

const emptyToUndefined = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

export const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  HOST: z.string().default("0.0.0.0"),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  DATABASE_URL: z
    .preprocess(emptyToUndefined, z.string().optional())
    .describe("PostgreSQL connection string"),
  REDIS_URL: z
    .preprocess(emptyToUndefined, z.string().optional())
    .describe("Redis connection string"),
  PUBLIC_URL: z
    .preprocess(emptyToUndefined, z.string().url().optional())
    .describe("Canonical public base URL (e.g. https://meetstack.example.com)"),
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
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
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
