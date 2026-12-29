import { randomUUID } from "node:crypto";
import { z } from "zod";
import { PresentationConflictError } from "@meetstack/core/server";
import { Server, type Socket } from "socket.io";
import type { FastifyInstance } from "fastify";
import {
  PresentationPlaybackCommandSchema,
  type PresentationRuntimeReply,
  RaffleEvents,
  RaffleSocketAuthSchema,
  type RaffleServerEvents,
  PresentationEvents,
  PresentationSocketAuthSchema,
  PresentationPublicStateSchema,
  type PresentationServerEvents,
  type PresentationSessionState,
} from "@meetstack/contracts";
import type { LivePresentationService } from "@meetstack/module-live-presentations/server";
import type { LiveRaffleService } from "@meetstack/module-live-raffle/server";
import type {
  AuthorizationService,
  AuthPrincipal,
  FeatureAccessService,
  IdentityService,
} from "@meetstack/core/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";
import {
  HOST_SESSION_COOKIE_NAME,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
} from "./auth-middleware.js";
import { createSocketClientIpResolver } from "./socket-client-ip.js";

function sanitizeSocketAuth(auth: unknown): unknown {
  if (!auth || typeof auth !== "object" || Array.isArray(auth)) return auth;
  const record = auth as Record<string, unknown>;
  if (!("pid" in record) && !("offset" in record)) return auth;
  const copy: Record<string, unknown> = { ...record };
  delete copy.pid;
  delete copy.offset;
  return copy;
}

export interface RealtimeStats {
  activeConnections: number;
  totalConnections: number;
  totalDisconnections: number;
  activeRooms: number;
}

const realtimeCountersByServer = new WeakMap<
  Server,
  { totalConnections: number; totalDisconnections: number }
>();

export function getRealtimeStats(io: Server): RealtimeStats {
  const counters = realtimeCountersByServer.get(io) ?? {
    totalConnections: 0,
    totalDisconnections: 0,
  };
  let activeConnections = 0;
  let activeRooms = 0;
  for (const nsp of io._nsps.values()) {
    activeConnections += nsp.sockets.size;
    // Subtract per-socket personal rooms (each socket joins a room equal to its own id)
    activeRooms += Math.max(0, nsp.adapter.rooms.size - nsp.sockets.size);
  }
  return {
    activeConnections,
    totalConnections: counters.totalConnections,
    totalDisconnections: counters.totalDisconnections,
    activeRooms,
  };
}

export interface RealtimeAuthOptions {
  identityService?: IdentityService;
  authorizationService?: AuthorizationService;
}

interface SocketIamPrincipal {
  userId: string;
  role: string;
  status: string;
  sessionId: string;
  mustChangePassword: boolean;
  rawToken: string;
  expiresAt: number;
}

const realtimeAuthByServer = new WeakMap<Server, RealtimeAuthOptions>();
const clientIpByServer = new WeakMap<
  Server,
  ReturnType<typeof createSocketClientIpResolver>
>();

// Same client IP as Fastify's request.ip, so per-IP socket quotas work
// behind the reverse proxy instead of sharing the proxy's bucket.
function socketClientIp(io: Server, socket: Socket): string {
  return (
    clientIpByServer.get(io)?.(socket.handshake) ?? socket.handshake.address
  );
}

async function resolveSocketIamPrincipal(
  authOpts: RealtimeAuthOptions | undefined,
  headers: Record<string, string | string[] | undefined>,
): Promise<SocketIamPrincipal | null> {
  if (!authOpts?.identityService) return null;
  const cookieHeader = Array.isArray(headers.cookie)
    ? headers.cookie[0]
    : headers.cookie;
  const cookies = parseCookieHeader(cookieHeader);
  const rawToken =
    cookies[HOST_SESSION_COOKIE_NAME] || cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;
  const ctx = await authOpts.identityService.authenticateSession(rawToken);
  if (!ctx || ctx.user.status !== "active" || ctx.user.mustChangePassword) {
    throw new Error("Invalid IAM session");
  }
  return {
    userId: ctx.user.id,
    role: ctx.user.role,
    status: ctx.user.status,
    sessionId: ctx.session.id,
    mustChangePassword: ctx.user.mustChangePassword,
    rawToken,
    expiresAt: ctx.session.expiresAt.getTime(),
  };
}

async function bindSocketIdentity(
  socket: Socket,
  opts: RealtimeAuthOptions | undefined,
  featureAccess: FeatureAccessService | undefined,
  featureKey: string,
  // Legacy raffle and presentation hosts can delegate a scoped token until
  // an explicit policy is saved. Engagement hosts default to IAM.
  loginPolicy: "requiresSessionLogin" | "requiresLogin",
  permission:
    | "raffle.operate"
    | "presentations.operate"
    | "quiz.operate"
    | "wordcloud.moderate",
) {
  // Public audiences and stages do not inherit a host's IAM requirements.
  if (socket.data.role !== "host") {
    checkSocketFeature(featureAccess, featureKey);
    return;
  }
  if (!featureAccess) throw new Error("Access policy unavailable");
  const validate = async () => {
    const principal = await resolveSocketIamPrincipal(
      opts,
      socket.handshake.headers,
    );
    if (principal) {
      const decision = await opts?.authorizationService?.authorize({
        principal: {
          ...principal,
          role: principal.role as AuthPrincipal["role"],
          status: "active",
          sessionActive: true,
          workspaceId: "default",
        },
        permission,
      });
      if (!decision?.allowed) throw new Error("Permission denied");
    }
    return principal;
  };
  const iamAuth = await validate();
  socket.data.iamAuth = iamAuth;
  const checkAccess = () => {
    if (
      !iamAuth &&
      featureAccess[loginPolicy](featureKey, { workspaceId: "default" })
    ) {
      throw new Error("IAM required");
    }
    checkSocketFeature(featureAccess, featureKey, iamAuth);
  };
  checkAccess();
  // Hosts can receive private updates without sending packets. Revoke their
  // room membership as soon as the effective access policy changes.
  const unsubscribe = featureAccess.subscribeConfigurationChanged((event) => {
    if (event.featureKey !== featureKey) return;
    try {
      checkAccess();
    } catch {
      socket.disconnect();
    }
  });
  socket.once("disconnect", unsubscribe);
  if (!iamAuth) return;
  const HOST_AUTH_REVALIDATE_MS = 5_000;
  let lastValidatedAt = Date.now();
  socket.use((_packet, next) => {
    const now = Date.now();
    if (
      now < iamAuth.expiresAt &&
      now - lastValidatedAt < HOST_AUTH_REVALIDATE_MS
    ) {
      next();
      return;
    }
    void validate().then(
      () => {
        lastValidatedAt = Date.now();
        next();
      },
      () => socket.disconnect(true),
    );
  });
  const expiry = setTimeout(
    () => socket.disconnect(true),
    Math.max(0, iamAuth.expiresAt - Date.now()),
  );
  expiry.unref();
  socket.once("disconnect", () => clearTimeout(expiry));
}

function checkSocketFeature(
  featureAccess: FeatureAccessService | undefined,
  featureKey: string,
  iamAuth?: SocketIamPrincipal | null,
) {
  if (!featureAccess) return;
  const decision = featureAccess.resolveAccess(featureKey, {
    workspaceId: "default",
    userId: iamAuth?.userId ?? "anonymous",
    role: iamAuth?.role ?? "user",
    isInternalTester: false,
    isActiveSession: true,
  });
  if (!decision.allowed) {
    throw new Error(decision.reasonCode);
  }
}

export const raffleRoom = (code: string) => `session:${code}`;

export function attachRealtime(
  app: FastifyInstance,
  limiter: CriticalRateLimiter,
  corsOrigin: string | boolean | ((origin?: string) => boolean),
  featureAccess?: FeatureAccessService,
  raffleService?: LiveRaffleService,
  authOptions?: RealtimeAuthOptions,
  trustProxy: readonly string[] = [],
) {
  const allowedOrigins =
    typeof corsOrigin === "string"
      ? new Set(
          corsOrigin
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean),
        )
      : null;

  const isAllowedOrigin = (origin?: string): boolean => {
    if (!origin) return true;
    if (typeof corsOrigin === "function") return corsOrigin(origin);
    if (corsOrigin === true) return process.env.NODE_ENV !== "production";
    if (allowedOrigins) {
      if (allowedOrigins.has("*") && process.env.NODE_ENV !== "production") {
        return true;
      }
      return allowedOrigins.has(origin);
    }
    return false;
  };

  const io = new Server<
    Record<string, never>,
    RaffleServerEvents & PresentationServerEvents,
    Record<string, never>,
    {
      code: string;
      role: string;
      iamAuth?: SocketIamPrincipal | null;
      isPairedRemote?: boolean;
    }
  >(app.server, {
    cors: {
      origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
      methods: ["GET", "POST"],
      credentials: true,
    },
    maxHttpBufferSize: 16384,
    connectionStateRecovery: {
      maxDisconnectionDuration: 2 * 60 * 1000,
      skipMiddlewares: false,
    },
    allowRequest: (request, callback) => {
      callback(null, isAllowedOrigin(request.headers.origin));
    },
  });

  const counters = { totalConnections: 0, totalDisconnections: 0 };
  realtimeCountersByServer.set(io, counters);
  io.engine.on(
    "connection",
    (rawSocket: { on: (ev: string, fn: () => void) => void }) => {
      counters.totalConnections++;
      rawSocket.on("close", () => {
        counters.totalDisconnections++;
      });
    },
  );

  clientIpByServer.set(io, createSocketClientIpResolver(trustProxy));
  if (authOptions) {
    realtimeAuthByServer.set(io, authOptions);
    // Real-time revocation: disconnect any authenticated sockets belonging to a user
    // whose roles/permissions changed, account was disabled, or sessions were revoked.
    authOptions.authorizationService?.onPermissionsChanged((userId) => {
      for (const nsp of io._nsps.values()) {
        for (const sock of nsp.sockets.values()) {
          const iamAuth = (
            sock.data as { iamAuth?: SocketIamPrincipal | null } | undefined
          )?.iamAuth;
          if (iamAuth?.userId === userId) {
            (
              sock as unknown as { emit: (ev: string, p: unknown) => void }
            ).emit("auth:revoked", {
              reason: "PERMISSIONS_OR_SESSION_CHANGED",
            });
            sock.disconnect(true);
          }
        }
      }
    });
  }
  io.use((socket, next) => {
    void (async () => {
      const auth = RaffleSocketAuthSchema.parse(
        sanitizeSocketAuth(socket.handshake.auth),
      );
      const quota = await limiter.consume(
        `socket:${socketClientIp(io, socket)}`,
        300,
        60,
      );
      if (!quota.allowed) throw new Error("Rate limited");
      if (!raffleService) throw new Error("Raffle service not available");
      if (auth.role === "host") {
        const authorization = socket.handshake.headers.authorization;
        const token =
          authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] ??
          auth.hostToken;
        await raffleService.authorize(auth.code, token);
      } else {
        await raffleService.publicState(auth.code);
      }
      socket.data = { code: auth.code, role: auth.role };
      await bindSocketIdentity(
        socket,
        realtimeAuthByServer.get(io),
        featureAccess,
        "draws",
        "requiresSessionLogin",
        "raffle.operate",
      );
      next();
    })().catch(() => next(new Error("Acesso à sessão recusado")));
  });
  io.on("connection", (socket) => {
    void (async () => {
      const { code, role } = socket.data;
      await socket.join(raffleRoom(code));
      if (role === "host") await socket.join(`${raffleRoom(code)}:host`);
      if (!raffleService) throw new Error("Raffle service not available");
      const snapshot = await raffleService.publicState(code);
      socket.emit(RaffleEvents.snapshot, {
        ...snapshot,
        ...(await raffleService.history(code)),
      });
    })().catch(() => socket.disconnect(true));
  });
  app.addHook("preClose", async () => {
    io.disconnectSockets(true);
    io.engine.close();
  });
  app.addHook("onClose", async () => {
    await new Promise<void>((resolve) => io.close(() => resolve()));
  });
  return io;
}

export function attachPresentationRealtime(
  app: FastifyInstance,
  io: ReturnType<typeof attachRealtime>,
  service: LivePresentationService,
  limiter: CriticalRateLimiter,
  featureAccess?: FeatureAccessService,
  pairingService?: {
    verifyRemoteToken(
      sessionCode: string,
      token?: string,
    ): Promise<unknown | null>;
  },
) {
  const namespace = io.of("/presentations");
  const room = (code: string) => `presentation:${code}`;
  const lastHumanReactionTime = new Map<string, number>();

  async function executePlayback(code: string, input: unknown, token?: string) {
    const prepared = await service.beginPlaybackCommand(code, input, token);
    if (prepared.noop) return prepared.state;
    const runtime = namespace.sockets.get(prepared.runtimeId);
    try {
      if (
        !runtime?.connected ||
        runtime.data.role !== "host" ||
        runtime.data.code !== code
      )
        throw new PresentationConflictError("Playback runtime unavailable");
      const reply = (await runtime
        .timeout(8000)
        .emitWithAck("presentation:runtime_command", {
          commandId: prepared.command.commandId,
          type: prepared.command.type,
          payload: prepared.command.payload,
          playback: prepared.playback,
        })) as PresentationRuntimeReply;
      if (
        !reply ||
        "error" in reply ||
        !["applied", "suppressed"].includes(reply.result)
      )
        throw new PresentationConflictError(
          "Runtime did not confirm navigation",
        );
      return await service.confirmPlaybackCommand(
        code,
        runtime.id,
        prepared.command,
        reply.state,
        token,
      );
    } catch (error) {
      await service.releasePlaybackRuntime(code, prepared.runtimeId, token);
      throw error;
    }
  }

  const authOpts = realtimeAuthByServer.get(io);

  namespace.use((socket, next) => {
    void (async () => {
      const auth = PresentationSocketAuthSchema.parse(
        sanitizeSocketAuth(socket.handshake.auth),
      );
      const quota = await limiter.consume(
        `presentation:socket:${socketClientIp(io, socket)}`,
        300,
        60,
      );
      if (!quota.allowed) throw new Error("Rate limited");
      let isPairedRemote = false;
      if (auth.role === "host") {
        // Verify session ownership or scoped paired remote credential before joining the host room.
        try {
          await service.authorize(auth.code, auth.hostToken);
        } catch {
          const verified = pairingService
            ? await pairingService.verifyRemoteToken(auth.code, auth.hostToken)
            : null;
          if (!verified) throw new Error("Acesso à sessão recusado");
          isPairedRemote = true;
        }
      } else {
        const pub = await service.publicState(auth.code);
        if (!pub.isPresenting) {
          throw new Error("Sessão encerrada");
        }
      }
      socket.data = {
        code: auth.code,
        role: auth.role,
        isPairedRemote,
        ...(isPairedRemote ? { remoteToken: auth.hostToken } : {}),
      } as typeof socket.data;
      await bindSocketIdentity(
        socket,
        authOpts,
        featureAccess,
        "presentations",
        "requiresSessionLogin",
        "presentations.operate",
      );
      next();
    })().catch(() => next(new Error("Acesso à sessão recusado")));
  });

  const getAudienceCount = (code: string) => {
    const r = namespace.adapter.rooms.get(`${room(code)}:audience`);
    return r ? r.size : 0;
  };

  namespace.on("connection", (socket) => {
    void (async () => {
      const { code, role } = socket.data;
      await socket.join(room(code));
      await socket.join(`${room(code)}:${role}`);

      const audienceCount = getAudienceCount(code);
      service.recordAudienceCount(code, audienceCount);
      namespace.to(room(code)).emit(PresentationEvents.AUDIENCE_COUNT, {
        connectedAudience: audienceCount,
      });

      const state =
        role === "host"
          ? socket.data.isPairedRemote
            ? await service.hostState(code)
            : await service.admin(
                code,
                PresentationSocketAuthSchema.parse(
                  sanitizeSocketAuth(socket.handshake.auth),
                ).hostToken,
              )
          : await service.publicState(code);
      socket.emit(PresentationEvents.SNAPSHOT, state);

      socket.on(
        "presentation:runtime_register",
        async (input: unknown, ack) => {
          if (typeof ack !== "function") return;
          const token = PresentationSocketAuthSchema.parse(
            sanitizeSocketAuth(socket.handshake.auth),
          ).hostToken;
          try {
            if (role !== "host") throw new Error("Host authorization required");
            z.object({ bridgeVersion: z.literal("1.1.0") })
              .strict()
              .parse(input);
            const claimed = await service.claimPlaybackRuntime(
              code,
              socket.id,
              token,
            );
            const playback = claimed.playback!;
            const confirmed = await executePlayback(
              code,
              {
                commandId: randomUUID(),
                expectedRevision: playback.revision,
                type:
                  playback.totalSteps === null ? "GO_TO_SLIDE" : "GO_TO_STEP",
                payload: {
                  slide: playback.currentSlide,
                  step: playback.currentStep,
                },
              },
              token,
            );
            namespace
              .to(room(code))
              .except(`${room(code)}:host`)
              .emit(
                PresentationEvents.SNAPSHOT,
                PresentationPublicStateSchema.parse(confirmed),
              );
            namespace
              .to(`${room(code)}:host`)
              .emit(PresentationEvents.SNAPSHOT, confirmed);
            ack({ state: confirmed });
          } catch (error) {
            ack({
              error:
                error instanceof Error
                  ? error.message
                  : "Runtime registration failed",
            });
          }
        },
      );
      socket.on("presentation:runtime_heartbeat", async (_, ack) => {
        try {
          if (role !== "host") throw new Error("Host authorization required");
          await service.renewPlaybackRuntime(
            code,
            socket.id,
            PresentationSocketAuthSchema.parse(
              sanitizeSocketAuth(socket.handshake.auth),
            ).hostToken,
          );
          if (typeof ack === "function") ack({ ok: true });
        } catch {
          if (typeof ack === "function")
            ack({ error: "Runtime lease unavailable" });
        }
      });
      socket.on("disconnect", () => {
        if (role === "host")
          void service
            .releasePlaybackRuntime(
              code,
              socket.id,
              PresentationSocketAuthSchema.parse(
                sanitizeSocketAuth(socket.handshake.auth),
              ).hostToken,
            )
            .catch(() => {});
      });

      const verifyHostSocket = async (): Promise<string | null> => {
        if (role !== "host") return null;
        const iamAuth = socket.data.iamAuth;
        if (iamAuth && authOpts?.identityService) {
          const liveCtx = await authOpts.identityService.authenticateSession(
            iamAuth.rawToken,
          );
          if (
            !liveCtx ||
            liveCtx.user.status !== "active" ||
            liveCtx.user.mustChangePassword
          ) {
            socket.disconnect(true);
            return null;
          }
          if (authOpts.authorizationService) {
            const dec = await authOpts.authorizationService.authorize({
              principal: {
                userId: liveCtx.user.id,
                role: liveCtx.user.role,
                status: liveCtx.user.status,
                sessionId: liveCtx.session.id,
                sessionActive: true,
                mustChangePassword: liveCtx.user.mustChangePassword,
              },
              permission: "presentations.operate",
              sessionCode: code,
            });
            if (!dec.allowed) {
              socket.disconnect(true);
              return null;
            }
          }
        }
        try {
          const auth = PresentationSocketAuthSchema.parse(
            sanitizeSocketAuth(socket.handshake.auth),
          );
          if (!auth.hostToken) return null;
          try {
            await service.authorize(code, auth.hostToken);
            return auth.hostToken;
          } catch {
            // Re-verify paired remote credential on EVERY command so revocation,
            // expiry, or session end immediately cuts off already-connected sockets.
            if (pairingService) {
              const verified = await pairingService.verifyRemoteToken(
                code,
                auth.hostToken,
              );
              if (verified) return auth.hostToken;
            }
            socket.disconnect(true);
            return null;
          }
        } catch {
          return null;
        }
      };

      // Same per-minute budgets as the equivalent public HTTP routes.
      const withinAudienceQuota = async (action: string, limit: number) =>
        (
          await limiter.consume(
            `presentation:${action}:${code}:socket:${socket.id}`,
            limit,
            60,
          )
        ).allowed;

      // Forward laser/spotlight pointer events ONLY from verified host sockets (throttled)
      const handlePointer = async (
        data: import("@meetstack/contracts").PresentationPointerData,
        ack?: (res: unknown) => void,
      ) => {
        const hostToken = await verifyHostSocket();
        if (!hostToken) {
          if (typeof ack === "function")
            ack({ error: "Host authorization required" });
          return;
        }
        const quota = await limiter.consume(
          `presentation:pointer:${code}:${socket.id}`,
          300,
          10,
        );
        if (!quota.allowed) {
          if (typeof ack === "function") ack({ error: "Rate limited" });
          return;
        }
        namespace.to(room(code)).emit(PresentationEvents.POINTER, data);
        if (typeof ack === "function") ack({ ok: true });
      };
      // PresentationEvents.POINTER === "presentation:pointer" (single registration avoids duplicate quota burn)
      socket.on(PresentationEvents.POINTER, (data, ack) => {
        void handlePointer(data, ack);
      });

      socket.on(PresentationEvents.REMOTE_KEY, async (data) => {
        if (!(await verifyHostSocket())) return;
        const deck = await service.publicDeck(code);
        if (deck.source === "slidev") return;
        namespace.to(room(code)).emit(PresentationEvents.REMOTE_KEY, data);
      });
      socket.on("presentation:navigate", async (data) => {
        const hostToken = await verifyHostSocket();
        if (!hostToken) return;
        try {
          const updated = await service.navigate(code, data, hostToken);
          namespace
            .to(room(code))
            .except(`${room(code)}:host`)
            .emit(
              PresentationEvents.SNAPSHOT,
              PresentationPublicStateSchema.parse(updated),
            );
          namespace
            .to(`${room(code)}:host`)
            .emit(PresentationEvents.SNAPSHOT, updated);
        } catch {
          /* Invalid or unsupported navigation is never broadcast. */
        }
      });

      socket.on(
        "presentation:blackout",
        async (data: { isBlackout: boolean }, ack?: (res: unknown) => void) => {
          const hostToken = await verifyHostSocket();
          if (!hostToken) {
            if (typeof ack === "function")
              ack({ error: "Host authorization required" });
            return;
          }
          const quota = await limiter.consume(
            `presentation:blackout:${code}:${socket.id}`,
            30,
            60,
          );
          if (!quota.allowed) {
            if (typeof ack === "function") ack({ error: "Rate limited" });
            return;
          }
          try {
            const updated = await service.blackout(
              code,
              { isBlackout: Boolean(data?.isBlackout) },
              hostToken,
            );
            namespace.to(room(code)).emit(PresentationEvents.BLACKOUT_TOGGLED, {
              isBlackout: updated.isBlackout,
            });
            if (typeof ack === "function")
              ack({ ok: true, isBlackout: updated.isBlackout });
          } catch {
            if (typeof ack === "function")
              ack({ error: "Failed to toggle blackout" });
          }
        },
      );

      // Realtime Poll Toggle & Vote (host-only for toggle; no client role bypass)
      socket.on(
        "presentation:poll_toggle",
        async (data: { open: boolean }, ack?: (res: unknown) => void) => {
          const hostToken = await verifyHostSocket();
          if (!hostToken) {
            if (typeof ack === "function")
              ack({ error: "Host authorization required" });
            return;
          }
          const quota = await limiter.consume(
            `presentation:poll_toggle:${code}:${socket.id}`,
            30,
            60,
          );
          if (!quota.allowed) {
            if (typeof ack === "function") ack({ error: "Rate limited" });
            return;
          }
          try {
            const updated = await service.togglePoll(
              code,
              data,
              hostToken,
              false,
            );
            namespace.to(room(code)).emit(PresentationEvents.POLL_UPDATED, {
              poll: updated.poll,
            });
            if (typeof ack === "function")
              ack({ ok: true, poll: updated.poll });
          } catch {
            if (typeof ack === "function")
              ack({ error: "Failed to toggle poll" });
          }
        },
      );

      socket.on(
        "presentation:poll_vote",
        async (data: { choice: "up" | "down"; cid?: string }) => {
          if (!(await withinAudienceQuota("poll-vote", 120))) return;
          try {
            const updated = await service.votePoll(code, data);
            namespace.to(room(code)).emit(PresentationEvents.POLL_UPDATED, {
              poll: updated.poll,
            });
          } catch {
            /* ignore */
          }
        },
      );

      // Realtime Share & Bot Toggles
      socket.on("presentation:share_toggle", async (data: { on: boolean }) => {
        const hostToken = await verifyHostSocket();
        if (!hostToken) return;
        try {
          const updated = await service.toggleShare(code, data, hostToken);
          namespace.to(room(code)).emit(PresentationEvents.SHARE_UPDATED, {
            share: updated.share,
          });
        } catch {
          /* ignore */
        }
      });

      socket.on("presentation:bot_toggle", async (data: { on: boolean }) => {
        const hostToken = await verifyHostSocket();
        if (!hostToken) return;
        try {
          const updated = await service.toggleBot(code, data, hostToken);
          namespace.to(room(code)).emit(PresentationEvents.BOT_TOGGLED, {
            bot: updated.bot,
          });
        } catch {
          /* ignore */
        }
      });

      // Realtime Live Q&A Handlers
      socket.on("presentation:qa_open", async (data: any) => {
        const hostToken = await verifyHostSocket();
        if (!hostToken) return;
        try {
          const updated = await service.openQa(code, data, hostToken);
          // Emit QA_UPDATED
          namespace
            .to(`${room(code)}:host`)
            .emit(PresentationEvents.QA_UPDATED, {
              qa: updated.qa,
              questions: updated.questions,
            });
          const pub = PresentationPublicStateSchema.parse(updated);
          namespace
            .to(room(code))
            .except(`${room(code)}:host`)
            .emit(PresentationEvents.QA_UPDATED, {
              qa: pub.qa,
              publicQuestions: pub.publicQuestions,
            });
        } catch {
          /* ignore */
        }
      });

      socket.on("presentation:qa_submissions", async (data: any) => {
        const hostToken = await verifyHostSocket();
        if (!hostToken) return;
        try {
          const updated = await service.toggleQaSubmissions(
            code,
            data,
            hostToken,
          );
          namespace
            .to(`${room(code)}:host`)
            .emit(PresentationEvents.QA_UPDATED, {
              qa: updated.qa,
              questions: updated.questions,
            });
          const pub = PresentationPublicStateSchema.parse(updated);
          namespace
            .to(room(code))
            .except(`${room(code)}:host`)
            .emit(PresentationEvents.QA_UPDATED, {
              qa: pub.qa,
              publicQuestions: pub.publicQuestions,
            });
        } catch {
          /* ignore */
        }
      });

      socket.on("presentation:qa_question", async (data: any) => {
        if (!(await withinAudienceQuota("qa-submit", 60))) return;
        try {
          const full = await service.submitQuestion(code, data);
          namespace
            .to(`${room(code)}:host`)
            .emit(PresentationEvents.QA_UPDATED, {
              qa: full.qa,
              questions: full.questions,
            });
          const pub = PresentationPublicStateSchema.parse(full);
          namespace
            .to(room(code))
            .except(`${room(code)}:host`)
            .emit(PresentationEvents.QA_UPDATED, {
              qa: pub.qa,
              publicQuestions: pub.publicQuestions,
            });
        } catch {
          /* ignore */
        }
      });

      socket.on(
        "presentation:qa_action",
        async (data: {
          action: "publish" | "highlight" | "answer" | "dismiss";
          questionId: string;
        }) => {
          const hostToken = await verifyHostSocket();
          if (!hostToken) return;
          try {
            let updated: PresentationSessionState;
            if (data.action === "publish") {
              updated = await service.publishQuestion(
                code,
                data.questionId,
                hostToken,
              );
            } else if (data.action === "highlight") {
              updated = await service.highlightQuestion(
                code,
                data.questionId,
                hostToken,
              );
            } else if (data.action === "answer") {
              updated = await service.answerQuestion(
                code,
                data.questionId,
                hostToken,
              );
            } else if (data.action === "dismiss") {
              updated = await service.dismissQuestion(
                code,
                data.questionId,
                hostToken,
              );
            } else {
              return;
            }
            namespace
              .to(`${room(code)}:host`)
              .emit(PresentationEvents.QA_UPDATED, {
                qa: updated.qa,
                questions: updated.questions,
              });
            const pub = PresentationPublicStateSchema.parse(updated);
            namespace
              .to(room(code))
              .except(`${room(code)}:host`)
              .emit(PresentationEvents.QA_UPDATED, {
                qa: pub.qa,
                publicQuestions: pub.publicQuestions,
              });
          } catch {
            /* ignore */
          }
        },
      );

      socket.on(
        "presentation:qa_visibility",
        async (data: { showOnStage: boolean }) => {
          const hostToken = await verifyHostSocket();
          if (!hostToken) return;
          try {
            const updated = await service.setQaVisibility(
              code,
              data,
              hostToken,
            );
            namespace
              .to(`${room(code)}:host`)
              .emit(PresentationEvents.QA_UPDATED, {
                qa: updated.qa,
                questions: updated.questions,
              });
            const pub = PresentationPublicStateSchema.parse(updated);
            namespace
              .to(room(code))
              .except(`${room(code)}:host`)
              .emit(PresentationEvents.QA_UPDATED, {
                qa: pub.qa,
                publicQuestions: pub.publicQuestions,
              });
          } catch {
            /* ignore */
          }
        },
      );

      socket.on("presentation:qa_react", async (data: any) => {
        if (!(await withinAudienceQuota("qa-react", 120))) return;
        try {
          await service.reactQa(code, data);
          const pub = await service.publicState(code);
          const q = pub.publicQuestions?.find(
            (item) => item.id === data.questionId,
          );
          namespace.to(room(code)).emit(PresentationEvents.QA_REACTION, {
            questionId: data.questionId,
            emoji: data.emoji,
            reactions: q?.reactions || {},
            burst: [
              { id: `qr_${Date.now()}_${Math.random()}`, emoji: data.emoji },
            ],
          });
        } catch {
          /* ignore */
        }
      });

      socket.on("disconnect", () => {
        const count = getAudienceCount(code);
        namespace.to(room(code)).emit(PresentationEvents.AUDIENCE_COUNT, {
          connectedAudience: count,
        });
      });
    })().catch(() => socket.disconnect(true));
  });

  const pending = new Map<string, ReturnType<typeof setTimeout>>();
  const bursts = new Map<string, Array<{ id: string; emoji: string }>>();

  // Bot & Metrics ticker loop
  const ticker = setInterval(async () => {
    try {
      const activeRooms = new Set<string>();
      for (const [r] of namespace.adapter.rooms) {
        if (/^presentation:[^:]+$/.test(r)) {
          activeRooms.add(r.replace("presentation:", ""));
        }
      }

      for (const code of activeRooms) {
        try {
          const pub = await service.publicState(code);
          const audience = getAudienceCount(code);

          // Bot reactions injection if silence > 20s
          if (pub.bot.on && audience > 0) {
            const lastReaction = lastHumanReactionTime.get(code) ?? 0;
            if (Date.now() - lastReaction > 20000) {
              const emojis = ["🔥", "👏", "❤️", "💡", "🚀", "🎉"];
              const randomEmoji =
                emojis[Math.floor(Math.random() * emojis.length)] ?? "🔥";
              namespace.to(room(code)).emit(PresentationEvents.REACTION_BURST, {
                reactions: pub.reactions,
                burst: [{ id: `bot_${Date.now()}`, emoji: randomEmoji }],
              });
              lastHumanReactionTime.set(code, Date.now() - 10000);
            }
          }
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* ignore */
    }
  }, 5000);

  app.addHook("onClose", async () => {
    clearInterval(ticker);
    for (const timeout of pending.values()) clearTimeout(timeout);
    pending.clear();
    bursts.clear();
  });

  return {
    disconnectPairedSockets(code: string, remoteToken?: string): number {
      let disconnected = 0;
      for (const socket of namespace.sockets.values()) {
        const data = socket.data as {
          code?: string;
          isPairedRemote?: boolean;
          remoteToken?: string;
        };
        if (
          data.code === code &&
          data.isPairedRemote &&
          (!remoteToken || data.remoteToken === remoteToken)
        ) {
          socket.disconnect(true);
          disconnected += 1;
        }
      }
      return disconnected;
    },
    async navigateSlidev(code: string, input: unknown, token?: string) {
      return executePlayback(
        code,
        PresentationPlaybackCommandSchema.parse(input),
        token,
      );
    },
    publish(
      code: string,
      state: PresentationSessionState,
      action:
        | "nav"
        | "blackout"
        | "timer"
        | "links"
        | "end"
        | "poll"
        | "share"
        | "bot"
        | "qa",
    ) {
      const publicState = PresentationPublicStateSchema.parse(state);
      namespace
        .to(room(code))
        .except(`${room(code)}:host`)
        .emit(PresentationEvents.SNAPSHOT, publicState);
      namespace
        .to(`${room(code)}:host`)
        .emit(PresentationEvents.SNAPSHOT, state);
      if (action === "qa") {
        namespace.to(`${room(code)}:host`).emit(PresentationEvents.QA_UPDATED, {
          qa: state.qa,
          questions: state.questions,
        });
        namespace
          .to(room(code))
          .except(`${room(code)}:host`)
          .emit(PresentationEvents.QA_UPDATED, {
            qa: publicState.qa,
            publicQuestions: publicState.publicQuestions,
          });
      }
      if (action === "nav") {
        const slideChanged = {
          currentSlideIndex: state.currentSlideIndex,
          currentStepIndex: state.currentStepIndex,
          currentSlide: publicState.currentSlide,
          isBlackout: state.isBlackout,
        };
        // The next slide title is future content: host room only.
        namespace
          .to(room(code))
          .except(`${room(code)}:host`)
          .emit(PresentationEvents.SLIDE_CHANGED, slideChanged);
        namespace
          .to(`${room(code)}:host`)
          .emit(PresentationEvents.SLIDE_CHANGED, {
            ...slideChanged,
            nextSlideTitle: state.nextSlideTitle,
          });
      }
      if (action === "nav")
        namespace.to(room(code)).emit(PresentationEvents.STEP_CHANGED, {
          currentSlideIndex: state.currentSlideIndex,
          currentStepIndex: state.currentStepIndex,
        });
      if (action === "blackout")
        namespace.to(room(code)).emit(PresentationEvents.BLACKOUT_TOGGLED, {
          isBlackout: state.isBlackout,
        });
      if (action === "timer")
        namespace.to(room(code)).emit(PresentationEvents.TIMER_UPDATED, {
          isTimerRunning: state.isTimerRunning,
          elapsedSeconds: state.elapsedSeconds,
          pacingDeviationSeconds: state.pacingDeviationSeconds,
        });
      if (action === "links")
        namespace.to(room(code)).emit(PresentationEvents.LINKS_UPDATED, {
          activeLinks: state.activeLinks,
        });
      if (action === "poll")
        namespace.to(room(code)).emit(PresentationEvents.POLL_UPDATED, {
          poll: state.poll,
        });
      if (action === "share")
        namespace.to(room(code)).emit(PresentationEvents.SHARE_UPDATED, {
          share: state.share,
        });
      if (action === "bot")
        namespace.to(room(code)).emit(PresentationEvents.BOT_TOGGLED, {
          bot: state.bot,
        });
      if (!state.isPresenting) {
        namespace.to(room(code)).emit(PresentationEvents.ENDED, {
          code,
          endedAt: new Date().toISOString(),
        });
        setTimeout(() => {
          namespace.in(`${room(code)}:audience`).disconnectSockets(false);
          namespace.in(`${room(code)}:stage`).disconnectSockets(false);
        }, 150);
      }
    },
    reaction(code: string, reaction: { id: string; emoji: string }) {
      lastHumanReactionTime.set(code, Date.now());
      bursts.set(code, [...(bursts.get(code) ?? []), reaction].slice(-50));
      if (pending.has(code)) return;
      const timeout = setTimeout(() => {
        pending.delete(code);
        const burst = bursts.get(code) ?? [];
        bursts.delete(code);
        void service
          .publicState(code)
          .then((state) => {
            namespace.to(room(code)).emit(PresentationEvents.REACTION_BURST, {
              reactions: state.reactions,
              burst,
            });
          })
          .catch(() => undefined);
      }, 250);
      timeout.unref();
      pending.set(code, timeout);
    },
    qaReaction(code: string, reaction: { questionId: string; emoji: string }) {
      lastHumanReactionTime.set(code, Date.now());
      void service
        .publicState(code)
        .then((st) => {
          const q = st.publicQuestions?.find(
            (item) => item.id === reaction.questionId,
          );
          namespace.to(room(code)).emit(PresentationEvents.QA_REACTION, {
            questionId: reaction.questionId,
            emoji: reaction.emoji,
            reactions: q?.reactions || {},
            burst: [
              {
                id: `qr_${Date.now()}_${Math.random()}`,
                emoji: reaction.emoji,
              },
            ],
          });
        })
        .catch(() => undefined);
    },
  };
}

export function attachQuizRealtime(
  io: ReturnType<typeof attachRealtime>,
  quizSession: {
    authorizeHost(sessionId: string, hostToken?: string): unknown;
    authorizeParticipant(
      sessionId: string,
      participantId?: string,
      participantToken?: string,
    ): unknown;
    getPublicState(
      sessionId: string,
      participantId?: string,
      participantToken?: string,
    ): unknown;
    getHostState(sessionId: string, hostToken?: string): unknown;
    getHostStateBySessionId?(sessionId: string): unknown;
    setStageStatus?(
      sessionId: string,
      connectedCount: number,
      audioEnabled?: boolean,
    ): void;
    setRealtimeHook(
      hook: (
        event: string,
        session: { id: string },
        extra?: Record<string, unknown>,
      ) => void,
    ): void;
  },
  limiter: CriticalRateLimiter,
  featureAccess?: FeatureAccessService,
) {
  const namespace = (io as unknown as Server).of("/quiz");
  const roomHost = (sessionId: string) => `quiz:${sessionId}:host`;
  const roomScreen = (sessionId: string) => `quiz:${sessionId}:screen`;
  const roomParticipants = (sessionId: string) =>
    `quiz:${sessionId}:participants`;

  const updateStageCount = (sessionId: string, audioEnabled?: boolean) => {
    const room = namespace.adapter.rooms.get(roomScreen(sessionId));
    const count = room ? room.size : 0;
    quizSession.setStageStatus?.(sessionId, count, audioEnabled);
  };

  namespace.use((socket, next) => {
    void (async () => {
      const auth = socket.handshake.auth as {
        sessionId?: string;
        role?: "host" | "screen" | "participant";
        hostToken?: string;
        participantId?: string;
        participantToken?: string;
      };
      if (
        typeof auth?.sessionId !== "string" ||
        !auth.role ||
        !["host", "screen", "participant"].includes(auth.role) ||
        (auth.role === "participant" &&
          (!auth.participantId || !auth.participantToken))
      ) {
        throw new Error("Missing quiz auth");
      }
      const quota = await limiter.consume(
        `quiz-socket:${socketClientIp(io, socket)}`,
        300,
        60,
      );
      if (!quota.allowed) throw new Error("Rate limited");

      if (auth.role === "host") {
        quizSession.authorizeHost(auth.sessionId, auth.hostToken);
      } else if (auth.role === "participant" && auth.participantId) {
        quizSession.authorizeParticipant(
          auth.sessionId,
          auth.participantId,
          auth.participantToken,
        );
      } else {
        quizSession.getPublicState(auth.sessionId);
      }

      socket.data = { ...auth, iamAuth: null };
      await bindSocketIdentity(
        socket,
        realtimeAuthByServer.get(io),
        featureAccess,
        "quiz",
        "requiresLogin",
        "quiz.operate",
      );
      next();
    })().catch(() => next(new Error("Acesso à sessão de quiz recusado")));
  });

  namespace.on("connection", (socket) => {
    const auth = socket.data as {
      sessionId: string;
      role: "host" | "screen" | "participant";
      hostToken?: string;
      participantId?: string;
      participantToken?: string;
    };

    if (auth.role === "host") {
      void socket.join(roomHost(auth.sessionId));
      try {
        socket.emit(
          "quiz:session:updated",
          quizSession.getHostState(auth.sessionId, auth.hostToken),
        );
      } catch {
        /* ignore */
      }
    } else if (auth.role === "screen") {
      void socket.join(roomScreen(auth.sessionId));
      updateStageCount(auth.sessionId);
      // Screens are anonymous and every update fans out to all quiz rooms:
      // drop repeated values and cap toggles per socket.
      let lastAudioEnabled: boolean | undefined;
      socket.on("quiz:stage:audio", async (payload: { enabled?: boolean }) => {
        const enabled = Boolean(payload?.enabled);
        if (enabled === lastAudioEnabled) return;
        lastAudioEnabled = enabled;
        const quota = await limiter.consume(
          `quiz-stage-audio:${auth.sessionId}:${socket.id}`,
          30,
          60,
        );
        if (!quota.allowed) return;
        updateStageCount(auth.sessionId, enabled);
      });
      socket.on("disconnect", () => {
        updateStageCount(auth.sessionId);
      });
      try {
        socket.emit(
          "quiz:session:updated",
          quizSession.getPublicState(auth.sessionId),
        );
      } catch {
        /* ignore */
      }
    } else {
      void socket.join(roomParticipants(auth.sessionId));
      if (auth.participantId) {
        void socket.join(`quiz:${auth.sessionId}:p:${auth.participantId}`);
      }
      try {
        socket.emit(
          "quiz:session:updated",
          quizSession.getPublicState(
            auth.sessionId,
            auth.participantId,
            auth.participantToken,
          ),
        );
      } catch {
        /* ignore */
      }
    }
  });

  quizSession.setRealtimeHook((event, session) => {
    try {
      const publicState = quizSession.getPublicState(session.id);
      namespace.to(roomScreen(session.id)).emit(event, publicState);

      const hostState =
        quizSession.getHostStateBySessionId?.(session.id) ?? publicState;
      namespace.to(roomHost(session.id)).emit(event, hostState);

      // Emit personalized public state to each connected participant socket
      const pRoom = namespace.adapter.rooms.get(roomParticipants(session.id));
      if (pRoom && pRoom.size > 0) {
        for (const socketId of pRoom) {
          const s = namespace.sockets.get(socketId);
          if (!s) continue;
          const sData = s.data as {
            participantId?: string;
            participantToken?: string;
          };
          const pState = sData?.participantId
            ? quizSession.getPublicState(
                session.id,
                sData.participantId,
                sData.participantToken,
              )
            : publicState;
          s.emit(event, pState);
        }
      }
    } catch {
      /* ignore broadcast errors */
    }
  });
}

export function attachWordCloudRealtime(
  io: ReturnType<typeof attachRealtime>,
  wordCloudService: {
    authorizeParticipant(
      sessionId: string,
      participantId: string,
      participantToken?: string,
    ): unknown;
    getPublicState(sessionId: string, participantId?: string): unknown;
    getHostState(sessionId: string, hostToken?: string): unknown;
    setRealtimeHook(
      hook: (
        event: string,
        session: { id: string },
        extra?: Record<string, unknown>,
      ) => void,
    ): void;
  },
  limiter: CriticalRateLimiter,
  featureAccess?: FeatureAccessService,
) {
  const namespace = (io as unknown as Server).of("/wordcloud");
  const roomHost = (sessionId: string) => `wc:${sessionId}:host`;
  const roomScreen = (sessionId: string) => `wc:${sessionId}:screen`;
  const roomParticipants = (sessionId: string) =>
    `wc:${sessionId}:participants`;

  namespace.use((socket, next) => {
    void (async () => {
      const auth = socket.handshake.auth as {
        sessionId?: string;
        role?: "host" | "screen" | "participant";
        hostToken?: string;
        participantId?: string;
        participantToken?: string;
      };
      if (
        typeof auth?.sessionId !== "string" ||
        !auth.role ||
        !["host", "screen", "participant"].includes(auth.role) ||
        (auth.role === "participant" &&
          (!auth.participantId || !auth.participantToken))
      ) {
        throw new Error("Missing word cloud auth");
      }
      const quota = await limiter.consume(
        `wc-socket:${socketClientIp(io, socket)}`,
        300,
        60,
      );
      if (!quota.allowed) throw new Error("Rate limited");

      if (auth.role === "host") {
        wordCloudService.getHostState(auth.sessionId, auth.hostToken);
      } else {
        if (auth.role === "participant" && auth.participantId) {
          wordCloudService.authorizeParticipant(
            auth.sessionId,
            auth.participantId,
            auth.participantToken,
          );
        }
        wordCloudService.getPublicState(auth.sessionId);
      }
      socket.data = { ...auth, iamAuth: null };
      await bindSocketIdentity(
        socket,
        realtimeAuthByServer.get(io),
        featureAccess,
        "word_cloud",
        "requiresLogin",
        "wordcloud.moderate",
      );
      next();
    })().catch(() => next(new Error("Acesso à nuvem de palavras recusado")));
  });

  namespace.on("connection", (socket) => {
    const auth = socket.data as {
      sessionId: string;
      role: "host" | "screen" | "participant";
      hostToken?: string;
      participantId?: string;
      participantToken?: string;
    };
    if (auth.role === "host") {
      void socket.join(roomHost(auth.sessionId));
      try {
        const publicState = wordCloudService.getPublicState(auth.sessionId);
        const hostState = wordCloudService.getHostState(
          auth.sessionId,
          auth.hostToken,
        );
        socket.emit("wordcloud:session:updated", {
          publicState,
          hostState,
        });
      } catch {
        /* ignore */
      }
    } else if (auth.role === "screen") {
      void socket.join(roomScreen(auth.sessionId));
      try {
        socket.emit(
          "wordcloud:session:updated",
          wordCloudService.getPublicState(auth.sessionId),
        );
      } catch {
        /* ignore */
      }
    } else {
      void socket.join(roomParticipants(auth.sessionId));
      try {
        socket.emit(
          "wordcloud:session:updated",
          wordCloudService.getPublicState(auth.sessionId, auth.participantId),
        );
      } catch {
        /* ignore */
      }
    }
  });

  wordCloudService.setRealtimeHook((event, session, extra) => {
    try {
      const publicState = wordCloudService.getPublicState(session.id);
      namespace.to(roomScreen(session.id)).emit(event, publicState);
      namespace.to(roomParticipants(session.id)).emit(event, publicState);
      namespace.to(roomHost(session.id)).emit(event, {
        publicState,
        ...(extra ?? {}),
      });
    } catch {
      /* ignore broadcast errors */
    }
  });
}
