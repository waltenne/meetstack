import { Server } from "socket.io";
import type { FastifyInstance } from "fastify";
import {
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
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

export const raffleRoom = (code: string) => `session:${code}`;

export function attachRealtime(
  app: FastifyInstance,
  service: LiveRaffleService,
  limiter: CriticalRateLimiter,
  corsOrigin: string | boolean,
) {
  const io = new Server<
    Record<string, never>,
    RaffleServerEvents & PresentationServerEvents,
    Record<string, never>,
    { code: string; role: string }
  >(app.server, {
    cors: { origin: corsOrigin, methods: ["GET", "POST"] },
    maxHttpBufferSize: 16384,
    allowRequest: (request, callback) => {
      const origin = request.headers.origin;
      callback(
        null,
        !origin ||
          corsOrigin === true ||
          corsOrigin === "*" ||
          origin === corsOrigin,
      );
    },
  });
  io.use((socket, next) => {
    void (async () => {
      const auth = RaffleSocketAuthSchema.parse(socket.handshake.auth);
      const quota = await limiter.consume(
        `socket:${socket.handshake.address}`,
        30,
        60,
      );
      if (!quota.allowed) throw new Error("Rate limited");
      if (auth.role === "host") {
        const authorization = socket.handshake.headers.authorization;
        const token =
          authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] ??
          auth.hostToken;
        await service.authorize(auth.code, token);
      } else {
        await service.publicState(auth.code);
      }
      socket.data = { code: auth.code, role: auth.role };
      next();
    })().catch(() => next(new Error("Acesso à sessão recusado")));
  });
  io.on("connection", (socket) => {
    void (async () => {
      const { code, role } = socket.data;
      await socket.join(raffleRoom(code));
      if (role === "host") await socket.join(`${raffleRoom(code)}:host`);
      const snapshot = await service.publicState(code);
      socket.emit(RaffleEvents.snapshot, {
        ...snapshot,
        ...(await service.history(code)),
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
) {
  const namespace = io.of("/presentations");
  const room = (code: string) => `presentation:${code}`;
  const lastHumanReactionTime = new Map<string, number>();

  namespace.use((socket, next) => {
    void (async () => {
      const auth = PresentationSocketAuthSchema.parse(socket.handshake.auth);
      const quota = await limiter.consume(
        `presentation:socket:${socket.handshake.address}`,
        30,
        60,
      );
      if (!quota.allowed) throw new Error("Rate limited");
      if (auth.role === "host")
        await service.authorize(auth.code, auth.hostToken);
      else await service.publicState(auth.code);
      socket.data = { code: auth.code, role: auth.role };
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
          ? await service.admin(
              code,
              PresentationSocketAuthSchema.parse(socket.handshake.auth)
                .hostToken,
            )
          : await service.publicState(code);
      socket.emit(PresentationEvents.SNAPSHOT, state);

      // Forward laser/spotlight pointer events to ALL clients in session (stage, audience, remote)
      socket.on(PresentationEvents.POINTER, (data) => {
        namespace.to(room(code)).emit(PresentationEvents.POINTER, data);
      });
      socket.on("presentation:pointer", (data) => {
        namespace.to(room(code)).emit(PresentationEvents.POINTER, data);
      });

      // Forward remote keys (ArrowRight, ArrowLeft, b, f, v, etc.) to ALL clients in session
      socket.on(PresentationEvents.REMOTE_KEY, (data) => {
        namespace.to(room(code)).emit(PresentationEvents.REMOTE_KEY, data);
      });
      socket.on("presentation:remote_key", (data) => {
        namespace.to(room(code)).emit(PresentationEvents.REMOTE_KEY, data);
      });

      // Forward instant navigation & blackout to all clients
      socket.on(
        "presentation:navigate",
        async (data: { slideIndex: number; stepIndex: number }) => {
          try {
            const pubDeck = await service.publicDeck(code);
            const slide = pubDeck.slides[data.slideIndex] ?? pubDeck.slides[0];
            if (!slide) return;
            const nextSlide = pubDeck.slides[data.slideIndex + 1];
            namespace.to(room(code)).emit(PresentationEvents.SLIDE_CHANGED, {
              currentSlideIndex: data.slideIndex,
              currentStepIndex: data.stepIndex,
              currentSlide: slide,
              nextSlideTitle: nextSlide?.title,
              isBlackout: false,
            });
            namespace.to(room(code)).emit(PresentationEvents.STEP_CHANGED, {
              currentSlideIndex: data.slideIndex,
              currentStepIndex: data.stepIndex,
            });
          } catch {
            /* ignore */
          }
        },
      );

      socket.on("presentation:blackout", (data: { isBlackout: boolean }) => {
        namespace.to(room(code)).emit(PresentationEvents.BLACKOUT_TOGGLED, {
          isBlackout: data.isBlackout,
        });
      });

      // Realtime Poll Toggle & Vote
      socket.on("presentation:poll_toggle", async (data: { open: boolean }) => {
        try {
          const auth = PresentationSocketAuthSchema.parse(socket.handshake.auth);
          const updated = await service.togglePoll(code, data, auth.hostToken);
          namespace.to(room(code)).emit(PresentationEvents.POLL_UPDATED, {
            poll: updated.poll,
          });
        } catch {
          /* ignore */
        }
      });

      socket.on(
        "presentation:poll_vote",
        async (data: { choice: "up" | "down"; cid?: string }) => {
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
        try {
          const auth = PresentationSocketAuthSchema.parse(socket.handshake.auth);
          const updated = await service.toggleShare(code, data, auth.hostToken);
          namespace.to(room(code)).emit(PresentationEvents.SHARE_UPDATED, {
            share: updated.share,
          });
        } catch {
          /* ignore */
        }
      });

      socket.on("presentation:bot_toggle", async (data: { on: boolean }) => {
        try {
          const auth = PresentationSocketAuthSchema.parse(socket.handshake.auth);
          const updated = await service.toggleBot(code, data, auth.hostToken);
          namespace.to(room(code)).emit(PresentationEvents.BOT_TOGGLED, {
            bot: updated.bot,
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
        if (r.startsWith("presentation:") && !r.includes(":")) {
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
              const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)] ?? "🔥";
              bursts.set(code, [
                ...(bursts.get(code) ?? []),
                { id: `bot_${Date.now()}`, emoji: randomEmoji },
              ]);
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
    publish(
      code: string,
      state: PresentationSessionState,
      action: "nav" | "blackout" | "timer" | "links" | "end" | "poll" | "share" | "bot",
    ) {
      const publicState = PresentationPublicStateSchema.parse(state);
      namespace
        .to(room(code))
        .except(`${room(code)}:host`)
        .emit(PresentationEvents.SNAPSHOT, publicState);
      namespace
        .to(`${room(code)}:host`)
        .emit(PresentationEvents.SNAPSHOT, state);
      if (action === "nav")
        namespace.to(room(code)).emit(PresentationEvents.SLIDE_CHANGED, {
          currentSlideIndex: state.currentSlideIndex,
          currentStepIndex: state.currentStepIndex,
          currentSlide: publicState.currentSlide,
          nextSlideTitle: state.nextSlideTitle,
          isBlackout: state.isBlackout,
        });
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
      if (!state.isPresenting)
        namespace.to(room(code)).emit(PresentationEvents.ENDED, {
          code,
          endedAt: new Date().toISOString(),
        });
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
  };
}
