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
  IdentityService,
  StoredBackgroundJob,
} from "@meetstack/core/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

const TERMINAL_STATUSES = new Set(["COMPLETED", "FAILED", "CANCELLED"]);

/**
 * Linear-time Bearer token extraction (avoids polynomial ReDoS on uncontrolled Authorization headers).
 */
function extractBearerToken(header: string | undefined): string | undefined {
  if (!header || header.length > 4096) return undefined;
  const trimmed = header.trim();
  if (trimmed.length <= 7) return undefined;
  if (trimmed.slice(0, 7).toLowerCase() !== "bearer ") return undefined;
  const token = trimmed.slice(7).trim();
  return token.length > 0 ? token : undefined;
}

function parseSessionCookie(
  cookieHeader: string | undefined,
): string | undefined {
  if (!cookieHeader || cookieHeader.length > 8192) return undefined;
  let fallback: string | undefined;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    if (name === "__Host-meetstack_session" || name === "meetstack_session") {
      const val = part.slice(idx + 1).trim();
      if (!val) continue;
      try {
        const decoded = decodeURIComponent(val);
        if (name === "__Host-meetstack_session") return decoded;
        fallback = decoded;
      } catch {
        continue;
      }
    }
  }
  return fallback;
}

export function resolveJobScope(request: FastifyRequest): {
  ownerId: string;
  workspaceId: string;
} {
  const auth = (
    request as FastifyRequest & {
      auth?: { userId?: string; workspaceId?: string };
    }
  ).auth;

  // Always derive workspaceId from server-authenticated context; never trust client headers.
  const workspaceId =
    auth?.workspaceId && auth.workspaceId.trim().length > 0
      ? auth.workspaceId.trim().slice(0, 128)
      : "default";

  if (auth?.userId) {
    return { ownerId: auth.userId, workspaceId };
  }

  const bearer = extractBearerToken(request.headers.authorization);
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
  identityService?: IdentityService,
) {
  const nsp = io.of("/jobs");
  const lastEmittedAt = new Map<string, number>();

  nsp.use(async (socket, next) => {
    try {
      const auth = socket.handshake.auth as { token?: string } | undefined;
      const cookieToken = parseSessionCookie(socket.handshake.headers.cookie);
      const bearerToken = extractBearerToken(
        socket.handshake.headers.authorization,
      );
      const sessionToken = cookieToken || auth?.token || bearerToken;

      if (!sessionToken) {
        return next(new Error("UNAUTHORIZED"));
      }

      if (identityService) {
        const ctx = await identityService.authenticateSession(sessionToken);
        if (
          !ctx ||
          ctx.user.status !== "active" ||
          ctx.user.mustChangePassword
        ) {
          return next(new Error("UNAUTHORIZED"));
        }
        socket.data.verifiedOwnerId = ctx.user.id;
        socket.data.verifiedWorkspaceId = "default";
        return next();
      }

      if (process.env.NODE_ENV === "production") {
        return next(new Error("UNAUTHORIZED"));
      }

      // Non-IAM test/dev mode: never trust client-supplied ownerId/workspaceId;
      // derive ownerId deterministically from the presented token.
      const hash = createHash("sha256").update(sessionToken).digest("hex");
      socket.data.verifiedOwnerId = `token:${hash.slice(0, 32)}`;
      socket.data.verifiedWorkspaceId = "default";
      return next();
    } catch {
      return next(new Error("UNAUTHORIZED"));
    }
  });

  nsp.on("connection", (socket) => {
    const verifiedOwnerId = String(socket.data.verifiedOwnerId || "");
    const verifiedWorkspaceId = String(
      socket.data.verifiedWorkspaceId || "default",
    );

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
