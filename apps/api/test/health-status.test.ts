import { describe, expect, it, vi } from "vitest";
import { S3StorageAdapter } from "@meetstack/core/server";
import { buildServer } from "../src/server.js";

describe("Health endpoint status reporting", () => {
  it("reports in-memory services and disabled storage by default", async () => {
    const app = buildServer();
    try {
      const response = await app.inject("/health");
      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body).toMatchObject({
        status: "ok",
        service: "meetstack-api",
        version: "0.1.0",
        database: "in-memory",
        redis: "in-memory",
        storage: "off",
      });
      expect(typeof body.uptime).toBe("number");
      expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    } finally {
      await app.close();
    }
  });

  it("downgrades to degraded when the database check fails", async () => {
    for (const dbHealthCheck of [
      async () => false,
      async () => {
        throw new Error("connect ECONNREFUSED 10.0.0.5:5432");
      },
    ]) {
      const app = buildServer({
        dbHealthCheck,
        redisHealthCheck: async () => true,
      });
      try {
        const response = await app.inject("/health");
        expect(response.statusCode).toBe(200);
        expect(response.json()).toMatchObject({
          status: "degraded",
          database: "unavailable",
          redis: "healthy",
        });
        expect(response.body).not.toContain("10.0.0.5");
        expect(response.body).not.toContain("ECONNREFUSED");
      } finally {
        await app.close();
      }
    }
  });

  it("downgrades to degraded when the Redis check throws", async () => {
    const app = buildServer({
      redisHealthCheck: async () => {
        throw new Error("redis password rotated: s3cr3t");
      },
    });
    try {
      const response = await app.inject("/health");
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        status: "degraded",
        database: "in-memory",
        redis: "unavailable",
      });
      expect(response.body).not.toContain("s3cr3t");
    } finally {
      await app.close();
    }
  });

  it("reports ok only when every configured dependency responds", async () => {
    const storage = new S3StorageAdapter({
      region: "us-east-1",
      bucket: "test-bucket",
    });
    const ensureBucket = vi
      .spyOn(storage, "ensureBucket")
      .mockResolvedValue(undefined);
    const app = buildServer({
      dbHealthCheck: async () => true,
      redisHealthCheck: async () => true,
      storage,
    });
    try {
      const response = await app.inject("/health");
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        status: "ok",
        database: "healthy",
        redis: "healthy",
        storage: "healthy",
      });
      expect(ensureBucket).toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });
});
