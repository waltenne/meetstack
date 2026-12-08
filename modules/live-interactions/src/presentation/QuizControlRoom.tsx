import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Ban,
  BarChart3,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  Flag,
  ListChecks,
  Minus,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import type {
  QuizHostStateV2,
  QuizSessionStatus,
  QuizTypedAnswerGroup,
} from "@meetstack/contracts";
import { quizApi } from "./quiz-client.js";
import { useQuizRealtime } from "./useQuizRealtime.js";

export interface QuizControlRoomProps {
  sessionId: string;
  hostToken: string;
  onFinished: (sessionId: string) => void;
  onBack: () => void;
}

type RightTab = "participants" | "leaderboard" | "grading" | "events";

const STATUS_LABELS: Record<
  QuizSessionStatus,
  { key: string; fallback: string }
> = {
  CREATED: { key: "quiz:controlRoom.statusCreated", fallback: "Criado" },
  LOBBY: { key: "quiz:controlRoom.statusLobby", fallback: "Lobby" },
  QUESTION_READY: { key: "quiz:controlRoom.statusReady", fallback: "Pronto" },
  COUNTDOWN: { key: "quiz:controlRoom.statusCountdown", fallback: "Contagem" },
  QUESTION_ACTIVE: {
    key: "quiz:controlRoom.statusActive",
    fallback: "Ao vivo",
  },
  QUESTION_PAUSED: {
    key: "quiz:controlRoom.statusPaused",
    fallback: "Pausado",
  },
  QUESTION_CLOSED: {
    key: "quiz:controlRoom.statusClosed",
    fallback: "Encerrado",
  },
  ANSWER_REVEALED: {
    key: "quiz:controlRoom.statusRevealed",
    fallback: "Resposta revelada",
  },
  LEADERBOARD: {
    key: "quiz:controlRoom.statusLeaderboard",
    fallback: "Placar",
  },
  ROUND_TRANSITION: {
    key: "quiz:controlRoom.statusRoundTransition",
    fallback: "Nova rodada",
  },
  INTERRUPTED: {
    key: "quiz:controlRoom.statusInterrupted",
    fallback: "Interrompido",
  },
  FINISHED: { key: "quiz:controlRoom.statusFinished", fallback: "Finalizado" },
  CANCELLED: { key: "quiz:controlRoom.statusCancelled", fallback: "Cancelado" },
};

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

export function QuizControlRoom({
  sessionId,
  hostToken,
  onFinished,
  onBack,
}: QuizControlRoomProps) {
  const { t } = useTranslation(["quiz", "common"]);
  const [state, setState] = useState<QuizHostStateV2 | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    "finish" | "cancel" | null
  >(null);
  const [activeTab, setActiveTab] = useState<RightTab>("participants");
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const applyHostState = useCallback((next: QuizHostStateV2) => {
    setState(next);
    setClockOffsetMs(next.serverNow - Date.now());
    setError(null);
  }, []);

  const fetchState = useCallback(async () => {
    const next = await quizApi.getHostState(sessionId, hostToken);
    applyHostState(next);
    return next;
  }, [sessionId, hostToken, applyHostState]);

  const { connected } = useQuizRealtime<QuizHostStateV2>({
    sessionId,
    role: "host",
    hostToken,
    onState: applyHostState,
    fallbackFetch: fetchState,
  });

  useEffect(() => {
    void fetchState().catch((err: unknown) => {
      setError(
        err instanceof Error
          ? err.message
          : t(
              "quiz:controlRoom.syncError",
              "Falha na sincronização com o servidor.",
            ),
      );
    });
  }, [fetchState, t]);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 200);
    return () => window.clearInterval(tick);
  }, []);

  const runAction = useCallback(
    async (
      action:
        | "start"
        | "start-countdown"
        | "start-question"
        | "pause"
        | "resume"
        | "close-question"
        | "reveal-answer"
        | "leaderboard"
        | "next"
        | "finish"
        | "cancel",
    ) => {
      setBusyAction(action);
      try {
        const next = await quizApi.sessionAction(sessionId, hostToken, action);
        setState(next);
        setClockOffsetMs(next.serverNow - Date.now());
        setError(null);
        if (next.status === "CANCELLED") {
          onBack();
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : t("quiz:controlRoom.actionError", "Erro ao executar ação."),
        );
      } finally {
        setBusyAction(null);
      }
    },
    [sessionId, hostToken, onBack],
  );

  const runPodiumAction = useCallback(
    async (
      action:
        | "prepare"
        | "start"
        | "pause"
        | "resume"
        | "next"
        | "reveal-bronze"
        | "reveal-silver"
        | "reveal-champion"
        | "skip"
        | "replay"
        | "exit",
    ) => {
      setBusyAction(`podium-${action}`);
      try {
        const next = await quizApi.podiumAction(sessionId, hostToken, action);
        setState(next);
        setClockOffsetMs(next.serverNow - Date.now());
        setError(null);
        if (action === "exit") {
          onFinished(sessionId);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : t("quiz:controlRoom.actionError", "Erro ao executar ação."),
        );
      } finally {
        setBusyAction(null);
      }
    },
    [sessionId, hostToken, onFinished],
  );

  // Primary advance action for keyboard shortcut (Space / ArrowRight)
  const primaryAction = useMemo<{
    action:
      | "start"
      | "start-countdown"
      | "start-question"
      | "resume"
      | "close-question"
      | "reveal-answer"
      | "next"
      | "finish";
    label: string;
  } | null>(() => {
    if (!state) return null;
    switch (state.status) {
      case "CREATED":
      case "LOBBY":
        return {
          action: "start",
          label: t("quiz:lobby.startQuiz", "Iniciar Quiz"),
        };
      case "QUESTION_READY":
      case "ROUND_TRANSITION":
        return (state.settings.preparationSeconds ?? 0) > 0
          ? {
              action: "start-countdown",
              label: t("quiz:controlRoom.startQuestion", "Iniciar Pergunta"),
            }
          : {
              action: "start-question",
              label: t("quiz:controlRoom.startQuestion", "Iniciar Pergunta"),
            };
      case "COUNTDOWN":
        return {
          action: "start-question",
          label: t("quiz:controlRoom.skipCountdown", "Abrir agora"),
        };
      case "QUESTION_ACTIVE":
        return {
          action: "close-question",
          label: t("quiz:controlRoom.closeQuestion", "Encerrar Pergunta"),
        };
      case "QUESTION_PAUSED":
        return {
          action: "resume",
          label: t("quiz:controlRoom.resume", "Retomar"),
        };
      case "QUESTION_CLOSED":
        return {
          action: "reveal-answer",
          label: t("quiz:controlRoom.revealAnswer", "Revelar Resposta"),
        };
      case "ANSWER_REVEALED":
      case "LEADERBOARD":
        return state.currentItemIndex + 1 >= state.totalItems
          ? {
              action: "finish",
              label: t("quiz:controlRoom.finish", "Finalizar Quiz"),
            }
          : { action: "next", label: t("quiz:controlRoom.next", "Próxima") };
      default:
        return null;
    }
  }, [state, t]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (confirmAction) {
        if (e.key === "Escape") setConfirmAction(null);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.tagName === "BUTTON" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space" || e.code === "ArrowRight") {
        if (primaryAction && !busyAction) {
          if (primaryAction.action === "finish") {
            e.preventDefault();
            setConfirmAction("finish");
            return;
          }
          e.preventDefault();
          void runAction(primaryAction.action);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [primaryAction, busyAction, runAction, confirmAction]);

  const remainingSeconds = useMemo(() => {
    if (!state) return null;
    if (state.status === "QUESTION_PAUSED" && state.remainingMs !== null) {
      return Math.max(0, Math.ceil(state.remainingMs / 1000));
    }
    if (state.questionDeadlineAt !== null) {
      const serverEstimatedNow = nowMs + clockOffsetMs;
      const diffMs = state.questionDeadlineAt - serverEstimatedNow;
      return Math.max(0, Math.ceil(diffMs / 1000));
    }
    if (state.remainingMs !== null) {
      return Math.max(0, Math.ceil(state.remainingMs / 1000));
    }
    return null;
  }, [state, nowMs, clockOffsetMs]);

  const handleCorrectGroup = async (
    group: QuizTypedAnswerGroup,
    isCorrect: boolean,
  ) => {
    const firstId = group.responseIds[0];
    if (!firstId) return;
    setBusyAction(`grade-${group.normalizedText}`);
    try {
      const next = await quizApi.correctResponse(
        sessionId,
        hostToken,
        firstId,
        {
          isCorrect,
          applyToEquivalent: true,
        },
      );
      setState(next);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:controlRoom.gradeError", "Erro ao corrigir resposta."),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveParticipant = async (
    participantId: string,
    block: boolean,
  ) => {
    setBusyAction(`p-${participantId}`);
    try {
      const next = await quizApi.removeParticipant(
        sessionId,
        hostToken,
        participantId,
        block,
      );
      setState(next);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:controlRoom.removeError", "Erro ao remover participante."),
      );
    } finally {
      setBusyAction(null);
    }
  };

  if (!state) {
    return (
      <div className="min-h-[480px] flex flex-col items-center justify-center p-8">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin mb-3" />
        <p className="text-sm text-muted-foreground">
          {error ??
            t("quiz:controlRoom.loading", "Carregando sala de controle...")}
        </p>
      </div>
    );
  }

  const stageUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/interactions/stage/${state.joinCode}`
      : "";

  const question = state.privateQuestion;
  const totalResponses = state.answerCount;
  const maxOptionCount = Math.max(
    1,
    ...Object.values(state.optionCounts ?? {}),
  );
  const activeParticipants = state.participants.filter(
    (p) => p.status === "connected" || p.status === "disconnected",
  );

  return (
    <div className="h-full min-h-0 flex flex-col bg-background text-foreground">
      {/* 1. Operational Header */}
      <header className="shrink-0 px-5 py-3 border-b border-border bg-card flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background text-sm font-medium hover:bg-muted transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t("quiz:controlRoom.exit", "Sair")}
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-semibold truncate">
                {state.quizTitle}
              </h1>
              <span className="px-2 py-0.5 rounded-md bg-muted text-xs font-semibold tabular-nums">
                #{state.joinCode}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/15 text-primary">
                {STATUS_LABELS[state.status]
                  ? t(
                      STATUS_LABELS[state.status].key,
                      STATUS_LABELS[state.status].fallback,
                    )
                  : state.status}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
              connected
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-destructive/10 text-destructive"
            }`}
          >
            {connected ? (
              <Wifi className="w-3.5 h-3.5" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            {connected
              ? t("quiz:controlRoom.connected", "Conectado")
              : t("quiz:controlRoom.reconnecting", "Reconectando...")}
          </span>

          <span
            title={t("quiz:controlRoom.stageStatus", "Status do telão")}
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
              (state.stageConnectedCount ?? 0) > 0
                ? "bg-primary/15 text-primary"
                : "bg-muted text-muted-foreground"
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            {(state.stageConnectedCount ?? 0) > 0
              ? `${state.stageConnectedCount} ${t("quiz:controlRoom.stageOnline", "Telão")}`
              : t("quiz:controlRoom.stageOffline", "Sem telão")}
          </span>

          {(state.stageConnectedCount ?? 0) > 0 && (
            <span
              title={t("quiz:controlRoom.stageAudio", "Áudio do telão")}
              className={`hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                state.stageAudioEnabled
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {state.stageAudioEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </span>
          )}

          <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground tabular-nums">
            <Users className="w-4 h-4" />
            <strong className="text-foreground">{state.connectedCount}</strong>/
            {state.participantCount}
          </span>

          <a
            href={stageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background text-sm font-medium hover:bg-muted transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            {t("quiz:controlRoom.stage", "Telão")}
          </a>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mx-5 mt-3 p-3 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive text-sm"
        >
          {error}
        </div>
      )}

      {/* 2. Main 3-Region Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-5 overflow-y-auto lg:overflow-hidden">
        {/* Left Panel: Sequence */}
        <aside className="lg:col-span-3 min-h-0 min-w-0 rounded-xl bg-card border border-border p-4 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-primary" />
              {t("quiz:controlRoom.sequence", "Sequência")}
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {Math.min(state.currentItemIndex + 1, state.totalItems)}/
              {state.totalItems}
            </span>
          </div>

          {state.currentRound && (
            <div className="mt-3 p-2.5 rounded-lg bg-muted/60 border border-border text-xs">
              <span className="font-medium text-muted-foreground">
                {t("quiz:controlRoom.currentRound", "Rodada atual:")}
              </span>{" "}
              <span className="font-semibold text-foreground">
                {state.currentRound.title}
              </span>
            </div>
          )}

          <div className="mt-2.5 h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{
                width: `${
                  state.totalItems > 0
                    ? Math.round(
                        ((state.currentItemIndex + 1) / state.totalItems) * 100,
                      )
                    : 0
                }%`,
              }}
            />
          </div>

          <ol className="mt-3 space-y-1.5 overflow-y-auto flex-1 pr-1">
            {(state.itemsSummary && state.itemsSummary.length > 0
              ? state.itemsSummary
              : Array.from({ length: state.totalItems }).map((_, idx) => ({
                  id: String(idx),
                  title: `Item ${idx + 1}`,
                  type: "single_choice" as const,
                  position: idx,
                  roundId: null,
                  status:
                    idx < state.currentItemIndex
                      ? ("completed" as const)
                      : idx === state.currentItemIndex
                        ? ("active" as const)
                        : ("pending" as const),
                }))
            ).map((item, idx) => {
              const isCurrent = item.status === "active";
              const isCompleted = item.status === "completed";
              return (
                <li
                  key={item.id}
                  className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors ${
                    isCurrent
                      ? "bg-primary/10 border-primary/40 text-foreground font-semibold"
                      : isCompleted
                        ? "bg-muted/40 border-border text-muted-foreground"
                        : "bg-background border-border text-muted-foreground"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate">
                      {idx + 1}. {item.title || `Item ${idx + 1}`}
                    </div>
                    <div className="text-[10px] opacity-70 truncate">
                      {t(`quiz:questionTypes.${item.type}`, item.type)}
                    </div>
                  </div>
                  {isCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  ) : isCurrent ? (
                    <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                  ) : null}
                </li>
              );
            })}
          </ol>
        </aside>

        {/* Center Panel: Active Question, Podium Ceremony Controls & Live Telemetry */}
        <main className="lg:col-span-5 min-h-0 rounded-xl bg-card border border-border p-5 flex flex-col space-y-5 overflow-y-auto">
          {state.status === "FINISHED" ? (
            <div
              data-testid="host-podium-controls"
              className="space-y-5 flex-1 flex flex-col"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                    <Sparkles className="w-3.5 h-3.5" />
                    {t("quiz:podium.controlsTitle", "Cerimônia do Pódio 3D")}
                  </span>
                  <h2 className="text-lg font-bold text-foreground">
                    {t("quiz:podium.title", "Pódio Cinematográfico")}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "quiz:podium.controlsSubtitle",
                      "Controle a revelação progressiva no telão em tempo real.",
                    )}
                  </p>
                </div>
                {state.podiumState && (
                  <div className="shrink-0 px-3 py-1.5 rounded-lg border border-border bg-background text-right">
                    <div className="text-[11px] text-muted-foreground uppercase">
                      {state.podiumState.phase}
                    </div>
                    <div className="text-sm font-bold tabular-nums text-foreground">
                      {Math.round(state.podiumState.elapsedMs / 1000)}s /{" "}
                      {Math.round(state.podiumState.durationMs / 1000)}s
                    </div>
                  </div>
                )}
              </div>

              {/* Primary Podium Transport Controls */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {state.podiumState?.phase === "idle" && (
                  <button
                    type="button"
                    onClick={() => void runPodiumAction("start")}
                    disabled={busyAction !== null}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {t("quiz:podium.start", "Iniciar Pódio")}
                  </button>
                )}

                {state.podiumState &&
                  state.podiumState.phase !== "idle" &&
                  !state.podiumState.ceremonyCompleted && (
                    <button
                      type="button"
                      onClick={() =>
                        void runPodiumAction(
                          state.podiumState?.pausedAt !== null
                            ? "resume"
                            : "pause",
                        )
                      }
                      disabled={busyAction !== null}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
                    >
                      {state.podiumState.pausedAt !== null ? (
                        <Play className="w-3.5 h-3.5" />
                      ) : (
                        <Pause className="w-3.5 h-3.5" />
                      )}
                      {state.podiumState.pausedAt !== null
                        ? t("quiz:podium.resume", "Retomar")
                        : t("quiz:podium.pause", "Pausar")}
                    </button>
                  )}

                {state.podiumState && !state.podiumState.ceremonyCompleted && (
                  <button
                    type="button"
                    onClick={() => void runPodiumAction("next")}
                    disabled={busyAction !== null}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    {t("quiz:podium.next", "Próxima etapa")}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void runPodiumAction("skip")}
                  disabled={busyAction !== null}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  {t("quiz:podium.skip", "Pular para Final")}
                </button>

                <button
                  type="button"
                  onClick={() => void runPodiumAction("replay")}
                  disabled={busyAction !== null}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t("quiz:podium.replay", "Replay")}
                </button>

                <button
                  type="button"
                  onClick={() => void runPodiumAction("prepare")}
                  disabled={busyAction !== null}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t("quiz:podium.prepare", "Preparar Pódio")}
                </button>
              </div>

              {/* Direct Rank Reveal Controls */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {t("quiz:podium.manualReveals", "Revelação direta no telão")}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => void runPodiumAction("reveal-bronze")}
                    disabled={busyAction !== null}
                    className="px-2.5 py-2 rounded-lg border border-amber-700/40 bg-amber-700/10 text-xs font-semibold hover:bg-amber-700/20 disabled:opacity-50"
                  >
                    🥉 {t("quiz:podium.revealBronze", "Revelar 3º")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void runPodiumAction("reveal-silver")}
                    disabled={busyAction !== null}
                    className="px-2.5 py-2 rounded-lg border border-slate-400/40 bg-slate-400/10 text-xs font-semibold hover:bg-slate-400/20 disabled:opacity-50"
                  >
                    🥈 {t("quiz:podium.revealSilver", "Revelar 2º")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void runPodiumAction("reveal-champion")}
                    disabled={busyAction !== null}
                    className="px-2.5 py-2 rounded-lg border border-amber-400/50 bg-amber-400/15 text-xs font-semibold hover:bg-amber-400/25 disabled:opacity-50"
                  >
                    🥇 {t("quiz:podium.revealChampion", "Revelar 1º")}
                  </button>
                </div>
              </div>

              {/* Private Host Winners Preview */}
              <div className="p-4 rounded-xl border border-border bg-background space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-primary" />
                    {t(
                      "quiz:podium.privatePreview",
                      "Prévia privada dos vencedores",
                    )}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {t("quiz:podium.hostOnly", "Apenas Host")}
                  </span>
                </div>
                {(state.privatePodium ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "quiz:podium.noParticipants",
                      "Nenhum participante pontuou nesta sessão.",
                    )}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {(state.privatePodium ?? []).slice(0, 5).map((entry) => {
                      const revealed =
                        state.podiumState?.revealedRanks.includes(entry.rank) ??
                        true;
                      return (
                        <div
                          key={entry.participantId}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-border/60 bg-card text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold tabular-nums w-6">
                              #{entry.rank}
                            </span>
                            <span className="font-medium truncate">
                              {entry.displayName}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-semibold tabular-nums">
                              {entry.score} pts
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                revealed
                                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {revealed
                                ? t("quiz:podium.revealed", "Revelado")
                                : t("quiz:podium.hidden", "Oculto")}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-2 mt-auto">
                <button
                  type="button"
                  onClick={() => void runPodiumAction("exit")}
                  disabled={busyAction !== null}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <BarChart3 className="w-4 h-4" />
                  {t(
                    "quiz:podium.exitToResults",
                    "Ver Resultados Completos e Encerrar Apresentação",
                  )}
                </button>
              </div>
            </div>
          ) : question ? (
            <>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {t(
                      "quiz:controlRoom.questionOfType",
                      "Pergunta {{current}} de {{total}} • {{type}}",
                      {
                        current: state.currentScorableNumber,
                        total: state.totalScorableQuestions,
                        type: t(
                          `quiz:questionTypes.${question.type}`,
                          question.type,
                        ),
                      },
                    )}
                  </span>
                  <h2 className="text-lg font-semibold text-foreground leading-snug">
                    {question.title}
                  </h2>
                  {question.description && (
                    <p className="text-sm text-muted-foreground">
                      {question.description}
                    </p>
                  )}
                </div>

                {remainingSeconds !== null && (
                  <div
                    className={`shrink-0 px-3 py-2 rounded-xl border text-center min-w-[76px] ${
                      remainingSeconds <= 5 &&
                      state.status === "QUESTION_ACTIVE"
                        ? "border-destructive/50 bg-destructive/10 text-destructive"
                        : "border-border bg-background text-foreground"
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
                      <Clock className="w-3 h-3" />
                      {t("quiz:controlRoom.time", "Tempo")}
                    </div>
                    <div className="text-xl font-bold tabular-nums">
                      {remainingSeconds}s
                    </div>
                  </div>
                )}
              </div>

              {/* Response KPIs */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-lg bg-background border border-border">
                  <p className="text-xs text-muted-foreground">
                    {t("quiz:controlRoom.responses", "Respostas")}
                  </p>
                  <p className="text-lg font-semibold tabular-nums">
                    {totalResponses}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-background border border-border">
                  <p className="text-xs text-muted-foreground">
                    {t("quiz:controlRoom.pending", "Pendentes")}
                  </p>
                  <p className="text-lg font-semibold tabular-nums">
                    {state.pendingCount}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-background border border-border">
                  <p className="text-xs text-muted-foreground">
                    {t("quiz:controlRoom.maxPoints", "Pontuação máx.")}
                  </p>
                  <p className="text-lg font-semibold tabular-nums">
                    {Math.round(question.maxPoints * question.scoreMultiplier)}
                  </p>
                </div>
              </div>

              {/* Options + Private Correct Answer + Distribution */}
              {question.type !== "type_answer" ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {t(
                        "quiz:controlRoom.hostOptionsLabel",
                        "Alternativas (visão privada do host)",
                      )}
                    </span>
                    <span>
                      {t(
                        "quiz:controlRoom.liveDistribution",
                        "Distribuição ao vivo",
                      )}
                    </span>
                  </div>
                  {question.options.map((opt, idx) => {
                    const count = state.optionCounts?.[opt.id] ?? 0;
                    const pct =
                      totalResponses > 0
                        ? Math.round((count / totalResponses) * 100)
                        : 0;
                    const barWidth = Math.round((count / maxOptionCount) * 100);
                    return (
                      <div
                        key={opt.id}
                        className={`p-3 rounded-lg border relative overflow-hidden ${
                          opt.isCorrect
                            ? "border-emerald-500/50 bg-emerald-500/10"
                            : "border-border bg-background"
                        }`}
                      >
                        <div
                          className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                            opt.isCorrect ? "bg-emerald-500/15" : "bg-muted/60"
                          }`}
                          style={{ width: `${barWidth}%` }}
                        />
                        <div className="relative flex items-center justify-between gap-3 text-sm">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 h-6 rounded-md bg-card border border-border flex items-center justify-center text-xs font-semibold shrink-0">
                              {OPTION_LETTERS[idx] ?? idx + 1}
                            </span>
                            <span className="font-medium truncate">
                              {opt.content}
                            </span>
                            {opt.isCorrect && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 shrink-0">
                                <CheckCircle2 className="w-3 h-3" />
                                {t("quiz:controlRoom.correctBadge", "Correta")}
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-semibold tabular-nums shrink-0">
                            {count} ({pct}%)
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t(
                      "quiz:controlRoom.acceptedAnswersLabel",
                      "Respostas aceitas configuradas:",
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {question.acceptedAnswers.map((ans) => (
                      <span
                        key={ans.id}
                        className="px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium"
                      >
                        {ans.answer}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {question.explanation && (
                <div className="p-3 rounded-lg bg-muted/50 border border-border text-xs">
                  <span className="font-semibold text-foreground">
                    {t("quiz:controlRoom.explanation", "Explicação:")}{" "}
                  </span>
                  <span className="text-muted-foreground">
                    {question.explanation}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12">
              <BarChart3 className="w-10 h-10 text-muted-foreground/40 mb-3" />
              <p className="text-sm font-medium text-foreground">
                {state.status === "ROUND_TRANSITION"
                  ? t(
                      "quiz:controlRoom.roundTransitioning",
                      "Transição para a rodada: {{title}}",
                      { title: state.currentRound?.title ?? "" },
                    )
                  : state.status === "LEADERBOARD"
                    ? t(
                        "quiz:controlRoom.showingLeaderboardOnStage",
                        "Exibindo placar no telão",
                      )
                    : t(
                        "quiz:controlRoom.noActiveQuestion",
                        "Nenhuma pergunta ativa no momento",
                      )}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {t(
                  "quiz:controlRoom.useBottomBarHint",
                  "Use a barra inferior (ou Espaço / Seta Direita) para avançar.",
                )}
              </p>
            </div>
          )}
        </main>

        {/* Right Panel: Tabs */}
        <aside className="lg:col-span-4 min-h-0 min-w-0 rounded-xl bg-card border border-border flex flex-col overflow-hidden">
          <div
            role="tablist"
            aria-label={t(
              "quiz:controlRoom.operationalPanelsAria",
              "Painéis operacionais",
            )}
            className="grid grid-cols-4 border-b border-border bg-muted/40"
          >
            {(
              [
                {
                  id: "participants",
                  label: t("quiz:controlRoom.tabParticipants", "Particip."),
                  icon: Users,
                },
                {
                  id: "leaderboard",
                  label: t("quiz:controlRoom.tabLeaderboard", "Placar"),
                  icon: Trophy,
                },
                {
                  id: "grading",
                  label:
                    state.typedAnswerGroups.length > 0
                      ? t(
                          "quiz:controlRoom.tabGradingCount",
                          "Correção ({{count}})",
                          { count: state.typedAnswerGroups.length },
                        )
                      : t("quiz:controlRoom.tabGrading", "Correção"),
                  icon: CheckCircle2,
                },
                {
                  id: "events",
                  label: t("quiz:controlRoom.tabEvents", "Eventos"),
                  icon: Activity,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2.5 px-2 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                    selected
                      ? "border-primary text-foreground bg-card"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {activeTab === "participants" && (
              <ul className="divide-y divide-border">
                {activeParticipants.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-8">
                    {t(
                      "quiz:controlRoom.noParticipantsConnected",
                      "Nenhum participante conectado.",
                    )}
                  </p>
                ) : (
                  activeParticipants.map((p) => (
                    <li
                      key={p.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              p.status === "connected"
                                ? "bg-emerald-500"
                                : "bg-muted-foreground/40"
                            }`}
                          />
                          <span className="text-sm font-medium truncate">
                            {p.displayName}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground tabular-nums pl-4">
                          {t(
                            "quiz:controlRoom.participantStats",
                            "{{score}} pts • {{correct}} acertos",
                            { score: p.score, correct: p.correctCount },
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void handleRemoveParticipant(p.id, false)
                          }
                          disabled={busyAction === `p-${p.id}`}
                          aria-label={`Remover ${p.displayName}`}
                          className="p-1.5 rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleRemoveParticipant(p.id, true)
                          }
                          disabled={busyAction === `p-${p.id}`}
                          aria-label={`Bloquear ${p.displayName}`}
                          className="p-1.5 rounded-md border border-destructive/30 text-destructive hover:bg-destructive/10"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            )}

            {activeTab === "leaderboard" && (
              <ol className="space-y-2">
                {state.leaderboard.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-8">
                    {t(
                      "quiz:controlRoom.emptyLeaderboard",
                      "Placar vazio até o momento.",
                    )}
                  </p>
                ) : (
                  state.leaderboard.map((entry) => (
                    <li
                      key={entry.participantId}
                      className="p-2.5 rounded-lg bg-background border border-border flex items-center justify-between gap-2 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 text-xs font-bold text-muted-foreground tabular-nums">
                          #{entry.rank}
                        </span>
                        <span className="font-medium truncate">
                          {entry.displayName}
                        </span>
                        {entry.rankDelta > 0 ? (
                          <ArrowUp className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : entry.rankDelta < 0 ? (
                          <ArrowDown className="w-3.5 h-3.5 text-destructive shrink-0" />
                        ) : (
                          <Minus className="w-3 h-3 text-muted-foreground/50 shrink-0" />
                        )}
                      </div>
                      <span className="font-semibold tabular-nums text-xs">
                        {entry.score} pts
                      </span>
                    </li>
                  ))
                )}
              </ol>
            )}

            {activeTab === "grading" && (
              <div className="space-y-3">
                {state.typedAnswerGroups.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-8">
                    {t(
                      "quiz:controlRoom.noTypedAnswers",
                      "Nenhuma resposta digitada para corrigir nesta pergunta.",
                    )}
                  </p>
                ) : (
                  state.typedAnswerGroups.map((group) => (
                    <div
                      key={group.normalizedText}
                      className="p-3 rounded-lg bg-background border border-border space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            &ldquo;{group.sampleText}&rdquo;
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {group.count}{" "}
                            {group.count === 1
                              ? t(
                                  "quiz:controlRoom.responseSingular",
                                  "resposta",
                                )
                              : t(
                                  "quiz:controlRoom.responsePlural",
                                  "respostas",
                                )}{" "}
                            ({group.participantNames.slice(0, 3).join(", ")}
                            {group.participantNames.length > 3 ? "..." : ""})
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            group.isCorrect === true
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : group.isCorrect === false
                                ? "bg-destructive/15 text-destructive"
                                : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {group.isCorrect === true
                            ? t("quiz:controlRoom.accepted", "Aceita")
                            : group.isCorrect === false
                              ? t("quiz:controlRoom.rejected", "Rejeitada")
                              : t("quiz:controlRoom.pendingStatus", "Pendente")}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCorrectGroup(group, true)}
                          disabled={
                            busyAction === `grade-${group.normalizedText}`
                          }
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium hover:bg-emerald-500/20 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t("quiz:controlRoom.markCorrect", "Marcar correta")}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCorrectGroup(group, false)}
                          disabled={
                            busyAction === `grade-${group.normalizedText}`
                          }
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-destructive/40 bg-destructive/10 text-destructive text-xs font-medium hover:bg-destructive/20 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          {t(
                            "quiz:controlRoom.markIncorrect",
                            "Marcar incorreta",
                          )}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === "events" && (
              <ul className="space-y-2">
                {state.recentEvents.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-8">
                    {t(
                      "quiz:controlRoom.noRecentEvents",
                      "Sem eventos recentes.",
                    )}
                  </p>
                ) : (
                  state.recentEvents.map((ev) => (
                    <li
                      key={ev.id}
                      className="p-2.5 rounded-lg bg-background border border-border text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {ev.eventType}
                        </span>
                        <span className="text-muted-foreground tabular-nums">
                          {new Date(ev.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-muted-foreground">
                        Ator: {ev.actorId}
                      </p>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {/* 3. Bottom Control Bar */}
      <footer className="shrink-0 px-5 py-3 border-t border-border bg-card flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground hidden sm:block">
          {t("quiz:controlRoom.shortcutsPrefix", "Atalhos:")}{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border text-foreground">
            {t("quiz:controlRoom.spaceKey", "Espaço")}
          </kbd>{" "}
          {t("quiz:controlRoom.or", "ou")}{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border text-foreground">
            →
          </kbd>{" "}
          {t("quiz:controlRoom.shortcutsSuffix", "para ação principal")}
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {(state.status === "CREATED" || state.status === "LOBBY") && (
            <button
              type="button"
              onClick={() => void runAction("start")}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              {t("quiz:lobby.startQuiz", "Iniciar Quiz")}
            </button>
          )}

          {(state.status === "QUESTION_READY" ||
            state.status === "ROUND_TRANSITION") && (
            <button
              type="button"
              onClick={() =>
                void runAction(
                  (state.settings.preparationSeconds ?? 0) > 0
                    ? "start-countdown"
                    : "start-question",
                )
              }
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              {t("quiz:controlRoom.startQuestion", "Iniciar Pergunta")}
            </button>
          )}

          {state.status === "COUNTDOWN" && (
            <button
              type="button"
              onClick={() => void runAction("start-question")}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              {t("quiz:controlRoom.skipCountdown", "Abrir agora")}
            </button>
          )}

          {state.status === "QUESTION_ACTIVE" && (
            <>
              <button
                type="button"
                onClick={() => void runAction("pause")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-background text-sm font-medium hover:bg-muted disabled:opacity-50"
              >
                <Pause className="w-4 h-4" />
                {t("quiz:controlRoom.pause", "Pausar")}
              </button>
              <button
                type="button"
                onClick={() => void runAction("close-question")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Square className="w-4 h-4" />
                {t("quiz:controlRoom.closeQuestion", "Encerrar Pergunta")}
              </button>
            </>
          )}

          {state.status === "QUESTION_PAUSED" && (
            <>
              <button
                type="button"
                onClick={() => void runAction("resume")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                {t("quiz:controlRoom.resume", "Retomar")}
              </button>
              <button
                type="button"
                onClick={() => void runAction("close-question")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-background text-sm font-medium hover:bg-muted disabled:opacity-50"
              >
                <Square className="w-4 h-4" />
                {t("quiz:controlRoom.closeQuestion", "Encerrar Pergunta")}
              </button>
            </>
          )}

          {state.status === "QUESTION_CLOSED" && (
            <>
              <button
                type="button"
                onClick={() => void runAction("reveal-answer")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Eye className="w-4 h-4" />
                {t("quiz:controlRoom.revealAnswer", "Revelar Resposta")}
              </button>
              <button
                type="button"
                onClick={() => void runAction("leaderboard")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-background text-sm font-medium hover:bg-muted disabled:opacity-50"
              >
                <Trophy className="w-4 h-4" />
                {t("quiz:controlRoom.showLeaderboard", "Mostrar Placar")}
              </button>
            </>
          )}

          {(state.status === "ANSWER_REVEALED" ||
            state.status === "LEADERBOARD") && (
            <>
              {state.status === "ANSWER_REVEALED" && (
                <button
                  type="button"
                  onClick={() => void runAction("leaderboard")}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-background text-sm font-medium hover:bg-muted disabled:opacity-50"
                >
                  <Trophy className="w-4 h-4" />
                  {t("quiz:controlRoom.showLeaderboard", "Mostrar Placar")}
                </button>
              )}
              {state.currentItemIndex + 1 < state.totalItems ? (
                <button
                  type="button"
                  onClick={() => void runAction("next")}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <SkipForward className="w-4 h-4" />
                  {t("quiz:controlRoom.next", "Próxima")}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setConfirmAction("finish")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-sm font-semibold hover:bg-emerald-500/20 disabled:opacity-50"
              >
                <Flag className="w-4 h-4" />
                {t("quiz:controlRoom.finish", "Finalizar Quiz")}
              </button>
            </>
          )}

          {state.status === "FINISHED" && (
            <>
              <button
                type="button"
                onClick={() => void runPodiumAction("replay")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t("quiz:podium.replay", "Replay")}
              </button>
              <button
                type="button"
                onClick={() => void runPodiumAction("skip")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
              >
                <SkipForward className="w-3.5 h-3.5" />
                {t("quiz:podium.skip", "Pular")}
              </button>
              <button
                type="button"
                onClick={() => void runPodiumAction("exit")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <BarChart3 className="w-4 h-4" />
                {t("quiz:podium.exitToResults", "Ver Resultados")}
              </button>
            </>
          )}

          {state.status !== "FINISHED" && (
            <button
              type="button"
              onClick={() => setConfirmAction("cancel")}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-destructive/30 text-destructive text-xs font-medium hover:bg-destructive/10 disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              {t("quiz:controlRoom.cancelSession", "Cancelar")}
            </button>
          )}
        </div>
      </footer>

      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-foreground">
              {confirmAction === "finish"
                ? t(
                    "quiz:controlRoom.confirmFinishTitle",
                    "Finalizar sessão e exibir pódio?",
                  )
                : t(
                    "quiz:controlRoom.confirmCancelTitle",
                    "Cancelar sessão ao vivo?",
                  )}
            </h2>
            <p className="text-sm text-muted-foreground">
              {confirmAction === "finish"
                ? t(
                    "quiz:controlRoom.confirmFinishDesc",
                    "A sessão será concluída, o pódio final será exibido no telão e os resultados serão preservados no histórico.",
                  )
                : t(
                    "quiz:controlRoom.confirmCancelDesc",
                    "Esta ação encerrará a sessão imediatamente para todos os participantes conectados.",
                  )}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-lg border border-border bg-background text-sm font-medium hover:bg-muted"
              >
                {t("quiz:actions.cancel", "Voltar")}
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = confirmAction;
                  setConfirmAction(null);
                  void runAction(action);
                }}
                className={`px-4 py-2 rounded-lg text-sm font-semibold text-white ${
                  confirmAction === "cancel"
                    ? "bg-destructive hover:opacity-90"
                    : "bg-emerald-600 hover:opacity-90"
                }`}
              >
                {t("quiz:actions.confirm", "Confirmar")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
