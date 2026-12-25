import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import type {
  BackgroundJobError,
  BackgroundJobProgressEvent,
  BackgroundJobType,
} from "@meetstack/contracts";
import type {
  BackgroundJobRepository,
  StoredBackgroundJob,
} from "./job-repository.js";

export interface JobExecutionContext {
  job: StoredBackgroundJob;
  signal: AbortSignal;
  updateProgress: (
    progress: number | null,
    currentStage: string | null,
  ) => Promise<void>;
}

export type JobHandler = (
  ctx: JobExecutionContext,
) => Promise<Record<string, unknown>>;

export interface BackgroundJobEngineConfig {
  workerId?: string;
  pollIntervalMs?: number;
  globalConcurrency?: number;
  concurrencyByType?: Partial<Record<BackgroundJobType, number>>;
  maxActiveJobsPerOwner?: number;
  defaultTimeoutMs?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  staleProcessingMs?: number;
  leaseDurationMs?: number;
  heartbeatIntervalMs?: number;
  recoveryIntervalMs?: number;
  onError?: (context: {
    operation: string;
    jobId?: string;
    error: unknown;
  }) => void;
}

export interface BackgroundJobEngineMetrics {
  queued: number;
  processing: number;
  completed: number;
  failed: number;
  cancelled: number;
  retries: number;
  deduplicated: number;
  activeConcurrency: number;
  avgWaitMs: number;
  avgProcessingMs: number;
  recovered: number;
  recoveryFailures: number;
  pollErrors: number;
  leaseExpirations: number;
  heartbeatFailures: number;
  running: boolean;
}

export class JobQuotaExceededError extends Error {
  readonly statusCode = 429;
  constructor() {
    super("Limite de jobs ativos excedido para este usuário/workspace");
  }
}

export class BackgroundJobEngine extends EventEmitter {
  private readonly workerId: string;
  private readonly pollIntervalMs: number;
  private readonly globalConcurrency: number;
  private readonly concurrencyByType: Partial<
    Record<BackgroundJobType, number>
  >;
  private readonly maxActiveJobsPerOwner: number;
  private readonly defaultTimeoutMs: number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly staleProcessingMs: number;
  private readonly leaseDurationMs: number;
  private readonly heartbeatIntervalMs: number;
  private readonly recoveryIntervalMs: number;
  private readonly onError?: (context: {
    operation: string;
    jobId?: string;
    error: unknown;
  }) => void;

  private readonly handlers = new Map<BackgroundJobType, JobHandler>();
  private readonly activeByType = new Map<BackgroundJobType, number>();
  private readonly activeControllers = new Map<string, AbortController>();
  private readonly activePromises = new Set<Promise<void>>();

  private timer: NodeJS.Timeout | null = null;
  private recoveryTimer: NodeJS.Timeout | null = null;
  private running = false;
  private shuttingDown = false;
  private polling = false;

  private metrics = {
    queued: 0,
    completed: 0,
    failed: 0,
    cancelled: 0,
    retries: 0,
    deduplicated: 0,
    totalWaitMs: 0,
    waitSamples: 0,
    totalProcessingMs: 0,
    processingSamples: 0,
    recovered: 0,
    recoveryFailures: 0,
    pollErrors: 0,
    leaseExpirations: 0,
    heartbeatFailures: 0,
  };

  constructor(
    public readonly repository: BackgroundJobRepository,
    config: BackgroundJobEngineConfig = {},
  ) {
    super();
    this.workerId = config.workerId ?? `worker-${randomUUID().slice(0, 8)}`;
    this.pollIntervalMs = Math.max(50, config.pollIntervalMs ?? 250);
    this.globalConcurrency = Math.max(1, config.globalConcurrency ?? 4);
    this.concurrencyByType = {
      "presentation.import.pdf": 2,
      "presentation.import.pptx": 1,
      "presentation.import.slidev": 2,
      "presentation.import.external": 2,
      "storage.cleanup": 1,
      "export.report": 2,
      ...config.concurrencyByType,
    };
    this.maxActiveJobsPerOwner = Math.max(1, config.maxActiveJobsPerOwner ?? 5);
    this.defaultTimeoutMs = Math.max(
      10_000,
      config.defaultTimeoutMs ?? 300_000,
    );
    this.baseBackoffMs = Math.max(200, config.baseBackoffMs ?? 2_000);
    this.maxBackoffMs = Math.max(1_000, config.maxBackoffMs ?? 60_000);
    this.staleProcessingMs = Math.max(
      30_000,
      config.staleProcessingMs ?? 360_000,
    );
    this.leaseDurationMs = Math.max(5_000, config.leaseDurationMs ?? 30_000);
    this.heartbeatIntervalMs = Math.max(
      1_000,
      config.heartbeatIntervalMs ?? Math.floor(this.leaseDurationMs / 3),
    );
    this.recoveryIntervalMs = Math.max(
      5_000,
      config.recoveryIntervalMs ?? 30_000,
    );
    this.onError = config.onError;
  }

  registerHandler(type: BackgroundJobType, handler: JobHandler): void {
    this.handlers.set(type, handler);
  }

  async enqueue(input: {
    type: BackgroundJobType;
    ownerId: string;
    workspaceId: string;
    payload: Record<string, unknown>;
    idempotencyKey?: string | null;
    maxAttempts?: number;
  }): Promise<{ job: StoredBackgroundJob; deduplicated: boolean }> {
    const activeCount = await this.repository.countActiveByOwner(
      input.ownerId,
      input.workspaceId,
    );
    if (activeCount >= this.maxActiveJobsPerOwner) {
      if (input.idempotencyKey) {
        const existingJobs = await this.repository.listByOwner(
          input.ownerId,
          input.workspaceId,
          { limit: 100 },
        );
        const match = existingJobs.find(
          (j) => j.idempotencyKey === input.idempotencyKey,
        );
        if (match) {
          this.metrics.deduplicated++;
          return { job: match, deduplicated: true };
        }
      }
      throw new JobQuotaExceededError();
    }
    const result = await this.repository.create({
      id: randomUUID(),
      ...input,
    });
    if (result.deduplicated) {
      this.metrics.deduplicated++;
    } else {
      this.metrics.queued++;
      this.emitProgress(result.job);
    }
    if (this.running && !this.shuttingDown) {
      void this.tick();
    }
    return result;
  }

  async cancel(jobId: string): Promise<StoredBackgroundJob | undefined> {
    const updated = await this.repository.requestCancel(jobId);
    if (!updated) return undefined;
    const controller = this.activeControllers.get(jobId);
    if (controller) {
      controller.abort();
    }
    if (updated.status === "CANCELLED") {
      this.metrics.cancelled++;
    }
    this.emitProgress(updated);
    return updated;
  }

  async retry(jobId: string): Promise<StoredBackgroundJob | undefined> {
    const updated = await this.repository.requeueForRetry(jobId);
    if (!updated) return undefined;
    this.metrics.queued++;
    this.emitProgress(updated);
    if (this.running && !this.shuttingDown) {
      void this.tick();
    }
    return updated;
  }

  async recoverStaleJobs(reason = "worker_restart"): Promise<number> {
    try {
      const staleBefore = new Date(Date.now() - this.staleProcessingMs);
      const recovered = await this.repository.recoverStaleProcessing(
        staleBefore,
        reason,
      );
      if (recovered.length > 0) {
        this.metrics.recovered += recovered.length;
        if (reason === "lease_expired") {
          this.metrics.leaseExpirations += recovered.length;
        }
      }
      for (const job of recovered) {
        this.emitProgress(job);
      }
      return recovered.length;
    } catch (error) {
      this.metrics.recoveryFailures++;
      this.onError?.({ operation: "recover_stale_jobs", error });
      throw error;
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.shuttingDown = false;
    this.timer = setInterval(() => {
      void this.tick();
    }, this.pollIntervalMs);
    this.timer.unref();
    this.recoveryTimer = setInterval(() => {
      void this.recoverStaleJobs("lease_expired").catch(() => {});
    }, this.recoveryIntervalMs);
    this.recoveryTimer.unref();
    void this.tick();
  }

  async stop(drainTimeoutMs = 10_000): Promise<void> {
    this.shuttingDown = true;
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.recoveryTimer) {
      clearInterval(this.recoveryTimer);
      this.recoveryTimer = null;
    }
    for (const controller of this.activeControllers.values()) {
      controller.abort();
    }
    if (this.activePromises.size > 0) {
      await Promise.race([
        Promise.allSettled([...this.activePromises]),
        new Promise<void>((resolve) => {
          const t = setTimeout(resolve, drainTimeoutMs);
          t.unref();
        }),
      ]);
    }
  }

  getMetrics(): BackgroundJobEngineMetrics {
    return {
      queued: this.metrics.queued,
      processing: this.activeControllers.size,
      completed: this.metrics.completed,
      failed: this.metrics.failed,
      cancelled: this.metrics.cancelled,
      retries: this.metrics.retries,
      deduplicated: this.metrics.deduplicated,
      activeConcurrency: this.activeControllers.size,
      avgWaitMs:
        this.metrics.waitSamples > 0
          ? Math.round(this.metrics.totalWaitMs / this.metrics.waitSamples)
          : 0,
      avgProcessingMs:
        this.metrics.processingSamples > 0
          ? Math.round(
              this.metrics.totalProcessingMs / this.metrics.processingSamples,
            )
          : 0,
      recovered: this.metrics.recovered,
      recoveryFailures: this.metrics.recoveryFailures,
      pollErrors: this.metrics.pollErrors,
      leaseExpirations: this.metrics.leaseExpirations,
      heartbeatFailures: this.metrics.heartbeatFailures,
      running: this.running,
    };
  }

  private getAllowedTypes(): BackgroundJobType[] {
    if (this.activeControllers.size >= this.globalConcurrency) return [];
    const allowed: BackgroundJobType[] = [];
    for (const type of this.handlers.keys()) {
      const limit = this.concurrencyByType[type] ?? 1;
      const current = this.activeByType.get(type) ?? 0;
      if (current < limit) allowed.push(type);
    }
    return allowed;
  }

  private async tick(): Promise<void> {
    if (this.polling || this.shuttingDown || !this.running) return;
    this.polling = true;
    try {
      while (!this.shuttingDown) {
        const allowed = this.getAllowedTypes();
        if (allowed.length === 0) break;
        const job = await this.repository.claimNext(
          allowed,
          this.workerId,
          this.leaseDurationMs,
        );
        if (!job) break;
        const promise = this.executeJob(job);
        this.activePromises.add(promise);
        void promise.finally(() => this.activePromises.delete(promise));
      }
    } catch (error) {
      this.metrics.pollErrors++;
      this.onError?.({ operation: "poll_claim_next", error });
    } finally {
      this.polling = false;
    }
  }

  private async executeJob(job: StoredBackgroundJob): Promise<void> {
    const handler = this.handlers.get(job.type);
    if (!handler) {
      await this.repository.markFailedOrRetry(job.id, {
        code: "NO_HANDLER",
        message: `Nenhum handler registrado para o tipo ${job.type}`,
        retryable: false,
      });
      this.metrics.failed++;
      return;
    }

    const controller = new AbortController();
    this.activeControllers.set(job.id, controller);
    this.activeByType.set(job.type, (this.activeByType.get(job.type) ?? 0) + 1);

    const startTime = Date.now();
    const waitMs = Math.max(0, startTime - new Date(job.createdAt).getTime());
    this.metrics.totalWaitMs += waitMs;
    this.metrics.waitSamples++;

    const timeout = setTimeout(() => {
      controller.abort();
    }, this.defaultTimeoutMs);
    timeout.unref();

    const leaseToken = job.leaseToken ?? null;
    let leaseLost = false;
    const heartbeatTimer = leaseToken
      ? setInterval(() => {
          void this.repository
            .renewLease(job.id, leaseToken, this.leaseDurationMs)
            .then((ok) => {
              if (!ok) {
                leaseLost = true;
                controller.abort();
              }
            })
            .catch((error) => {
              this.metrics.heartbeatFailures++;
              this.onError?.({
                operation: "renew_lease",
                jobId: job.id,
                error,
              });
            });
        }, this.heartbeatIntervalMs)
      : null;
    heartbeatTimer?.unref();

    this.emitProgress(job);

    try {
      const result = await handler({
        job,
        signal: controller.signal,
        updateProgress: async (progress, currentStage) => {
          const updated = await this.repository.updateProgress(
            job.id,
            progress,
            currentStage,
            leaseToken,
          );
          if (updated) this.emitProgress(updated);
        },
      });

      if (leaseLost) {
        return;
      }

      if (controller.signal.aborted) {
        const cancelled = await this.repository.markCancelled(
          job.id,
          leaseToken,
        );
        if (cancelled) {
          this.metrics.cancelled++;
          this.emitProgress(cancelled);
        }
        return;
      }

      const completed = await this.repository.markCompleted(
        job.id,
        result,
        leaseToken,
      );
      if (completed) {
        this.metrics.completed++;
        this.metrics.totalProcessingMs += Date.now() - startTime;
        this.metrics.processingSamples++;
        this.emitProgress(completed);
      }
    } catch (err) {
      if (leaseLost) {
        return;
      }
      const current = await this.repository.findById(job.id);
      if (controller.signal.aborted && current?.status === "CANCEL_REQUESTED") {
        const cancelled = await this.repository.markCancelled(
          job.id,
          leaseToken,
        );
        if (cancelled) {
          this.metrics.cancelled++;
          this.emitProgress(cancelled);
        }
        return;
      }

      const structuredError = this.classifyError(
        err,
        controller.signal.aborted,
      );
      const backoffMs = Math.min(
        this.maxBackoffMs,
        this.baseBackoffMs * Math.pow(2, Math.max(0, job.attempts - 1)) +
          Math.floor(Math.random() * 500),
      );
      const nextRunAt = structuredError.retryable
        ? new Date(Date.now() + backoffMs)
        : undefined;
      const updated = await this.repository.markFailedOrRetry(
        job.id,
        structuredError,
        nextRunAt,
        leaseToken,
      );
      if (updated?.status === "QUEUED") {
        this.metrics.retries++;
      } else if (updated) {
        this.metrics.failed++;
      }
      if (updated) this.emitProgress(updated);
    } finally {
      clearTimeout(timeout);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      this.activeControllers.delete(job.id);
      this.activeByType.set(
        job.type,
        Math.max(0, (this.activeByType.get(job.type) ?? 1) - 1),
      );
      if (this.running && !this.shuttingDown) {
        void this.tick();
      }
    }
  }

  private classifyError(err: unknown, timedOut: boolean): BackgroundJobError {
    if (timedOut) {
      return {
        code: "JOB_TIMEOUT",
        message: "Tempo limite de processamento excedido",
        retryable: true,
      };
    }
    if (err instanceof Error) {
      const statusCode =
        "statusCode" in err &&
        typeof (err as { statusCode?: unknown }).statusCode === "number"
          ? (err as { statusCode: number }).statusCode
          : 500;
      const code =
        "code" in err && typeof (err as { code?: unknown }).code === "string"
          ? (err as { code: string }).code
          : statusCode >= 500
            ? "INTERNAL_ERROR"
            : "PROCESSING_ERROR";
      const retryable =
        statusCode === 503 || statusCode === 429 || statusCode >= 500;
      return {
        code: code.slice(0, 64),
        message: err.message.slice(0, 500) || "Falha ao processar job",
        retryable,
      };
    }
    return {
      code: "UNKNOWN_ERROR",
      message: "Falha inesperada durante o processamento",
      retryable: false,
    };
  }

  private emitProgress(job: StoredBackgroundJob): void {
    const event: BackgroundJobProgressEvent = {
      jobId: job.id,
      type: job.type,
      status: job.status,
      progress: job.progress,
      currentStage: job.currentStage,
      result: job.result,
      error: job.error,
      updatedAt: job.updatedAt,
    };
    this.emit("progress", event);
  }
}
