import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  QuizStatusSchema,
  WordCloudQuestionSchema,
  WordCloudSettingsSchema,
  WordCloudVisualizationModeSchema,
} from "@meetstack/contracts";
import {
  InteractionError,
  WordCloudService,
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

const QuestionInputSchema = WordCloudQuestionSchema.partial().extend({
  prompt: z.string().max(400),
});

export function registerWordCloudRoutes(
  rootApp: FastifyInstance,
  wordCloudService: WordCloudService,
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
      return reply
        .code(500)
        .send({ message: "Erro interno no módulo Nuvem de Palavras" });
    });

    // ============================================================================
    // Word Cloud Activities (/api/word-clouds)
    // ============================================================================

    app.get("/api/word-clouds/metrics", async (req) => {
      return wordCloudService.getDashboardMetrics(getWorkspaceId(req));
    });

    app.get("/api/word-clouds", async (req) => {
      const query = z
        .object({
          search: z.string().optional(),
          status: z.union([QuizStatusSchema, z.literal("all")]).optional(),
          sortBy: z.enum(["title", "createdAt", "updatedAt"]).optional(),
          sortOrder: z.enum(["asc", "desc"]).optional(),
          page: z.coerce.number().int().min(1).optional(),
          pageSize: z.coerce.number().int().min(1).max(100).optional(),
        })
        .parse(req.query);
      return wordCloudService.listActivities({
        ...query,
        workspaceId: getWorkspaceId(req),
      });
    });

    app.post("/api/word-clouds", async (req, reply) => {
      const body = z
        .object({
          title: z.string().trim().min(1).max(200),
          description: z.string().max(1000).optional(),
          createdBy: z.string().max(80).optional(),
          settings: WordCloudSettingsSchema.partial().optional(),
          questions: z.array(QuestionInputSchema).optional(),
        })
        .parse(req.body);
      const created = wordCloudService.createActivity({
        ...body,
        workspaceId: getWorkspaceId(req),
      });
      return reply.code(201).send(created);
    });

    app.get("/api/word-clouds/:activityId", async (req) => {
      const { activityId } = z
        .object({ activityId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.getActivity(activityId, getWorkspaceId(req));
    });

    app.patch("/api/word-clouds/:activityId", async (req) => {
      const { activityId } = z
        .object({ activityId: z.string().min(1) })
        .parse(req.params);
      const body = z
        .object({
          title: z.string().max(200).optional(),
          description: z.string().max(1000).optional(),
          settings: WordCloudSettingsSchema.partial().optional(),
          questions: z.array(QuestionInputSchema).optional(),
        })
        .parse(req.body);
      return wordCloudService.updateActivity(
        activityId,
        body,
        getWorkspaceId(req),
      );
    });

    app.delete("/api/word-clouds/:activityId", async (req) => {
      const { activityId } = z
        .object({ activityId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.deleteActivity(activityId, getWorkspaceId(req));
    });

    app.post("/api/word-clouds/:activityId/duplicate", async (req, reply) => {
      const { activityId } = z
        .object({ activityId: z.string().min(1) })
        .parse(req.params);
      const copy = wordCloudService.duplicateActivity(
        activityId,
        getWorkspaceId(req),
      );
      return reply.code(201).send(copy);
    });

    app.post("/api/word-clouds/:activityId/publish", async (req) => {
      const { activityId } = z
        .object({ activityId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.publishActivity(activityId, getWorkspaceId(req));
    });

    app.post("/api/word-clouds/:activityId/archive", async (req) => {
      const { activityId } = z
        .object({ activityId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.archiveActivity(activityId, getWorkspaceId(req));
    });

    app.post("/api/word-clouds/:activityId/restore", async (req) => {
      const { activityId } = z
        .object({ activityId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.restoreActivity(activityId, getWorkspaceId(req));
    });

    // ============================================================================
    // Sessions & Control Room (/api/word-cloud-sessions)
    // ============================================================================

    app.post("/api/word-clouds/:activityId/sessions", async (req, reply) => {
      const { activityId } = z
        .object({ activityId: z.string().min(1) })
        .parse(req.params);
      const created = wordCloudService.createSession(activityId, {
        workspaceId: getWorkspaceId(req),
      });
      return reply.code(201).send(created);
    });

    app.get("/api/word-clouds/:activityId/sessions", async (req) => {
      const { activityId } = z
        .object({ activityId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.listSessionsForActivity(
        activityId,
        getWorkspaceId(req),
      );
    });

    app.get("/api/word-cloud-sessions/:sessionId", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.getHostState(sessionId, getBearerToken(req));
    });

    app.post("/api/word-cloud-sessions/:sessionId/open", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.openCollection(sessionId, getBearerToken(req));
    });

    app.post("/api/word-cloud-sessions/:sessionId/pause", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.pauseCollection(sessionId, getBearerToken(req));
    });

    app.post("/api/word-cloud-sessions/:sessionId/resume", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.resumeCollection(sessionId, getBearerToken(req));
    });

    app.post("/api/word-cloud-sessions/:sessionId/close", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.closeCollection(sessionId, getBearerToken(req));
    });

    app.post("/api/word-cloud-sessions/:sessionId/reveal", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.revealResults(sessionId, getBearerToken(req));
    });

    app.post("/api/word-cloud-sessions/:sessionId/hide", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.hideResults(sessionId, getBearerToken(req));
    });

    app.post("/api/word-cloud-sessions/:sessionId/next", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.nextQuestion(sessionId, getBearerToken(req));
    });

    app.post("/api/word-cloud-sessions/:sessionId/finish", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.finishSession(sessionId, getBearerToken(req));
    });

    app.patch(
      "/api/word-cloud-sessions/:sessionId/visualization",
      async (req) => {
        const { sessionId } = z
          .object({ sessionId: z.string().min(1) })
          .parse(req.params);
        const { mode } = z
          .object({ mode: WordCloudVisualizationModeSchema })
          .parse(req.body);
        return wordCloudService.setVisualizationMode(
          sessionId,
          mode,
          getBearerToken(req),
        );
      },
    );

    // ============================================================================
    // Results, Moderation, Term Merging & Export
    // ============================================================================

    app.get("/api/word-cloud-sessions/:sessionId/results", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.getAnalytics(sessionId);
    });

    app.patch(
      "/api/word-cloud-sessions/:sessionId/responses/:responseId/moderation",
      async (req) => {
        const { sessionId, responseId } = z
          .object({
            sessionId: z.string().min(1),
            responseId: z.string().min(1),
          })
          .parse(req.params);
        const body = z
          .object({ status: z.enum(["approved", "rejected", "hidden"]) })
          .parse(req.body);
        return wordCloudService.moderateResponse(
          sessionId,
          responseId,
          body,
          getBearerToken(req),
        );
      },
    );

    app.post("/api/word-cloud-sessions/:sessionId/terms/merge", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      const body = z
        .object({
          sourceNormalizedText: z.string().min(1).max(200),
          targetDisplayText: z.string().trim().min(1).max(200),
        })
        .parse(req.body);
      return wordCloudService.mergeTerms(sessionId, body, getBearerToken(req));
    });

    app.get(
      "/api/word-cloud-sessions/:sessionId/export",
      async (req, reply) => {
        const { sessionId } = z
          .object({ sessionId: z.string().min(1) })
          .parse(req.params);
        const { format } = z
          .object({
            format: z
              .enum([
                "json",
                "terms-csv",
                "terms_csv",
                "responses-csv",
                "responses_csv",
              ])
              .default("json"),
          })
          .parse(req.query);
        const normalizedFormat = format.replace("_", "-") as
          "json" | "terms-csv" | "responses-csv";
        const result = wordCloudService.exportSession(
          sessionId,
          normalizedFormat,
        );
        return reply
          .header("Content-Type", result.contentType)
          .header(
            "Content-Disposition",
            `attachment; filename="${result.filename}"`,
          )
          .send(result.content);
      },
    );

    // ============================================================================
    // Public Participation Endpoints
    // ============================================================================

    app.get("/api/public/word-cloud-sessions/:joinCode", async (req) => {
      const { joinCode } = z
        .object({ joinCode: z.string().min(1) })
        .parse(req.params);
      return wordCloudService.getPublicByCode(joinCode);
    });

    app.post(
      "/api/public/word-cloud-sessions/:joinCode/join",
      async (req, reply) => {
        const { joinCode } = z
          .object({ joinCode: z.string().min(1) })
          .parse(req.params);
        const body = z
          .object({
            displayName: z.string().max(80).optional(),
            participantId: z.string().optional(),
            participantToken: z.string().optional(),
          })
          .parse(req.body ?? {});
        const result = wordCloudService.joinByCode(joinCode, body);
        return reply.code(201).send(result);
      },
    );

    app.get("/api/public/word-cloud-sessions/:sessionId/state", async (req) => {
      const { sessionId } = z
        .object({ sessionId: z.string().min(1) })
        .parse(req.params);
      const { participantId } = z
        .object({ participantId: z.string().optional() })
        .parse(req.query);
      return wordCloudService.getPublicState(sessionId, participantId);
    });

    app.post(
      "/api/public/word-cloud-sessions/:sessionId/responses",
      async (req, reply) => {
        const { sessionId } = z
          .object({ sessionId: z.string().min(1) })
          .parse(req.params);
        const body = z
          .object({
            participantId: z.string().min(1),
            participantToken: z.string().optional(),
            text: z.string().min(1).max(300),
          })
          .parse(req.body);
        const result = wordCloudService.submitResponse(sessionId, {
          participantId: body.participantId,
          participantToken: body.participantToken ?? getBearerToken(req),
          text: body.text,
        });
        return reply.code(201).send(result);
      },
    );
  });
}
