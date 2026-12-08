import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  WordCloudActivitySchema,
  WordCloudEvents,
  WordCloudQuestionSchema,
  WordCloudSettingsSchema,
  WordCloudVisualizationModeSchema,
  type QuizStatus,
  type WordCloudActivity,
  type WordCloudAnalytics,
  type WordCloudDashboardMetrics,
  type WordCloudHostState,
  type WordCloudModerationStatus,
  type WordCloudPublicState,
  type WordCloudQuestion,
  type WordCloudResponseRecord,
  type WordCloudSessionStatus,
  type WordCloudSessionSummary,
  type WordCloudSettings,
  type WordCloudTerm,
  type WordCloudVisualizationMode,
} from "@meetstack/contracts";
import {
  sanitizeCsvCell,
  sanitizeParticipantName,
} from "../domain/quiz-scoring.js";
import {
  containsUrl,
  countWords,
  isBlockedTerm,
  normalizeWordTerm,
  sanitizeWordInput,
} from "../domain/word-cloud-engine.js";
import { InteractionError } from "./live-interaction-service.js";

export interface WordCloudListFilter {
  workspaceId?: string;
  search?: string;
  status?: QuizStatus | "all";
  sortBy?: "title" | "createdAt" | "updatedAt";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface WordCloudListResult {
  items: WordCloudActivity[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface WordCloudCreateInput {
  workspaceId?: string;
  title: string;
  description?: string;
  createdBy?: string;
  settings?: Partial<WordCloudSettings>;
  questions?: Array<Partial<WordCloudQuestion> & { prompt: string }>;
}

export interface WordCloudUpdateInput {
  title?: string;
  description?: string;
  settings?: Partial<WordCloudSettings>;
  questions?: Array<Partial<WordCloudQuestion> & { prompt: string }>;
}

export interface WordCloudMergeAuditEntry {
  id: string;
  questionId: string;
  sourceNormalizedText: string;
  targetNormalizedText: string;
  targetDisplayText: string;
  affectedResponses: number;
  mergedAt: string;
}

interface InternalParticipant {
  id: string;
  displayName: string;
  tokenHash: string;
  joinedAt: number;
  lastSeenAt: number;
}

interface InternalResponse extends WordCloudResponseRecord {
  displayText: string;
  mergeHistory: Array<{
    fromNormalizedText: string;
    toNormalizedText: string;
    toDisplayText: string;
    mergedAt: string;
  }>;
}

interface InternalSession {
  id: string;
  activityId: string;
  workspaceId: string;
  joinCode: string;
  hostTokenHash: string;
  status: WordCloudSessionStatus;
  stateVersion: number;
  resultsVisible: boolean;
  visualizationMode: WordCloudVisualizationMode;
  activitySnapshot: WordCloudActivity;
  currentQuestionIndex: number;
  collectionDeadlineAt: number | null;
  pausedAt: number | null;
  createdBy: string;
  createdAt: string;
  finishedAt: string | null;
  participants: Map<string, InternalParticipant>;
  responses: InternalResponse[];
  mergeAuditLog: WordCloudMergeAuditEntry[];
}

export type WordCloudRealtimeHook = (
  event: string,
  session: {
    id: string;
    activityId: string;
    workspaceId: string;
    joinCode: string;
    status: WordCloudSessionStatus;
    stateVersion: number;
  },
  extra?: Record<string, unknown>,
) => void;

function sha256(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function generateJoinCode(existingCodes: Set<string>): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[randomInt(0, chars.length)]!;
    }
    if (!existingCodes.has(code)) return code;
  }
  throw new InteractionError("Falha ao gerar código de sessão único", 500);
}

function aggregateTerms(
  responses: InternalResponse[],
  limit?: number,
): WordCloudTerm[] {
  const total = responses.length;
  const groups = new Map<
    string,
    {
      normalizedText: string;
      displayText: string;
      frequency: number;
      moderationStatus: WordCloudModerationStatus;
      lastSubmittedAt: string;
    }
  >();

  for (const r of responses) {
    const existing = groups.get(r.normalizedText);
    if (!existing) {
      groups.set(r.normalizedText, {
        normalizedText: r.normalizedText,
        displayText: r.displayText,
        frequency: 1,
        moderationStatus: r.moderationStatus,
        lastSubmittedAt: r.submittedAt,
      });
    } else {
      existing.frequency += 1;
      if (r.submittedAt >= existing.lastSubmittedAt) {
        existing.lastSubmittedAt = r.submittedAt;
        existing.displayText = r.displayText;
      }
      if (r.moderationStatus === "approved") {
        existing.moderationStatus = "approved";
      }
    }
  }

  const sorted = [...groups.values()]
    .sort((a, b) => {
      if (b.frequency !== a.frequency) return b.frequency - a.frequency;
      return b.lastSubmittedAt.localeCompare(a.lastSubmittedAt);
    })
    .map((g) => ({
      normalizedText: g.normalizedText,
      displayText: g.displayText,
      frequency: g.frequency,
      percentage: total > 0 ? Math.round((g.frequency / total) * 1000) / 10 : 0,
      moderationStatus: g.moderationStatus,
      lastSubmittedAt: g.lastSubmittedAt,
    }));

  return typeof limit === "number" ? sorted.slice(0, limit) : sorted;
}

export class WordCloudService {
  private activities = new Map<string, WordCloudActivity>();
  private sessions = new Map<string, InternalSession>();
  private codeToSessionId = new Map<string, string>();
  private nowFn: () => number;
  private storageFilePath?: string;
  private realtimeHook?: WordCloudRealtimeHook;

  constructor(
    nowFn: () => number = () => Date.now(),
    storageFilePath?: string,
  ) {
    this.nowFn = nowFn;
    this.storageFilePath = storageFilePath;
    this.loadFromDisk();
  }

  setRealtimeHook(hook: WordCloudRealtimeHook) {
    this.realtimeHook = hook;
  }

  private nowIso(): string {
    return new Date(this.nowFn()).toISOString();
  }

  private loadFromDisk() {
    if (!this.storageFilePath) return;
    try {
      if (!existsSync(this.storageFilePath)) return;
      const raw = readFileSync(this.storageFilePath, "utf8");
      const items = JSON.parse(raw) as unknown[];
      if (!Array.isArray(items)) return;
      for (const item of items) {
        const parsed = WordCloudActivitySchema.safeParse(item);
        if (parsed.success) {
          this.activities.set(parsed.data.id, parsed.data);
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
        JSON.stringify([...this.activities.values()], null, 2),
        "utf8",
      );
    } catch {
      /* ignore disk write failure */
    }
  }

  private emit(
    event: string,
    session: InternalSession,
    extra?: Record<string, unknown>,
  ) {
    this.realtimeHook?.(
      event,
      {
        id: session.id,
        activityId: session.activityId,
        workspaceId: session.workspaceId,
        joinCode: session.joinCode,
        status: session.status,
        stateVersion: session.stateVersion,
      },
      extra,
    );
  }

  private requireActivity(
    activityId: string,
    workspaceId = "default",
  ): WordCloudActivity {
    const activity = this.activities.get(activityId);
    if (!activity || activity.workspaceId !== workspaceId) {
      throw new InteractionError("Nuvem de palavras não encontrada", 404);
    }
    return activity;
  }

  private requireSession(sessionId: string): InternalSession {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new InteractionError(
        "Sessão de nuvem de palavras não encontrada",
        404,
      );
    }
    return session;
  }

  private requireHost(sessionId: string, hostToken?: string): InternalSession {
    const session = this.requireSession(sessionId);
    if (!hostToken || sha256(hostToken) !== session.hostTokenHash) {
      throw new InteractionError(
        "Token de apresentador inválido ou ausente",
        401,
      );
    }
    return session;
  }

  private enrichActivity(activity: WordCloudActivity): WordCloudActivity {
    let sessionsCount = 0;
    let totalResponsesCount = 0;
    let lastRunAt: string | null = activity.lastRunAt;

    for (const s of this.sessions.values()) {
      if (s.activityId !== activity.id) continue;
      sessionsCount += 1;
      totalResponsesCount += s.responses.length;
      if (!lastRunAt || s.createdAt > lastRunAt) {
        lastRunAt = s.createdAt;
      }
    }

    return {
      ...activity,
      sessionsCount,
      totalResponsesCount,
      lastRunAt,
    };
  }

  private normalizeQuestions(
    questions: Array<Partial<WordCloudQuestion> & { prompt: string }>,
  ): WordCloudQuestion[] {
    return questions.map((q, index) =>
      WordCloudQuestionSchema.parse({
        ...q,
        id: q.id?.trim() || randomUUID(),
        position: typeof q.position === "number" ? q.position : index,
        prompt: sanitizeWordInput(q.prompt),
        description: q.description ? sanitizeWordInput(q.description) : "",
      }),
    );
  }

  // ============================================================================
  // Dashboard & Activity CRUD
  // ============================================================================

  getDashboardMetrics(workspaceId = "default"): WordCloudDashboardMetrics {
    let totalActivities = 0;
    let publishedActivities = 0;
    let draftActivities = 0;
    let archivedActivities = 0;

    for (const activity of this.activities.values()) {
      if (activity.workspaceId !== workspaceId) continue;
      totalActivities += 1;
      if (activity.status === "published") publishedActivities += 1;
      else if (activity.status === "draft") draftActivities += 1;
      else if (activity.status === "archived") archivedActivities += 1;
    }

    let activeSessions = 0;
    let completedSessions = 0;
    let totalResponses = 0;
    let totalParticipations = 0;

    for (const s of this.sessions.values()) {
      if (s.workspaceId !== workspaceId) continue;
      if (s.status === "FINISHED") completedSessions += 1;
      else activeSessions += 1;
      totalResponses += s.responses.length;
      totalParticipations += s.participants.size;
    }

    return {
      totalActivities,
      publishedActivities,
      draftActivities,
      archivedActivities,
      activeSessions,
      completedSessions,
      totalResponses,
      totalParticipations,
    };
  }

  listActivities(filter: WordCloudListFilter = {}): WordCloudListResult {
    const workspaceId = filter.workspaceId ?? "default";
    const search = filter.search?.trim().toLowerCase();
    const status = filter.status;
    const sortBy = filter.sortBy ?? "updatedAt";
    const sortOrder = filter.sortOrder ?? "desc";
    const page = Math.max(1, filter.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filter.pageSize ?? 20));

    let items = [...this.activities.values()]
      .filter((a) => a.workspaceId === workspaceId)
      .map((a) => this.enrichActivity(a));

    if (status && status !== "all") {
      items = items.filter((a) => a.status === status);
    }

    if (search) {
      items = items.filter(
        (a) =>
          a.title.toLowerCase().includes(search) ||
          a.description.toLowerCase().includes(search) ||
          a.settings.category.toLowerCase().includes(search),
      );
    }

    items.sort((a, b) => {
      const cmp =
        sortBy === "title"
          ? a.title.localeCompare(b.title)
          : sortBy === "createdAt"
            ? a.createdAt.localeCompare(b.createdAt)
            : a.updatedAt.localeCompare(b.updatedAt);
      return sortOrder === "asc" ? cmp : -cmp;
    });

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;

    return {
      items: items.slice(start, start + pageSize),
      total,
      page: safePage,
      pageSize,
      totalPages,
    };
  }

  createActivity(input: WordCloudCreateInput): WordCloudActivity {
    const title = sanitizeWordInput(input.title);
    if (!title) {
      throw new InteractionError("Título é obrigatório", 400);
    }
    const now = this.nowIso();
    const settings = WordCloudSettingsSchema.parse(input.settings ?? {});
    const questions = input.questions
      ? this.normalizeQuestions(input.questions)
      : [];

    const activity: WordCloudActivity = WordCloudActivitySchema.parse({
      id: randomUUID(),
      workspaceId: input.workspaceId ?? "default",
      title,
      description: input.description
        ? sanitizeWordInput(input.description)
        : "",
      status: "draft",
      version: 1,
      settings,
      questions,
      sessionsCount: 0,
      totalResponsesCount: 0,
      lastRunAt: null,
      createdBy: input.createdBy ?? "organizer",
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    });

    this.activities.set(activity.id, activity);
    this.saveToDisk();
    return activity;
  }

  getActivity(activityId: string, workspaceId = "default"): WordCloudActivity {
    return this.enrichActivity(this.requireActivity(activityId, workspaceId));
  }

  updateActivity(
    activityId: string,
    patch: WordCloudUpdateInput,
    workspaceId = "default",
  ): WordCloudActivity {
    const existing = this.requireActivity(activityId, workspaceId);
    const nextTitle =
      patch.title !== undefined
        ? sanitizeWordInput(patch.title)
        : existing.title;
    if (!nextTitle) {
      throw new InteractionError("Título não pode ficar vazio", 400);
    }

    const nextSettings = patch.settings
      ? WordCloudSettingsSchema.parse({
          ...existing.settings,
          ...patch.settings,
        })
      : existing.settings;

    const nextQuestions = patch.questions
      ? this.normalizeQuestions(patch.questions)
      : existing.questions;

    const updated: WordCloudActivity = WordCloudActivitySchema.parse({
      ...existing,
      title: nextTitle,
      description:
        patch.description !== undefined
          ? sanitizeWordInput(patch.description)
          : existing.description,
      settings: nextSettings,
      questions: nextQuestions,
      version: existing.version + 1,
      updatedAt: this.nowIso(),
    });

    this.activities.set(updated.id, updated);
    this.saveToDisk();
    return this.enrichActivity(updated);
  }

  duplicateActivity(
    activityId: string,
    workspaceId = "default",
  ): WordCloudActivity {
    const existing = this.requireActivity(activityId, workspaceId);
    const now = this.nowIso();
    const clonedQuestions = existing.questions.map((q, index) => ({
      ...structuredClone(q),
      id: randomUUID(),
      position: index,
    }));

    const copy: WordCloudActivity = WordCloudActivitySchema.parse({
      ...structuredClone(existing),
      id: randomUUID(),
      title: `${existing.title} (Cópia)`.slice(0, 200),
      status: "draft",
      version: 1,
      questions: clonedQuestions,
      sessionsCount: 0,
      totalResponsesCount: 0,
      lastRunAt: null,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    });

    this.activities.set(copy.id, copy);
    this.saveToDisk();
    return copy;
  }

  publishActivity(
    activityId: string,
    workspaceId = "default",
  ): WordCloudActivity {
    const existing = this.requireActivity(activityId, workspaceId);
    if (
      existing.questions.length === 0 ||
      existing.questions.some((q) => !q.prompt.trim())
    ) {
      throw new InteractionError(
        "Adicione pelo menos uma pergunta com enunciado válido antes de publicar",
        400,
      );
    }

    const updated: WordCloudActivity = {
      ...existing,
      status: "published",
      archivedAt: null,
      updatedAt: this.nowIso(),
    };
    this.activities.set(updated.id, updated);
    this.saveToDisk();
    return this.enrichActivity(updated);
  }

  archiveActivity(
    activityId: string,
    workspaceId = "default",
  ): WordCloudActivity {
    const existing = this.requireActivity(activityId, workspaceId);
    const now = this.nowIso();
    const updated: WordCloudActivity = {
      ...existing,
      status: "archived",
      archivedAt: now,
      updatedAt: now,
    };
    this.activities.set(updated.id, updated);
    this.saveToDisk();
    return this.enrichActivity(updated);
  }

  restoreActivity(
    activityId: string,
    workspaceId = "default",
  ): WordCloudActivity {
    const existing = this.requireActivity(activityId, workspaceId);
    const updated: WordCloudActivity = {
      ...existing,
      status: "draft",
      archivedAt: null,
      updatedAt: this.nowIso(),
    };
    this.activities.set(updated.id, updated);
    this.saveToDisk();
    return this.enrichActivity(updated);
  }

  deleteActivity(
    activityId: string,
    workspaceId = "default",
  ): { deleted: boolean; archived: boolean; activity?: WordCloudActivity } {
    this.requireActivity(activityId, workspaceId);
    this.activities.delete(activityId);
    this.saveToDisk();
    return { deleted: true, archived: false };
  }

  // ============================================================================
  // Sessions & Control Room
  // ============================================================================

  createSession(
    activityId: string,
    options: { workspaceId?: string; createdBy?: string } = {},
  ): {
    sessionId: string;
    joinCode: string;
    hostToken: string;
    state: WordCloudHostState;
  } {
    const workspaceId = options.workspaceId ?? "default";
    const activity = this.requireActivity(activityId, workspaceId);
    if (activity.questions.length === 0) {
      throw new InteractionError(
        "Não é possível iniciar uma sessão sem perguntas configuradas",
        400,
      );
    }

    const existingCodes = new Set(this.codeToSessionId.keys());
    const joinCode = generateJoinCode(existingCodes);
    const hostToken = randomBytes(24).toString("hex");
    const sessionId = randomUUID();
    const snapshot = structuredClone(activity);
    const firstQuestion = snapshot.questions[0]!;
    const now = this.nowIso();

    const session: InternalSession = {
      id: sessionId,
      activityId: activity.id,
      workspaceId: activity.workspaceId,
      joinCode,
      hostTokenHash: sha256(hostToken),
      status: "LOBBY",
      stateVersion: 1,
      resultsVisible: !snapshot.settings.hideResultsUntilReveal,
      visualizationMode:
        firstQuestion.defaultVisualization ??
        snapshot.settings.visualizationStyle ??
        "classic",
      activitySnapshot: snapshot,
      currentQuestionIndex: 0,
      collectionDeadlineAt: null,
      pausedAt: null,
      createdBy: options.createdBy ?? "organizer",
      createdAt: now,
      finishedAt: null,
      participants: new Map(),
      responses: [],
      mergeAuditLog: [],
    };

    this.sessions.set(session.id, session);
    this.codeToSessionId.set(joinCode, session.id);

    const updatedActivity: WordCloudActivity = {
      ...activity,
      lastRunAt: now,
      updatedAt: now,
    };
    this.activities.set(updatedActivity.id, updatedActivity);
    this.saveToDisk();

    return {
      sessionId: session.id,
      joinCode,
      hostToken,
      state: this.buildHostState(session),
    };
  }

  listSessionsForActivity(
    activityId: string,
    workspaceId = "default",
  ): WordCloudSessionSummary[] {
    this.requireActivity(activityId, workspaceId);
    const summaries: WordCloudSessionSummary[] = [];

    for (const s of this.sessions.values()) {
      if (s.activityId !== activityId || s.workspaceId !== workspaceId) {
        continue;
      }
      const approved = s.responses.filter(
        (r) => r.moderationStatus === "approved",
      );
      const uniqueTerms = new Set(approved.map((r) => r.normalizedText));
      summaries.push({
        sessionId: s.id,
        activityId: s.activityId,
        activityTitle: s.activitySnapshot.title,
        joinCode: s.joinCode,
        status: s.status,
        participantCount: s.participants.size,
        totalResponses: s.responses.length,
        uniqueTermsCount: uniqueTerms.size,
        createdAt: s.createdAt,
        finishedAt: s.finishedAt,
      });
    }

    return summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getPublicByCode(joinCode: string): WordCloudPublicState {
    const normalizedCode = joinCode.trim().toUpperCase();
    const sessionId = this.codeToSessionId.get(normalizedCode);
    if (!sessionId) {
      throw new InteractionError("Sessão não encontrada para este código", 404);
    }
    const session = this.requireSession(sessionId);
    return this.buildPublicState(session);
  }

  joinByCode(
    joinCode: string,
    input: {
      displayName?: string;
      participantId?: string;
      participantToken?: string;
    },
  ): {
    sessionId: string;
    participantId: string;
    participantToken: string;
    displayName: string;
    state: WordCloudPublicState;
  } {
    const normalizedCode = joinCode.trim().toUpperCase();
    const sessionId = this.codeToSessionId.get(normalizedCode);
    if (!sessionId) {
      throw new InteractionError("Sessão não encontrada para este código", 404);
    }
    const session = this.requireSession(sessionId);
    if (session.status === "FINISHED") {
      throw new InteractionError("Esta sessão já foi encerrada", 409);
    }

    const now = this.nowFn();

    if (input.participantId && input.participantToken) {
      const existing = session.participants.get(input.participantId);
      if (existing && existing.tokenHash === sha256(input.participantToken)) {
        existing.lastSeenAt = now;
        const clean = input.displayName
          ? sanitizeParticipantName(input.displayName)
          : "";
        if (clean) {
          existing.displayName = clean;
        }
        return {
          sessionId: session.id,
          participantId: existing.id,
          participantToken: input.participantToken,
          displayName: existing.displayName,
          state: this.buildPublicState(session, existing.id),
        };
      }
    }

    const settings = session.activitySnapshot.settings;
    const rawName = input.displayName
      ? sanitizeParticipantName(input.displayName)
      : "";

    if (!rawName && (settings.requireName || !settings.allowAnonymous)) {
      throw new InteractionError("Nome do participante é obrigatório", 400);
    }

    const displayName = rawName || `Anônimo #${session.participants.size + 1}`;
    const participantId = randomUUID();
    const participantToken = randomBytes(24).toString("hex");

    session.participants.set(participantId, {
      id: participantId,
      displayName,
      tokenHash: sha256(participantToken),
      joinedAt: now,
      lastSeenAt: now,
    });
    session.stateVersion += 1;

    this.emit(WordCloudEvents.participantJoined, session, {
      participantId,
      displayName,
      participantCount: session.participants.size,
    });
    this.emit(WordCloudEvents.sessionUpdated, session);

    return {
      sessionId: session.id,
      participantId,
      participantToken,
      displayName,
      state: this.buildPublicState(session, participantId),
    };
  }

  openCollection(sessionId: string, hostToken?: string): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    if (session.status === "FINISHED") {
      throw new InteractionError("Sessão já encerrada", 409);
    }
    const question =
      session.activitySnapshot.questions[session.currentQuestionIndex] ?? null;
    const now = this.nowFn();
    session.status = "COLLECTING";
    session.pausedAt = null;
    session.collectionDeadlineAt =
      question?.timeLimitSeconds != null
        ? now + question.timeLimitSeconds * 1000
        : null;
    session.stateVersion += 1;

    this.emit(WordCloudEvents.collectionOpened, session);
    this.emit(WordCloudEvents.sessionUpdated, session);
    return this.buildHostState(session);
  }

  pauseCollection(sessionId: string, hostToken?: string): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    if (session.status !== "COLLECTING") {
      throw new InteractionError(
        "A coleta só pode ser pausada quando estiver ativa",
        409,
      );
    }
    session.status = "PAUSED";
    session.pausedAt = this.nowFn();
    session.stateVersion += 1;

    this.emit(WordCloudEvents.collectionPaused, session);
    this.emit(WordCloudEvents.sessionUpdated, session);
    return this.buildHostState(session);
  }

  resumeCollection(sessionId: string, hostToken?: string): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    if (session.status !== "PAUSED") {
      throw new InteractionError(
        "A coleta só pode ser retomada quando estiver pausada",
        409,
      );
    }
    const now = this.nowFn();
    if (session.collectionDeadlineAt !== null && session.pausedAt !== null) {
      session.collectionDeadlineAt += now - session.pausedAt;
    }
    session.status = "COLLECTING";
    session.pausedAt = null;
    session.stateVersion += 1;

    this.emit(WordCloudEvents.collectionResumed, session);
    this.emit(WordCloudEvents.sessionUpdated, session);
    return this.buildHostState(session);
  }

  closeCollection(sessionId: string, hostToken?: string): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    if (session.status === "FINISHED") {
      throw new InteractionError("Sessão já encerrada", 409);
    }
    session.status = "CLOSED";
    session.collectionDeadlineAt = null;
    session.pausedAt = null;
    session.stateVersion += 1;

    this.emit(WordCloudEvents.collectionClosed, session);
    this.emit(WordCloudEvents.sessionUpdated, session);
    return this.buildHostState(session);
  }

  revealResults(sessionId: string, hostToken?: string): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    session.resultsVisible = true;
    session.stateVersion += 1;

    this.emit(WordCloudEvents.resultsRevealed, session);
    this.emit(WordCloudEvents.sessionUpdated, session);
    return this.buildHostState(session);
  }

  hideResults(sessionId: string, hostToken?: string): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    session.resultsVisible = false;
    session.stateVersion += 1;

    this.emit(WordCloudEvents.resultsHidden, session);
    this.emit(WordCloudEvents.sessionUpdated, session);
    return this.buildHostState(session);
  }

  nextQuestion(sessionId: string, hostToken?: string): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    if (session.status === "FINISHED") {
      throw new InteractionError("Sessão já encerrada", 409);
    }
    const nextIndex = session.currentQuestionIndex + 1;
    if (nextIndex >= session.activitySnapshot.questions.length) {
      throw new InteractionError(
        "Não há próxima pergunta nesta atividade",
        400,
      );
    }
    const nextQ = session.activitySnapshot.questions[nextIndex]!;
    session.currentQuestionIndex = nextIndex;
    session.status = "LOBBY";
    session.collectionDeadlineAt = null;
    session.pausedAt = null;
    session.resultsVisible =
      !session.activitySnapshot.settings.hideResultsUntilReveal;
    session.visualizationMode =
      nextQ.defaultVisualization ??
      session.activitySnapshot.settings.visualizationStyle;
    session.stateVersion += 1;

    this.emit(WordCloudEvents.questionChanged, session, {
      currentQuestionIndex: nextIndex,
      questionId: nextQ.id,
    });
    this.emit(WordCloudEvents.sessionUpdated, session);
    return this.buildHostState(session);
  }

  finishSession(sessionId: string, hostToken?: string): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    session.status = "FINISHED";
    session.finishedAt = this.nowIso();
    session.collectionDeadlineAt = null;
    session.pausedAt = null;
    session.stateVersion += 1;

    this.emit(WordCloudEvents.sessionFinished, session);
    this.emit(WordCloudEvents.sessionUpdated, session);
    return this.buildHostState(session);
  }

  setVisualizationMode(
    sessionId: string,
    mode: WordCloudVisualizationMode,
    hostToken?: string,
  ): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    const parsed = WordCloudVisualizationModeSchema.parse(mode);
    session.visualizationMode = parsed;
    session.stateVersion += 1;

    this.emit(WordCloudEvents.sessionUpdated, session);
    return this.buildHostState(session);
  }

  // ============================================================================
  // Participant Submission & Moderation
  // ============================================================================

  submitResponse(
    sessionId: string,
    input: { participantId: string; participantToken?: string; text: string },
  ): { response: WordCloudResponseRecord; state: WordCloudPublicState } {
    const session = this.requireSession(sessionId);
    if (session.status !== "COLLECTING") {
      throw new InteractionError(
        "A coleta de respostas não está aberta no momento",
        409,
      );
    }

    const now = this.nowFn();
    if (
      session.collectionDeadlineAt !== null &&
      now > session.collectionDeadlineAt
    ) {
      session.status = "CLOSED";
      session.stateVersion += 1;
      this.emit(WordCloudEvents.collectionClosed, session);
      this.emit(WordCloudEvents.sessionUpdated, session);
      throw new InteractionError("Tempo de coleta encerrado", 409);
    }

    const participant = session.participants.get(input.participantId);
    if (!participant) {
      throw new InteractionError("Participante não encontrado na sessão", 404);
    }
    if (
      !input.participantToken ||
      sha256(input.participantToken) !== participant.tokenHash
    ) {
      throw new InteractionError("Token de participante inválido", 401);
    }
    participant.lastSeenAt = now;

    const currentQuestion =
      session.activitySnapshot.questions[session.currentQuestionIndex];
    if (!currentQuestion) {
      throw new InteractionError("Pergunta ativa não encontrada", 400);
    }

    const settings = session.activitySnapshot.settings;
    const cleaned = sanitizeWordInput(input.text);
    if (!cleaned) {
      throw new InteractionError("A resposta não pode ficar vazia", 400);
    }

    if (cleaned.length > currentQuestion.maxCharsPerSubmission) {
      throw new InteractionError(
        `A resposta excede o limite de ${currentQuestion.maxCharsPerSubmission} caracteres`,
        400,
      );
    }

    if (countWords(cleaned) > currentQuestion.maxWordsPerSubmission) {
      throw new InteractionError(
        `A resposta excede o limite de ${currentQuestion.maxWordsPerSubmission} palavras`,
        400,
      );
    }

    if (settings.blockUrls && containsUrl(cleaned)) {
      throw new InteractionError("URLs e links não são permitidos", 400);
    }

    const { normalizedText, displayText } = normalizeWordTerm(
      cleaned,
      settings,
    );
    if (!normalizedText) {
      throw new InteractionError(
        "A resposta não contém caracteres válidos",
        400,
      );
    }

    if (isBlockedTerm(normalizedText, settings.blockedTerms)) {
      throw new InteractionError("Este termo não é permitido", 400);
    }

    const participantCurrentResponses = session.responses.filter(
      (r) =>
        r.questionId === currentQuestion.id &&
        r.participantId === participant.id &&
        r.moderationStatus !== "rejected",
    );

    if (
      participantCurrentResponses.length >=
      currentQuestion.maxSubmissionsPerParticipant
    ) {
      throw new InteractionError(
        `Você atingiu o limite de ${currentQuestion.maxSubmissionsPerParticipant} envios para esta pergunta`,
        400,
      );
    }

    if (
      currentQuestion.preventDuplicatePerParticipant &&
      participantCurrentResponses.some(
        (r) => r.normalizedText === normalizedText,
      )
    ) {
      throw new InteractionError(
        "Você já enviou este termo nesta pergunta",
        400,
      );
    }

    const moderationStatus: WordCloudModerationStatus =
      settings.moderationMode === "manual" ? "pending" : "approved";

    const record: InternalResponse = {
      id: randomUUID(),
      sessionId: session.id,
      questionId: currentQuestion.id,
      participantId: participant.id,
      participantName: participant.displayName,
      originalText: cleaned,
      normalizedText,
      displayText,
      moderationStatus,
      submittedAt: new Date(now).toISOString(),
      mergeHistory: [],
    };

    session.responses.push(record);
    session.stateVersion += 1;

    const publicRecord: WordCloudResponseRecord = {
      id: record.id,
      sessionId: record.sessionId,
      questionId: record.questionId,
      participantId: record.participantId,
      participantName: record.participantName,
      originalText: record.originalText,
      normalizedText: record.normalizedText,
      moderationStatus: record.moderationStatus,
      submittedAt: record.submittedAt,
    };

    this.emit(WordCloudEvents.responseAccepted, session, {
      response: publicRecord,
    });
    if (moderationStatus === "approved") {
      this.emit(WordCloudEvents.termUpdated, session, {
        normalizedText,
        displayText,
      });
    }
    this.emit(WordCloudEvents.sessionUpdated, session);

    return {
      response: publicRecord,
      state: this.buildPublicState(session, participant.id),
    };
  }

  moderateResponse(
    sessionId: string,
    responseId: string,
    input: { status: "approved" | "rejected" | "hidden" },
    hostToken?: string,
  ): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    const response = session.responses.find((r) => r.id === responseId);
    if (!response) {
      throw new InteractionError("Resposta não encontrada", 404);
    }

    response.moderationStatus = input.status;
    session.stateVersion += 1;

    this.emit(WordCloudEvents.moderationUpdated, session, {
      responseId: response.id,
      status: input.status,
    });
    this.emit(WordCloudEvents.termUpdated, session, {
      normalizedText: response.normalizedText,
    });
    this.emit(WordCloudEvents.sessionUpdated, session);

    return this.buildHostState(session);
  }

  mergeTerms(
    sessionId: string,
    input: { sourceNormalizedText: string; targetDisplayText: string },
    hostToken?: string,
  ): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    const currentQuestion =
      session.activitySnapshot.questions[session.currentQuestionIndex];
    if (!currentQuestion) {
      throw new InteractionError("Pergunta ativa não encontrada", 400);
    }

    const cleanTarget = sanitizeWordInput(input.targetDisplayText);
    if (!cleanTarget) {
      throw new InteractionError("Termo de destino inválido", 400);
    }

    const {
      normalizedText: targetNormalizedText,
      displayText: targetDisplayText,
    } = normalizeWordTerm(cleanTarget, session.activitySnapshot.settings);

    if (!targetNormalizedText) {
      throw new InteractionError("Termo de destino inválido", 400);
    }

    const mergedAt = this.nowIso();
    let affected = 0;

    for (const r of session.responses) {
      if (
        r.questionId === currentQuestion.id &&
        r.normalizedText === input.sourceNormalizedText
      ) {
        r.mergeHistory.push({
          fromNormalizedText: r.normalizedText,
          toNormalizedText: targetNormalizedText,
          toDisplayText: targetDisplayText,
          mergedAt,
        });
        r.normalizedText = targetNormalizedText;
        r.displayText = targetDisplayText;
        affected += 1;
      }
    }

    if (affected === 0) {
      throw new InteractionError(
        "Nenhuma resposta encontrada para o termo de origem",
        404,
      );
    }

    session.mergeAuditLog.push({
      id: randomUUID(),
      questionId: currentQuestion.id,
      sourceNormalizedText: input.sourceNormalizedText,
      targetNormalizedText,
      targetDisplayText,
      affectedResponses: affected,
      mergedAt,
    });

    session.stateVersion += 1;

    this.emit(WordCloudEvents.termsMerged, session, {
      sourceNormalizedText: input.sourceNormalizedText,
      targetNormalizedText,
      targetDisplayText,
      affectedResponses: affected,
    });
    this.emit(WordCloudEvents.sessionUpdated, session);

    return this.buildHostState(session);
  }

  // ============================================================================
  // State Builders, Analytics & Export
  // ============================================================================

  private toPublicResponseRecord(r: InternalResponse): WordCloudResponseRecord {
    return {
      id: r.id,
      sessionId: r.sessionId,
      questionId: r.questionId,
      participantId: r.participantId,
      participantName: r.participantName,
      originalText: r.originalText,
      normalizedText: r.normalizedText,
      moderationStatus: r.moderationStatus,
      submittedAt: r.submittedAt,
    };
  }

  private buildPublicState(
    session: InternalSession,
    participantId?: string,
  ): WordCloudPublicState {
    const currentQuestion =
      session.activitySnapshot.questions[session.currentQuestionIndex] ?? null;
    const settings = session.activitySnapshot.settings;

    const currentResponses = currentQuestion
      ? session.responses.filter((r) => r.questionId === currentQuestion.id)
      : [];
    const approvedResponses = currentResponses.filter(
      (r) => r.moderationStatus === "approved",
    );

    const allApprovedTerms = aggregateTerms(
      approvedResponses,
      settings.maxVisibleTerms,
    );
    const visibleTerms = session.resultsVisible ? allApprovedTerms : [];

    let myParticipant: WordCloudPublicState["myParticipant"] = null;
    if (participantId) {
      const p = session.participants.get(participantId);
      if (p) {
        const myCurrent = currentResponses.filter(
          (r) => r.participantId === p.id && r.moderationStatus !== "rejected",
        );
        const maxSubs = currentQuestion?.maxSubmissionsPerParticipant ?? 0;
        myParticipant = {
          id: p.id,
          displayName: p.displayName,
          submittedCountCurrent: myCurrent.length,
          remainingSubmissions: Math.max(0, maxSubs - myCurrent.length),
          pendingModerationCount: myCurrent.filter(
            (r) => r.moderationStatus === "pending",
          ).length,
          submittedTermsCurrent: myCurrent.map((r) => r.displayText),
        };
      }
    }

    return {
      sessionId: session.id,
      activityId: session.activityId,
      joinCode: session.joinCode,
      activityTitle: session.activitySnapshot.title,
      status: session.status,
      stateVersion: session.stateVersion,
      resultsVisible: session.resultsVisible,
      visualizationMode: session.visualizationMode,
      currentQuestionIndex: session.currentQuestionIndex,
      totalQuestions: session.activitySnapshot.questions.length,
      currentQuestion,
      participantCount: session.participants.size,
      totalResponses: approvedResponses.length,
      uniqueTermsCount: session.resultsVisible ? allApprovedTerms.length : 0,
      collectionDeadlineAt: session.collectionDeadlineAt,
      serverNow: this.nowFn(),
      terms: visibleTerms,
      settings,
      myParticipant,
    };
  }

  private buildHostState(session: InternalSession): WordCloudHostState {
    const base = this.buildPublicState(session);
    const currentQuestion = base.currentQuestion;
    const currentResponses = currentQuestion
      ? session.responses.filter((r) => r.questionId === currentQuestion.id)
      : [];

    const allNonRejected = currentResponses.filter(
      (r) => r.moderationStatus !== "rejected",
    );
    const allTerms = aggregateTerms(allNonRejected);

    const pendingResponses = currentResponses
      .filter((r) => r.moderationStatus === "pending")
      .map((r) => this.toPublicResponseRecord(r));

    const recentResponses = [...currentResponses]
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .slice(0, 50)
      .map((r) => this.toPublicResponseRecord(r));

    const participants = [...session.participants.values()].map((p) => ({
      id: p.id,
      displayName: p.displayName,
      joinedAt: p.joinedAt,
      responsesCount: session.responses.filter((r) => r.participantId === p.id)
        .length,
    }));

    return {
      ...base,
      participants,
      allTerms,
      pendingResponses,
      recentResponses,
    };
  }

  getPublicState(
    sessionId: string,
    participantId?: string,
  ): WordCloudPublicState {
    const session = this.requireSession(sessionId);
    return this.buildPublicState(session, participantId);
  }

  getHostState(sessionId: string, hostToken?: string): WordCloudHostState {
    const session = this.requireHost(sessionId, hostToken);
    return this.buildHostState(session);
  }

  getAnalytics(sessionId: string): WordCloudAnalytics {
    const session = this.requireSession(sessionId);
    const totalParticipants = session.participants.size;
    const totalResponses = session.responses.length;
    const approved = session.responses.filter(
      (r) => r.moderationStatus === "approved",
    );
    const pending = session.responses.filter(
      (r) => r.moderationStatus === "pending",
    );
    const rejected = session.responses.filter(
      (r) => r.moderationStatus === "rejected",
    );

    const terms = aggregateTerms(approved);
    const averageResponsesPerParticipant =
      totalParticipants > 0
        ? Math.round((totalResponses / totalParticipants) * 100) / 100
        : 0;

    return {
      sessionId: session.id,
      activityId: session.activityId,
      activityTitle: session.activitySnapshot.title,
      joinCode: session.joinCode,
      status: session.status,
      totalParticipants,
      totalResponses,
      approvedResponses: approved.length,
      pendingResponses: pending.length,
      rejectedResponses: rejected.length,
      uniqueTermsCount: terms.length,
      averageResponsesPerParticipant,
      topTerm: terms[0] ?? null,
      terms,
    };
  }

  exportSession(
    sessionId: string,
    format: "json" | "terms-csv" | "responses-csv",
  ): { filename: string; contentType: string; content: string } {
    const session = this.requireSession(sessionId);
    const analytics = this.getAnalytics(sessionId);
    const safeCode = session.joinCode.toLowerCase();

    if (format === "json") {
      return {
        filename: `wordcloud-${safeCode}.json`,
        contentType: "application/json; charset=utf-8",
        content: JSON.stringify(
          {
            analytics,
            responses: session.responses.map((r) => ({
              ...this.toPublicResponseRecord(r),
              displayText: r.displayText,
              mergeHistory: r.mergeHistory,
            })),
            mergeAuditLog: session.mergeAuditLog,
          },
          null,
          2,
        ),
      };
    }

    if (format === "terms-csv") {
      const header = [
        "Termo",
        "Normalizado",
        "Frequencia",
        "Percentual",
        "Status",
        "UltimoEnvio",
      ].join(",");
      const rows = analytics.terms.map((t) =>
        [
          sanitizeCsvCell(t.displayText),
          sanitizeCsvCell(t.normalizedText),
          sanitizeCsvCell(t.frequency),
          sanitizeCsvCell(t.percentage),
          sanitizeCsvCell(t.moderationStatus),
          sanitizeCsvCell(t.lastSubmittedAt),
        ].join(","),
      );
      return {
        filename: `wordcloud-${safeCode}-terms.csv`,
        contentType: "text/csv; charset=utf-8",
        content: [header, ...rows].join("\n"),
      };
    }

    const header = [
      "ID",
      "PerguntaID",
      "Participante",
      "TextoOriginal",
      "TermoNormalizado",
      "StatusModeracao",
      "EnviadoEm",
    ].join(",");
    const rows = session.responses.map((r) =>
      [
        sanitizeCsvCell(r.id),
        sanitizeCsvCell(r.questionId),
        sanitizeCsvCell(r.participantName),
        sanitizeCsvCell(r.originalText),
        sanitizeCsvCell(r.normalizedText),
        sanitizeCsvCell(r.moderationStatus),
        sanitizeCsvCell(r.submittedAt),
      ].join(","),
    );
    return {
      filename: `wordcloud-${safeCode}-responses.csv`,
      contentType: "text/csv; charset=utf-8",
      content: [header, ...rows].join("\n"),
    };
  }
}
