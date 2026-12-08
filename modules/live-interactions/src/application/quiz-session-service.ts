import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type {
  QuizAnswerPayload,
  QuizDefinition,
  QuizHostStateV2,
  QuizLeaderboardEntryV2,
  QuizParticipantSummary,
  QuizPodiumPhase,
  QuizPodiumState,
  QuizPublicStateV2,
  QuizQuestionAnalytics,
  QuizQuestionV2,
  QuizSessionAnalytics,
  QuizSessionEvent,
  QuizSessionItemSummary,
  QuizSessionStatus,
  QuizSessionSummary,
  QuizTypedAnswerGroup,
} from "@meetstack/contracts";
import {
  computeAvailablePodiumRanks,
  evaluatePodiumAtElapsed,
  getNextManualPhase,
  getRevealedRanksForPhase,
} from "../domain/podium-timeline.js";
import {
  computeLeaderboardV2,
  isScorableQuestion,
  normalizeTypedAnswer,
  sanitizeCsvCell,
  sanitizeParticipantName,
  scoreQuestionResponse,
} from "../domain/quiz-scoring.js";
import {
  canAcceptAnswers,
  isActiveSessionStatus,
  isTerminalStatus,
  isValidTransition,
} from "../domain/session-state-machine.js";
import { InteractionError } from "./live-interaction-service.js";
import type {
  QuizManagementService,
  SessionStatsLookup,
} from "./quiz-management-service.js";

interface InternalParticipant {
  id: string;
  displayName: string;
  tokenHash: string;
  status: "connected" | "disconnected" | "removed" | "blocked";
  score: number;
  correctCount: number;
  wrongCount: number;
  totalCorrectTimeMs: number;
  previousRank: number | null;
  joinedAt: number;
  lastSeenAt: number;
}

interface InternalResponse {
  id: string;
  sessionId: string;
  questionId: string;
  participantId: string;
  payload: QuizAnswerPayload;
  submittedAt: number;
  elapsedMs: number;
  isCorrect: boolean | null;
  awardedPoints: number;
  correctionStatus: "auto" | "manual_correct" | "manual_incorrect";
  correctedBy?: string;
  correctedAt?: string;
  correctionReason?: string;
}

interface InternalSession {
  id: string;
  quizId: string;
  workspaceId: string;
  joinCode: string;
  hostTokenHash: string;
  status: QuizSessionStatus;
  statusBeforeInterrupt: QuizSessionStatus | null;
  quizSnapshot: QuizDefinition;
  currentItemIndex: number;
  stateVersion: number;
  joinLocked: boolean;
  allowLateJoin: boolean;
  questionStartedAt: number | null;
  questionDeadlineAt: number | null;
  preparationEndsAt: number | null;
  pausedAt: number | null;
  accumulatedPauseMs: number;
  startedAt: string | null;
  finishedAt: string | null;
  lastActivityAt: string;
  createdBy: string;
  createdAt: string;
  stageConnectedCount: number;
  stageAudioEnabled: boolean;
  finalLeaderboardSnapshot: QuizLeaderboardEntryV2[] | null;
  podiumState: QuizPodiumState | null;
  participants: Map<string, InternalParticipant>;
  // questionId -> participantId -> InternalResponse
  responses: Map<string, Map<string, InternalResponse>>;
  events: QuizSessionEvent[];
}

interface PersistedSessionRecord {
  id: string;
  quizId: string;
  workspaceId: string;
  joinCode: string;
  hostTokenHash: string;
  status: QuizSessionStatus;
  statusBeforeInterrupt?: QuizSessionStatus | null;
  quizSnapshot: QuizDefinition;
  currentItemIndex: number;
  stateVersion: number;
  joinLocked: boolean;
  allowLateJoin: boolean;
  questionStartedAt: number | null;
  questionDeadlineAt: number | null;
  preparationEndsAt?: number | null;
  pausedAt: number | null;
  accumulatedPauseMs: number;
  startedAt: string | null;
  finishedAt: string | null;
  lastActivityAt?: string;
  createdBy: string;
  createdAt: string;
  finalLeaderboardSnapshot?: QuizLeaderboardEntryV2[] | null;
  podiumState?: QuizPodiumState | null;
  participants: InternalParticipant[];
  responses: Array<{ questionId: string; items: InternalResponse[] }>;
  events: QuizSessionEvent[];
}

export type QuizSessionRealtimeHook = (
  event: string,
  session: InternalSession,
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

export class QuizSessionService implements SessionStatsLookup {
  private sessions = new Map<string, InternalSession>();
  private codeToSessionId = new Map<string, string>();
  private questionTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private countdownTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private podiumTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private nowFn: () => number;
  private quizManagement: QuizManagementService;
  private realtimeHook?: QuizSessionRealtimeHook;
  private storageFilePath?: string;

  constructor(
    quizManagement: QuizManagementService,
    nowFn: () => number = () => Date.now(),
    storageFilePath?: string,
  ) {
    this.quizManagement = quizManagement;
    this.nowFn = nowFn;
    this.storageFilePath = storageFilePath;
    this.quizManagement.setSessionLookup(this);
    this.loadFromDisk();
  }

  private loadFromDisk() {
    if (!this.storageFilePath) return;
    try {
      if (!existsSync(this.storageFilePath)) return;
      const raw = readFileSync(this.storageFilePath, "utf8");
      const items = JSON.parse(raw) as PersistedSessionRecord[];
      for (const item of items) {
        const participants = new Map<string, InternalParticipant>();
        for (const p of item.participants ?? []) {
          participants.set(p.id, {
            ...p,
            status: p.status === "connected" ? "disconnected" : p.status,
          });
        }
        const responses = new Map<string, Map<string, InternalResponse>>();
        for (const rGroup of item.responses ?? []) {
          const inner = new Map<string, InternalResponse>();
          for (const r of rGroup.items ?? []) {
            inner.set(r.participantId, r);
          }
          responses.set(rGroup.questionId, inner);
        }
        const wasActive =
          !isTerminalStatus(item.status) && item.status !== "INTERRUPTED";
        const session: InternalSession = {
          id: item.id,
          quizId: item.quizId,
          workspaceId: item.workspaceId,
          joinCode: item.joinCode,
          hostTokenHash: item.hostTokenHash,
          status: wasActive ? "INTERRUPTED" : item.status,
          statusBeforeInterrupt: wasActive
            ? item.status
            : (item.statusBeforeInterrupt ?? null),
          quizSnapshot: item.quizSnapshot,
          currentItemIndex: item.currentItemIndex ?? 0,
          stateVersion: (item.stateVersion ?? 1) + (wasActive ? 1 : 0),
          joinLocked: Boolean(item.joinLocked),
          allowLateJoin: item.allowLateJoin ?? true,
          questionStartedAt: item.questionStartedAt ?? null,
          questionDeadlineAt: item.questionDeadlineAt ?? null,
          preparationEndsAt: null,
          pausedAt:
            wasActive && item.status === "QUESTION_ACTIVE"
              ? this.nowFn()
              : (item.pausedAt ?? null),
          accumulatedPauseMs: item.accumulatedPauseMs ?? 0,
          startedAt: item.startedAt ?? null,
          finishedAt: item.finishedAt ?? null,
          lastActivityAt: item.lastActivityAt ?? item.createdAt,
          createdBy: item.createdBy ?? "organizer",
          createdAt: item.createdAt,
          stageConnectedCount: 0,
          stageAudioEnabled: false,
          finalLeaderboardSnapshot: item.finalLeaderboardSnapshot ?? null,
          podiumState: item.podiumState ?? null,
          participants,
          responses,
          events: item.events ?? [],
        };
        this.sessions.set(session.id, session);
        this.codeToSessionId.set(session.joinCode, session.id);
      }
    } catch {
      /* ignore corrupt/missing session store on startup */
    }
  }

  private saveToDisk() {
    if (!this.storageFilePath) return;
    try {
      mkdirSync(dirname(this.storageFilePath), { recursive: true });
      const payload: PersistedSessionRecord[] = [...this.sessions.values()].map(
        (s) => ({
          id: s.id,
          quizId: s.quizId,
          workspaceId: s.workspaceId,
          joinCode: s.joinCode,
          hostTokenHash: s.hostTokenHash,
          status: s.status,
          statusBeforeInterrupt: s.statusBeforeInterrupt,
          quizSnapshot: s.quizSnapshot,
          currentItemIndex: s.currentItemIndex,
          stateVersion: s.stateVersion,
          joinLocked: s.joinLocked,
          allowLateJoin: s.allowLateJoin,
          questionStartedAt: s.questionStartedAt,
          questionDeadlineAt: s.questionDeadlineAt,
          preparationEndsAt: s.preparationEndsAt,
          pausedAt: s.pausedAt,
          accumulatedPauseMs: s.accumulatedPauseMs,
          startedAt: s.startedAt,
          finishedAt: s.finishedAt,
          lastActivityAt: s.lastActivityAt,
          createdBy: s.createdBy,
          createdAt: s.createdAt,
          finalLeaderboardSnapshot: s.finalLeaderboardSnapshot,
          podiumState: s.podiumState,
          participants: [...s.participants.values()],
          responses: [...s.responses.entries()].map(([questionId, map]) => ({
            questionId,
            items: [...map.values()],
          })),
          events: s.events,
        }),
      );
      writeFileSync(
        this.storageFilePath,
        JSON.stringify(payload, null, 2),
        "utf8",
      );
    } catch {
      /* ignore disk write failure */
    }
  }

  private touchSession(session: InternalSession) {
    session.lastActivityAt = new Date(this.nowFn()).toISOString();
  }

  private clearPodiumTimer(sessionId: string) {
    const existing = this.podiumTimers.get(sessionId);
    if (existing) {
      clearTimeout(existing);
      this.podiumTimers.delete(sessionId);
    }
  }

  private schedulePodiumTimer(session: InternalSession) {
    this.clearPodiumTimer(session.id);
    const ps = session.podiumState;
    if (
      !ps ||
      (ps.revealMode !== "auto" && ps.revealMode !== "simultaneous") ||
      ps.startedAt === null ||
      ps.pausedAt !== null ||
      ps.ceremonyCompleted
    ) {
      return;
    }
    const elapsed = Math.max(
      0,
      this.nowFn() - ps.startedAt - ps.accumulatedPauseMs,
    );
    const evalRes = evaluatePodiumAtElapsed(
      elapsed,
      ps.durationMs,
      ps.availableRanks,
      ps.revealMode,
    );
    if (evalRes.nextTransitionAtMs === null) return;
    const delayMs = Math.max(10, evalRes.nextTransitionAtMs - elapsed);
    const timer = setTimeout(() => {
      this.podiumTimers.delete(session.id);
      if (this.syncPodiumTimeline(session)) {
        this.saveToDisk();
        this.emit("quiz:podium:updated", session);
      }
      this.schedulePodiumTimer(session);
    }, delayMs);
    timer.unref?.();
    this.podiumTimers.set(session.id, timer);
  }

  private syncPodiumTimeline(session: InternalSession): boolean {
    const ps = session.podiumState;
    if (
      !ps ||
      (ps.revealMode !== "auto" && ps.revealMode !== "simultaneous") ||
      ps.startedAt === null ||
      ps.ceremonyCompleted
    ) {
      return false;
    }
    const effectiveNow = ps.pausedAt ?? this.nowFn();
    const elapsed = Math.max(
      0,
      effectiveNow - ps.startedAt - ps.accumulatedPauseMs,
    );
    ps.elapsedMs = elapsed;
    const evalRes = evaluatePodiumAtElapsed(
      elapsed,
      ps.durationMs,
      ps.availableRanks,
      ps.revealMode,
    );
    const changed =
      ps.phase !== evalRes.phase ||
      ps.ceremonyCompleted !== evalRes.ceremonyCompleted ||
      ps.revealedRanks.length !== evalRes.revealedRanks.length;
    if (changed) {
      ps.phase = evalRes.phase;
      ps.revealedRanks = evalRes.revealedRanks;
      ps.ceremonyCompleted = evalRes.ceremonyCompleted;
      session.stateVersion += 1;
    }
    return changed;
  }

  private initializePodiumCeremony(session: InternalSession) {
    const frozen = this.computeCurrentLeaderboard(session);
    session.finalLeaderboardSnapshot = structuredClone(frozen);
    const availableRanks = computeAvailablePodiumRanks(frozen);
    const cfg = session.quizSnapshot.settings.podium;
    const enabled = cfg?.enabled ?? true;
    const durationMs = (cfg?.durationSeconds ?? 20) * 1000;
    const revealMode = cfg?.reveal ?? "auto";
    const now = this.nowFn();

    if (!enabled || availableRanks.length === 0) {
      session.podiumState = {
        phase: "celebration_idle",
        revealMode,
        durationMs,
        startedAt: now,
        pausedAt: null,
        accumulatedPauseMs: 0,
        elapsedMs: durationMs,
        revealedRanks: availableRanks,
        availableRanks,
        ceremonyCompleted: true,
        totalParticipants: frozen.length,
      };
      return;
    }

    if (revealMode === "manual") {
      session.podiumState = {
        phase: "idle",
        revealMode: "manual",
        durationMs,
        startedAt: null,
        pausedAt: null,
        accumulatedPauseMs: 0,
        elapsedMs: 0,
        revealedRanks: [],
        availableRanks,
        ceremonyCompleted: false,
        totalParticipants: frozen.length,
      };
      return;
    }

    session.podiumState = {
      phase: "intro",
      revealMode: revealMode === "simultaneous" ? "simultaneous" : "auto",
      durationMs,
      startedAt: now,
      pausedAt: null,
      accumulatedPauseMs: 0,
      elapsedMs: 0,
      revealedRanks: [],
      availableRanks,
      ceremonyCompleted: false,
      totalParticipants: frozen.length,
    };
    this.schedulePodiumTimer(session);
  }

  podiumAction(
    sessionId: string,
    action:
      | "prepare"
      | "start"
      | "pause"
      | "resume"
      | "reveal-bronze"
      | "reveal-silver"
      | "reveal-champion"
      | "next"
      | "skip"
      | "replay"
      | "exit",
    hostToken?: string,
  ): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    if (session.status !== "FINISHED") {
      throw new InteractionError(
        "O controle do pódio só está disponível após finalizar a sessão.",
        409,
      );
    }
    if (!session.finalLeaderboardSnapshot || !session.podiumState) {
      this.initializePodiumCeremony(session);
    }
    const ps = session.podiumState!;
    const now = this.nowFn();

    const setManualPhase = (phase: QuizPodiumPhase) => {
      this.clearPodiumTimer(session.id);
      ps.revealMode = "manual";
      ps.phase = phase;
      ps.pausedAt = null;
      ps.revealedRanks = getRevealedRanksForPhase(phase, ps.availableRanks);
      ps.ceremonyCompleted = phase === "celebration_idle";
      if (phase === "celebration_idle") {
        ps.elapsedMs = ps.durationMs;
      }
    };

    switch (action) {
      case "prepare":
        this.clearPodiumTimer(session.id);
        ps.phase = "idle";
        ps.startedAt = null;
        ps.pausedAt = null;
        ps.accumulatedPauseMs = 0;
        ps.elapsedMs = 0;
        ps.revealedRanks = [];
        ps.ceremonyCompleted = false;
        break;
      case "start":
        if (ps.phase !== "idle" && !ps.ceremonyCompleted) {
          // Idempotent: already started and active
          return this.buildHostState(session);
        }
        this.clearPodiumTimer(session.id);
        ps.phase = "intro";
        ps.startedAt = now;
        ps.pausedAt = null;
        ps.accumulatedPauseMs = 0;
        ps.elapsedMs = 0;
        ps.revealedRanks = [];
        ps.ceremonyCompleted = false;
        if (ps.revealMode === "auto" || ps.revealMode === "simultaneous") {
          this.schedulePodiumTimer(session);
        }
        break;
      case "replay":
        this.clearPodiumTimer(session.id);
        ps.revealMode = session.quizSnapshot.settings.podium?.reveal ?? "auto";
        ps.phase = "intro";
        ps.startedAt = now;
        ps.pausedAt = null;
        ps.accumulatedPauseMs = 0;
        ps.elapsedMs = 0;
        ps.revealedRanks = [];
        ps.ceremonyCompleted = false;
        if (ps.revealMode === "auto" || ps.revealMode === "simultaneous") {
          this.schedulePodiumTimer(session);
        }
        break;
      case "pause":
        if (ps.pausedAt === null && !ps.ceremonyCompleted) {
          this.syncPodiumTimeline(session);
          this.clearPodiumTimer(session.id);
          ps.pausedAt = now;
        }
        break;
      case "resume":
        if (ps.pausedAt !== null) {
          ps.accumulatedPauseMs += Math.max(0, now - ps.pausedAt);
          ps.pausedAt = null;
          if (ps.revealMode === "auto" || ps.revealMode === "simultaneous") {
            this.schedulePodiumTimer(session);
          }
        }
        break;
      case "reveal-bronze":
        setManualPhase("bronze");
        break;
      case "reveal-silver":
        setManualPhase("silver");
        break;
      case "reveal-champion":
        setManualPhase("champion");
        break;
      case "next": {
        this.syncPodiumTimeline(session);
        const nextPhase = getNextManualPhase(ps.phase, ps.availableRanks);
        setManualPhase(nextPhase);
        break;
      }
      case "skip":
      case "exit":
        this.clearPodiumTimer(session.id);
        ps.phase = "celebration_idle";
        ps.pausedAt = null;
        ps.elapsedMs = ps.durationMs;
        ps.revealedRanks = [...ps.availableRanks];
        ps.ceremonyCompleted = true;
        break;
    }

    session.stateVersion += 1;
    this.touchSession(session);
    this.recordEvent(session, `podium:${action}`, "host", { phase: ps.phase });
    this.saveToDisk();
    this.emit("quiz:podium:updated", session);
    return this.buildHostState(session);
  }

  private clearCountdownTimer(sessionId: string) {
    const existing = this.countdownTimers.get(sessionId);
    if (existing) {
      clearTimeout(existing);
      this.countdownTimers.delete(sessionId);
    }
  }

  private clearQuestionTimer(sessionId: string) {
    const existing = this.questionTimers.get(sessionId);
    if (existing) {
      clearTimeout(existing);
      this.questionTimers.delete(sessionId);
    }
  }

  private activateCurrentQuestion(session: InternalSession) {
    const question = session.quizSnapshot.questions[session.currentItemIndex];
    if (!question) {
      throw new InteractionError("Pergunta não encontrada.", 404);
    }
    this.clearCountdownTimer(session.id);
    session.preparationEndsAt = null;
    session.status = "QUESTION_ACTIVE";
    session.stateVersion += 1;

    const now = this.nowFn();
    session.questionStartedAt = now;
    session.pausedAt = null;
    session.accumulatedPauseMs = 0;
    session.questionDeadlineAt =
      isScorableQuestion(question.type) && question.timeLimitSeconds
        ? now + question.timeLimitSeconds * 1000
        : null;

    if (!session.responses.has(question.id)) {
      session.responses.set(question.id, new Map());
    }

    this.touchSession(session);
    this.scheduleQuestionTimer(session);
    this.recordEvent(session, "question:started", "host", {
      questionId: question.id,
    });
    this.saveToDisk();
    this.emit("quiz:question:started", session);
  }

  private finishCountdownIfElapsed(session: InternalSession): boolean {
    if (
      session.status !== "COUNTDOWN" ||
      session.preparationEndsAt === null ||
      this.nowFn() < session.preparationEndsAt
    ) {
      return false;
    }
    this.activateCurrentQuestion(session);
    return true;
  }

  private closeQuestionOnTimeout(session: InternalSession): boolean {
    this.finishCountdownIfElapsed(session);
    if (
      session.status !== "QUESTION_ACTIVE" ||
      session.questionDeadlineAt === null ||
      this.nowFn() < session.questionDeadlineAt
    ) {
      return false;
    }
    this.clearQuestionTimer(session.id);
    session.status = "QUESTION_CLOSED";
    session.stateVersion += 1;
    this.touchSession(session);
    this.recordEvent(session, "question:auto_closed", "system", {
      reason: "timeout",
    });
    this.saveToDisk();
    this.emit("quiz:question:closed", session);
    return true;
  }

  private scheduleCountdownTimer(session: InternalSession) {
    this.clearCountdownTimer(session.id);
    if (session.status !== "COUNTDOWN" || session.preparationEndsAt === null) {
      return;
    }
    const delayMs = Math.max(0, session.preparationEndsAt - this.nowFn());
    const timer = setTimeout(() => {
      this.countdownTimers.delete(session.id);
      this.finishCountdownIfElapsed(session);
    }, delayMs);
    timer.unref?.();
    this.countdownTimers.set(session.id, timer);
  }

  private scheduleQuestionTimer(session: InternalSession) {
    this.clearQuestionTimer(session.id);
    if (
      session.status !== "QUESTION_ACTIVE" ||
      session.questionDeadlineAt === null
    ) {
      return;
    }
    const delayMs = Math.max(0, session.questionDeadlineAt - this.nowFn());
    const timer = setTimeout(() => {
      this.questionTimers.delete(session.id);
      this.closeQuestionOnTimeout(session);
    }, delayMs);
    timer.unref?.();
    this.questionTimers.set(session.id, timer);
  }

  setRealtimeHook(hook: QuizSessionRealtimeHook) {
    this.realtimeHook = hook;
  }

  private emit(
    event: string,
    session: InternalSession,
    extra?: Record<string, unknown>,
  ) {
    this.realtimeHook?.(event, session, extra);
  }

  private recordEvent(
    session: InternalSession,
    eventType: string,
    actorId: string,
    payload: Record<string, unknown> = {},
  ) {
    session.events.push({
      id: randomUUID(),
      sessionId: session.id,
      eventType,
      actorId,
      payload,
      createdAt: new Date(this.nowFn()).toISOString(),
    });
    if (session.events.length > 200) {
      session.events.splice(0, session.events.length - 200);
    }
  }

  private requireSession(sessionId: string): InternalSession {
    const s = this.sessions.get(sessionId);
    if (!s) throw new InteractionError("Sessão não encontrada", 404);
    return s;
  }

  private requireSessionByCode(joinCode: string): InternalSession {
    const clean = joinCode.replace(/\s+/g, "").toUpperCase();
    const id = this.codeToSessionId.get(clean);
    if (!id) throw new InteractionError("Código de sessão não encontrado", 404);
    return this.requireSession(id);
  }

  authorizeHost(sessionId: string, hostToken?: string): InternalSession {
    const s = this.requireSession(sessionId);
    if (!hostToken || sha256(hostToken) !== s.hostTokenHash) {
      throw new InteractionError("Não autorizado", 403);
    }
    return s;
  }

  authorizeParticipant(
    sessionId: string,
    participantId?: string,
    participantToken?: string,
  ): InternalParticipant {
    const s = this.requireSession(sessionId);
    if (!participantId || !participantToken) {
      throw new InteractionError("Participante não autenticado", 401);
    }
    const p = s.participants.get(participantId);
    if (!p || sha256(participantToken) !== p.tokenHash) {
      throw new InteractionError("Token de participante inválido", 403);
    }
    return p;
  }

  getStats() {
    let activeSessions = 0;
    let interruptedSessions = 0;
    let completedSessions = 0;
    let totalParticipations = 0;
    const byQuizId = new Map<
      string,
      { count: number; lastRunAt: string | null }
    >();

    for (const s of this.sessions.values()) {
      if (s.status === "FINISHED") {
        completedSessions++;
      } else if (s.status === "INTERRUPTED") {
        interruptedSessions++;
      } else if (isActiveSessionStatus(s.status)) {
        activeSessions++;
      }
      totalParticipations += s.participants.size;
      const prev = byQuizId.get(s.quizId) ?? { count: 0, lastRunAt: null };
      prev.count += 1;
      if (!prev.lastRunAt || s.createdAt > prev.lastRunAt) {
        prev.lastRunAt = s.createdAt;
      }
      byQuizId.set(s.quizId, prev);
    }

    return {
      activeSessions,
      interruptedSessions,
      completedSessions,
      totalParticipations,
      byQuizId,
    };
  }

  hasHistoricalSessions(quizId: string): boolean {
    for (const s of this.sessions.values()) {
      if (s.quizId === quizId) return true;
    }
    return false;
  }

  private toSessionSummary(s: InternalSession): QuizSessionSummary {
    const connectedCount = [...s.participants.values()].filter(
      (p) => p.status === "connected",
    ).length;
    return {
      sessionId: s.id,
      quizId: s.quizId,
      quizTitle: s.quizSnapshot.title,
      joinCode: s.joinCode,
      status: s.status,
      participantCount: s.participants.size,
      connectedCount,
      totalQuestions: s.quizSnapshot.questions.filter((q) =>
        isScorableQuestion(q.type),
      ).length,
      currentItemIndex: s.currentItemIndex,
      totalItems: s.quizSnapshot.questions.length,
      startedAt: s.startedAt,
      finishedAt: s.finishedAt,
      lastActivityAt: s.lastActivityAt,
      createdAt: s.createdAt,
      canResume: !isTerminalStatus(s.status),
    };
  }

  listSessions(
    filter: {
      workspaceId?: string;
      status?: "active" | "interrupted" | "history" | "all";
      quizId?: string;
    } = {},
  ): QuizSessionSummary[] {
    const workspaceId = filter.workspaceId ?? "default";
    let list = [...this.sessions.values()].filter(
      (s) => s.workspaceId === workspaceId,
    );
    if (filter.quizId) {
      list = list.filter((s) => s.quizId === filter.quizId);
    }
    if (filter.status === "active") {
      list = list.filter(
        (s) => isActiveSessionStatus(s.status) || s.status === "INTERRUPTED",
      );
    } else if (filter.status === "interrupted") {
      list = list.filter((s) => s.status === "INTERRUPTED");
    } else if (filter.status === "history") {
      list = list.filter((s) => isTerminalStatus(s.status));
    }
    return list
      .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
      .map((s) => this.toSessionSummary(s));
  }

  recoverSession(
    sessionId: string,
    workspaceId = "default",
    options: { hostToken?: string; isAdmin?: boolean } = {},
  ): {
    sessionId: string;
    joinCode: string;
    hostToken: string;
    state: QuizHostStateV2;
  } {
    const session = this.requireSession(sessionId);
    if (session.workspaceId !== workspaceId) {
      throw new InteractionError("Sessão não encontrada", 404);
    }
    if (isTerminalStatus(session.status)) {
      throw new InteractionError(
        "Sessões já encerradas não podem ser retomadas.",
        409,
      );
    }

    const hasValidHost =
      Boolean(options.hostToken) &&
      sha256(options.hostToken!) === session.hostTokenHash;
    if (!hasValidHost && !options.isAdmin) {
      throw new InteractionError(
        "Autorização de apresentador necessária para retomar esta sessão.",
        403,
      );
    }

    let resolvedHostToken = options.hostToken ?? "";
    if (!hasValidHost && options.isAdmin) {
      resolvedHostToken = randomBytes(32).toString("hex");
      session.hostTokenHash = sha256(resolvedHostToken);
    }

    if (session.status === "INTERRUPTED") {
      let target: QuizSessionStatus = session.statusBeforeInterrupt ?? "LOBBY";
      if (target === "QUESTION_ACTIVE") {
        const now = this.nowFn();
        if (
          session.questionDeadlineAt !== null &&
          now >= session.questionDeadlineAt
        ) {
          target = "QUESTION_CLOSED";
        } else {
          target = "QUESTION_PAUSED";
          session.pausedAt = session.pausedAt ?? now;
        }
      } else if (target === "COUNTDOWN") {
        target = "QUESTION_READY";
      }
      session.status = target;
      session.statusBeforeInterrupt = null;
      session.stateVersion += 1;
      this.recordEvent(session, "session:recovered", "host", {
        restoredStatus: target,
      });
    }

    this.touchSession(session);
    this.saveToDisk();
    this.emit("quiz:session:recovered", session);
    return {
      sessionId: session.id,
      joinCode: session.joinCode,
      hostToken: resolvedHostToken,
      state: this.buildHostState(session),
    };
  }

  forceCloseSession(
    sessionId: string,
    mode: "finish" | "cancel" = "finish",
    workspaceId = "default",
    options: { hostToken?: string; isAdmin?: boolean } = {},
  ): QuizSessionSummary {
    const session = this.requireSession(sessionId);
    if (session.workspaceId !== workspaceId) {
      throw new InteractionError("Sessão não encontrada", 404);
    }
    const hasValidHost =
      Boolean(options.hostToken) &&
      sha256(options.hostToken!) === session.hostTokenHash;
    if (!hasValidHost && !options.isAdmin) {
      throw new InteractionError(
        "Autorização de apresentador necessária para encerrar esta sessão.",
        403,
      );
    }
    if (isTerminalStatus(session.status)) {
      return this.toSessionSummary(session);
    }
    this.clearCountdownTimer(session.id);
    this.clearQuestionTimer(session.id);
    this.clearPodiumTimer(session.id);
    session.status = mode === "cancel" ? "CANCELLED" : "FINISHED";
    session.statusBeforeInterrupt = null;
    session.finishedAt = new Date(this.nowFn()).toISOString();
    if (session.status === "FINISHED") {
      this.initializePodiumCeremony(session);
    }
    session.stateVersion += 1;
    this.touchSession(session);
    this.recordEvent(
      session,
      mode === "cancel" ? "session:cancelled" : "session:finished",
      "host",
      { forced: true },
    );
    this.saveToDisk();
    this.emit(
      mode === "cancel" ? "quiz:session:cancelled" : "quiz:session:finished",
      session,
    );
    return this.toSessionSummary(session);
  }

  setStageStatus(
    sessionId: string,
    connectedCount: number,
    audioEnabled?: boolean,
  ) {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    session.stageConnectedCount = Math.max(0, connectedCount);
    if (audioEnabled !== undefined) {
      session.stageAudioEnabled = audioEnabled;
    }
    this.emit("quiz:stage:status", session);
  }

  getHostStateBySessionId(sessionId: string): QuizHostStateV2 | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    this.closeQuestionOnTimeout(session);
    return this.buildHostState(session);
  }

  createSession(
    quizId: string,
    options: { workspaceId?: string; createdBy?: string } = {},
  ): {
    sessionId: string;
    joinCode: string;
    hostToken: string;
    state: QuizHostStateV2;
  } {
    const workspaceId = options.workspaceId ?? "default";
    const quiz = this.quizManagement.getQuiz(quizId, workspaceId);
    if (quiz.status === "archived") {
      throw new InteractionError(
        "Não é possível iniciar uma sessão para um quiz arquivado.",
        409,
      );
    }
    const validation = this.quizManagement.validateQuiz(quizId, workspaceId);
    if (!validation.valid) {
      throw new InteractionError(
        `Quiz inválido para iniciar sessão: ${validation.issues[0]?.message}`,
        400,
      );
    }

    // Deep-freeze an immutable snapshot of the quiz at session start
    const snapshot: QuizDefinition = structuredClone(quiz);
    const sessionId = randomUUID();
    const joinCode = generateJoinCode(new Set(this.codeToSessionId.keys()));
    const hostToken = randomBytes(32).toString("hex");
    const nowIso = new Date(this.nowFn()).toISOString();

    const session: InternalSession = {
      id: sessionId,
      quizId: quiz.id,
      workspaceId: quiz.workspaceId,
      joinCode,
      hostTokenHash: sha256(hostToken),
      status: "LOBBY",
      statusBeforeInterrupt: null,
      quizSnapshot: snapshot,
      currentItemIndex: 0,
      stateVersion: 1,
      joinLocked: false,
      allowLateJoin: snapshot.settings.allowLateJoin,
      questionStartedAt: null,
      questionDeadlineAt: null,
      preparationEndsAt: null,
      pausedAt: null,
      accumulatedPauseMs: 0,
      startedAt: null,
      finishedAt: null,
      lastActivityAt: nowIso,
      createdBy: options.createdBy ?? "organizer",
      createdAt: nowIso,
      stageConnectedCount: 0,
      stageAudioEnabled: false,
      finalLeaderboardSnapshot: null,
      podiumState: null,
      participants: new Map(),
      responses: new Map(),
      events: [],
    };

    this.recordEvent(session, "session:created", session.createdBy, {
      quizId: quiz.id,
      quizVersion: quiz.version,
    });
    this.sessions.set(sessionId, session);
    this.codeToSessionId.set(joinCode, sessionId);
    this.saveToDisk();

    return {
      sessionId,
      joinCode,
      hostToken,
      state: this.getHostState(sessionId, hostToken),
    };
  }

  listSessionsForQuiz(
    quizId: string,
    workspaceId = "default",
  ): QuizSessionSummary[] {
    this.quizManagement.getQuiz(quizId, workspaceId);
    return this.listSessions({ workspaceId, quizId, status: "all" });
  }

  getPublicSessionInfoByCode(joinCode: string): QuizPublicStateV2 {
    const s = this.requireSessionByCode(joinCode);
    this.closeQuestionOnTimeout(s);
    return this.buildPublicState(s);
  }

  joinByCode(
    joinCode: string,
    input: {
      displayName: string;
      participantId?: string;
      participantToken?: string;
    },
  ): {
    sessionId: string;
    participantId: string;
    participantToken: string;
    state: QuizPublicStateV2;
  } {
    const session = this.requireSessionByCode(joinCode);

    // Reconnection path with valid token
    if (input.participantId && input.participantToken) {
      const existing = session.participants.get(input.participantId);
      if (existing && sha256(input.participantToken) === existing.tokenHash) {
        if (existing.status === "blocked" || existing.status === "removed") {
          throw new InteractionError("Participante removido desta sessão", 403);
        }
        existing.status = "connected";
        existing.lastSeenAt = this.nowFn();
        this.emit("quiz:participant:joined", session, {
          participantId: existing.id,
          displayName: existing.displayName,
        });
        return {
          sessionId: session.id,
          participantId: existing.id,
          participantToken: input.participantToken,
          state: this.buildPublicState(session, existing.id),
        };
      }
    }

    if (isTerminalStatus(session.status)) {
      throw new InteractionError("Esta sessão já foi encerrada.", 410);
    }
    if (session.joinLocked) {
      throw new InteractionError(
        "Novas entradas estão bloqueadas nesta sessão.",
        403,
      );
    }
    if (session.status !== "LOBBY" && !session.allowLateJoin) {
      throw new InteractionError(
        "O quiz já começou e não permite entrada tardia.",
        403,
      );
    }

    const maxP = session.quizSnapshot.settings.maxParticipants;
    if (maxP && session.participants.size >= maxP) {
      throw new InteractionError(
        "Limite máximo de participantes atingido.",
        403,
      );
    }

    let cleanName = sanitizeParticipantName(input.displayName);
    if (!cleanName) {
      throw new InteractionError("Informe um nome ou apelido válido.", 400);
    }

    const policy = session.quizSnapshot.settings.duplicateNamePolicy;
    const lowerNames = new Set(
      [...session.participants.values()].map((p) =>
        p.displayName.toLowerCase(),
      ),
    );
    if (lowerNames.has(cleanName.toLowerCase())) {
      if (policy === "reject") {
        throw new InteractionError(
          "Este nome já está em uso nesta sessão.",
          409,
        );
      }
      if (policy === "suffix") {
        let suffix = 2;
        while (lowerNames.has(`${cleanName} (${suffix})`.toLowerCase())) {
          suffix++;
        }
        cleanName = `${cleanName} (${suffix})`;
      }
    }

    const participantId = randomUUID();
    const participantToken = randomBytes(24).toString("hex");
    const now = this.nowFn();

    session.participants.set(participantId, {
      id: participantId,
      displayName: cleanName,
      tokenHash: sha256(participantToken),
      status: "connected",
      score: 0,
      correctCount: 0,
      wrongCount: 0,
      totalCorrectTimeMs: 0,
      previousRank: null,
      joinedAt: now,
      lastSeenAt: now,
    });

    this.recordEvent(session, "participant:joined", participantId, {
      displayName: cleanName,
    });
    this.touchSession(session);
    this.saveToDisk();
    this.emit("quiz:participant:joined", session, {
      participantId,
      displayName: cleanName,
    });

    return {
      sessionId: session.id,
      participantId,
      participantToken,
      state: this.buildPublicState(session, participantId),
    };
  }

  private transition(
    session: InternalSession,
    nextStatus: QuizSessionStatus,
    expectedVersion?: number,
  ) {
    if (
      expectedVersion !== undefined &&
      expectedVersion !== session.stateVersion
    ) {
      throw new InteractionError("Versão de estado desatualizada.", 409);
    }
    if (!isValidTransition(session.status, nextStatus)) {
      throw new InteractionError(
        `Transição inválida de ${session.status} para ${nextStatus}`,
        409,
      );
    }
    session.status = nextStatus;
    session.stateVersion += 1;
  }

  startQuiz(
    sessionId: string,
    hostToken?: string,
    expectedVersion?: number,
  ): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    if (session.status !== "LOBBY") {
      throw new InteractionError("A sessão já foi iniciada.", 409);
    }
    session.startedAt = new Date(this.nowFn()).toISOString();
    if (session.quizSnapshot.settings.lockJoinOnStart) {
      session.joinLocked = true;
    }
    const firstItem = session.quizSnapshot.questions[0];
    if (!firstItem) {
      throw new InteractionError("Quiz sem itens configurados.", 400);
    }
    session.currentItemIndex = 0;
    this.transition(session, "QUESTION_READY", expectedVersion);
    this.touchSession(session);
    this.recordEvent(session, "session:started", "host");
    this.saveToDisk();
    this.emit("quiz:session:updated", session);
    return this.buildHostState(session);
  }

  startCountdown(
    sessionId: string,
    hostToken?: string,
    expectedVersion?: number,
  ): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    const question = session.quizSnapshot.questions[session.currentItemIndex];
    if (!question) {
      throw new InteractionError("Pergunta não encontrada.", 404);
    }
    const prepSec = session.quizSnapshot.settings.preparationSeconds ?? 3;
    if (prepSec <= 0) {
      return this.startQuestion(sessionId, hostToken, expectedVersion);
    }
    this.transition(session, "COUNTDOWN", expectedVersion);
    session.preparationEndsAt = this.nowFn() + prepSec * 1000;
    this.touchSession(session);
    this.scheduleCountdownTimer(session);
    this.recordEvent(session, "question:countdown", "host", {
      questionId: question.id,
      preparationSeconds: prepSec,
    });
    this.saveToDisk();
    this.emit("quiz:question:countdown", session);
    return this.buildHostState(session);
  }

  startQuestion(
    sessionId: string,
    hostToken?: string,
    expectedVersion?: number,
  ): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    const question = session.quizSnapshot.questions[session.currentItemIndex];
    if (!question) {
      throw new InteractionError("Pergunta não encontrada.", 404);
    }
    if (session.status === "QUESTION_ACTIVE") {
      return this.buildHostState(session);
    }
    this.transition(session, "QUESTION_ACTIVE", expectedVersion);
    this.clearCountdownTimer(session.id);
    session.preparationEndsAt = null;

    const now = this.nowFn();
    session.questionStartedAt = now;
    session.pausedAt = null;
    session.accumulatedPauseMs = 0;
    session.questionDeadlineAt =
      isScorableQuestion(question.type) && question.timeLimitSeconds
        ? now + question.timeLimitSeconds * 1000
        : null;

    if (!session.responses.has(question.id)) {
      session.responses.set(question.id, new Map());
    }

    this.touchSession(session);
    this.scheduleQuestionTimer(session);
    this.recordEvent(session, "question:started", "host", {
      questionId: question.id,
    });
    this.saveToDisk();
    this.emit("quiz:question:started", session);
    return this.buildHostState(session);
  }

  pauseQuestion(sessionId: string, hostToken?: string): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    this.transition(session, "QUESTION_PAUSED");
    this.clearQuestionTimer(session.id);
    session.pausedAt = this.nowFn();
    this.touchSession(session);
    this.recordEvent(session, "question:paused", "host");
    this.saveToDisk();
    this.emit("quiz:question:paused", session);
    return this.buildHostState(session);
  }

  resumeQuestion(sessionId: string, hostToken?: string): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    this.transition(session, "QUESTION_ACTIVE");
    if (session.pausedAt !== null) {
      const pauseDelta = Math.max(0, this.nowFn() - session.pausedAt);
      session.accumulatedPauseMs += pauseDelta;
      if (session.questionDeadlineAt !== null) {
        session.questionDeadlineAt += pauseDelta;
      }
      session.pausedAt = null;
    }
    this.scheduleQuestionTimer(session);
    this.touchSession(session);
    this.recordEvent(session, "question:resumed", "host");
    this.saveToDisk();
    this.emit("quiz:question:resumed", session);
    return this.buildHostState(session);
  }

  closeQuestion(sessionId: string, hostToken?: string): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    if (session.status === "QUESTION_CLOSED") {
      return this.buildHostState(session);
    }
    this.clearCountdownTimer(session.id);
    this.clearQuestionTimer(session.id);
    session.preparationEndsAt = null;
    this.transition(session, "QUESTION_CLOSED");
    if (session.pausedAt !== null) {
      session.accumulatedPauseMs += Math.max(
        0,
        this.nowFn() - session.pausedAt,
      );
      session.pausedAt = null;
    }
    this.touchSession(session);
    this.recordEvent(session, "question:closed", "host");
    this.saveToDisk();
    this.emit("quiz:question:closed", session);
    return this.buildHostState(session);
  }

  revealAnswer(sessionId: string, hostToken?: string): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    if (
      session.status === "QUESTION_ACTIVE" ||
      session.status === "QUESTION_PAUSED"
    ) {
      this.closeQuestion(sessionId, hostToken);
    }
    this.transition(session, "ANSWER_REVEALED");
    this.touchSession(session);
    this.recordEvent(session, "answer:revealed", "host");
    this.saveToDisk();
    this.emit("quiz:answer:revealed", session);
    return this.buildHostState(session);
  }

  showLeaderboard(sessionId: string, hostToken?: string): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    if (
      session.status === "QUESTION_ACTIVE" ||
      session.status === "QUESTION_PAUSED"
    ) {
      this.closeQuestion(sessionId, hostToken);
    }
    const board = this.computeCurrentLeaderboard(session);
    // Snapshot previousRank for next round's delta
    for (const entry of board) {
      const p = session.participants.get(entry.participantId);
      if (p) p.previousRank = entry.rank;
    }
    this.transition(session, "LEADERBOARD");
    this.touchSession(session);
    this.recordEvent(session, "leaderboard:shown", "host");
    this.saveToDisk();
    this.emit("quiz:leaderboard:updated", session);
    return this.buildHostState(session);
  }

  nextItem(sessionId: string, hostToken?: string): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    const nextIdx = session.currentItemIndex + 1;
    if (nextIdx >= session.quizSnapshot.questions.length) {
      return this.finishSession(sessionId, hostToken);
    }
    this.clearCountdownTimer(session.id);
    this.clearQuestionTimer(session.id);
    session.currentItemIndex = nextIdx;
    session.questionStartedAt = null;
    session.questionDeadlineAt = null;
    session.preparationEndsAt = null;
    session.pausedAt = null;
    session.accumulatedPauseMs = 0;

    this.transition(session, "QUESTION_READY");
    this.touchSession(session);
    this.recordEvent(session, "question:ready", "host", {
      itemIndex: nextIdx,
    });
    this.saveToDisk();
    this.emit("quiz:question:ready", session);
    return this.buildHostState(session);
  }

  finishSession(sessionId: string, hostToken?: string): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    if (session.status === "FINISHED") {
      return this.buildHostState(session);
    }
    this.clearCountdownTimer(session.id);
    this.clearQuestionTimer(session.id);
    this.clearPodiumTimer(session.id);
    this.transition(session, "FINISHED");
    session.finishedAt = new Date(this.nowFn()).toISOString();
    this.initializePodiumCeremony(session);
    this.touchSession(session);
    this.recordEvent(session, "session:finished", "host");
    this.saveToDisk();
    this.emit("quiz:session:finished", session);
    return this.buildHostState(session);
  }

  cancelSession(sessionId: string, hostToken?: string): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    if (session.status === "CANCELLED") {
      return this.buildHostState(session);
    }
    this.clearCountdownTimer(session.id);
    this.clearQuestionTimer(session.id);
    this.transition(session, "CANCELLED");
    session.finishedAt = new Date(this.nowFn()).toISOString();
    this.touchSession(session);
    this.recordEvent(session, "session:cancelled", "host");
    this.saveToDisk();
    this.emit("quiz:session:cancelled", session);
    return this.buildHostState(session);
  }

  setJoinLocked(
    sessionId: string,
    locked: boolean,
    hostToken?: string,
  ): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    session.joinLocked = locked;
    session.stateVersion += 1;
    this.recordEvent(
      session,
      locked ? "session:join_locked" : "session:join_unlocked",
      "host",
    );
    this.emit("quiz:session:updated", session);
    return this.buildHostState(session);
  }

  removeParticipant(
    sessionId: string,
    participantId: string,
    block: boolean,
    hostToken?: string,
  ): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    const p = session.participants.get(participantId);
    if (!p) throw new InteractionError("Participante não encontrado", 404);
    p.status = block ? "blocked" : "removed";
    session.stateVersion += 1;
    this.recordEvent(session, "participant:removed", "host", {
      participantId,
      block,
    });
    this.emit("quiz:participant:removed", session, { participantId });
    return this.buildHostState(session);
  }

  submitAnswer(
    sessionId: string,
    input: {
      participantId: string;
      participantToken?: string;
      payload: QuizAnswerPayload;
    },
  ): {
    accepted: boolean;
    duplicate?: boolean;
    state: QuizPublicStateV2;
  } {
    const session = this.requireSession(sessionId);
    const participant = this.authorizeParticipant(
      sessionId,
      input.participantId,
      input.participantToken,
    );
    if (participant.status === "removed" || participant.status === "blocked") {
      throw new InteractionError("Participante removido desta sessão.", 403);
    }

    this.finishCountdownIfElapsed(session);
    if (!canAcceptAnswers(session.status)) {
      throw new InteractionError(
        "Respostas não estão abertas no momento.",
        409,
      );
    }

    const question = session.quizSnapshot.questions[session.currentItemIndex];
    if (!question || !isScorableQuestion(question.type)) {
      throw new InteractionError("Item atual não aceita respostas.", 409);
    }

    const isCompatiblePayload =
      input.payload.type === question.type ||
      (question.type === "true_false" &&
        input.payload.type === "single_choice");
    if (!isCompatiblePayload) {
      throw new InteractionError("Formato de resposta incompatível.", 400);
    }

    // Validate option IDs against question.options and deduplicate multiple_choice selections
    let normalizedPayload: QuizAnswerPayload = input.payload;
    if (
      input.payload.type === "single_choice" ||
      input.payload.type === "true_false"
    ) {
      const validIds = new Set(question.options.map((o) => o.id));
      if (!validIds.has(input.payload.selectedOptionId)) {
        throw new InteractionError(
          "Alternativa inválida para esta pergunta.",
          400,
        );
      }
    } else if (input.payload.type === "multiple_choice") {
      const validIds = new Set(question.options.map((o) => o.id));
      const deduped = [...new Set(input.payload.selectedOptionIds)];
      if (deduped.length === 0 || deduped.some((id) => !validIds.has(id))) {
        throw new InteractionError(
          "Alternativas inválidas para esta pergunta.",
          400,
        );
      }
      normalizedPayload = {
        type: "multiple_choice",
        selectedOptionIds: deduped,
      };
    }

    const now = this.nowFn();
    if (
      session.questionDeadlineAt !== null &&
      now > session.questionDeadlineAt
    ) {
      this.closeQuestionOnTimeout(session);
      throw new InteractionError("Tempo esgotado para esta pergunta.", 409);
    }

    let qResponses = session.responses.get(question.id);
    if (!qResponses) {
      qResponses = new Map();
      session.responses.set(question.id, qResponses);
    }

    // Idempotent duplicate protection
    if (qResponses.has(participant.id)) {
      return {
        accepted: false,
        duplicate: true,
        state: this.buildPublicState(session, participant.id),
      };
    }

    const elapsedMs =
      session.questionStartedAt !== null
        ? Math.max(
            0,
            now - session.questionStartedAt - session.accumulatedPauseMs,
          )
        : 0;
    const availableMs = question.timeLimitSeconds
      ? question.timeLimitSeconds * 1000
      : null;
    const round = question.roundId
      ? session.quizSnapshot.rounds.find((r) => r.id === question.roundId)
      : undefined;
    const roundMultiplier = round?.scoreMultiplier ?? 1;

    const scored = scoreQuestionResponse(
      question,
      normalizedPayload,
      elapsedMs,
      availableMs,
      roundMultiplier,
    );

    const response: InternalResponse = {
      id: randomUUID(),
      sessionId: session.id,
      questionId: question.id,
      participantId: participant.id,
      payload: normalizedPayload,
      submittedAt: now,
      elapsedMs,
      isCorrect:
        question.type === "type_answer" &&
        question.settings.manualReviewRequired
          ? null
          : scored.isCorrect,
      awardedPoints: scored.awardedPoints,
      correctionStatus: "auto",
    };

    qResponses.set(participant.id, response);
    this.recalculateParticipantTotals(session, participant.id);
    participant.lastSeenAt = now;

    // Auto-close if configured and all connected participants answered
    const connectedCount = [...session.participants.values()].filter(
      (p) => p.status === "connected",
    ).length;
    if (
      (question.settings.autoCloseOnAllAnswered ||
        session.quizSnapshot.settings.autoCloseOnAllAnswered) &&
      connectedCount > 0 &&
      qResponses.size >= connectedCount
    ) {
      this.clearQuestionTimer(session.id);
      session.status = "QUESTION_CLOSED";
      session.stateVersion += 1;
      this.recordEvent(session, "question:auto_closed", "system");
      this.emit("quiz:question:closed", session);
    }

    this.touchSession(session);
    this.saveToDisk();
    this.emit("quiz:responses:updated", session);

    return {
      accepted: true,
      state: this.buildPublicState(session, participant.id),
    };
  }

  correctTypedResponse(
    sessionId: string,
    responseId: string,
    input: {
      isCorrect: boolean;
      applyToEquivalent?: boolean;
      reason?: string;
    },
    hostToken?: string,
  ): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    let targetResp: InternalResponse | null = null;
    let targetQuestion: QuizQuestionV2 | null = null;

    for (const [qId, qMap] of session.responses.entries()) {
      for (const r of qMap.values()) {
        if (r.id === responseId) {
          targetResp = r;
          targetQuestion =
            session.quizSnapshot.questions.find((q) => q.id === qId) ?? null;
          break;
        }
      }
      if (targetResp) break;
    }

    if (!targetResp || !targetQuestion) {
      throw new InteractionError("Resposta não encontrada", 404);
    }

    const round = targetQuestion.roundId
      ? session.quizSnapshot.rounds.find(
          (r) => r.id === targetQuestion!.roundId,
        )
      : undefined;
    const roundMultiplier = round?.scoreMultiplier ?? 1;
    const targetNorm =
      targetResp.payload.type === "type_answer"
        ? normalizeTypedAnswer(
            targetResp.payload.text,
            targetQuestion.normalization,
          )
        : null;

    const qMap = session.responses.get(targetQuestion.id)!;
    const affectedParticipants = new Set<string>();

    for (const r of qMap.values()) {
      const matches =
        r.id === targetResp.id ||
        (input.applyToEquivalent &&
          targetNorm !== null &&
          r.payload.type === "type_answer" &&
          normalizeTypedAnswer(r.payload.text, targetQuestion.normalization) ===
            targetNorm);

      if (!matches) continue;

      r.isCorrect = input.isCorrect;
      r.correctionStatus = input.isCorrect
        ? "manual_correct"
        : "manual_incorrect";
      r.correctedBy = "host";
      r.correctedAt = new Date(this.nowFn()).toISOString();
      r.correctionReason = input.reason;

      if (input.isCorrect) {
        const availableMs = targetQuestion.timeLimitSeconds
          ? targetQuestion.timeLimitSeconds * 1000
          : null;
        let base = targetQuestion.maxPoints;
        if (
          targetQuestion.scoringMode === "time_based" &&
          availableMs &&
          availableMs > 0
        ) {
          const ratio = 1 - Math.max(0, Math.min(1, r.elapsedMs / availableMs));
          base =
            targetQuestion.minPoints +
            (targetQuestion.maxPoints - targetQuestion.minPoints) * ratio;
        }
        r.awardedPoints = Math.round(
          base * (targetQuestion.scoreMultiplier || 1) * roundMultiplier,
        );
      } else {
        r.awardedPoints = 0;
      }
      affectedParticipants.add(r.participantId);
    }

    for (const pid of affectedParticipants) {
      this.recalculateParticipantTotals(session, pid);
    }

    session.stateVersion += 1;
    this.recordEvent(session, "response:manual_correction", "host", {
      responseId,
      isCorrect: input.isCorrect,
      applyToEquivalent: Boolean(input.applyToEquivalent),
      reason: input.reason ?? "",
    });
    this.emit("quiz:leaderboard:updated", session);
    return this.buildHostState(session);
  }

  private recalculateParticipantTotals(
    session: InternalSession,
    participantId: string,
  ) {
    const p = session.participants.get(participantId);
    if (!p) return;

    let score = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let totalCorrectTimeMs = 0;

    for (const qMap of session.responses.values()) {
      const r = qMap.get(participantId);
      if (!r) continue;
      score += r.awardedPoints;
      if (r.isCorrect === true) {
        correctCount += 1;
        totalCorrectTimeMs += r.elapsedMs;
      } else if (r.isCorrect === false) {
        wrongCount += 1;
      }
    }

    p.score = score;
    p.correctCount = correctCount;
    p.wrongCount = wrongCount;
    p.totalCorrectTimeMs = totalCorrectTimeMs;
  }

  private computeCurrentLeaderboard(
    session: InternalSession,
  ): QuizLeaderboardEntryV2[] {
    const prevMap = new Map<string, number>();
    const activeParticipants = [...session.participants.values()].filter(
      (p) => p.status !== "removed" && p.status !== "blocked",
    );
    for (const p of activeParticipants) {
      if (p.previousRank !== null) prevMap.set(p.id, p.previousRank);
    }
    return computeLeaderboardV2(activeParticipants, prevMap);
  }

  private computeOptionCounts(
    item: QuizQuestionV2 | null,
    qResponses?: Map<string, InternalResponse>,
  ): Record<string, number> {
    const counts: Record<string, number> = {};
    if (!item) return counts;
    for (const opt of item.options) {
      counts[opt.id] = 0;
    }
    if (qResponses) {
      for (const r of qResponses.values()) {
        if (
          r.payload.type === "single_choice" ||
          r.payload.type === "true_false"
        ) {
          counts[r.payload.selectedOptionId] =
            (counts[r.payload.selectedOptionId] ?? 0) + 1;
        } else if (r.payload.type === "multiple_choice") {
          for (const oid of new Set(r.payload.selectedOptionIds)) {
            counts[oid] = (counts[oid] ?? 0) + 1;
          }
        }
      }
    }
    return counts;
  }

  private computePublishedParticipantTotals(
    session: InternalSession,
    participantId: string,
    excludeQuestionId?: string,
  ): {
    score: number;
    correctCount: number;
    wrongCount: number;
    totalCorrectTimeMs: number;
    streak: number;
  } {
    let score = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let totalCorrectTimeMs = 0;
    let streak = 0;

    for (const q of session.quizSnapshot.questions) {
      if (excludeQuestionId && q.id === excludeQuestionId) continue;
      const r = session.responses.get(q.id)?.get(participantId);
      if (!r) continue;
      score += r.awardedPoints;
      if (r.isCorrect === true) {
        correctCount += 1;
        totalCorrectTimeMs += r.elapsedMs;
        streak += 1;
      } else if (r.isCorrect === false) {
        wrongCount += 1;
        streak = 0;
      }
    }

    return { score, correctCount, wrongCount, totalCorrectTimeMs, streak };
  }

  private computePublishedLeaderboard(
    session: InternalSession,
    excludeQuestionId?: string,
  ): QuizLeaderboardEntryV2[] {
    if (!excludeQuestionId) {
      return this.computeCurrentLeaderboard(session);
    }
    const prevMap = new Map<string, number>();
    const activeParticipants = [...session.participants.values()].filter(
      (p) => p.status !== "removed" && p.status !== "blocked",
    );
    const projected = activeParticipants.map((p) => {
      if (p.previousRank !== null) prevMap.set(p.id, p.previousRank);
      const totals = this.computePublishedParticipantTotals(
        session,
        p.id,
        excludeQuestionId,
      );
      return {
        id: p.id,
        displayName: p.displayName,
        score: totals.score,
        correctCount: totals.correctCount,
        totalCorrectTimeMs: totals.totalCorrectTimeMs,
        joinedAt: p.joinedAt,
      };
    });
    return computeLeaderboardV2(projected, prevMap);
  }

  getPublicState(
    sessionId: string,
    participantId?: string,
    participantToken?: string,
  ): QuizPublicStateV2 {
    const session = this.requireSession(sessionId);
    this.closeQuestionOnTimeout(session);
    if (participantId) {
      this.authorizeParticipant(sessionId, participantId, participantToken);
    }
    return this.buildPublicState(session, participantId);
  }

  getHostState(sessionId: string, hostToken?: string): QuizHostStateV2 {
    const session = this.authorizeHost(sessionId, hostToken);
    this.closeQuestionOnTimeout(session);
    return this.buildHostState(session);
  }

  private buildPublicState(
    session: InternalSession,
    participantId?: string,
  ): QuizPublicStateV2 {
    if (session.status === "FINISHED" && session.podiumState) {
      this.syncPodiumTimeline(session);
    }
    const now = this.nowFn();
    const item =
      session.quizSnapshot.questions[session.currentItemIndex] ?? null;
    const isRevealed =
      session.status === "ANSWER_REVEALED" ||
      session.status === "LEADERBOARD" ||
      session.status === "FINISHED";

    const scorableQuestions = session.quizSnapshot.questions.filter((q) =>
      isScorableQuestion(q.type),
    );
    const currentScorableNumber = item
      ? session.quizSnapshot.questions
          .slice(0, session.currentItemIndex + 1)
          .filter((q) => isScorableQuestion(q.type)).length
      : 0;

    const currentRound = item?.roundId
      ? (session.quizSnapshot.rounds.find((r) => r.id === item.roundId) ?? null)
      : null;

    const qResponses = item ? session.responses.get(item.id) : undefined;
    const optionCounts: Record<string, number> =
      item && (isRevealed || session.status === "QUESTION_CLOSED")
        ? this.computeOptionCounts(item, qResponses)
        : {};

    // Prevent premature score/rank reveal for the current unrevealed question
    const excludeCurrentId = !isRevealed && item ? item.id : undefined;
    const publishedBoard =
      session.status === "FINISHED" && session.finalLeaderboardSnapshot
        ? session.finalLeaderboardSnapshot
        : this.computePublishedLeaderboard(session, excludeCurrentId);
    const topN = session.quizSnapshot.settings.leaderboardTopN ?? 10;
    const podiumState = session.podiumState;
    const podiumSuspenseActive =
      session.status === "FINISHED" &&
      Boolean(podiumState) &&
      !podiumState!.ceremonyCompleted &&
      podiumState!.phase !== "finale" &&
      podiumState!.phase !== "celebration_idle";
    const showBoard =
      session.status === "LEADERBOARD" ||
      (session.status === "FINISHED" && !podiumSuspenseActive);
    const visiblePodium =
      session.status === "FINISHED"
        ? podiumState && !podiumState.ceremonyCompleted
          ? publishedBoard.filter(
              (e) => e.rank <= 3 && podiumState.revealedRanks.includes(e.rank),
            )
          : publishedBoard.filter((e) => e.rank <= 3)
        : [];

    const activeParticipants = [...session.participants.values()].filter(
      (p) => p.status !== "removed" && p.status !== "blocked",
    );
    const connectedCount = activeParticipants.filter(
      (p) => p.status === "connected",
    ).length;

    const myP = participantId
      ? session.participants.get(participantId)
      : undefined;
    const myResp =
      participantId && qResponses ? qResponses.get(participantId) : undefined;
    const myBoardEntry = participantId
      ? publishedBoard.find((e) => e.participantId === participantId)
      : undefined;
    const myPublishedTotals = myP
      ? this.computePublishedParticipantTotals(
          session,
          myP.id,
          excludeCurrentId,
        )
      : null;

    let remainingMs: number | null = null;
    if (session.status === "COUNTDOWN" && session.preparationEndsAt !== null) {
      remainingMs = Math.max(0, session.preparationEndsAt - now);
    } else if (session.questionDeadlineAt !== null) {
      const effectiveNow =
        session.status === "QUESTION_PAUSED" && session.pausedAt !== null
          ? session.pausedAt
          : now;
      remainingMs = Math.max(0, session.questionDeadlineAt - effectiveNow);
    }

    // Security guarantee: NEVER include correct options, acceptedAnswers, or explanation before ANSWER_REVEALED
    const publicQuestion = item
      ? {
          id: item.id,
          roundId: item.roundId,
          type: item.type,
          title: item.title,
          description: item.description,
          imageUrl: item.imageUrl,
          position: item.position,
          timeLimitSeconds: item.timeLimitSeconds,
          scoringMode: item.scoringMode,
          maxPoints: item.maxPoints,
          minPoints: item.minPoints,
          scoreMultiplier: item.scoreMultiplier,
          options: item.options.map((o) => ({
            id: o.id,
            content: o.content,
            position: o.position,
          })),
          normalization: item.normalization,
          settings: item.settings,
        }
      : null;

    return {
      sessionId: session.id,
      quizId: session.quizId,
      joinCode: session.joinCode,
      quizTitle: session.quizSnapshot.title,
      status: session.status,
      stateVersion: session.stateVersion,
      serverNow: now,
      joinLocked: session.joinLocked,
      allowLateJoin: session.allowLateJoin,
      totalItems: session.quizSnapshot.questions.length,
      totalScorableQuestions: scorableQuestions.length,
      currentItemIndex: session.currentItemIndex,
      currentScorableNumber,
      currentRound,
      questionStartedAt: session.questionStartedAt,
      questionDeadlineAt: session.questionDeadlineAt,
      preparationEndsAt: session.preparationEndsAt,
      remainingMs,
      participantCount: activeParticipants.length,
      connectedCount,
      answerCount: qResponses ? qResponses.size : 0,
      publicQuestion,
      revealedCorrectOptionIds:
        isRevealed && item
          ? item.options.filter((o) => o.isCorrect).map((o) => o.id)
          : null,
      revealedAcceptedAnswers:
        isRevealed && item && item.type === "type_answer"
          ? item.acceptedAnswers.map((a) => a.answer)
          : null,
      revealedExplanation: isRevealed && item ? item.explanation || null : null,
      optionCounts,
      leaderboard: showBoard ? publishedBoard.slice(0, topN) : [],
      podium: visiblePodium,
      podiumState: session.status === "FINISHED" ? (podiumState ?? null) : null,
      settings: {
        theme: session.quizSnapshot.settings.theme,
        visualTheme: session.quizSnapshot.settings.visualTheme ?? "classic",
        motionIntensity:
          session.quizSnapshot.settings.motionIntensity ?? "standard",
        accentColor: session.quizSnapshot.settings.accentColor ?? "#356C58",
        eventLogoUrl: session.quizSnapshot.settings.eventLogoUrl ?? null,
        showImages: session.quizSnapshot.settings.showImages,
        showProgress: session.quizSnapshot.settings.showProgress ?? true,
        showExplanationAfterAnswer:
          session.quizSnapshot.settings.showExplanationAfterAnswer ?? true,
        showIntermediateLeaderboard:
          session.quizSnapshot.settings.showIntermediateLeaderboard ?? true,
        preparationSeconds:
          session.quizSnapshot.settings.preparationSeconds ?? 3,
        enableAnimations: session.quizSnapshot.settings.enableAnimations,
        enableConfetti: session.quizSnapshot.settings.enableConfetti ?? true,
        reducedMotion: session.quizSnapshot.settings.reducedMotion,
        leaderboardTopN: topN,
        instructions: session.quizSnapshot.settings.instructions ?? "",
        audio: session.quizSnapshot.settings.audio ?? {
          enabled: false,
          soundTheme: "classic",
          backgroundMusic: true,
          soundEffects: true,
          musicVolume: 0.5,
          effectsVolume: 0.8,
          lobbyMusic: true,
          questionMusic: true,
          countdownEffect: true,
          celebrationMusic: true,
        },
        podium: session.quizSnapshot.settings.podium ?? {
          enabled: true,
          style: "awards",
          durationSeconds: 20,
          camera: true,
          confetti: true,
          particles: true,
          trophy: true,
          sound: true,
          reveal: "auto",
          quality: "auto",
          effectsIntensity: "high",
        },
      },
      myParticipant:
        myP && myPublishedTotals
          ? (() => {
              const maskRankForSuspense =
                podiumSuspenseActive &&
                Boolean(myBoardEntry) &&
                myBoardEntry!.rank <= 3 &&
                !(podiumState?.revealedRanks ?? []).includes(
                  myBoardEntry!.rank,
                );
              return {
                id: myP.id,
                displayName: myP.displayName,
                status: myP.status,
                score: myPublishedTotals.score,
                rank: maskRankForSuspense ? null : (myBoardEntry?.rank ?? 1),
                rankDelta: maskRankForSuspense
                  ? 0
                  : (myBoardEntry?.rankDelta ?? 0),
                correctCount: myPublishedTotals.correctCount,
                wrongCount: myPublishedTotals.wrongCount,
                streak: myPublishedTotals.streak,
                answeredCurrent: Boolean(myResp),
                submittedPayload: myResp ? myResp.payload : null,
                isCorrectCurrent:
                  isRevealed && myResp ? myResp.isCorrect : null,
                pointsAwardedCurrent:
                  isRevealed && myResp ? myResp.awardedPoints : null,
              };
            })()
          : null,
    };
  }

  private buildHostState(session: InternalSession): QuizHostStateV2 {
    const pub = this.buildPublicState(session);
    const fullBoard = this.computeCurrentLeaderboard(session);
    const rankMap = new Map(fullBoard.map((e) => [e.participantId, e]));
    const item =
      session.quizSnapshot.questions[session.currentItemIndex] ?? null;
    const qResponses = item ? session.responses.get(item.id) : undefined;
    // Host ALWAYS receives live optionCounts for operational monitoring
    const liveOptionCounts = this.computeOptionCounts(item, qResponses);

    const itemsSummary: QuizSessionItemSummary[] =
      session.quizSnapshot.questions.map((q, idx) => ({
        id: q.id,
        title: q.title,
        type: q.type,
        position: idx,
        roundId: q.roundId,
        status:
          idx < session.currentItemIndex
            ? "completed"
            : idx === session.currentItemIndex
              ? "active"
              : "pending",
      }));

    const participants: QuizParticipantSummary[] = [
      ...session.participants.values(),
    ].map((p) => {
      const board = rankMap.get(p.id);
      return {
        id: p.id,
        displayName: p.displayName,
        status: p.status,
        score: p.score,
        correctCount: p.correctCount,
        wrongCount: p.wrongCount,
        totalCorrectTimeMs: p.totalCorrectTimeMs,
        rank: board?.rank ?? 1,
        previousRank: p.previousRank,
        rankDelta: board?.rankDelta ?? 0,
        joinedAt: p.joinedAt,
        lastSeenAt: p.lastSeenAt,
      };
    });

    const typedAnswerGroups: QuizTypedAnswerGroup[] = [];
    if (item && item.type === "type_answer" && qResponses) {
      const groups = new Map<string, QuizTypedAnswerGroup>();
      for (const r of qResponses.values()) {
        if (r.payload.type !== "type_answer") continue;
        const norm =
          normalizeTypedAnswer(r.payload.text, item.normalization) ||
          "(em branco)";
        const pName =
          session.participants.get(r.participantId)?.displayName ?? "—";
        const g = groups.get(norm) ?? {
          normalizedText: norm,
          sampleText: r.payload.text,
          count: 0,
          responseIds: [],
          participantNames: [],
          isCorrect: r.isCorrect,
          correctionStatus: r.correctionStatus,
        };
        g.count += 1;
        g.responseIds.push(r.id);
        g.participantNames.push(pName);
        g.isCorrect = r.isCorrect;
        g.correctionStatus = r.correctionStatus;
        groups.set(norm, g);
      }
      typedAnswerGroups.push(...groups.values());
    }

    const finalBoard = session.finalLeaderboardSnapshot ?? fullBoard;
    return {
      ...pub,
      optionCounts: liveOptionCounts,
      leaderboard: finalBoard,
      participants,
      privateQuestion: item,
      privatePodium: finalBoard.filter((e) => e.rank <= 3),
      itemsSummary,
      recentEvents: session.events.slice(-40).reverse(),
      typedAnswerGroups,
      pendingCount: Math.max(0, pub.connectedCount - pub.answerCount),
      lastActivityAt: session.lastActivityAt,
      stageConnectedCount: session.stageConnectedCount,
      stageAudioEnabled: session.stageAudioEnabled,
    };
  }

  getAnalytics(
    sessionId: string,
    options: { hostToken?: string } = {},
  ): QuizSessionAnalytics {
    const session = this.requireSession(sessionId);
    if (session.status === "FINISHED" && session.podiumState) {
      this.syncPodiumTimeline(session);
    }
    const championStillHidden =
      session.status === "FINISHED" &&
      Boolean(session.podiumState) &&
      !session.podiumState!.ceremonyCompleted &&
      !session.podiumState!.revealedRanks.includes(1);
    if (session.status !== "FINISHED" || championStillHidden) {
      this.authorizeHost(sessionId, options.hostToken);
    }
    const activeParticipants = [...session.participants.values()].filter(
      (p) => p.status !== "removed" && p.status !== "blocked",
    );
    const scorable = session.quizSnapshot.questions.filter((q) =>
      isScorableQuestion(q.type),
    );
    const leaderboard =
      session.finalLeaderboardSnapshot ??
      this.computeCurrentLeaderboard(session);

    let totalResponses = 0;
    let totalCorrect = 0;
    let totalTimeMs = 0;

    const questionBreakdown: QuizQuestionAnalytics[] = scorable.map((q) => {
      const qMap = session.responses.get(q.id);
      const responses = qMap ? [...qMap.values()] : [];
      const correctCount = responses.filter((r) => r.isCorrect === true).length;
      const incorrectCount = responses.filter(
        (r) => r.isCorrect === false,
      ).length;
      const blankCount = Math.max(
        0,
        activeParticipants.length - responses.length,
      );

      const times = responses.map((r) => r.elapsedMs).sort((a, b) => a - b);
      const avgTime =
        times.length > 0
          ? times.reduce((acc, t) => acc + t, 0) / times.length
          : 0;
      const medianTime =
        times.length > 0 ? times[Math.floor(times.length / 2)]! : 0;
      const avgPoints =
        responses.length > 0
          ? responses.reduce((acc, r) => acc + r.awardedPoints, 0) /
            responses.length
          : 0;

      const optionDistribution: Record<string, number> = {};
      for (const opt of q.options) optionDistribution[opt.id] = 0;
      for (const r of responses) {
        if (
          r.payload.type === "single_choice" ||
          r.payload.type === "true_false"
        ) {
          optionDistribution[r.payload.selectedOptionId] =
            (optionDistribution[r.payload.selectedOptionId] ?? 0) + 1;
        } else if (r.payload.type === "multiple_choice") {
          for (const oid of new Set(r.payload.selectedOptionIds)) {
            optionDistribution[oid] = (optionDistribution[oid] ?? 0) + 1;
          }
        }
      }

      totalResponses += responses.length;
      totalCorrect += correctCount;
      totalTimeMs += times.reduce((acc, t) => acc + t, 0);

      return {
        questionId: q.id,
        title: q.title,
        type: q.type,
        totalResponses: responses.length,
        correctCount,
        incorrectCount,
        blankCount,
        accuracyRate:
          responses.length > 0 ? correctCount / responses.length : 0,
        averageTimeMs: Math.round(avgTime),
        medianTimeMs: Math.round(medianTime),
        averagePoints: Math.round(avgPoints),
        optionDistribution,
      };
    });

    const completedParticipants = activeParticipants.filter((p) => {
      if (scorable.length === 0) return true;
      return p.correctCount + p.wrongCount >= scorable.length;
    }).length;

    const answeredQuestions = questionBreakdown.filter(
      (q) => q.totalResponses > 0,
    );
    const sortedByAcc = [...answeredQuestions].sort(
      (a, b) => a.accuracyRate - b.accuracyRate,
    );

    return {
      sessionId: session.id,
      quizId: session.quizId,
      quizTitle: session.quizSnapshot.title,
      joinCode: session.joinCode,
      status: session.status,
      totalParticipants: activeParticipants.length,
      completedParticipants,
      completionRate:
        activeParticipants.length > 0
          ? completedParticipants / activeParticipants.length
          : 0,
      totalResponses,
      accuracyRate: totalResponses > 0 ? totalCorrect / totalResponses : 0,
      averageScore:
        activeParticipants.length > 0
          ? Math.round(
              activeParticipants.reduce((acc, p) => acc + p.score, 0) /
                activeParticipants.length,
            )
          : 0,
      averageResponseTimeMs:
        totalResponses > 0 ? Math.round(totalTimeMs / totalResponses) : 0,
      hardestQuestion: sortedByAcc[0]
        ? {
            questionId: sortedByAcc[0].questionId,
            title: sortedByAcc[0].title,
            accuracyRate: sortedByAcc[0].accuracyRate,
          }
        : null,
      easiestQuestion: sortedByAcc[sortedByAcc.length - 1]
        ? {
            questionId: sortedByAcc[sortedByAcc.length - 1]!.questionId,
            title: sortedByAcc[sortedByAcc.length - 1]!.title,
            accuracyRate: sortedByAcc[sortedByAcc.length - 1]!.accuracyRate,
          }
        : null,
      questionBreakdown,
      leaderboard,
    };
  }

  exportSession(
    sessionId: string,
    format: "json" | "leaderboard-csv" | "participants-csv" | "responses-csv",
    options: { hostToken?: string } = {},
  ): { contentType: string; filename: string; content: string } {
    const session = this.requireSession(sessionId);
    const analytics = this.getAnalytics(sessionId, options);

    if (format === "json") {
      return {
        contentType: "application/json; charset=utf-8",
        filename: `quiz-results-${session.joinCode}.json`,
        content: JSON.stringify(analytics, null, 2),
      };
    }

    if (format === "leaderboard-csv") {
      const header = [
        "Rank",
        "Participant",
        "Score",
        "CorrectCount",
        "TotalCorrectTimeMs",
      ].join(",");
      const rows = analytics.leaderboard.map((e) =>
        [
          sanitizeCsvCell(e.rank),
          sanitizeCsvCell(e.displayName),
          sanitizeCsvCell(e.score),
          sanitizeCsvCell(e.correctCount),
          sanitizeCsvCell(e.totalCorrectTimeMs),
        ].join(","),
      );
      return {
        contentType: "text/csv; charset=utf-8",
        filename: `quiz-leaderboard-${session.joinCode}.csv`,
        content: [header, ...rows].join("\n"),
      };
    }

    if (format === "participants-csv") {
      const header = [
        "ParticipantId",
        "DisplayName",
        "Status",
        "Score",
        "CorrectCount",
        "WrongCount",
        "JoinedAt",
      ].join(",");
      const rows = [...session.participants.values()].map((p) =>
        [
          sanitizeCsvCell(p.id),
          sanitizeCsvCell(p.displayName),
          sanitizeCsvCell(p.status),
          sanitizeCsvCell(p.score),
          sanitizeCsvCell(p.correctCount),
          sanitizeCsvCell(p.wrongCount),
          sanitizeCsvCell(new Date(p.joinedAt).toISOString()),
        ].join(","),
      );
      return {
        contentType: "text/csv; charset=utf-8",
        filename: `quiz-participants-${session.joinCode}.csv`,
        content: [header, ...rows].join("\n"),
      };
    }

    const header = [
      "QuestionId",
      "QuestionTitle",
      "ParticipantId",
      "ParticipantName",
      "Payload",
      "IsCorrect",
      "AwardedPoints",
      "ElapsedMs",
      "CorrectionStatus",
    ].join(",");
    const rows: string[] = [];
    for (const q of session.quizSnapshot.questions) {
      const qMap = session.responses.get(q.id);
      if (!qMap) continue;
      for (const r of qMap.values()) {
        const pName =
          session.participants.get(r.participantId)?.displayName ?? "";
        rows.push(
          [
            sanitizeCsvCell(q.id),
            sanitizeCsvCell(q.title),
            sanitizeCsvCell(r.participantId),
            sanitizeCsvCell(pName),
            sanitizeCsvCell(JSON.stringify(r.payload)),
            sanitizeCsvCell(r.isCorrect),
            sanitizeCsvCell(r.awardedPoints),
            sanitizeCsvCell(r.elapsedMs),
            sanitizeCsvCell(r.correctionStatus),
          ].join(","),
        );
      }
    }
    return {
      contentType: "text/csv; charset=utf-8",
      filename: `quiz-responses-${session.joinCode}.csv`,
      content: [header, ...rows].join("\n"),
    };
  }
}
