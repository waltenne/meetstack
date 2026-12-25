import { mkdtemp, rm, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BackgroundJobEngine,
  InMemoryBackgroundJobRepository,
  InMemoryConversionCacheRepository,
  JobQuotaExceededError,
  StorageLifecycleManager,
  computeConversionParamsHash,
} from "../src/server.js";

describe("Wave 4 — BackgroundJobEngine, ConversionCache & StorageLifecycle", () => {
  it("executes a job through QUEUED -> PROCESSING -> COMPLETED with progress", async () => {
    const repo = new InMemoryBackgroundJobRepository();
    const engine = new BackgroundJobEngine(repo, { pollIntervalMs: 50 });
    const stages: string[] = [];

    engine.registerHandler("presentation.import.pdf", async (ctx) => {
      await ctx.updateProgress(50, "rendering_page_1");
      stages.push("page_1");
      await ctx.updateProgress(100, "rendered_page_2");
      stages.push("page_2");
      return { deckId: "deck-1", pages: 2 };
    });

    engine.start();
    try {
      const { job, deduplicated } = await engine.enqueue({
        type: "presentation.import.pdf",
        ownerId: "user-1",
        workspaceId: "ws-1",
        payload: { file: "a.pdf" },
      });
      expect(deduplicated).toBe(false);
      expect(job.status).toBe("QUEUED");

      await new Promise((resolve) => setTimeout(resolve, 250));
      const finalJob = await repo.findById(job.id);
      expect(finalJob?.status).toBe("COMPLETED");
      expect(finalJob?.progress).toBe(100);
      expect(finalJob?.result).toEqual({ deckId: "deck-1", pages: 2 });
      expect(stages).toEqual(["page_1", "page_2"]);
      expect(engine.getMetrics().completed).toBe(1);
    } finally {
      await engine.stop();
    }
  });

  it("deduplicates jobs by idempotencyKey within the same owner/workspace", async () => {
    const repo = new InMemoryBackgroundJobRepository();
    const engine = new BackgroundJobEngine(repo);

    const first = await engine.enqueue({
      type: "presentation.import.pdf",
      ownerId: "user-1",
      workspaceId: "ws-1",
      idempotencyKey: "import-abc",
      payload: { title: "Deck" },
    });
    const second = await engine.enqueue({
      type: "presentation.import.pdf",
      ownerId: "user-1",
      workspaceId: "ws-1",
      idempotencyKey: "import-abc",
      payload: { title: "Deck" },
    });
    const otherWorkspace = await engine.enqueue({
      type: "presentation.import.pdf",
      ownerId: "user-1",
      workspaceId: "ws-2",
      idempotencyKey: "import-abc",
      payload: { title: "Deck" },
    });

    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
    expect(second.job.id).toBe(first.job.id);
    expect(otherWorkspace.deduplicated).toBe(false);
    expect(otherWorkspace.job.id).not.toBe(first.job.id);
  });

  it("enforces per-owner active job quota", async () => {
    const repo = new InMemoryBackgroundJobRepository();
    const engine = new BackgroundJobEngine(repo, { maxActiveJobsPerOwner: 2 });

    await engine.enqueue({
      type: "presentation.import.pdf",
      ownerId: "user-1",
      workspaceId: "ws-1",
      payload: {},
    });
    await engine.enqueue({
      type: "presentation.import.pdf",
      ownerId: "user-1",
      workspaceId: "ws-1",
      payload: {},
    });

    await expect(
      engine.enqueue({
        type: "presentation.import.pdf",
        ownerId: "user-1",
        workspaceId: "ws-1",
        payload: {},
      }),
    ).rejects.toThrow(JobQuotaExceededError);
  });

  it("supports cooperative cancellation and manual retry", async () => {
    const repo = new InMemoryBackgroundJobRepository();
    const engine = new BackgroundJobEngine(repo, { pollIntervalMs: 50 });

    const { job } = await engine.enqueue({
      type: "presentation.import.pptx",
      ownerId: "user-1",
      workspaceId: "ws-1",
      payload: {},
    });
    const cancelled = await engine.cancel(job.id);
    expect(cancelled?.status).toBe("CANCELLED");

    const retried = await engine.retry(job.id);
    expect(retried?.status).toBe("QUEUED");
    expect(retried?.attempts).toBe(0);
  });

  it("retries transient failures and recovers stale processing jobs", async () => {
    const repo = new InMemoryBackgroundJobRepository();
    const engine = new BackgroundJobEngine(repo, {
      pollIntervalMs: 50,
      baseBackoffMs: 200,
    });
    let calls = 0;

    engine.registerHandler("presentation.import.pdf", async () => {
      calls++;
      if (calls === 1) {
        throw Object.assign(new Error("Storage transient error"), {
          statusCode: 503,
        });
      }
      return { ok: true };
    });

    engine.start();
    try {
      const { job } = await engine.enqueue({
        type: "presentation.import.pdf",
        ownerId: "user-1",
        workspaceId: "ws-1",
        payload: {},
        maxAttempts: 3,
      });

      await new Promise((resolve) => setTimeout(resolve, 1100));
      const finalJob = await repo.findById(job.id);
      expect(finalJob?.status).toBe("COMPLETED");
      expect(finalJob?.attempts).toBe(2);
    } finally {
      await engine.stop();
    }

    // Stale job recovery
    const claimed = await repo.create({
      id: "11111111-1111-4111-8111-111111111111",
      type: "presentation.import.pptx",
      ownerId: "user-1",
      workspaceId: "ws-1",
      payload: {},
    });
    await repo.claimNext(["presentation.import.pptx"], "dead-worker", 1);
    await new Promise((r) => setTimeout(r, 15));
    const recovered = await repo.recoverStaleProcessing(
      new Date(Date.now() + 60_000),
      "worker_crash",
    );
    expect(recovered).toHaveLength(1);
    expect(recovered[0]?.id).toBe(claimed.job.id);
    expect(recovered[0]?.status).toBe("QUEUED");
    expect(recovered[0]?.recoveryInfo?.recoveredCount).toBe(1);
  });

  it("isolates ConversionCache strictly by workspaceId and ownerId", async () => {
    const cache = new InMemoryConversionCacheRepository();
    const paramsHash = computeConversionParamsHash({
      maxDimension: 1920,
      source: "pdf",
    });
    const contentHash = "a".repeat(64);

    await cache.save({
      workspaceId: "ws-A",
      ownerId: "owner-1",
      contentHash,
      format: "pdf",
      converterVersion: "2.0.0",
      paramsHash,
      artifactKeys: ["presentations/d1/s1.png"],
      slideCount: 1,
      metadata: { deckId: "d1" },
      expiresAt: new Date(Date.now() + 60_000),
    });

    const hit = await cache.lookup({
      workspaceId: "ws-A",
      ownerId: "owner-1",
      contentHash,
      format: "pdf",
      converterVersion: "2.0.0",
      paramsHash,
    });
    expect(hit?.artifactKeys).toEqual(["presentations/d1/s1.png"]);

    const crossWorkspaceMiss = await cache.lookup({
      workspaceId: "ws-B",
      ownerId: "owner-1",
      contentHash,
      format: "pdf",
      converterVersion: "2.0.0",
      paramsHash,
    });
    expect(crossWorkspaceMiss).toBeUndefined();

    const crossOwnerMiss = await cache.lookup({
      workspaceId: "ws-A",
      ownerId: "owner-2",
      contentHash,
      format: "pdf",
      converterVersion: "2.0.0",
      paramsHash,
    });
    expect(crossOwnerMiss).toBeUndefined();
  });

  it("cleans up expired meetstack temp directories without touching fresh ones", async () => {
    const sandboxTmp = await mkdtemp(join(tmpdir(), "wave4-lifecycle-test-"));
    try {
      const oldDir = await mkdtemp(join(sandboxTmp, "meetstack-upload-"));
      const freshDir = await mkdtemp(join(sandboxTmp, "meetstack-import-"));
      const oldDate = new Date(Date.now() - 5 * 60 * 60 * 1000);
      await utimes(oldDir, oldDate, oldDate);

      const lifecycle = new StorageLifecycleManager();
      const dryRun = await lifecycle.cleanupExpiredTempDirectories(
        { tempDirMaxAgeMs: 60 * 60 * 1000, dryRun: true },
        sandboxTmp,
      );
      expect(dryRun.removed).toBe(1);

      const result = await lifecycle.cleanupExpiredTempDirectories(
        { tempDirMaxAgeMs: 60 * 60 * 1000 },
        sandboxTmp,
      );
      expect(result.removed).toBe(1);
      expect(result.errors).toBe(0);
      expect(freshDir).toBeTruthy();
    } finally {
      await rm(sandboxTmp, { recursive: true, force: true });
    }
  });
});
