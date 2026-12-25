import { createHash } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Server as SocketIOServer } from "socket.io";
import { z } from "zod";
import {
  BackgroundJobListQuerySchema,
  type BackgroundJobProgressEvent,
} from "@meetstack/contracts";
import type {
  BackgroundJobEngine,
  StoredBackgroundJob,
} from "@meetstack/core/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

const TERMINAL_STATUSES = new Set(["COMPLETED", "FAILED", "CANCELLED"]);

export function resolveJobScope(request: FastifyRequest): {
  ownerId: string;
  workspaceId: string;
} {
  const auth = (
    request as FastifyRequest & {
      auth?: { userId?: string; workspaceId?: string };
    }
  ).auth;
  const workspaceId =
    auth?.workspaceId && auth.workspaceId.trim().length > 0
      ? auth.workspaceId.trim().slice(0, 128)
      : typeof request.headers["x-workspace-id"] === "string" &&
          request.headers["x-workspace-id"].trim().length > 0
        ? request.headers["x-workspace-id"].trim().slice(0, 128)
        : "default";

  if (auth?.userId) {
    return { ownerId: auth.userId, workspaceId };
  }

  const bearer = request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (bearer) {
    const hash = createHash("sha256").update(bearer).digest("hex");
    return { ownerId: `token:${hash.slice(0, 32)}`, workspaceId };
  }

  return { ownerId: `ip:${request.ip}`, workspaceId };
}

function toPublicJob(job: StoredBackgroundJob) {
  return {
    id: job.id,
    type: job.type,
    status: job.status,
    ownerId: job.ownerId,
    workspaceId: job.workspaceId,
    idempotencyKey: job.idempotencyKey ?? null,
    progress: job.progress,
    currentStage: job.currentStage,
    attempts: job.attempts,
    maxAttempts: job.maxAttempts,
    result: job.result,
    error: job.error,
    recoveryInfo: job.recoveryInfo ?? null,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    updatedAt: job.updatedAt,
  };
}

export function registerJobRoutes(
  app: FastifyInstance,
  engine: BackgroundJobEngine,
  limiter: CriticalRateLimiter,
) {
  app.register(async (routes) => {
    routes.addHook("onRequest", async (_req, reply) => {
      reply.header("Cache-Control", "no-store");
    });

    routes.get("/api/jobs", async (request, reply) => {
      const quota = await limiter.consume(`jobs:list:${request.ip}`, 60, 60);
      if (!quota.allowed) {
        return reply
          .header("Retry-After", quota.retryAfterSeconds)
          .code(429)
          .send({ message: "Limite de consultas excedido" });
      }
      const query = BackgroundJobListQuerySchema.parse(request.query);
      const scope = resolveJobScope(request);
      const jobs = await engine.repository.listByOwner(
        scope.ownerId,
        scope.workspaceId,
        query,
      );
      return { jobs: jobs.map(toPublicJob) };
    });

    routes.get("/api/jobs/:id", async (request, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const scope = resolveJobScope(request);
      const job = await engine.repository.findById(id);
      if (
        !job ||
        job.ownerId !== scope.ownerId ||
        job.workspaceId !== scope.workspaceId
      ) {
        return reply.code(404).send({ message: "Job não encontrado" });
      }
      return toPublicJob(job);
    });

    routes.post("/api/jobs/:id/cancel", async (request, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const scope = resolveJobScope(request);
      const job = await engine.repository.findById(id);
      if (
        !job ||
        job.ownerId !== scope.ownerId ||
        job.workspaceId !== scope.workspaceId
      ) {
        return reply.code(404).send({ message: "Job não encontrado" });
      }
      const updated = await engine.cancel(id);
      if (!updated) {
        return reply.code(404).send({ message: "Job não encontrado" });
      }
      return toPublicJob(updated);
    });

    routes.post("/api/jobs/:id/retry", async (request, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const scope = resolveJobScope(request);
      const job = await engine.repository.findById(id);
      if (
        !job ||
        job.ownerId !== scope.ownerId ||
        job.workspaceId !== scope.workspaceId
      ) {
        return reply.code(404).send({ message: "Job não encontrado" });
      }
      if (job.status !== "FAILED" && job.status !== "CANCELLED") {
        return reply.code(409).send({
          message: "Apenas jobs falhos ou cancelados podem ser reexecutados",
        });
      }
      const updated = await engine.retry(id);
      if (!updated) {
        return reply.code(409).send({ message: "Não foi possível reexecutar" });
      }
      return reply.code(202).send(toPublicJob(updated));
    });
  });
}

export function attachJobRealtime(
  io: SocketIOServer,
  engine: BackgroundJobEngine,
  throttleMs = 400,
) {
  const nsp = io.of("/jobs");
  const lastEmittedAt = new Map<string, number>();

  nsp.use((socket, next) => {
    const auth = socket.handshake.auth as
      | { ownerId?: string; workspaceId?: string; token?: string }
      | undefined;
    if (!auth?.ownerId || !auth?.token) {
      return next(new Error("UNAUTHORIZED"));
    }
    return next();
  });

  nsp.on("connection", (socket) => {
    const handshakeAuth = socket.handshake.auth as {
      ownerId: string;
      workspaceId?: string;
    };
    const verifiedOwnerId = handshakeAuth.ownerId;
    const verifiedWorkspaceId = handshakeAuth.workspaceId || "default";

    socket.on("job:subscribe", async (payload: unknown) => {
      const parsed = z.object({ jobId: z.string().uuid() }).safeParse(payload);
      if (!parsed.success) return;
      const job = await engine.repository.findById(parsed.data.jobId);
      if (!job) return;
      if (
        job.workspaceId !== verifiedWorkspaceId ||
        job.ownerId !== verifiedOwnerId
      ) {
        return;
      }

      await socket.join(`job:${job.id}`);
      socket.emit("job:progress", {
        jobId: job.id,
        type: job.type,
        status: job.status,
        progress: job.progress,
        currentStage: job.currentStage,
        result: job.result,
        error: job.error,
        updatedAt: job.updatedAt,
      } satisfies BackgroundJobProgressEvent);
    });

    socket.on("job:unsubscribe", async (payload: unknown) => {
      const parsed = z.object({ jobId: z.string().uuid() }).safeParse(payload);
      if (!parsed.success) return;
      await socket.leave(`job:${parsed.data.jobId}`);
    });
  });

  const onProgress = (event: BackgroundJobProgressEvent) => {
    const now = Date.now();
    const isTerminal = TERMINAL_STATUSES.has(event.status);
    const prev = lastEmittedAt.get(event.jobId) ?? 0;
    if (!isTerminal && now - prev < throttleMs) {
      return;
    }
    lastEmittedAt.set(event.jobId, now);
    if (isTerminal) {
      setTimeout(() => lastEmittedAt.delete(event.jobId), 30_000).unref();
    }
    nsp.to(`job:${event.jobId}`).emit("job:progress", event);
  };

  engine.on("progress", onProgress);
  return () => {
    engine.off("progress", onProgress);
  };
}
