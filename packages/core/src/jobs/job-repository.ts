import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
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
  leaseOwner?: string | null;
  leaseToken?: string | null;
  leaseExpiresAt?: string | null;
  heartbeatAt?: string | null;
  expiresAt?: string | null;
}

export interface CreateBackgroundJobInput {
  id: string;
  type: BackgroundJobType;
  ownerId: string;
  workspaceId: string;
  idempotencyKey?: string | null;
  payload: Record<string, unknown>;
  maxAttempts?: number;
  expiresAt?: Date | null;
}

const DEFAULT_LEASE_DURATION_MS = 30_000;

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
    leaseDurationMs?: number,
  ): Promise<StoredBackgroundJob | undefined>;
  renewLease(
    id: string,
    leaseToken: string,
    leaseDurationMs?: number,
  ): Promise<boolean>;
  updateProgress(
    id: string,
    progress: number | null,
    currentStage: string | null,
    leaseToken?: string | null,
  ): Promise<StoredBackgroundJob | undefined>;
  markCompleted(
    id: string,
    result: Record<string, unknown>,
    leaseToken?: string | null,
  ): Promise<StoredBackgroundJob | undefined>;
  markFailedOrRetry(
    id: string,
    error: BackgroundJobError,
    nextRunAt?: Date,
    leaseToken?: string | null,
  ): Promise<StoredBackgroundJob | undefined>;
  requestCancel(id: string): Promise<StoredBackgroundJob | undefined>;
  markCancelled(
    id: string,
    leaseToken?: string | null,
  ): Promise<StoredBackgroundJob | undefined>;
  requeueForRetry(id: string): Promise<StoredBackgroundJob | undefined>;
  recoverStaleProcessing(
    staleBefore: Date,
    reason: string,
  ): Promise<StoredBackgroundJob[]>;
  purgeExpired(before: Date): Promise<number>;
  listActiveStagingKeys(): Promise<Set<string>>;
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
    leaseOwner: row.leaseOwner ?? null,
    leaseToken: row.leaseToken ?? null,
    leaseExpiresAt: row.leaseExpiresAt
      ? row.leaseExpiresAt.toISOString()
      : null,
    heartbeatAt: row.heartbeatAt ? row.heartbeatAt.toISOString() : null,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    nextRunAt: row.nextRunAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class InMemoryBackgroundJobRepository implements BackgroundJobRepository {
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
      leaseOwner: null,
      leaseToken: null,
      leaseExpiresAt: null,
      heartbeatAt: null,
      expiresAt: input.expiresAt ? input.expiresAt.toISOString() : null,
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

  async claimNext(
    allowedTypes: BackgroundJobType[],
    workerId: string,
    leaseDurationMs = DEFAULT_LEASE_DURATION_MS,
  ) {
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

    const now = new Date(nowMs).toISOString();
    const leaseExpiresAt = new Date(nowMs + leaseDurationMs).toISOString();
    const updated: StoredBackgroundJob = {
      ...next,
      status: "PROCESSING",
      attempts: next.attempts + 1,
      leaseOwner: workerId,
      leaseToken: randomUUID(),
      leaseExpiresAt,
      heartbeatAt: now,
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

  async renewLease(
    id: string,
    leaseToken: string,
    leaseDurationMs = DEFAULT_LEASE_DURATION_MS,
  ) {
    const job = this.jobs.get(id);
    if (
      !job ||
      job.leaseToken !== leaseToken ||
      (job.status !== "PROCESSING" && job.status !== "CANCEL_REQUESTED")
    ) {
      return false;
    }
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    job.heartbeatAt = now;
    job.leaseExpiresAt = new Date(nowMs + leaseDurationMs).toISOString();
    job.updatedAt = now;
    this.jobs.set(id, structuredClone(job));
    return true;
  }

  async updateProgress(
    id: string,
    progress: number | null,
    currentStage: string | null,
    leaseToken?: string | null,
  ) {
    const job = this.jobs.get(id);
    if (
      !job ||
      (job.status !== "PROCESSING" && job.status !== "CANCEL_REQUESTED") ||
      (leaseToken && job.leaseToken !== leaseToken)
    )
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

  async markCompleted(
    id: string,
    result: Record<string, unknown>,
    leaseToken?: string | null,
  ) {
    const job = this.jobs.get(id);
    if (
      !job ||
      job.status === "CANCELLED" ||
      (leaseToken && job.leaseToken !== leaseToken)
    )
      return undefined;
    const now = new Date().toISOString();
    const updated: StoredBackgroundJob = {
      ...job,
      status: "COMPLETED",
      progress: 100,
      currentStage: "completed",
      result: structuredClone(result),
      error: null,
      leaseOwner: null,
      leaseToken: null,
      leaseExpiresAt: null,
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
    leaseToken?: string | null,
  ) {
    const job = this.jobs.get(id);
    if (!job || (leaseToken && job.leaseToken !== leaseToken)) return undefined;
    const now = new Date().toISOString();
    const shouldRetry =
      error.retryable && job.attempts < job.maxAttempts && Boolean(nextRunAt);
    const updated: StoredBackgroundJob = {
      ...job,
      status: shouldRetry ? "QUEUED" : "FAILED",
      currentStage: shouldRetry ? "retry_scheduled" : "failed",
      error: structuredClone(error),
      leaseOwner: null,
      leaseToken: null,
      leaseExpiresAt: null,
      nextRunAt:
        shouldRetry && nextRunAt ? nextRunAt.toISOString() : job.nextRunAt,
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

  async markCancelled(id: string, leaseToken?: string | null) {
    const job = this.jobs.get(id);
    if (!job || (leaseToken && job.leaseToken !== leaseToken)) return undefined;
    const now = new Date().toISOString();
    const updated: StoredBackgroundJob = {
      ...job,
      status: "CANCELLED",
      currentStage: "cancelled",
      leaseOwner: null,
      leaseToken: null,
      leaseExpiresAt: null,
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
    const nowDate = new Date();
    const now = nowDate.toISOString();
    for (const job of this.jobs.values()) {
      const isProcessing =
        job.status === "PROCESSING" || job.status === "CANCEL_REQUESTED";
      if (!isProcessing) continue;
      const leaseExpired = job.leaseExpiresAt
        ? new Date(job.leaseExpiresAt).getTime() <= nowDate.getTime()
        : new Date(job.updatedAt).getTime() <= staleBefore.getTime();
      if (leaseExpired) {
        const info: BackgroundJobRecoveryInfo = {
          interruptedAt: now,
          recoveredCount: (job.recoveryInfo?.recoveredCount ?? 0) + 1,
          lastWorkerId: job.leaseOwner ?? job.recoveryInfo?.lastWorkerId,
          reason,
        };
        const updated: StoredBackgroundJob =
          job.status === "CANCEL_REQUESTED"
            ? {
                ...job,
                status: "CANCELLED",
                currentStage: "cancelled_after_recovery",
                leaseOwner: null,
                leaseToken: null,
                leaseExpiresAt: null,
                completedAt: now,
                updatedAt: now,
                recoveryInfo: info,
              }
            : job.attempts < job.maxAttempts
              ? {
                  ...job,
                  status: "QUEUED",
                  currentStage: "recovered_requeued",
                  leaseOwner: null,
                  leaseToken: null,
                  leaseExpiresAt: null,
                  nextRunAt: now,
                  updatedAt: now,
                  recoveryInfo: info,
                }
              : {
                  ...job,
                  status: "FAILED",
                  currentStage: "failed_after_recovery",
                  leaseOwner: null,
                  leaseToken: null,
                  leaseExpiresAt: null,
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

  async purgeExpired(before: Date) {
    let deleted = 0;
    const beforeMs = before.getTime();
    for (const [id, job] of this.jobs.entries()) {
      const isTerminal =
        job.status === "COMPLETED" ||
        job.status === "FAILED" ||
        job.status === "CANCELLED";
      if (!isTerminal) continue;
      const exp = job.expiresAt
        ? new Date(job.expiresAt).getTime()
        : job.completedAt
          ? new Date(job.completedAt).getTime()
          : Number.POSITIVE_INFINITY;
      if (exp <= beforeMs) {
        this.jobs.delete(id);
        deleted++;
      }
    }
    return deleted;
  }

  async listActiveStagingKeys() {
    const keys = new Set<string>();
    for (const job of this.jobs.values()) {
      const keep =
        job.status === "QUEUED" ||
        job.status === "PROCESSING" ||
        job.status === "CANCEL_REQUESTED" ||
        (job.status === "FAILED" && job.attempts < job.maxAttempts);
      if (keep && typeof job.payload.stagingKey === "string") {
        keys.add(job.payload.stagingKey);
      }
    }
    return keys;
  }
}

export class PostgresBackgroundJobRepository implements BackgroundJobRepository {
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
        expiresAt: input.expiresAt ?? null,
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

  async claimNext(
    allowedTypes: BackgroundJobType[],
    workerId: string,
    leaseDurationMs = DEFAULT_LEASE_DURATION_MS,
  ) {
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
      const leaseToken = randomUUID();
      const leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);
      const [updated] = await tx
        .update(backgroundJobs)
        .set({
          status: "PROCESSING",
          attempts: next.attempts + 1,
          leaseOwner: workerId,
          leaseToken,
          leaseExpiresAt,
          heartbeatAt: now,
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

  async renewLease(
    id: string,
    leaseToken: string,
    leaseDurationMs = DEFAULT_LEASE_DURATION_MS,
  ) {
    const now = new Date();
    const leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);
    const [updated] = await this.db
      .update(backgroundJobs)
      .set({
        heartbeatAt: now,
        leaseExpiresAt,
        updatedAt: now,
      })
      .where(
        and(
          eq(backgroundJobs.id, id),
          eq(backgroundJobs.leaseToken, leaseToken),
          inArray(backgroundJobs.status, ["PROCESSING", "CANCEL_REQUESTED"]),
        ),
      )
      .returning({ id: backgroundJobs.id });
    return Boolean(updated);
  }

  async updateProgress(
    id: string,
    progress: number | null,
    currentStage: string | null,
    leaseToken?: string | null,
  ) {
    const conditions = [
      eq(backgroundJobs.id, id),
      inArray(backgroundJobs.status, ["PROCESSING", "CANCEL_REQUESTED"]),
    ];
    if (leaseToken) {
      conditions.push(eq(backgroundJobs.leaseToken, leaseToken));
    }
    const [updated] = await this.db
      .update(backgroundJobs)
      .set({ progress, currentStage, updatedAt: new Date() })
      .where(and(...conditions))
      .returning();
    return updated ? rowToJob(updated) : undefined;
  }

  async markCompleted(
    id: string,
    result: Record<string, unknown>,
    leaseToken?: string | null,
  ) {
    const now = new Date();
    const conditions = [eq(backgroundJobs.id, id)];
    if (leaseToken) {
      conditions.push(eq(backgroundJobs.leaseToken, leaseToken));
    }
    const [updated] = await this.db
      .update(backgroundJobs)
      .set({
        status: "COMPLETED",
        progress: 100,
        currentStage: "completed",
        result,
        error: null,
        leaseOwner: null,
        leaseToken: null,
        leaseExpiresAt: null,
        completedAt: now,
        updatedAt: now,
      })
      .where(and(...conditions))
      .returning();
    return updated ? rowToJob(updated) : undefined;
  }

  async markFailedOrRetry(
    id: string,
    error: BackgroundJobError,
    nextRunAt?: Date,
    leaseToken?: string | null,
  ) {
    const existing = await this.findById(id);
    if (!existing) return undefined;
    if (leaseToken && existing.leaseToken !== leaseToken) return undefined;
    const now = new Date();
    const shouldRetry =
      error.retryable &&
      existing.attempts < existing.maxAttempts &&
      Boolean(nextRunAt);
    const conditions = [eq(backgroundJobs.id, id)];
    if (leaseToken) {
      conditions.push(eq(backgroundJobs.leaseToken, leaseToken));
    }
    const [updated] = await this.db
      .update(backgroundJobs)
      .set({
        status: shouldRetry ? "QUEUED" : "FAILED",
        currentStage: shouldRetry ? "retry_scheduled" : "failed",
        error,
        leaseOwner: null,
        leaseToken: null,
        leaseExpiresAt: null,
        nextRunAt: shouldRetry && nextRunAt ? nextRunAt : undefined,
        completedAt: shouldRetry ? null : now,
        updatedAt: now,
      })
      .where(and(...conditions))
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

  async markCancelled(id: string, leaseToken?: string | null) {
    const now = new Date();
    const conditions = [eq(backgroundJobs.id, id)];
    if (leaseToken) {
      conditions.push(eq(backgroundJobs.leaseToken, leaseToken));
    }
    const [updated] = await this.db
      .update(backgroundJobs)
      .set({
        status: "CANCELLED",
        currentStage: "cancelled",
        leaseOwner: null,
        leaseToken: null,
        leaseExpiresAt: null,
        completedAt: now,
        updatedAt: now,
      })
      .where(and(...conditions))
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
    const now = new Date();
    const stale = await this.db
      .select()
      .from(backgroundJobs)
      .where(
        and(
          inArray(backgroundJobs.status, ["PROCESSING", "CANCEL_REQUESTED"]),
          or(
            lte(backgroundJobs.leaseExpiresAt, now),
            and(
              isNull(backgroundJobs.leaseExpiresAt),
              lte(backgroundJobs.updatedAt, staleBefore),
            ),
          ),
        ),
      );

    const recovered: StoredBackgroundJob[] = [];
    for (const row of stale) {
      const info: BackgroundJobRecoveryInfo = {
        interruptedAt: now.toISOString(),
        recoveredCount: (row.recoveryInfo?.recoveredCount ?? 0) + 1,
        lastWorkerId: row.leaseOwner ?? row.recoveryInfo?.lastWorkerId,
        reason,
      };
      const [updated] = await this.db
        .update(backgroundJobs)
        .set(
          row.status === "CANCEL_REQUESTED"
            ? {
                status: "CANCELLED",
                currentStage: "cancelled_after_recovery",
                leaseOwner: null,
                leaseToken: null,
                leaseExpiresAt: null,
                completedAt: now,
                updatedAt: now,
                recoveryInfo: info,
              }
            : row.attempts < row.maxAttempts
              ? {
                  status: "QUEUED",
                  currentStage: "recovered_requeued",
                  leaseOwner: null,
                  leaseToken: null,
                  leaseExpiresAt: null,
                  nextRunAt: now,
                  updatedAt: now,
                  recoveryInfo: info,
                }
              : {
                  status: "FAILED",
                  currentStage: "failed_after_recovery",
                  leaseOwner: null,
                  leaseToken: null,
                  leaseExpiresAt: null,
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
        .where(
          and(
            eq(backgroundJobs.id, row.id),
            inArray(backgroundJobs.status, ["PROCESSING", "CANCEL_REQUESTED"]),
            row.leaseToken
              ? eq(backgroundJobs.leaseToken, row.leaseToken)
              : isNull(backgroundJobs.leaseToken),
          ),
        )
        .returning();
      if (updated) recovered.push(rowToJob(updated));
    }
    return recovered;
  }

  async purgeExpired(before: Date) {
    const deleted = await this.db
      .delete(backgroundJobs)
      .where(
        and(
          inArray(backgroundJobs.status, ["COMPLETED", "FAILED", "CANCELLED"]),
          or(
            lte(backgroundJobs.expiresAt, before),
            and(
              isNull(backgroundJobs.expiresAt),
              lte(backgroundJobs.completedAt, before),
            ),
          ),
        ),
      )
      .returning({ id: backgroundJobs.id });
    return deleted.length;
  }

  async listActiveStagingKeys() {
    const rows = await this.db
      .select({ payload: backgroundJobs.payload })
      .from(backgroundJobs)
      .where(
        or(
          inArray(backgroundJobs.status, [
            "QUEUED",
            "PROCESSING",
            "CANCEL_REQUESTED",
          ]),
          and(
            eq(backgroundJobs.status, "FAILED"),
            sql`${backgroundJobs.attempts} < ${backgroundJobs.maxAttempts}`,
          ),
        ),
      );
    const keys = new Set<string>();
    for (const row of rows) {
      if (typeof row.payload?.stagingKey === "string") {
        keys.add(row.payload.stagingKey);
      }
    }
    return keys;
  }
}
