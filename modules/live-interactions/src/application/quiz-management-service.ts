import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  QuizDefinitionSchema,
  QuizQuestionV2Schema,
  QuizRoundSchema,
  QuizSettingsSchema,
  type QuizDashboardMetrics,
  type QuizDefinition,
  type QuizQuestionV2,
  type QuizRound,
  type QuizSettings,
  type QuizStatus,
  type QuizValidationIssue,
} from "@meetstack/contracts";
import {
  calculateEstimatedDurationSeconds,
  validateQuizV2ForPublish,
} from "../domain/quiz-scoring.js";
import { InteractionError } from "./live-interaction-service.js";

export interface QuizListFilter {
  workspaceId?: string;
  search?: string;
  status?: QuizStatus | "all" | "active";
  includeArchived?: boolean;
  createdBy?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: "title" | "createdAt" | "updatedAt";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface QuizListResult {
  items: QuizDefinition[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface SessionStatsLookup {
  getStats(): {
    activeSessions: number;
    interruptedSessions: number;
    completedSessions: number;
    totalParticipations: number;
    byQuizId: Map<string, { count: number; lastRunAt: string | null }>;
  };
  hasHistoricalSessions(quizId: string): boolean;
}

export class QuizManagementService {
  private quizzes = new Map<string, QuizDefinition>();
  private nowFn: () => number;
  private sessionLookup?: SessionStatsLookup;
  private storageFilePath?: string;

  constructor(
    nowFn: () => number = () => Date.now(),
    sessionLookup?: SessionStatsLookup,
    storageFilePath?: string,
  ) {
    this.nowFn = nowFn;
    this.sessionLookup = sessionLookup;
    this.storageFilePath = storageFilePath;
    this.loadFromDisk();
  }

  private loadFromDisk() {
    if (!this.storageFilePath) return;
    try {
      if (!existsSync(this.storageFilePath)) return;
      const raw = readFileSync(this.storageFilePath, "utf8");
      const items = JSON.parse(raw) as QuizDefinition[];
      for (const item of items) {
        const parsed = QuizDefinitionSchema.safeParse(item);
        if (parsed.success) {
          this.quizzes.set(parsed.data.id, parsed.data);
        }
      }
    } catch {
      /* ignore corrupt/missing file on startup */
    }
  }

  private saveToDisk() {
    if (!this.storageFilePath) return;
    try {
      mkdirSync(dirname(this.storageFilePath), { recursive: true });
      writeFileSync(
        this.storageFilePath,
        JSON.stringify([...this.quizzes.values()], null, 2),
        "utf8",
      );
    } catch {
      /* ignore disk write failure */
    }
  }

  setSessionLookup(lookup: SessionStatsLookup) {
    this.sessionLookup = lookup;
  }

  private nowIso(): string {
    return new Date(this.nowFn()).toISOString();
  }

  private requireQuiz(quizId: string, workspaceId = "default"): QuizDefinition {
    const quiz = this.quizzes.get(quizId);
    if (!quiz || quiz.workspaceId !== workspaceId) {
      throw new InteractionError("Quiz não encontrado", 404);
    }
    return quiz;
  }

  private enrichQuiz(quiz: QuizDefinition): QuizDefinition {
    const stats = this.sessionLookup?.getStats().byQuizId.get(quiz.id);
    return {
      ...quiz,
      estimatedDurationSeconds: calculateEstimatedDurationSeconds(quiz),
      sessionsCount: stats?.count ?? quiz.sessionsCount,
      lastRunAt: stats?.lastRunAt ?? quiz.lastRunAt,
    };
  }

  getDashboardMetrics(workspaceId = "default"): QuizDashboardMetrics {
    const all = [...this.quizzes.values()].filter(
      (q) => q.workspaceId === workspaceId,
    );
    const publishedQuizzes = all.filter((q) => q.status === "published").length;
    const draftQuizzes = all.filter((q) => q.status === "draft").length;
    const archivedQuizzes = all.filter((q) => q.status === "archived").length;
    const sessionStats = this.sessionLookup?.getStats();
    return {
      totalQuizzes: all.length,
      availableQuizzes: publishedQuizzes + draftQuizzes,
      publishedQuizzes,
      draftQuizzes,
      archivedQuizzes,
      activeSessions: sessionStats?.activeSessions ?? 0,
      interruptedSessions: sessionStats?.interruptedSessions ?? 0,
      completedSessions: sessionStats?.completedSessions ?? 0,
      totalParticipations: sessionStats?.totalParticipations ?? 0,
    };
  }

  listQuizzes(filter: QuizListFilter = {}): QuizListResult {
    const workspaceId = filter.workspaceId ?? "default";
    let list = [...this.quizzes.values()]
      .filter((q) => q.workspaceId === workspaceId)
      .map((q) => this.enrichQuiz(q));

    if (filter.status === "active") {
      list = list.filter((q) => q.status !== "archived");
    } else if (filter.status && filter.status !== "all") {
      list = list.filter((q) => q.status === filter.status);
    } else if (filter.status !== "all" && filter.includeArchived !== true) {
      list = list.filter((q) => q.status !== "archived");
    } else if (filter.includeArchived === false) {
      list = list.filter((q) => q.status !== "archived");
    }

    if (filter.search?.trim()) {
      const term = filter.search.trim().toLowerCase();
      list = list.filter(
        (q) =>
          q.title.toLowerCase().includes(term) ||
          (q.description ?? "").toLowerCase().includes(term),
      );
    }

    if (filter.createdBy?.trim()) {
      const author = filter.createdBy.trim().toLowerCase();
      list = list.filter((q) => q.createdBy.toLowerCase().includes(author));
    }

    if (filter.dateFrom) {
      const fromMs = Date.parse(filter.dateFrom);
      if (!Number.isNaN(fromMs)) {
        list = list.filter((q) => Date.parse(q.createdAt) >= fromMs);
      }
    }

    if (filter.dateTo) {
      const toMs = Date.parse(filter.dateTo);
      if (!Number.isNaN(toMs)) {
        list = list.filter((q) => Date.parse(q.createdAt) <= toMs);
      }
    }

    const sortBy = filter.sortBy ?? "updatedAt";
    const sortOrder = filter.sortOrder ?? "desc";
    list.sort((a, b) => {
      let cmp: number;
      if (sortBy === "title") {
        cmp = a.title.localeCompare(b.title);
      } else if (sortBy === "createdAt") {
        cmp = Date.parse(a.createdAt) - Date.parse(b.createdAt);
      } else {
        cmp = Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });

    const page = Math.max(1, filter.page ?? 1);
    const pageSize = Math.max(1, Math.min(100, filter.pageSize ?? 20));
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const offset = (page - 1) * pageSize;

    return {
      items: list.slice(offset, offset + pageSize),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  getQuiz(quizId: string, workspaceId = "default"): QuizDefinition {
    return this.enrichQuiz(this.requireQuiz(quizId, workspaceId));
  }

  createQuiz(input: {
    workspaceId?: string;
    title: string;
    description?: string;
    createdBy?: string;
    settings?: Partial<QuizSettings>;
    rounds?: QuizRound[];
    questions?: QuizQuestionV2[];
  }): QuizDefinition {
    const now = this.nowIso();
    const id = randomUUID();
    const settings = QuizSettingsSchema.parse(input.settings ?? {});
    const questions = (input.questions ?? []).map((q, idx) =>
      QuizQuestionV2Schema.parse({ ...q, position: idx }),
    );
    const rounds = (input.rounds ?? []).map((r, idx) =>
      QuizRoundSchema.parse({ ...r, position: idx }),
    );

    const quiz: QuizDefinition = QuizDefinitionSchema.parse({
      id,
      workspaceId: input.workspaceId ?? "default",
      title: input.title.trim() || "Novo Quiz",
      description: input.description ?? "",
      status: "draft",
      version: 1,
      settings,
      rounds,
      questions,
      createdBy: input.createdBy ?? "organizer",
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    });
    quiz.estimatedDurationSeconds = calculateEstimatedDurationSeconds(quiz);
    this.quizzes.set(id, quiz);
    this.saveToDisk();
    return this.enrichQuiz(quiz);
  }

  updateQuiz(
    quizId: string,
    patch: {
      title?: string;
      description?: string;
      settings?: Partial<QuizSettings>;
      rounds?: QuizRound[];
      questions?: QuizQuestionV2[];
      expectedVersion?: number;
    },
    workspaceId = "default",
  ): QuizDefinition {
    const existing = this.requireQuiz(quizId, workspaceId);
    if (
      patch.expectedVersion !== undefined &&
      patch.expectedVersion !== existing.version
    ) {
      throw new InteractionError(
        "Conflito de edição: o quiz foi atualizado em outra janela.",
        409,
      );
    }

    const updated: QuizDefinition = {
      ...existing,
      title:
        patch.title !== undefined
          ? patch.title.trim() || existing.title
          : existing.title,
      description:
        patch.description !== undefined
          ? patch.description
          : existing.description,
      settings: patch.settings
        ? QuizSettingsSchema.parse({ ...existing.settings, ...patch.settings })
        : existing.settings,
      rounds: patch.rounds
        ? patch.rounds.map((r, idx) =>
            QuizRoundSchema.parse({ ...r, position: idx }),
          )
        : existing.rounds,
      questions: patch.questions
        ? patch.questions.map((q, idx) =>
            QuizQuestionV2Schema.parse({ ...q, position: idx }),
          )
        : existing.questions,
      version: existing.version + 1,
      updatedAt: this.nowIso(),
    };
    updated.estimatedDurationSeconds =
      calculateEstimatedDurationSeconds(updated);
    this.quizzes.set(quizId, updated);
    this.saveToDisk();
    return this.enrichQuiz(updated);
  }

  validateQuiz(
    quizId: string,
    workspaceId = "default",
  ): { valid: boolean; issues: QuizValidationIssue[] } {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const issues = validateQuizV2ForPublish(quiz);
    return {
      valid: issues.filter((i) => i.severity === "error").length === 0,
      issues,
    };
  }

  publishQuiz(quizId: string, workspaceId = "default"): QuizDefinition {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const issues = validateQuizV2ForPublish(quiz);
    const errors = issues.filter((i) => i.severity === "error");
    if (errors.length > 0) {
      throw new InteractionError(
        `Não é possível publicar: ${errors[0]!.message}`,
        400,
      );
    }
    const updated: QuizDefinition = {
      ...quiz,
      status: "published",
      archivedAt: null,
      version: quiz.version + 1,
      updatedAt: this.nowIso(),
    };
    this.quizzes.set(quizId, updated);
    this.saveToDisk();
    return this.enrichQuiz(updated);
  }

  archiveQuiz(quizId: string, workspaceId = "default"): QuizDefinition {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const now = this.nowIso();
    const updated: QuizDefinition = {
      ...quiz,
      status: "archived",
      archivedAt: now,
      version: quiz.version + 1,
      updatedAt: now,
    };
    this.quizzes.set(quizId, updated);
    this.saveToDisk();
    return this.enrichQuiz(updated);
  }

  restoreQuiz(quizId: string, workspaceId = "default"): QuizDefinition {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const updated: QuizDefinition = {
      ...quiz,
      status: "draft",
      archivedAt: null,
      version: quiz.version + 1,
      updatedAt: this.nowIso(),
    };
    this.quizzes.set(quizId, updated);
    this.saveToDisk();
    return this.enrichQuiz(updated);
  }

  deleteQuiz(
    quizId: string,
    workspaceId = "default",
  ): { deleted: boolean; archivedInstead: boolean } {
    const quiz = this.requireQuiz(quizId, workspaceId);
    this.quizzes.delete(quiz.id);
    this.saveToDisk();
    return { deleted: true, archivedInstead: false };
  }

  duplicateQuiz(quizId: string, workspaceId = "default"): QuizDefinition {
    const source = this.requireQuiz(quizId, workspaceId);
    const roundIdMap = new Map<string, string>();
    const newRounds: QuizRound[] = source.rounds.map((r) => {
      const nextId = randomUUID();
      roundIdMap.set(r.id, nextId);
      return { ...r, id: nextId };
    });

    const newQuestions: QuizQuestionV2[] = source.questions.map((q) => ({
      ...q,
      id: randomUUID(),
      roundId: q.roundId ? (roundIdMap.get(q.roundId) ?? null) : null,
      options: q.options.map((o) => ({ ...o, id: randomUUID() })),
      acceptedAnswers: q.acceptedAnswers.map((a) => ({
        ...a,
        id: randomUUID(),
      })),
    }));

    return this.createQuiz({
      workspaceId: source.workspaceId,
      title: `${source.title} (Cópia)`,
      description: source.description,
      createdBy: source.createdBy,
      settings: source.settings,
      rounds: newRounds,
      questions: newQuestions,
    });
  }

  addQuestion(
    quizId: string,
    input: Partial<QuizQuestionV2> & { type: QuizQuestionV2["type"] },
    workspaceId = "default",
  ): QuizDefinition {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const newQ = QuizQuestionV2Schema.parse({
      id: randomUUID(),
      position: quiz.questions.length,
      title: input.title ?? "",
      timeLimitSeconds:
        input.timeLimitSeconds !== undefined
          ? input.timeLimitSeconds
          : quiz.settings.defaultTimeLimitSeconds,
      maxPoints: input.maxPoints ?? quiz.settings.defaultMaxPoints,
      minPoints: input.minPoints ?? quiz.settings.defaultMinPoints,
      scoringMode: input.scoringMode ?? quiz.settings.defaultScoringMode,
      options:
        input.options ??
        (input.type === "single_choice" || input.type === "multiple_choice"
          ? [
              { id: randomUUID(), content: "", position: 0, isCorrect: true },
              { id: randomUUID(), content: "", position: 1, isCorrect: false },
            ]
          : []),
      acceptedAnswers:
        input.acceptedAnswers ??
        (input.type === "type_answer"
          ? [{ id: randomUUID(), answer: "", isPrimary: true }]
          : []),
      ...input,
    });
    return this.updateQuiz(
      quizId,
      { questions: [...quiz.questions, newQ] },
      workspaceId,
    );
  }

  updateQuestion(
    quizId: string,
    questionId: string,
    patch: Partial<QuizQuestionV2>,
    workspaceId = "default",
  ): QuizDefinition {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const idx = quiz.questions.findIndex((q) => q.id === questionId);
    if (idx === -1) {
      throw new InteractionError("Pergunta não encontrada", 404);
    }
    const nextQuestions = quiz.questions.map((q, i) =>
      i === idx ? QuizQuestionV2Schema.parse({ ...q, ...patch, id: q.id }) : q,
    );
    return this.updateQuiz(quizId, { questions: nextQuestions }, workspaceId);
  }

  deleteQuestion(
    quizId: string,
    questionId: string,
    workspaceId = "default",
  ): QuizDefinition {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const nextQuestions = quiz.questions
      .filter((q) => q.id !== questionId)
      .map((q, idx) => ({ ...q, position: idx }));
    return this.updateQuiz(quizId, { questions: nextQuestions }, workspaceId);
  }

  duplicateQuestion(
    quizId: string,
    questionId: string,
    workspaceId = "default",
  ): QuizDefinition {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const idx = quiz.questions.findIndex((q) => q.id === questionId);
    if (idx === -1) {
      throw new InteractionError("Pergunta não encontrada", 404);
    }
    const source = quiz.questions[idx]!;
    const copy: QuizQuestionV2 = {
      ...source,
      id: randomUUID(),
      title: source.title ? `${source.title} (Cópia)` : "",
      options: source.options.map((o) => ({ ...o, id: randomUUID() })),
      acceptedAnswers: source.acceptedAnswers.map((a) => ({
        ...a,
        id: randomUUID(),
      })),
    };
    const nextQuestions = [...quiz.questions];
    nextQuestions.splice(idx + 1, 0, copy);
    return this.updateQuiz(
      quizId,
      { questions: nextQuestions.map((q, i) => ({ ...q, position: i })) },
      workspaceId,
    );
  }

  reorderQuestions(
    quizId: string,
    orderedIds: string[],
    workspaceId = "default",
  ): QuizDefinition {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const byId = new Map(quiz.questions.map((q) => [q.id, q]));
    const reordered: QuizQuestionV2[] = [];
    for (const id of orderedIds) {
      const q = byId.get(id);
      if (q) {
        reordered.push(q);
        byId.delete(id);
      }
    }
    for (const leftover of byId.values()) {
      reordered.push(leftover);
    }
    return this.updateQuiz(
      quizId,
      { questions: reordered.map((q, i) => ({ ...q, position: i })) },
      workspaceId,
    );
  }

  addRound(
    quizId: string,
    input: Partial<QuizRound> & { title: string },
    workspaceId = "default",
  ): QuizDefinition {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const round = QuizRoundSchema.parse({
      id: randomUUID(),
      position: quiz.rounds.length,
      ...input,
    });
    return this.updateQuiz(
      quizId,
      { rounds: [...quiz.rounds, round] },
      workspaceId,
    );
  }

  updateRound(
    quizId: string,
    roundId: string,
    patch: Partial<QuizRound>,
    workspaceId = "default",
  ): QuizDefinition {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const nextRounds = quiz.rounds.map((r) =>
      r.id === roundId
        ? QuizRoundSchema.parse({ ...r, ...patch, id: r.id })
        : r,
    );
    return this.updateQuiz(quizId, { rounds: nextRounds }, workspaceId);
  }

  deleteRound(
    quizId: string,
    roundId: string,
    workspaceId = "default",
  ): QuizDefinition {
    const quiz = this.requireQuiz(quizId, workspaceId);
    const nextRounds = quiz.rounds
      .filter((r) => r.id !== roundId)
      .map((r, i) => ({ ...r, position: i }));
    const nextQuestions = quiz.questions.map((q) =>
      q.roundId === roundId ? { ...q, roundId: null } : q,
    );
    return this.updateQuiz(
      quizId,
      { rounds: nextRounds, questions: nextQuestions },
      workspaceId,
    );
  }

  exportQuizJson(quizId: string, workspaceId = "default"): string {
    const quiz = this.getQuiz(quizId, workspaceId);
    return JSON.stringify(
      {
        schemaVersion: "meetstack-quiz-v2",
        exportedAt: this.nowIso(),
        quiz,
      },
      null,
      2,
    );
  }

  importQuizJson(
    rawPayload: unknown,
    workspaceId = "default",
    createdBy = "organizer",
  ): QuizDefinition {
    const rawStr =
      typeof rawPayload === "string" ? rawPayload : JSON.stringify(rawPayload);
    if (Buffer.byteLength(rawStr, "utf8") > 2 * 1024 * 1024) {
      throw new InteractionError("Arquivo de importação excede 2MB.", 413);
    }

    const parsed =
      typeof rawPayload === "string"
        ? (JSON.parse(rawPayload) as Record<string, unknown>)
        : (rawPayload as Record<string, unknown>);
    const quizSource =
      parsed && typeof parsed === "object" && "quiz" in parsed
        ? (parsed.quiz as Record<string, unknown>)
        : parsed;

    const validated = QuizDefinitionSchema.partial().parse(quizSource);
    const roundIdMap = new Map<string, string>();
    const rounds = (validated.rounds ?? []).map((r, i) => {
      const newId = randomUUID();
      roundIdMap.set(r.id, newId);
      return { ...r, id: newId, position: i };
    });

    const questions = (validated.questions ?? []).map((q, i) => ({
      ...q,
      id: randomUUID(),
      roundId: q.roundId ? (roundIdMap.get(q.roundId) ?? null) : null,
      position: i,
      options: q.options.map((o, oi) => ({
        ...o,
        id: randomUUID(),
        position: oi,
      })),
      acceptedAnswers: q.acceptedAnswers.map((a) => ({
        ...a,
        id: randomUUID(),
      })),
    }));

    return this.createQuiz({
      workspaceId,
      title: validated.title || "Quiz Importado",
      description: validated.description || "",
      createdBy,
      settings: validated.settings,
      rounds,
      questions,
    });
  }
}
