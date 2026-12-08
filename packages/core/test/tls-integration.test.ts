import { describe, expect, it } from "vitest";
import { createDatabase } from "../src/db/client.js";
import { RedisCache } from "../src/cache/redis.js";

describe.skipIf(!process.env.MEETSTACK_TEST_TLS_CA)(
  "Verified TLS connections",
  () => {
    it("requires a trusted PostgreSQL certificate in external mode", async () => {
      const config = {
        mode: "external" as const,
        connectionString: process.env.MEETSTACK_TEST_TLS_DATABASE_URL,
        connectionTimeoutMillis: 1000,
      };
      const trusted = createDatabase({
        ...config,
        ssl: { ca: process.env.MEETSTACK_TEST_TLS_CA },
      });
      const untrusted = createDatabase(config);
      try {
        expect(await trusted.checkDbHealth()).toBe(true);
        expect(await untrusted.checkDbHealth()).toBe(false);
      } finally {
        await trusted.close();
        await untrusted.close();
      }
    });

    it("authenticates Redis over verified TLS and rejects an untrusted certificate", async () => {
      const config = {
        url: process.env.MEETSTACK_TEST_TLS_REDIS_URL,
        strictMode: true,
        connectTimeout: 500,
        commandTimeout: 500,
      };
      const trusted = new RedisCache({
        ...config,
        tls: { ca: process.env.MEETSTACK_TEST_TLS_CA },
      });
      const untrusted = new RedisCache(config);
      try {
        expect(await trusted.checkHealth(2000)).toBe(true);
        expect((await trusted.rateLimit("tls-test", 1, 60)).allowed).toBe(true);
        expect(await untrusted.checkHealth(700)).toBe(false);
        await expect(untrusted.rateLimit("tls-test", 1, 60)).rejects.toThrow(
          "Redis unavailable",
        );
      } finally {
        trusted.close();
        untrusted.close();
      }
    });
  },
);
