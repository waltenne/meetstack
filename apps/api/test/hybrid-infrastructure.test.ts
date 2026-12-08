import { describe, expect, it, vi } from "vitest";
import { RedisCache, S3StorageAdapter } from "@meetstack/core/server";
import { buildServer } from "../src/server.js";

describe("Hybrid infrastructure integration", () => {
  it("returns 503 for critical requests when strict Redis is offline", async () => {
    const cache = new RedisCache({
      url: "redis://127.0.0.1:1",
      strictMode: true,
    });
    const app = buildServer({ cache });
    try {
      const response = await app.inject({
        method: "POST",
        url: "/api/raffle/sessions",
        payload: { title: "Test" },
      });
      expect(response.statusCode).toBe(503);
      expect(response.body).not.toMatch(
        /127\.0\.0\.1|RedisUnavailableError|stack/,
      );
    } finally {
      await app.close();
    }
  });

  it("reports storage and Redis readiness without exposing provider details", async () => {
    const storage = new S3StorageAdapter({
      region: "us-east-1",
      bucket: "test-bucket",
    });
    const health = vi
      .spyOn(storage, "ensureBucket")
      .mockResolvedValue(undefined);
    const close = vi.spyOn(storage, "close");
    const app = buildServer({ storage, redisHealthCheck: async () => false });
    try {
      expect(app.storage).toBe(storage);
      const response = await app.inject("/health");
      expect(response.json()).toMatchObject({
        redis: "unavailable",
        storage: "healthy",
        status: "degraded",
      });
      health.mockRejectedValue(new Error("sensitive upstream value"));
      const failed = await app.inject("/health");
      expect(failed.json().storage).toBe("unavailable");
      expect(failed.body).not.toContain("sensitive");
    } finally {
      await app.close();
    }
    expect(close).toHaveBeenCalledOnce();
  });
});
