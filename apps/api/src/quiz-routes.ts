import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  QuizAnswerPayloadSchema,
  QuizQuestionV2Schema,
  QuizRoundSchema,
  QuizSettingsSchema,
  QuizStatusSchema,
} from "@meetstack/contracts";
import {
  InteractionError,
  QuizManagementService,
  QuizSessionService,
} from "@meetstack/module-live-interactions/server";

function getWorkspaceId(req: FastifyRequest): string {
  const header = req.headers["x-workspace-id"];
  if (typeof header === "string" && header.trim()) {
    return header.trim().slice(0, 80);
  }
  return "default";
}

function getBearerToken(req: FastifyRequest): string | undefined {
  const auth = req.headers.authorization;
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    return auth.slice(7).trim();
  }
  return undefined;
}

export function registerQuizRoutes(
  rootApp: FastifyInstance,
  quizManagement: QuizManagementService,
  quizSession: QuizSessionService,
) {
  void rootApp.register(async (app) => {
    app.setErrorHandler((error: unknown, _req, reply) => {
      const err = error as {
        name?: string;
        statusCode?: number;
        message?: string;
      };
      if (err instanceof InteractionError || err?.name === "InteractionError") {
        return reply.code(err.statusCode || 400).send({ message: err.message });
      }
      if (error instanceof z.ZodError) {
        return reply.code(400).send({
          message: error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        });
      }
      return reply.code(500).send({ message: "Erro interno no módulo Quiz" });
    });

    // ============================================================================
    // Quiz Management (/api/quizzes)
    // ============================================================================

    app.get("/api/quizzes/metrics", async (req) => {
      return quizManagement.getDashboardMetrics(getWorkspaceId(req));
    });

    app.get("/api/quizzes", async (req) => {
      const query = z
        .object({
          search: z.string().optional(),
          status: z
            .union([QuizStatusSchema, z.literal("all"), z.literal("active")])
            .optional(),
          includeArchived: z
            .union([z.boolean(), z.enum(["true", "false"])])
            .optional(),
          createdBy: z.string().optional(),
          dateFrom: z.string().optional(),
          dateTo: z.string().optional(),
          sortBy: z.enum(["title", "createdAt", "updatedAt"]).optional(),
          sortOrder: z.enum(["asc", "desc"]).optional(),
          page: z.coerce.number().int().min(1).optional(),
          pageSize: z.coerce.number().int().min(1).max(100).optional(),
        })
        .parse(req.query);
      const explicitIncludeArchived =
        query.includeArchived === true || query.includeArchived === "true";
      const includeArchived =
        query.status === "archived" ? true : explicitIncludeArchived;
      return quizManagement.listQuizzes({
        ...query,
        includeArchived,
        workspaceId: getWorkspaceId(req),
      });
    });

    app.post("/api/quizzes", async (req, reply) => {
      const body = z
        .object({
          title: z.string().trim().min(1).max(200),
          description: z.string().max(1000).optional(),
          createdBy: z.string().max(80).optional(),
          settings: QuizSettingsSchema.partial().optional(),
          rounds: z.array(QuizRoundSchema).optional(),
          questions: z.array(QuizQuestionV2Schema).optional(),
        })
        .parse(req.body);
      const created = quizManagement.createQuiz({
        ...body,
        workspaceId: getWorkspaceId(req),
      });
      return reply.code(201).send(created);
    });

    app.post("/api/quizzes/import", async (req, reply) => {
      const created = quizManagement.importQuizJson(
        req.body,
        getWorkspaceId(req),
      );
      return reply.code(201).send(created);
    });

    app.get("/api/quizzes/:quizId", async (req) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      return quizManagement.getQuiz(quizId, getWorkspaceId(req));
    });

    app.patch("/api/quizzes/:quizId", async (req) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      const body = z
        .object({
          title: z.string().max(200).optional(),
          description: z.string().max(1000).optional(),
          settings: QuizSettingsSchema.partial().optional(),
          rounds: z.array(QuizRoundSchema).optional(),
          questions: z.array(QuizQuestionV2Schema).optional(),
          expectedVersion: z.number().int().optional(),
        })
        .parse(req.body);
      return quizManagement.updateQuiz(quizId, body, getWorkspaceId(req));
    });

    app.delete("/api/quizzes/:quizId", async (req) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      return quizManagement.deleteQuiz(quizId, getWorkspaceId(req));
    });

    app.post("/api/quizzes/:quizId/duplicate", async (req, reply) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      const copy = quizManagement.duplicateQuiz(quizId, getWorkspaceId(req));
      return reply.code(201).send(copy);
    });

    app.get("/api/quizzes/:quizId/validate", async (req) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      return quizManagement.validateQuiz(quizId, getWorkspaceId(req));
    });

    app.post("/api/quizzes/:quizId/publish", async (req) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      return quizManagement.publishQuiz(quizId, getWorkspaceId(req));
    });

    app.post("/api/quizzes/:quizId/archive", async (req) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      return quizManagement.archiveQuiz(quizId, getWorkspaceId(req));
    });

    app.post("/api/quizzes/:quizId/restore", async (req) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      return quizManagement.restoreQuiz(quizId, getWorkspaceId(req));
    });

    app.get("/api/quizzes/:quizId/export", async (req, reply) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      const json = quizManagement.exportQuizJson(quizId, getWorkspaceId(req));
      return reply
        .header("Content-Type", "application/json; charset=utf-8")
        .header(
          "Content-Disposition",
          `attachment; filename="quiz-${quizId}.json"`,
        )
        .send(json);
    });

    // ============================================================================
    // Questions & Rounds
    // ============================================================================

    app.post("/api/quizzes/:quizId/questions", async (req, reply) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      const body = QuizQuestionV2Schema.partial()
        .extend({ type: QuizQuestionV2Schema.shape.type })
        .parse(req.body);
      const updated = quizManagement.addQuestion(
        quizId,
        body,
        getWorkspaceId(req),
      );
      return reply.code(201).send(updated);
    });

    app.patch("/api/quizzes/:quizId/questions/:questionId", async (req) => {
      const { quizId, questionId } = z
        .object({ quizId: z.string(), questionId: z.string() })
        .parse(req.params);
      const body = QuizQuestionV2Schema.partial().parse(req.body);
      return quizManagement.updateQuestion(
        quizId,
        questionId,
        body,
        getWorkspaceId(req),
      );
    });

    app.delete("/api/quizzes/:quizId/questions/:questionId", async (req) => {
      const { quizId, questionId } = z
        .object({ quizId: z.string(), questionId: z.string() })
        .parse(req.params);
      return quizManagement.deleteQuestion(
        quizId,
        questionId,
        getWorkspaceId(req),
      );
    });

    app.post(
      "/api/quizzes/:quizId/questions/:questionId/duplicate",
      async (req, reply) => {
        const { quizId, questionId } = z
          .object({ quizId: z.string(), questionId: z.string() })
          .parse(req.params);
        const updated = quizManagement.duplicateQuestion(
          quizId,
          questionId,
          getWorkspaceId(req),
        );
        return reply.code(201).send(updated);
      },
    );

    app.put("/api/quizzes/:quizId/questions/order", async (req) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      const { orderedIds } = z
        .object({ orderedIds: z.array(z.string().min(1)) })
        .parse(req.body);
      return quizManagement.reorderQuestions(
        quizId,
        orderedIds,
        getWorkspaceId(req),
      );
    });

    app.post("/api/quizzes/:quizId/rounds", async (req, reply) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      const body = QuizRoundSchema.partial()
        .extend({ title: z.string().min(1).max(160) })
        .parse(req.body);
      const updated = quizManagement.addRound(
        quizId,
        body,
        getWorkspaceId(req),
      );
      return reply.code(201).send(updated);
    });

    app.patch("/api/quizzes/:quizId/rounds/:roundId", async (req) => {
      const { quizId, roundId } = z
        .object({ quizId: z.string(), roundId: z.string() })
        .parse(req.params);
      const body = QuizRoundSchema.partial().parse(req.body);
      return quizManagement.updateRound(
        quizId,
        roundId,
        body,
        getWorkspaceId(req),
      );
    });

    app.delete("/api/quizzes/:quizId/rounds/:roundId", async (req) => {
      const { quizId, roundId } = z
        .object({ quizId: z.string(), roundId: z.string() })
        .parse(req.params);
      return quizManagement.deleteRound(quizId, roundId, getWorkspaceId(req));
    });

    // ============================================================================
    // Sessions & Control Room
    // ============================================================================

    app.post("/api/quizzes/:quizId/sessions", async (req, reply) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      const created = quizSession.createSession(quizId, {
        workspaceId: getWorkspaceId(req),
      });
      return reply.code(201).send(created);
    });

    app.get("/api/quizzes/:quizId/sessions", async (req) => {
      const { quizId } = z.object({ quizId: z.string() }).parse(req.params);
      return quizSession.listSessionsForQuiz(quizId, getWorkspaceId(req));
    });

    app.get("/api/quiz-sessions", async (req) => {
      const query = z
        .object({
          status: z
            .enum(["active", "interrupted", "history", "all"])
            .optional(),
          quizId: z.string().optional(),
        })
        .parse(req.query);
      return quizSession.listSessions({
        workspaceId: getWorkspaceId(req),
        status: query.status,
        quizId: query.quizId,
      });
    });

    app.post("/api/quiz-sessions/:sessionId/recover", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      const token = getBearerToken(req);
      const adminToken = process.env.MEETSTACK_ADMIN_TOKEN?.trim();
      const isAdmin = Boolean(adminToken && token === adminToken);
      return quizSession.recoverSession(sessionId, getWorkspaceId(req), {
        hostToken: token,
        isAdmin,
      });
    });

    app.post("/api/quiz-sessions/:sessionId/force-close", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      const body = z
        .object({ mode: z.enum(["finish", "cancel"]).default("finish") })
        .parse(req.body ?? {});
      const token = getBearerToken(req);
      const adminToken = process.env.MEETSTACK_ADMIN_TOKEN?.trim();
      const isAdmin = Boolean(adminToken && token === adminToken);
      return quizSession.forceCloseSession(
        sessionId,
        body.mode,
        getWorkspaceId(req),
        { hostToken: token, isAdmin },
      );
    });

    app.post("/api/quiz-sessions/:sessionId/start-countdown", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.startCountdown(sessionId, getBearerToken(req));
    });

    app.get("/api/quiz-sessions/:sessionId", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.getHostState(sessionId, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/start", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.startQuiz(sessionId, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/start-question", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.startQuestion(sessionId, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/pause", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.pauseQuestion(sessionId, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/resume", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.resumeQuestion(sessionId, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/close-question", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.closeQuestion(sessionId, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/reveal-answer", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.revealAnswer(sessionId, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/leaderboard", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.showLeaderboard(sessionId, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/next", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.nextItem(sessionId, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/finish", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.finishSession(sessionId, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/podium/:action", async (req) => {
      const { sessionId, action } = z
        .object({
          sessionId: z.string(),
          action: z.enum([
            "prepare",
            "start",
            "pause",
            "resume",
            "reveal-bronze",
            "reveal-silver",
            "reveal-champion",
            "next",
            "skip",
            "replay",
            "exit",
          ]),
        })
        .parse(req.params);
      return quizSession.podiumAction(sessionId, action, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/cancel", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.cancelSession(sessionId, getBearerToken(req));
    });

    app.post("/api/quiz-sessions/:sessionId/lock-join", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      const { locked } = z.object({ locked: z.boolean() }).parse(req.body);
      return quizSession.setJoinLocked(sessionId, locked, getBearerToken(req));
    });

    app.post(
      "/api/quiz-sessions/:sessionId/participants/:participantId/remove",
      async (req) => {
        const { sessionId, participantId } = z
          .object({ sessionId: z.string(), participantId: z.string() })
          .parse(req.params);
        const { block } = z
          .object({ block: z.boolean().default(false) })
          .parse(req.body ?? {});
        return quizSession.removeParticipant(
          sessionId,
          participantId,
          block,
          getBearerToken(req),
        );
      },
    );

    // ============================================================================
    // Results, Analytics & Manual Grading
    // ============================================================================

    app.get("/api/quiz-sessions/:sessionId/results", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.getAnalytics(sessionId, {
        hostToken: getBearerToken(req),
      });
    });

    app.get("/api/quiz-sessions/:sessionId/analytics", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.getAnalytics(sessionId, {
        hostToken: getBearerToken(req),
      });
    });

    app.get("/api/quiz-sessions/:sessionId/leaderboard", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      return quizSession.getAnalytics(sessionId, {
        hostToken: getBearerToken(req),
      }).leaderboard;
    });

    app.patch(
      "/api/quiz-sessions/:sessionId/responses/:responseId/correction",
      async (req) => {
        const { sessionId, responseId } = z
          .object({ sessionId: z.string(), responseId: z.string() })
          .parse(req.params);
        const body = z
          .object({
            isCorrect: z.boolean(),
            applyToEquivalent: z.boolean().optional(),
            reason: z.string().max(300).optional(),
          })
          .parse(req.body);
        return quizSession.correctTypedResponse(
          sessionId,
          responseId,
          body,
          getBearerToken(req),
        );
      },
    );

    app.get("/api/quiz-sessions/:sessionId/export", async (req, reply) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      const { format } = z
        .object({
          format: z
            .enum([
              "json",
              "leaderboard-csv",
              "leaderboard_csv",
              "participants-csv",
              "participants_csv",
              "responses-csv",
              "responses_csv",
            ])
            .default("json"),
        })
        .parse(req.query);
      const normalizedFormat = format.replace("_", "-") as
        "json" | "leaderboard-csv" | "participants-csv" | "responses-csv";
      const result = quizSession.exportSession(sessionId, normalizedFormat, {
        hostToken: getBearerToken(req),
      });
      return reply
        .header("Content-Type", result.contentType)
        .header(
          "Content-Disposition",
          `attachment; filename="${result.filename}"`,
        )
        .send(result.content);
    });

    // ============================================================================
    // Public Participation Endpoints
    // ============================================================================

    app.get("/api/public/quiz-sessions/:joinCode", async (req) => {
      const { joinCode } = z.object({ joinCode: z.string() }).parse(req.params);
      return quizSession.getPublicSessionInfoByCode(joinCode);
    });

    app.post("/api/public/quiz-sessions/:joinCode/join", async (req, reply) => {
      const { joinCode } = z.object({ joinCode: z.string() }).parse(req.params);
      const body = z
        .object({
          displayName: z.string().max(80),
          participantId: z.string().optional(),
          participantToken: z.string().optional(),
        })
        .parse(req.body);
      const result = quizSession.joinByCode(joinCode, body);
      return reply.code(201).send(result);
    });

    app.get(
      "/api/public/quiz-sessions/:sessionId/state",
      async (req, reply) => {
        const { sessionId } = z
          .object({ sessionId: z.string() })
          .parse(req.params);
        const { participantId, participantToken } = z
          .object({
            participantId: z.string().optional(),
            participantToken: z.string().optional(),
          })
          .parse(req.query);
        const resolvedToken = participantToken ?? getBearerToken(req);
        if (participantId && !resolvedToken) {
          return reply
            .code(401)
            .send({ message: "Token de participante obrigatório." });
        }
        return quizSession.getPublicState(
          sessionId,
          participantId,
          resolvedToken,
        );
      },
    );

    app.post("/api/public/quiz-sessions/:sessionId/answers", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string() })
        .parse(req.params);
      const body = z
        .object({
          participantId: z.string().min(1),
          participantToken: z.string().optional(),
          payload: QuizAnswerPayloadSchema,
        })
        .parse(req.body);
      return quizSession.submitAnswer(sessionId, {
        participantId: body.participantId,
        participantToken: body.participantToken ?? getBearerToken(req),
        payload: body.payload,
      });
    });
  });
}
