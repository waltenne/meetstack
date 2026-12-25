import { and, desc, eq, inArray, lte, sql } from "drizzle-orm";
import type {
  BackgroundJob,
  BackgroundJobError,
  BackgroundJobRecoveryInfo,
  BackgroundJobStatus,
  BackgroundJobType,
} from "@meetstack/contracts";
import type { Database } from "../db/client.js";
import { backgroundJobs } from "../db/schema.js";

export interface StoredBackgroundJob extends BackgroundJob {
  payload: Record<string, unknown>;
  nextRunAt: string;
}

export interface CreateBackgroundJobInput {
  id: string;
  type: BackgroundJobType;
  ownerId: string;
  workspaceId: string;
  idempotencyKey?: string | null;
  payload: Record<string, unknown>;
  maxAttempts?: number;
}

export interface BackgroundJobRepository {
  create(input: CreateBackgroundJobInput): Promise<{
    job: StoredBackgroundJob;
    deduplicated: boolean;
  }>;
  findById(id: string): Promise<StoredBackgroundJob | undefined>;
  listByOwner(
    ownerId: string,
    workspaceId: string,
    options?: {
      status?: BackgroundJobStatus;
      type?: BackgroundJobType;
      limit?: number;
    },
  ): Promise<StoredBackgroundJob[]>;
  countActiveByOwner(ownerId: string, workspaceId: string): Promise<number>;
  claimNext(
    allowedTypes: BackgroundJobType[],
    workerId: string,
  ): Promise<StoredBackgroundJob | undefined>;
  updateProgress(
    id: string,
    progress: number | null,
    currentStage: string | null,
  ): Promise<StoredBackgroundJob | undefined>;
  markCompleted(
    id: string,
    result: Record<string, unknown>,
  ): Promise<StoredBackgroundJob | undefined>;
  markFailedOrRetry(
    id: string,
    error: BackgroundJobError,
    nextRunAt?: Date,
  ): Promise<StoredBackgroundJob | undefined>;
  requestCancel(id: string): Promise<StoredBackgroundJob | undefined>;
  markCancelled(id: string): Promise<StoredBackgroundJob | undefined>;
  requeueForRetry(id: string): Promise<StoredBackgroundJob | undefined>;
  recoverStaleProcessing(
    staleBefore: Date,
    reason: string,
  ): Promise<StoredBackgroundJob[]>;
}

function rowToJob(
  row: typeof backgroundJobs.$inferSelect,
): StoredBackgroundJob {
  return {
    id: row.id,
    type: row.type as BackgroundJobType,
    status: row.status as BackgroundJobStatus,
    ownerId: row.ownerId,
    workspaceId: row.workspaceId,
    idempotencyKey: row.idempotencyKey ?? null,
    progress: row.progress ?? null,
    currentStage: row.currentStage ?? null,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    payload: row.payload ?? {},
    result: row.result ?? null,
    error: row.error ?? null,
    recoveryInfo: row.recoveryInfo ?? null,
    nextRunAt: row.nextRunAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class InMemoryBackgroundJobRepository
  implements BackgroundJobRepository
{
  private readonly jobs = new Map<string, StoredBackgroundJob>();

  async create(input: CreateBackgroundJobInput) {
    if (input.idempotencyKey) {
      for (const existing of this.jobs.values()) {
        if (
          existing.workspaceId === input.workspaceId &&
          existing.ownerId === input.ownerId &&
          existing.idempotencyKey === input.idempotencyKey
        ) {
          return { job: structuredClone(existing), deduplicated: true };
        }
      }
    }
    const now = new Date().toISOString();
    const job: StoredBackgroundJob = {
      id: input.id,
      type: input.type,
      status: "QUEUED",
      ownerId: input.ownerId,
      workspaceId: input.workspaceId,
      idempotencyKey: input.idempotencyKey ?? null,
      progress: null,
      currentStage: "queued",
      attempts: 0,
      maxAttempts: input.maxAttempts ?? 3,
      payload: structuredClone(input.payload),
      result: null,
      error: null,
      recoveryInfo: null,
      nextRunAt: now,
      createdAt: now,
      startedAt: null,
      completedAt: null,
      updatedAt: now,
    };
    this.jobs.set(job.id, structuredClone(job));
    return { job, deduplicated: false };
  }

  async findById(id: string) {
    const found = this.jobs.get(id);
    return found ? structuredClone(found) : undefined;
  }

  async listByOwner(
    ownerId: string,
    workspaceId: string,
    options: {
      status?: BackgroundJobStatus;
      type?: BackgroundJobType;
      limit?: number;
    } = {},
  ) {
    const limit = Math.min(100, Math.max(1, options.limit ?? 25));
    return [...this.jobs.values()]
      .filter(
        (job) =>
          job.ownerId === ownerId &&
          job.workspaceId === workspaceId &&
          (!options.status || job.status === options.status) &&
          (!options.type || job.type === options.type),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((j) => structuredClone(j));
  }

  async countActiveByOwner(ownerId: string, workspaceId: string) {
    let count = 0;
    for (const job of this.jobs.values()) {
      if (
        job.ownerId === ownerId &&
        job.workspaceId === workspaceId &&
        (job.status === "QUEUED" ||
          job.status === "PROCESSING" ||
          job.status === "CANCEL_REQUESTED")
      ) {
        count++;
      }
    }
    return count;
  }

  async claimNext(allowedTypes: BackgroundJobType[], workerId: string) {
    if (allowedTypes.length === 0) return undefined;
    const nowMs = Date.now();
    const candidates = [...this.jobs.values()]
      .filter(
        (job) =>
          job.status === "QUEUED" &&
          allowedTypes.includes(job.type) &&
          new Date(job.nextRunAt).getTime() <= nowMs,
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const next = candidates[0];
    if (!next) return undefined;

    const now = new Date().toISOString();
    const updated: StoredBackgroundJob = {
      ...next,
      status: "PROCESSING",
      attempts: next.attempts + 1,
      startedAt: next.startedAt ?? now,
      updatedAt: now,
      currentStage: "starting",
      recoveryInfo: {
        recoveredCount: next.recoveryInfo?.recoveredCount ?? 0,
        lastWorkerId: workerId,
        interruptedAt: next.recoveryInfo?.interruptedAt,
        reason: next.recoveryInfo?.reason,
      },
    };
    this.jobs.set(next.id, structuredClone(updated));
    return structuredClone(updated);
  }

  async updateProgress(
    id: string,
    progress: number | null,
    currentStage: string | null,
  ) {
    const job = this.jobs.get(id);
    if (!job || (job.status !== "PROCESSING" && job.status !== "CANCEL_REQUESTED"))
      return undefined;
    const updated: StoredBackgroundJob = {
      ...job,
      progress,
      currentStage,
      updatedAt: new Date().toISOString(),
    };
    this.jobs.set(id, structuredClone(updated));
    return structuredClone(updated);
  }

  async markCompleted(id: string, result: Record<string, unknown>) {
    const job = this.jobs.get(id);
    if (!job || job.status === "CANCELLED") return undefined;
    const now = new Date().toISOString();
    const updated: StoredBackgroundJob = {
      ...job,
      status: "COMPLETED",
      progress: 100,
      currentStage: "completed",
      result: structuredClone(result),
      error: null,
      completedAt: now,
      updatedAt: now,
    };
    this.jobs.set(id, structuredClone(updated));
    return structuredClone(updated);
  }

  async markFailedOrRetry(
    id: string,
    error: BackgroundJobError,
    nextRunAt?: Date,
  ) {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    const now = new Date().toISOString();
    const shouldRetry =
      error.retryable && job.attempts < job.maxAttempts && Boolean(nextRunAt);
    const updated: StoredBackgroundJob = {
      ...job,
      status: shouldRetry ? "QUEUED" : "FAILED",
      currentStage: shouldRetry ? "retry_scheduled" : "failed",
      error: structuredClone(error),
      nextRunAt: shouldRetry && nextRunAt ? nextRunAt.toISOString() : job.nextRunAt,
      completedAt: shouldRetry ? null : now,
      updatedAt: now,
    };
    this.jobs.set(id, structuredClone(updated));
    return structuredClone(updated);
  }

  async requestCancel(id: string) {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    if (
      job.status === "COMPLETED" ||
      job.status === "FAILED" ||
      job.status === "CANCELLED"
    ) {
      return structuredClone(job);
    }
    const now = new Date().toISOString();
    const updated: StoredBackgroundJob =
      job.status === "QUEUED"
        ? {
            ...job,
            status: "CANCELLED",
            currentStage: "cancelled",
            completedAt: now,
            updatedAt: now,
          }
        : {
            ...job,
            status: "CANCEL_REQUESTED",
            currentStage: "cancelling",
            updatedAt: now,
          };
    this.jobs.set(id, structuredClone(updated));
    return structuredClone(updated);
  }

  async markCancelled(id: string) {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    const now = new Date().toISOString();
    const updated: StoredBackgroundJob = {
      ...job,
      status: "CANCELLED",
      currentStage: "cancelled",
      completedAt: now,
      updatedAt: now,
    };
    this.jobs.set(id, structuredClone(updated));
    return structuredClone(updated);
  }

  async requeueForRetry(id: string) {
    const job = this.jobs.get(id);
    if (!job || (job.status !== "FAILED" && job.status !== "CANCELLED"))
      return undefined;
    const now = new Date().toISOString();
    const updated: StoredBackgroundJob = {
      ...job,
      status: "QUEUED",
      progress: null,
      currentStage: "queued",
      error: null,
      result: null,
      attempts: 0,
      nextRunAt: now,
      startedAt: null,
      completedAt: null,
      updatedAt: now,
    };
    this.jobs.set(id, structuredClone(updated));
    return structuredClone(updated);
  }

  async recoverStaleProcessing(staleBefore: Date, reason: string) {
    const recovered: StoredBackgroundJob[] = [];
    const now = new Date().toISOString();
    for (const job of this.jobs.values()) {
      if (
        (job.status === "PROCESSING" || job.status === "CANCEL_REQUESTED") &&
        new Date(job.updatedAt).getTime() <= staleBefore.getTime()
      ) {
        const info: BackgroundJobRecoveryInfo = {
          interruptedAt: now,
          recoveredCount: (job.recoveryInfo?.recoveredCount ?? 0) + 1,
          lastWorkerId: job.recoveryInfo?.lastWorkerId,
          reason,
        };
        const updated: StoredBackgroundJob =
          job.status === "CANCEL_REQUESTED"
            ? {
                ...job,
                status: "CANCELLED",
                currentStage: "cancelled_after_recovery",
                completedAt: now,
                updatedAt: now,
                recoveryInfo: info,
              }
            : job.attempts < job.maxAttempts
              ? {
                  ...job,
                  status: "QUEUED",
                  currentStage: "recovered_requeued",
                  nextRunAt: now,
                  updatedAt: now,
                  recoveryInfo: info,
                }
              : {
                  ...job,
                  status: "FAILED",
                  currentStage: "failed_after_recovery",
                  error: {
                    code: "JOB_INTERRUPTED",
                    message: "Processamento interrompido após reinicialização",
                    retryable: true,
                  },
                  completedAt: now,
                  updatedAt: now,
                  recoveryInfo: info,
                };
        this.jobs.set(job.id, structuredClone(updated));
        recovered.push(structuredClone(updated));
      }
    }
    return recovered;
  }
}

export class PostgresBackgroundJobRepository
  implements BackgroundJobRepository
{
  constructor(private readonly db: Database) {}

  async create(input: CreateBackgroundJobInput) {
    if (input.idempotencyKey) {
      const [existing] = await this.db
        .select()
        .from(backgroundJobs)
        .where(
          and(
            eq(backgroundJobs.workspaceId, input.workspaceId),
            eq(backgroundJobs.ownerId, input.ownerId),
            eq(backgroundJobs.idempotencyKey, input.idempotencyKey),
          ),
        )
        .limit(1);
      if (existing) {
        return { job: rowToJob(existing), deduplicated: true };
      }
    }

    const now = new Date();
    const [inserted] = await this.db
      .insert(backgroundJobs)
      .values({
        id: input.id,
        type: input.type,
        status: "QUEUED",
        ownerId: input.ownerId,
        workspaceId: input.workspaceId,
        idempotencyKey: input.idempotencyKey ?? null,
        progress: null,
        currentStage: "queued",
        payload: input.payload,
        result: null,
        error: null,
        recoveryInfo: null,
        attempts: 0,
        maxAttempts: input.maxAttempts ?? 3,
        nextRunAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return { job: rowToJob(inserted!), deduplicated: false };
  }

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(backgroundJobs)
      .where(eq(backgroundJobs.id, id))
      .limit(1);
    return row ? rowToJob(row) : undefined;
  }

  async listByOwner(
    ownerId: string,
    workspaceId: string,
    options: {
      status?: BackgroundJobStatus;
      type?: BackgroundJobType;
      limit?: number;
    } = {},
  ) {
    const limit = Math.min(100, Math.max(1, options.limit ?? 25));
    const conditions = [
      eq(backgroundJobs.ownerId, ownerId),
      eq(backgroundJobs.workspaceId, workspaceId),
    ];
    if (options.status)
      conditions.push(eq(backgroundJobs.status, options.status));
    if (options.type) conditions.push(eq(backgroundJobs.type, options.type));
    const rows = await this.db
      .select()
      .from(backgroundJobs)
      .where(and(...conditions))
      .orderBy(desc(backgroundJobs.createdAt))
      .limit(limit);
    return rows.map(rowToJob);
  }

  async countActiveByOwner(ownerId: string, workspaceId: string) {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(backgroundJobs)
      .where(
        and(
          eq(backgroundJobs.ownerId, ownerId),
          eq(backgroundJobs.workspaceId, workspaceId),
          inArray(backgroundJobs.status, [
            "QUEUED",
            "PROCESSING",
            "CANCEL_REQUESTED",
          ]),
        ),
      );
    return row?.count ?? 0;
  }

  async claimNext(allowedTypes: BackgroundJobType[], workerId: string) {
    if (allowedTypes.length === 0) return undefined;
    return this.db.transaction(async (tx) => {
      const candidates = await tx
        .select()
        .from(backgroundJobs)
        .where(
          and(
            eq(backgroundJobs.status, "QUEUED"),
            inArray(backgroundJobs.type, allowedTypes),
            lte(backgroundJobs.nextRunAt, new Date()),
          ),
        )
        .orderBy(backgroundJobs.createdAt)
        .limit(1)
        .for("update", { skipLocked: true });

      const next = candidates[0];
      if (!next) return undefined;

      const now = new Date();
      const [updated] = await tx
        .update(backgroundJobs)
        .set({
          status: "PROCESSING",
          attempts: next.attempts + 1,
          startedAt: next.startedAt ?? now,
          updatedAt: now,
          currentStage: "starting",
          recoveryInfo: {
            recoveredCount: next.recoveryInfo?.recoveredCount ?? 0,
            lastWorkerId: workerId,
            interruptedAt: next.recoveryInfo?.interruptedAt,
            reason: next.recoveryInfo?.reason,
          },
        })
        .where(eq(backgroundJobs.id, next.id))
        .returning();

      return updated ? rowToJob(updated) : undefined;
    });
  }

  async updateProgress(
    id: string,
    progress: number | null,
    currentStage: string | null,
  ) {
    const [updated] = await this.db
      .update(backgroundJobs)
      .set({ progress, currentStage, updatedAt: new Date() })
      .where(
        and(
          eq(backgroundJobs.id, id),
          inArray(backgroundJobs.status, ["PROCESSING", "CANCEL_REQUESTED"]),
        ),
      )
      .returning();
    return updated ? rowToJob(updated) : undefined;
  }

  async markCompleted(id: string, result: Record<string, unknown>) {
    const now = new Date();
    const [updated] = await this.db
      .update(backgroundJobs)
      .set({
        status: "COMPLETED",
        progress: 100,
        currentStage: "completed",
        result,
        error: null,
        completedAt: now,
        updatedAt: now,
      })
      .where(eq(backgroundJobs.id, id))
      .returning();
    return updated ? rowToJob(updated) : undefined;
  }

  async markFailedOrRetry(
    id: string,
    error: BackgroundJobError,
    nextRunAt?: Date,
  ) {
    const existing = await this.findById(id);
    if (!existing) return undefined;
    const now = new Date();
    const shouldRetry =
      error.retryable &&
      existing.attempts < existing.maxAttempts &&
      Boolean(nextRunAt);
    const [updated] = await this.db
      .update(backgroundJobs)
      .set({
        status: shouldRetry ? "QUEUED" : "FAILED",
        currentStage: shouldRetry ? "retry_scheduled" : "failed",
        error,
        nextRunAt: shouldRetry && nextRunAt ? nextRunAt : undefined,
        completedAt: shouldRetry ? null : now,
        updatedAt: now,
      })
      .where(eq(backgroundJobs.id, id))
      .returning();
    return updated ? rowToJob(updated) : undefined;
  }

  async requestCancel(id: string) {
    const existing = await this.findById(id);
    if (!existing) return undefined;
    if (
      existing.status === "COMPLETED" ||
      existing.status === "FAILED" ||
      existing.status === "CANCELLED"
    ) {
      return existing;
    }
    const now = new Date();
    const [updated] = await this.db
      .update(backgroundJobs)
      .set(
        existing.status === "QUEUED"
          ? {
              status: "CANCELLED",
              currentStage: "cancelled",
              completedAt: now,
              updatedAt: now,
            }
          : {
              status: "CANCEL_REQUESTED",
              currentStage: "cancelling",
              updatedAt: now,
            },
      )
      .where(eq(backgroundJobs.id, id))
      .returning();
    return updated ? rowToJob(updated) : undefined;
  }

  async markCancelled(id: string) {
    const now = new Date();
    const [updated] = await this.db
      .update(backgroundJobs)
      .set({
        status: "CANCELLED",
        currentStage: "cancelled",
        completedAt: now,
        updatedAt: now,
      })
      .where(eq(backgroundJobs.id, id))
      .returning();
    return updated ? rowToJob(updated) : undefined;
  }

  async requeueForRetry(id: string) {
    const now = new Date();
    const [updated] = await this.db
      .update(backgroundJobs)
      .set({
        status: "QUEUED",
        progress: null,
        currentStage: "queued",
        error: null,
        result: null,
        attempts: 0,
        nextRunAt: now,
        startedAt: null,
        completedAt: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(backgroundJobs.id, id),
          inArray(backgroundJobs.status, ["FAILED", "CANCELLED"]),
        ),
      )
      .returning();
    return updated ? rowToJob(updated) : undefined;
  }

  async recoverStaleProcessing(staleBefore: Date, reason: string) {
    const stale = await this.db
      .select()
      .from(backgroundJobs)
      .where(
        and(
          inArray(backgroundJobs.status, ["PROCESSING", "CANCEL_REQUESTED"]),
          lte(backgroundJobs.updatedAt, staleBefore),
        ),
      );

    const recovered: StoredBackgroundJob[] = [];
    const now = new Date();
    for (const row of stale) {
      const info: BackgroundJobRecoveryInfo = {
        interruptedAt: now.toISOString(),
        recoveredCount: (row.recoveryInfo?.recoveredCount ?? 0) + 1,
        lastWorkerId: row.recoveryInfo?.lastWorkerId,
        reason,
      };
      const [updated] = await this.db
        .update(backgroundJobs)
        .set(
          row.status === "CANCEL_REQUESTED"
            ? {
                status: "CANCELLED",
                currentStage: "cancelled_after_recovery",
                completedAt: now,
                updatedAt: now,
                recoveryInfo: info,
              }
            : row.attempts < row.maxAttempts
              ? {
                  status: "QUEUED",
                  currentStage: "recovered_requeued",
                  nextRunAt: now,
                  updatedAt: now,
                  recoveryInfo: info,
                }
              : {
                  status: "FAILED",
                  currentStage: "failed_after_recovery",
                  error: {
                    code: "JOB_INTERRUPTED",
                    message: "Processamento interrompido após reinicialização",
                    retryable: true,
                  },
                  completedAt: now,
                  updatedAt: now,
                  recoveryInfo: info,
                },
        )
        .where(eq(backgroundJobs.id, row.id))
        .returning();
      if (updated) recovered.push(rowToJob(updated));
    }
    return recovered;
  }
}
