import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BackgroundJobEngine,
  PostgresBackgroundJobRepository,
  PostgresConversionCacheRepository,
  S3StorageAdapter,
  StorageLifecycleManager,
  createDatabase,
  databaseOptionsFromEnv,
} from "@meetstack/core/server";

const DATABASE_URL =
  process.env.MEETSTACK_TEST_DATABASE_URL || process.env.DATABASE_URL;
const S3_ENDPOINT =
  process.env.MEETSTACK_TEST_S3_ENDPOINT || process.env.S3_ENDPOINT;
const S3_BUCKET =
  process.env.MEETSTACK_TEST_S3_BUCKET ||
  process.env.S3_BUCKET ||
  "meetstack-wave4b-test";
const S3_ACCESS_KEY_ID =
  process.env.MEETSTACK_TEST_S3_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY_ID;
const S3_SECRET_ACCESS_KEY =
  process.env.MEETSTACK_TEST_S3_SECRET_ACCESS_KEY ||
  process.env.S3_SECRET_ACCESS_KEY;

const hasRealInfra = Boolean(
  DATABASE_URL &&
  S3_ENDPOINT &&
  S3_BUCKET &&
  S3_ACCESS_KEY_ID &&
  S3_SECRET_ACCESS_KEY,
);

describe.skipIf(!hasRealInfra)(
  "Wave 4B — Durable Jobs & RustFS Staging (Real PostgreSQL 16 + RustFS)",
  () => {
    it("applies Migration 0014 idempotently, enforces leasing/fencing, recovers across restarts, and protects active staging objects", async () => {
      const dbOpts = databaseOptionsFromEnv({
        DATABASE_URL: DATABASE_URL!,
        DATABASE_MODE: "local",
      });
      const database = createDatabase(dbOpts!);
      const storage = new S3StorageAdapter({
        bucket: S3_BUCKET!,
        region: process.env.S3_REGION || "us-east-1",
        endpoint: S3_ENDPOINT!,
        forcePathStyle: true,
        credentials: {
          accessKeyId: S3_ACCESS_KEY_ID!,
          secretAccessKey: S3_SECRET_ACCESS_KEY!,
        },
      });

      try {
        await storage.ensureBucket({ createIfMissing: true });

        // 1. Validate Migration 0014 idempotent execution
        const migrationSql = await readFile(
          resolve(
            process.cwd(),
            "../../packages/core/drizzle/0014_wave4_durable_background_jobs.sql",
          ),
          "utf8",
        );
        const statements = migrationSql
          .split("--> statement-breakpoint")
          .map((s) => s.trim())
          .filter(Boolean);
        for (const stmt of statements) {
          await database.pool.query(stmt);
        }
        // Re-execute to prove idempotency
        for (const stmt of statements) {
          await database.pool.query(stmt);
        }

        const jobRepo = new PostgresBackgroundJobRepository(database.db);
        const cacheRepo = new PostgresConversionCacheRepository(database.db);
        const ownerId = `test-owner-${randomUUID().slice(0, 8)}`;
        const workspaceId = "default";

        // 2. Stage object in RustFS and enqueue durable job
        const stagingKey = `staging/jobs/test/${ownerId}/${randomUUID()}/source.pdf`;
        const samplePdf = Buffer.from("%PDF-1.4\n%%EOF\n");
        await storage.upload(stagingKey, samplePdf, {
          contentType: "application/pdf",
          contentLength: samplePdf.length,
          metadata: { ownerId, workspaceId },
        });

        const { job } = await jobRepo.create({
          id: randomUUID(),
          type: "presentation.import.pdf",
          ownerId,
          workspaceId,
          idempotencyKey: `idem-${randomUUID()}`,
          payload: { stagingKey, title: "Durable Test Deck" },
          maxAttempts: 3,
        });
        expect(job.status).toBe("QUEUED");

        // 3. Active staging key is protected by repository & StorageLifecycleManager
        const activeKeys = await jobRepo.listActiveStagingKeys();
        expect(activeKeys.has(stagingKey)).toBe(true);

        const lifecycle = new StorageLifecycleManager(storage);
        const dryReport = await lifecycle.runMaintenance(activeKeys, {
          dryRun: true,
          stagingMaxAgeMs: 0,
        });
        expect(dryReport.dryRun).toBe(true);
        expect(dryReport.skippedReferencedObjects).toBeGreaterThanOrEqual(1);

        // 4. Two concurrent workers claim with FOR UPDATE SKIP LOCKED — only one wins
        const [claimA, claimB] = await Promise.all([
          jobRepo.claimNext(["presentation.import.pdf"], "worker-A", 2000),
          jobRepo.claimNext(["presentation.import.pdf"], "worker-B", 2000),
        ]);
        const claimed = [claimA, claimB].filter(Boolean);
        expect(claimed.length).toBe(1);
        const winner = claimed[0]!;
        expect(winner.leaseToken).toBeTruthy();

        // 5. Healthy active job with valid lease is NOT recovered as stale
        const notRecovered = await jobRepo.recoverStaleProcessing(
          new Date(Date.now() - 60_000),
          "health_check",
        );
        expect(notRecovered.some((j) => j.id === winner.id)).toBe(false);

        // 6. Simulate worker crash: expire lease in DB and recover
        await database.pool.query(
          `UPDATE background_jobs SET lease_expires_at = NOW() - INTERVAL '5 seconds' WHERE id = $1`,
          [winner.id],
        );
        const recovered = await jobRepo.recoverStaleProcessing(
          new Date(),
          "crash_recovery_test",
        );
        expect(
          recovered.some((j) => j.id === winner.id && j.status === "QUEUED"),
        ).toBe(true);

        // 7. Old worker fencing: stale leaseToken cannot complete the recovered job
        const fenced = await jobRepo.markCompleted(
          winner.id,
          { deckId: "stale" },
          winner.leaseToken,
        );
        expect(fenced).toBeUndefined();

        // 8. New worker claims, downloads from RustFS, and completes
        const engine = new BackgroundJobEngine(jobRepo, {
          workerId: "worker-recovery",
          pollIntervalMs: 50,
          leaseDurationMs: 10_000,
        });
        engine.registerHandler("presentation.import.pdf", async (ctx) => {
          const obj = await storage.download(
            String(ctx.job.payload.stagingKey),
          );
          expect(obj).toBeDefined();
          return { deckId: "recovered-deck", slideCount: 1 };
        });
        engine.start();
        for (let i = 0; i < 40; i++) {
          const current = await jobRepo.findById(job.id);
          if (current?.status === "COMPLETED") break;
          await new Promise((r) => setTimeout(r, 100));
        }
        await engine.stop();

        const finalJob = await jobRepo.findById(job.id);
        expect(finalJob?.status).toBe("COMPLETED");
        expect(finalJob?.result?.deckId).toBe("recovered-deck");

        // 9. Cancel & Retry verification on durable PostgreSQL repository
        const { job: cancelJob } = await jobRepo.create({
          id: randomUUID(),
          type: "presentation.import.pdf",
          ownerId,
          workspaceId,
          payload: { stagingKey, title: "Cancel & Retry Test" },
          maxAttempts: 2,
        });
        const cancelled = await jobRepo.requestCancel(cancelJob.id);
        expect(cancelled?.status).toBe("CANCELLED");
        const retried = await jobRepo.requeueForRetry(cancelJob.id);
        expect(retried?.status).toBe("QUEUED");
        await database.pool.query(`DELETE FROM background_jobs WHERE id = $1`, [
          cancelJob.id,
        ]);

        // 10. Conversion cache persistence check
        const contentHash = "a".repeat(64);
        const paramsHash = "b".repeat(64);
        await cacheRepo.save({
          workspaceId,
          ownerId,
          contentHash,
          format: "pdf",
          converterVersion: "2.0.0",
          paramsHash,
          artifactKeys: ["presentations/test/slide-1.png"],
          slideCount: 1,
          metadata: { deckId: "recovered-deck" },
          expiresAt: new Date(Date.now() + 60_000),
        });
        const cached = await cacheRepo.lookup({
          workspaceId,
          ownerId,
          contentHash,
          format: "pdf",
          converterVersion: "2.0.0",
          paramsHash,
        });
        expect(cached?.slideCount).toBe(1);

        // Cleanup test artifacts
        await storage.delete(stagingKey).catch(() => {});
        await database.pool.query(`DELETE FROM background_jobs WHERE id = $1`, [
          job.id,
        ]);
      } finally {
        storage.close();
        await database.close();
      }
    });
  },
);
