import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import type { S3StorageAdapter } from "@meetstack/core/server";
import type { DocumentConverter } from "@meetstack/module-live-presentations/server";
import { buildServer } from "../src/server.js";

function createFakeStorage() {
  const objects = new Map<string, Buffer>();
  const storage = {
    upload: async (key: string, body: Buffer | Readable) => {
      if (Buffer.isBuffer(body)) {
        objects.set(key, body);
      } else {
        const chunks: Buffer[] = [];
        for await (const chunk of body) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        objects.set(key, Buffer.concat(chunks));
      }
      return { key, etag: '"etag"' };
    },
    download: async (key: string) => {
      const buf = objects.get(key);
      if (!buf) throw new Error("not found");
      return { body: Readable.from([buf]), contentLength: buf.length };
    },
    delete: async (key: string) => {
      objects.delete(key);
    },
    exists: async (key: string) => objects.has(key),
    getStats: () => ({
      bytesUploaded: objects.size * 8,
      bytesDownloaded: 0,
      uploadCount: objects.size,
      downloadCount: 0,
      deleteCount: 0,
      failures: 0,
      abortedTransfers: 0,
    }),
    close: () => {},
  } as unknown as S3StorageAdapter;
  return { storage, objects };
}

function createFakeConverter(): DocumentConverter {
  return {
    async convert(directory, _source, onPage, options) {
      await options?.onProgress?.(0, 2, "inspecting_pages");
      for (let page = 1; page <= 2; page++) {
        const p = join(directory, `page-${page}.png`);
        await writeFile(p, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
        await onPage(p, page);
        await options?.onProgress?.(page, 2, `rendered_page_${page}`);
      }
      return 2;
    },
    getStats: () => ({
      activeProcesses: 0,
      activePdfConversions: 0,
      activePptxConversions: 0,
      totalConversions: 1,
      failedConversions: 0,
      cancelledConversions: 0,
      avgConversionMs: 12,
    }),
  };
}

describe("Wave 4 — Async Presentation Import Jobs, Isolation & Metrics", () => {
  it("returns 202 Accepted for async PDF import, tracks progress, enforces workspace isolation, and exposes metrics", async () => {
    const { storage } = createFakeStorage();
    const app = await buildServer({
      storage,
      documentConverter: createFakeConverter(),
      enableDocs: false,
    });

    try {
      const bootRes = await app.inject({
        method: "POST",
        url: "/api/auth/bootstrap",
        payload: {
          name: "Wave4 Admin",
          email: "wave4-admin@meetstack.local",
          password: "Wave4StrongPassword!123",
        },
      });
      expect(bootRes.statusCode).toBe(201);
      const loginRes = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          email: "wave4-admin@meetstack.local",
          password: "Wave4StrongPassword!123",
        },
        headers: { authorization: `Bearer ${bootRes.json().csrfToken}` },
      });
      expect(loginRes.statusCode).toBe(200);
      const cookie = loginRes.headers["set-cookie"];
      const sessionAuth = {
        cookie: Array.isArray(cookie) ? cookie[0] : (cookie ?? ""),
        "x-csrf-token": loginRes.json().csrfToken as string,
      };
      const authHeaders = {
        ...sessionAuth,
        "x-workspace-id": "ws-alpha",
      };

      const pdfBytes = Buffer.from("%PDF-1.4\n%fake-pdf-content\n%%EOF\n");
      const importRes = await app.inject({
        method: "POST",
        url: "/api/presentations/import?title=Wave4+Deck&async=true",
        headers: {
          ...authHeaders,
          "content-type": "application/pdf",
        },
        payload: pdfBytes,
      });

      expect(importRes.statusCode).toBe(202);
      const accepted = importRes.json();
      expect(accepted.jobId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      );
      expect(accepted.pollUrl).toBe(`/api/jobs/${accepted.jobId}`);
      expect(accepted.cancelUrl).toBe(`/api/jobs/${accepted.jobId}/cancel`);

      // Wait briefly for background job to finish
      await new Promise((r) => setTimeout(r, 350));

      const statusRes = await app.inject({
        method: "GET",
        url: accepted.pollUrl,
        headers: authHeaders,
      });
      expect(statusRes.statusCode).toBe(200);
      const job = statusRes.json();
      expect(job.status).toBe("COMPLETED");
      expect(job.progress).toBe(100);
      expect(job.result?.title).toBe("Wave4 Deck");
      expect(job.result?.hostToken).toBeUndefined();

      // Cross-owner isolation: unauthenticated / different owner must not see the job
      const foreignRes = await app.inject({
        method: "GET",
        url: accepted.pollUrl,
        headers: {
          "x-client-id": "foreign-client-9999",
        },
      });
      expect(foreignRes.statusCode).toBe(401);

      // Metrics endpoint includes Wave 4 metrics
      const metricsRes = await app.inject({
        method: "GET",
        url: "/metrics",
        headers: authHeaders,
      });
      expect(metricsRes.statusCode).toBe(200);
      expect(metricsRes.body).toContain("meetstack_jobs_queued_total");
      expect(metricsRes.body).toContain("meetstack_jobs_completed_total 1");
      expect(metricsRes.body).toContain(
        "meetstack_storage_bytes_uploaded_total",
      );
      expect(metricsRes.body).toContain("meetstack_converter_active_processes");
    } finally {
      await app.close();
    }
  });
});
