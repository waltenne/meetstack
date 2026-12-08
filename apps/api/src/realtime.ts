import { randomUUID } from "node:crypto";
import { z } from "zod";
import { PresentationConflictError } from "@meetstack/core/server";
import { Server } from "socket.io";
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
import type { FeatureAccessService } from "@meetstack/core/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

function checkSocketFeature(
  featureAccess: FeatureAccessService | undefined,
  featureKey: string,
  socket: {
    handshake: {
      headers: Record<string, string | string[] | undefined>;
      auth?: Record<string, unknown>;
    };
  },
) {
  if (!featureAccess) return;
  const header = (name: string) => {
    const val = socket.handshake.headers[name];
    return Array.isArray(val) ? val[0] : val;
  };
  const authWorkspace =
    typeof socket.handshake.auth?.workspaceId === "string"
      ? socket.handshake.auth.workspaceId
      : undefined;
  const decision = featureAccess.resolveAccess(featureKey, {
    workspaceId: header("x-workspace-id") ?? authWorkspace ?? "default",
    userId: header("x-user-id") ?? "anonymous",
    role: header("x-user-role") ?? "user",
    isInternalTester: header("x-internal-tester") === "true",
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
  corsOrigin: string | boolean,
  featureAccess?: FeatureAccessService,
  raffleService?: LiveRaffleService,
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
      checkSocketFeature(featureAccess, "draws", socket);
      const auth = RaffleSocketAuthSchema.parse(socket.handshake.auth);
      const quota = await limiter.consume(
        `socket:${socket.handshake.address}`,
        30,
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
) {
  const namespace = io.of("/presentations");
  const room = (code: string) => `presentation:${code}`;
  const lastHumanReactionTime = new Map<string, number>();

  async function executePlayback(code: string, input: unknown, token?: string) {
    const prepared = await service.beginPlaybackCommand(code, input, token);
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

  namespace.use((socket, next) => {
    void (async () => {
      checkSocketFeature(featureAccess, "presentations", socket);
      const auth = PresentationSocketAuthSchema.parse(socket.handshake.auth);
      const quota = await limiter.consume(
        `presentation:socket:${socket.handshake.address}`,
        30,
        60,
      );
      if (!quota.allowed) throw new Error("Rate limited");
      if (auth.role === "host")
        await service.authorize(auth.code, auth.hostToken);
      else {
        const pub = await service.publicState(auth.code);
        if (!pub.isPresenting) {
          throw new Error("Sessão encerrada");
        }
      }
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

      socket.on(
        "presentation:runtime_register",
        async (input: unknown, ack) => {
          if (typeof ack !== "function") return;
          const token = PresentationSocketAuthSchema.parse(
            socket.handshake.auth,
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
            PresentationSocketAuthSchema.parse(socket.handshake.auth).hostToken,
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
              PresentationSocketAuthSchema.parse(socket.handshake.auth)
                .hostToken,
            )
            .catch(() => {});
      });

      // Forward laser/spotlight pointer events to ALL clients in session (stage, audience, remote)
      socket.on(PresentationEvents.POINTER, (data) => {
        namespace.to(room(code)).emit(PresentationEvents.POINTER, data);
      });
      socket.on("presentation:pointer", (data) => {
        namespace.to(room(code)).emit(PresentationEvents.POINTER, data);
      });

      socket.on(PresentationEvents.REMOTE_KEY, async (data) => {
        if (role !== "host") return;
        const deck = await service.publicDeck(code);
        if (deck.source === "slidev") return;
        namespace.to(room(code)).emit(PresentationEvents.REMOTE_KEY, data);
      });
      socket.on("presentation:navigate", async (data) => {
        if (role !== "host") return;
        try {
          const updated = await service.navigate(
            code,
            data,
            PresentationSocketAuthSchema.parse(socket.handshake.auth).hostToken,
          );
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

      socket.on("presentation:blackout", (data: { isBlackout: boolean }) => {
        namespace.to(room(code)).emit(PresentationEvents.BLACKOUT_TOGGLED, {
          isBlackout: data.isBlackout,
        });
      });

      // Realtime Poll Toggle & Vote
      socket.on("presentation:poll_toggle", async (data: { open: boolean }) => {
        try {
          const auth = PresentationSocketAuthSchema.parse(
            socket.handshake.auth,
          );
          if (auth.role !== "host" && auth.role !== "stage") return;
          const updated = await service.togglePoll(
            code,
            data,
            auth.hostToken,
            true,
          );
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
          const auth = PresentationSocketAuthSchema.parse(
            socket.handshake.auth,
          );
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
          const auth = PresentationSocketAuthSchema.parse(
            socket.handshake.auth,
          );
          const updated = await service.toggleBot(code, data, auth.hostToken);
          namespace.to(room(code)).emit(PresentationEvents.BOT_TOGGLED, {
            bot: updated.bot,
          });
        } catch {
          /* ignore */
        }
      });

      // Realtime Live Q&A Handlers
      socket.on("presentation:qa_open", async (data: any) => {
        try {
          const auth = PresentationSocketAuthSchema.parse(
            socket.handshake.auth,
          );
          const updated = await service.openQa(code, data, auth.hostToken);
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
        try {
          const auth = PresentationSocketAuthSchema.parse(
            socket.handshake.auth,
          );
          const updated = await service.toggleQaSubmissions(
            code,
            data,
            auth.hostToken,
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
          try {
            const auth = PresentationSocketAuthSchema.parse(
              socket.handshake.auth,
            );
            let updated: PresentationSessionState;
            if (data.action === "publish") {
              updated = await service.publishQuestion(
                code,
                data.questionId,
                auth.hostToken,
              );
            } else if (data.action === "highlight") {
              updated = await service.highlightQuestion(
                code,
                data.questionId,
                auth.hostToken,
              );
            } else if (data.action === "answer") {
              updated = await service.answerQuestion(
                code,
                data.questionId,
                auth.hostToken,
              );
            } else if (data.action === "dismiss") {
              updated = await service.dismissQuestion(
                code,
                data.questionId,
                auth.hostToken,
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
          try {
            const auth = PresentationSocketAuthSchema.parse(
              socket.handshake.auth,
            );
            const updated = await service.setQaVisibility(
              code,
              data,
              auth.hostToken,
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
              const randomEmoji =
                emojis[Math.floor(Math.random() * emojis.length)] ?? "🔥";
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
      checkSocketFeature(featureAccess, "quiz", socket);
      const auth = socket.handshake.auth as {
        sessionId?: string;
        role?: "host" | "screen" | "participant";
        hostToken?: string;
        participantId?: string;
        participantToken?: string;
      };
      if (!auth?.sessionId || !auth?.role) {
        throw new Error("Missing quiz auth");
      }
      const quota = await limiter.consume(
        `quiz-socket:${socket.handshake.address}`,
        60,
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

      socket.data = auth;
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
      socket.on("quiz:stage:audio", (payload: { enabled?: boolean }) => {
        updateStageCount(auth.sessionId, Boolean(payload?.enabled));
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

  quizSession.setRealtimeHook((event, session, extra) => {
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
          s.emit(event, {
            ...((pState as Record<string, unknown>) || {}),
            ...(extra ?? {}),
          });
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
      checkSocketFeature(featureAccess, "word_cloud", socket);
      const auth = socket.handshake.auth as {
        sessionId?: string;
        role?: "host" | "screen" | "participant";
        hostToken?: string;
        participantId?: string;
      };
      if (!auth?.sessionId || !auth?.role) {
        throw new Error("Missing word cloud auth");
      }
      const quota = await limiter.consume(
        `wc-socket:${socket.handshake.address}`,
        60,
        60,
      );
      if (!quota.allowed) throw new Error("Rate limited");

      if (auth.role === "host") {
        wordCloudService.getHostState(auth.sessionId, auth.hostToken);
      } else {
        wordCloudService.getPublicState(auth.sessionId, auth.participantId);
      }
      socket.data = auth;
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
    } else if (auth.role === "screen") {
      void socket.join(roomScreen(auth.sessionId));
    } else {
      void socket.join(roomParticipants(auth.sessionId));
    }
  });

  wordCloudService.setRealtimeHook((event, session, extra) => {
    try {
      const publicState = wordCloudService.getPublicState(session.id);
      namespace.to(roomScreen(session.id)).emit(event, publicState);
      namespace.to(roomParticipants(session.id)).emit(event, {
        ...((publicState as Record<string, unknown>) || {}),
        ...(extra ?? {}),
      });
      namespace.to(roomHost(session.id)).emit(event, {
        publicState,
        ...(extra ?? {}),
      });
    } catch {
      /* ignore broadcast errors */
    }
  });
}
