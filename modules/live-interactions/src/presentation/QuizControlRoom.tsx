import type {
  QuizHostStateV2,
  QuizSessionStatus,
  QuizTypedAnswerGroup,
} from "@meetstack/contracts";
import {
  AlertDialog,
  Button,
  ErrorState,
  LoadingState,
  StatusBadge,
} from "@meetstack/ui";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Eye,
  Flag,
  ListChecks,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { quizApi } from "./quiz-client.js";
import type { RightTab } from "./QuizHostPanels.js";
import { QuizHostPanels } from "./QuizHostPanels.js";
import { QuizLiveOverview } from "./QuizLiveOverview.js";
import { useQuizRealtime } from "./useQuizRealtime.js";

export interface QuizControlRoomProps {
  sessionId: string;
  hostToken: string;
  onFinished: (sessionId: string) => void;
  onBack: () => void;
}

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
      if (confirmAction) return;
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
        {error ? (
          <ErrorState title={error} />
        ) : (
          <LoadingState
            label={t(
              "quiz:controlRoom.loading",
              "Carregando sala de controle...",
            )}
          />
        )}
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
          <Button
            variant="outline"
            type="button"
            onClick={onBack}
            className="h-auto items-center gap-1.5 px-3 py-1.5 rounded-lg bg-background text-sm font-medium hover:bg-muted transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t("quiz:controlRoom.exit", "Sair")}
          </Button>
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
          <StatusBadge
            status={connected ? "online" : "connecting"}
            label={
              connected
                ? t("quiz:controlRoom.connected", "Conectado")
                : t("quiz:controlRoom.reconnecting", "Reconectando...")
            }
          />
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
        <ErrorState
          className="mx-5 mt-3 p-3 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive text-sm py-2"
          title={error}
        />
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
        <QuizLiveOverview
          state={state}
          runPodiumAction={runPodiumAction}
          busyAction={busyAction}
          question={question}
          remainingSeconds={remainingSeconds}
          totalResponses={totalResponses}
          maxOptionCount={maxOptionCount}
        />

        {/* Right Panel: Tabs */}
        <QuizHostPanels
          state={state}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          activeParticipants={activeParticipants}
          handleRemoveParticipant={handleRemoveParticipant}
          busyAction={busyAction}
          handleCorrectGroup={handleCorrectGroup}
        />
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
            <Button
              variant="primary"
              type="button"
              onClick={() => void runAction("start")}
              disabled={busyAction !== null}
              className="h-auto items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              {t("quiz:lobby.startQuiz", "Iniciar Quiz")}
            </Button>
          )}

          {(state.status === "QUESTION_READY" ||
            state.status === "ROUND_TRANSITION") && (
            <Button
              variant="primary"
              type="button"
              onClick={() =>
                void runAction(
                  (state.settings.preparationSeconds ?? 0) > 0
                    ? "start-countdown"
                    : "start-question",
                )
              }
              disabled={busyAction !== null}
              className="h-auto items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              {t("quiz:controlRoom.startQuestion", "Iniciar Pergunta")}
            </Button>
          )}

          {state.status === "COUNTDOWN" && (
            <Button
              variant="primary"
              type="button"
              onClick={() => void runAction("start-question")}
              disabled={busyAction !== null}
              className="h-auto items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              {t("quiz:controlRoom.skipCountdown", "Abrir agora")}
            </Button>
          )}

          {state.status === "QUESTION_ACTIVE" && (
            <>
              <Button
                variant="outline"
                type="button"
                onClick={() => void runAction("pause")}
                disabled={busyAction !== null}
                className="h-auto items-center gap-2 px-3.5 py-2 rounded-lg bg-background text-sm font-medium hover:bg-muted disabled:opacity-50"
              >
                <Pause className="w-4 h-4" />
                {t("quiz:controlRoom.pause", "Pausar")}
              </Button>
              <Button
                variant="primary"
                type="button"
                onClick={() => void runAction("close-question")}
                disabled={busyAction !== null}
                className="h-auto items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Square className="w-4 h-4" />
                {t("quiz:controlRoom.closeQuestion", "Encerrar Pergunta")}
              </Button>
            </>
          )}

          {state.status === "QUESTION_PAUSED" && (
            <>
              <Button
                variant="primary"
                type="button"
                onClick={() => void runAction("resume")}
                disabled={busyAction !== null}
                className="h-auto items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                {t("quiz:controlRoom.resume", "Retomar")}
              </Button>
              <Button
                variant="outline"
                type="button"
                onClick={() => void runAction("close-question")}
                disabled={busyAction !== null}
                className="h-auto items-center gap-2 px-3.5 py-2 rounded-lg bg-background text-sm font-medium hover:bg-muted disabled:opacity-50"
              >
                <Square className="w-4 h-4" />
                {t("quiz:controlRoom.closeQuestion", "Encerrar Pergunta")}
              </Button>
            </>
          )}

          {state.status === "QUESTION_CLOSED" && (
            <>
              <Button
                variant="primary"
                type="button"
                onClick={() => void runAction("reveal-answer")}
                disabled={busyAction !== null}
                className="h-auto items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Eye className="w-4 h-4" />
                {t("quiz:controlRoom.revealAnswer", "Revelar Resposta")}
              </Button>
              <Button
                variant="outline"
                type="button"
                onClick={() => void runAction("leaderboard")}
                disabled={busyAction !== null}
                className="h-auto items-center gap-2 px-3.5 py-2 rounded-lg bg-background text-sm font-medium hover:bg-muted disabled:opacity-50"
              >
                <Trophy className="w-4 h-4" />
                {t("quiz:controlRoom.showLeaderboard", "Mostrar Placar")}
              </Button>
            </>
          )}

          {(state.status === "ANSWER_REVEALED" ||
            state.status === "LEADERBOARD") && (
            <>
              {state.status === "ANSWER_REVEALED" && (
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => void runAction("leaderboard")}
                  disabled={busyAction !== null}
                  className="h-auto items-center gap-2 px-3.5 py-2 rounded-lg bg-background text-sm font-medium hover:bg-muted disabled:opacity-50"
                >
                  <Trophy className="w-4 h-4" />
                  {t("quiz:controlRoom.showLeaderboard", "Mostrar Placar")}
                </Button>
              )}
              {state.currentItemIndex + 1 < state.totalItems ? (
                <Button
                  variant="primary"
                  type="button"
                  onClick={() => void runAction("next")}
                  disabled={busyAction !== null}
                  className="h-auto items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <SkipForward className="w-4 h-4" />
                  {t("quiz:controlRoom.next", "Próxima")}
                </Button>
              ) : null}
              <Button
                variant="ghost"
                type="button"
                onClick={() => setConfirmAction("finish")}
                disabled={busyAction !== null}
                className="h-auto items-center gap-2 px-3.5 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-sm font-semibold hover:bg-emerald-500/20 disabled:opacity-50"
              >
                <Flag className="w-4 h-4" />
                {t("quiz:controlRoom.finish", "Finalizar Quiz")}
              </Button>
            </>
          )}

          {state.status === "FINISHED" && (
            <>
              <Button
                variant="outline"
                type="button"
                onClick={() => void runPodiumAction("replay")}
                disabled={busyAction !== null}
                className="h-auto items-center gap-1.5 px-3 py-2 rounded-lg bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t("quiz:podium.replay", "Replay")}
              </Button>
              <Button
                variant="outline"
                type="button"
                onClick={() => void runPodiumAction("skip")}
                disabled={busyAction !== null}
                className="h-auto items-center gap-1.5 px-3 py-2 rounded-lg bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
              >
                <SkipForward className="w-3.5 h-3.5" />
                {t("quiz:podium.skip", "Pular")}
              </Button>
              <Button
                variant="ghost"
                type="button"
                onClick={() => void runPodiumAction("exit")}
                disabled={busyAction !== null}
                className="h-auto items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <BarChart3 className="w-4 h-4" />
                {t("quiz:podium.exitToResults", "Ver Resultados")}
              </Button>
            </>
          )}

          {state.status !== "FINISHED" && (
            <Button
              variant="ghost"
              type="button"
              onClick={() => setConfirmAction("cancel")}
              disabled={busyAction !== null}
              className="h-auto items-center gap-1.5 px-3 py-2 rounded-lg border border-destructive/30 text-destructive text-xs font-medium hover:bg-destructive/10 disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              {t("quiz:controlRoom.cancelSession", "Cancelar")}
            </Button>
          )}
        </div>
      </footer>

      {confirmAction && (
        <AlertDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmAction(null);
          }}
          title={
            confirmAction === "finish"
              ? t(
                  "quiz:controlRoom.confirmFinishTitle",
                  "Finalizar sessão e exibir pódio?",
                )
              : t(
                  "quiz:controlRoom.confirmCancelTitle",
                  "Cancelar sessão ao vivo?",
                )
          }
          description={
            confirmAction === "finish"
              ? t(
                  "quiz:controlRoom.confirmFinishDesc",
                  "A sessão será concluída, o pódio final será exibido no telão e os resultados serão preservados no histórico.",
                )
              : t(
                  "quiz:controlRoom.confirmCancelDesc",
                  "Esta ação encerrará a sessão imediatamente para todos os participantes conectados.",
                )
          }
          cancelLabel={t("quiz:actions.cancel", "Voltar")}
          confirmLabel={t("quiz:actions.confirm", "Confirmar")}
          variant={confirmAction === "cancel" ? "danger" : "default"}
          onConfirm={() => {
            setConfirmAction(null);
            void runAction(confirmAction);
          }}
        />
      )}
    </div>
  );
}
