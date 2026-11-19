import { describe, it, expect } from "vitest";
import { validateEnv } from "../src/env.js";

describe("API Environment Validation", () => {
  it("uses sensible defaults when optional env vars are omitted", () => {
    const config = validateEnv({
      NODE_ENV: "test",
    });

    expect(config.PORT).toBe(3001);
    expect(config.HOST).toBe("0.0.0.0");
    expect(config.NODE_ENV).toBe("test");
    expect(config.TUNNEL_MODE).toBe("auto");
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
