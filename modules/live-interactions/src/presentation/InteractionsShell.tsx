import "./quiz-motion.css";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Cloud,
  Sparkles,
  ArrowRight,
  Radio,
  Layers,
  Plus,
  Edit3,
  Play,
  BarChart3,
  Users,
  Activity,
  ExternalLink,
  RotateCcw,
  Square,
  History,
  Archive,
  AlertTriangle,
  Clock,
} from "lucide-react";
import type {
  QuizDashboardMetrics,
  QuizDefinition,
  QuizSessionStatus,
  QuizSessionSummary,
  WordCloudActivity,
  WordCloudDashboardMetrics,
} from "@meetstack/contracts";
import {
  Badge,
  Button,
  CreateResourceDialog,
  EngagementEmptyState,
} from "@meetstack/ui";
import { quizApi } from "./quiz-client.js";
import { wordCloudApi } from "./word-cloud-client.js";
import { QuizDashboard } from "./QuizDashboard.js";
import { QuizBuilder } from "./QuizBuilder.js";
import { QuizSessionLobby } from "./QuizSessionLobby.js";
import { QuizControlRoom } from "./QuizControlRoom.js";
import { QuizResultsView } from "./QuizResultsView.js";
import { WordCloudDashboard } from "./WordCloudDashboard.js";
import { WordCloudBuilder } from "./WordCloudBuilder.js";
import { WordCloudControlRoom } from "./WordCloudControlRoom.js";
import { WordCloudResultsView } from "./WordCloudResultsView.js";

type ShellView =
  | { name: "hub" }
  | { name: "quiz-dashboard" }
  | { name: "quiz-builder"; quizId: string; createdAsDraft?: boolean }
  | { name: "quiz-lobby"; sessionId: string; hostToken: string }
  | { name: "quiz-control"; sessionId: string; hostToken: string }
  | { name: "quiz-results"; sessionId: string; hostToken?: string }
  | { name: "wc-dashboard" }
  | { name: "wc-builder"; activityId: string }
  | { name: "wc-control"; sessionId: string; hostToken: string }
  | { name: "wc-results"; sessionId: string };

interface RecentItem {
  id: string;
  kind: "quiz" | "wordcloud";
  title: string;
  status: string;
  updatedAt: string;
}

const SESSION_STATUS_LABELS: Record<
  QuizSessionStatus,
  { key: string; fallback: string }
> = {
  CREATED: { key: "quiz:controlRoom.statusCreated", fallback: "Criada" },
  LOBBY: { key: "quiz:controlRoom.statusLobby", fallback: "Lobby" },
  QUESTION_READY: { key: "quiz:controlRoom.statusReady", fallback: "Pronta" },
  COUNTDOWN: { key: "quiz:controlRoom.statusCountdown", fallback: "Contagem" },
  QUESTION_ACTIVE: {
    key: "quiz:controlRoom.statusActive",
    fallback: "Ao vivo",
  },
  QUESTION_PAUSED: {
    key: "quiz:controlRoom.statusPaused",
    fallback: "Pausada",
  },
  QUESTION_CLOSED: {
    key: "quiz:controlRoom.statusClosed",
    fallback: "Tempo encerrado",
  },
  ANSWER_REVEALED: {
    key: "quiz:controlRoom.statusRevealed",
    fallback: "Revelada",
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
    fallback: "Interrompida",
  },
  FINISHED: { key: "quiz:controlRoom.statusFinished", fallback: "Finalizada" },
  CANCELLED: { key: "quiz:controlRoom.statusCancelled", fallback: "Cancelada" },
};

function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function InteractionsShell() {
  const { t } = useTranslation(["common", "quiz", "wordCloud"]);
  const [view, setView] = useState<ShellView>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("tool") === "wordcloud") return { name: "wc-dashboard" };
      if (params.get("tool") === "quiz") return { name: "quiz-dashboard" };
    }
    return { name: "hub" };
  });
  const [error, setError] = useState<string | null>(null);
  const [quizMetrics, setQuizMetrics] = useState<QuizDashboardMetrics | null>(
    null,
  );
  const [wcMetrics, setWcMetrics] = useState<WordCloudDashboardMetrics | null>(
    null,
  );
  const [recentItems, setRecentItems] = useState<RecentItem[]>([]);
  const [activeSessions, setActiveSessions] = useState<QuizSessionSummary[]>(
    [],
  );
  const [historySessions, setHistorySessions] = useState<QuizSessionSummary[]>(
    [],
  );
  const [archivedQuizzes, setArchivedQuizzes] = useState<QuizDefinition[]>([]);
  const [hubTab, setHubTab] = useState<"recent" | "history" | "archived">(
    "recent",
  );
  const [loadingHub, setLoadingHub] = useState(false);
  const [hubRefreshKey, setHubRefreshKey] = useState(0);

  const [quickCreateKind, setQuickCreateKind] = useState<
    "quiz" | "wordcloud" | null
  >(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (view.name !== "hub") return;
    let cancelled = false;
    setLoadingHub(true);
    void Promise.all([
      quizApi.getMetrics().catch(() => null),
      wordCloudApi.getMetrics().catch(() => null),
      quizApi.listQuizzes({ status: "active", pageSize: 6 }).catch(() => null),
      wordCloudApi.listActivities({ status: "all" }).catch(() => null),
      quizApi.listSessions({ status: "active" }).catch(() => []),
      quizApi.listSessions({ status: "history" }).catch(() => []),
      quizApi
        .listQuizzes({ status: "archived", pageSize: 12 })
        .catch(() => null),
    ]).then(([qm, wm, qList, wList, activeSess, histSess, archList]) => {
      if (cancelled) return;
      if (qm) setQuizMetrics(qm);
      if (wm) setWcMetrics(wm);
      setActiveSessions(activeSess ?? []);
      setHistorySessions((histSess ?? []).slice(0, 8));
      setArchivedQuizzes(archList?.items ?? []);

      const combined: RecentItem[] = [
        ...((qList?.items ?? []) as QuizDefinition[])
          .filter((q) => q.status !== "archived")
          .map((q) => ({
            id: q.id,
            kind: "quiz" as const,
            title: q.title,
            status: q.status,
            updatedAt: q.updatedAt,
          })),
        ...((wList?.items ?? []) as WordCloudActivity[])
          .filter((w) => w.status !== "archived")
          .map((w) => ({
            id: w.id,
            kind: "wordcloud" as const,
            title: w.title,
            status: w.status,
            updatedAt: w.updatedAt,
          })),
      ]
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        )
        .slice(0, 6);

      setRecentItems(combined);
      setLoadingHub(false);
    });
    return () => {
      cancelled = true;
    };
  }, [view.name, hubRefreshKey]);

  const handleResumeQuizSession = async (sessionId: string) => {
    setError(null);
    try {
      const recovered = await quizApi.recoverSession(sessionId);
      setView(
        recovered.state.status === "LOBBY"
          ? {
              name: "quiz-lobby",
              sessionId: recovered.sessionId,
              hostToken: recovered.hostToken,
            }
          : {
              name: "quiz-control",
              sessionId: recovered.sessionId,
              hostToken: recovered.hostToken,
            },
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Erro ao retomar sessão de quiz",
      );
    }
  };

  const handleCloseQuizSession = async (
    sessionId: string,
    mode: "finish" | "cancel",
  ) => {
    setError(null);
    try {
      await quizApi.forceCloseSession(sessionId, mode);
      setHubRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Erro ao encerrar sessão de quiz",
      );
    }
  };

  const handleRestoreArchivedQuiz = async (quizId: string) => {
    setError(null);
    try {
      await quizApi.restoreQuiz(quizId);
      setHubRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Erro ao restaurar quiz arquivado",
      );
    }
  };

  const handleStartQuizSession = async (quizId: string) => {
    setError(null);
    try {
      const created = await quizApi.createSession(quizId);
      setView({
        name: "quiz-lobby",
        sessionId: created.sessionId,
        hostToken: created.hostToken,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Erro ao iniciar sessão de quiz",
      );
    }
  };

  const handleStartWcSession = async (activityId: string) => {
    setError(null);
    try {
      const created = await wordCloudApi.createSession(activityId);
      setView({
        name: "wc-control",
        sessionId: created.sessionId,
        hostToken: created.hostToken,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao iniciar sessão de nuvem de palavras",
      );
    }
  };

  const handleQuickCreate = async (title: string) => {
    if (!quickCreateKind) return;
    setCreating(true);
    setError(null);
    try {
      if (quickCreateKind === "quiz") {
        const created = await quizApi.createQuiz({ title, description: "" });
        setQuickCreateKind(null);
        setView({
          name: "quiz-builder",
          quizId: created.id,
          createdAsDraft: true,
        });
      } else {
        const created = await wordCloudApi.createActivity({
          title,
          questions: [
            {
              id: `wcq_${Date.now()}`,
              position: 0,
              prompt: title,
              description: "",
              imageUrl: null,
              placeholder: "Digite sua resposta...",
              timeLimitSeconds: null,
              maxWordsPerSubmission: 2,
              maxCharsPerSubmission: 60,
              maxSubmissionsPerParticipant: 3,
              preventDuplicatePerParticipant: true,
              defaultVisualization: "classic",
            },
          ],
        });
        setQuickCreateKind(null);
        setView({ name: "wc-builder", activityId: created.id });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao criar interação");
    } finally {
      setCreating(false);
    }
  };

  const isQuizSection = view.name.startsWith("quiz-");
  const isWcSection = view.name.startsWith("wc-");
  const isWorkspace =
    view.name === "quiz-builder" ||
    view.name === "quiz-control" ||
    view.name === "wc-builder" ||
    view.name === "wc-control";

  const availableQuizzes =
    quizMetrics?.availableQuizzes ??
    (quizMetrics ? quizMetrics.publishedQuizzes + quizMetrics.draftQuizzes : 0);
  const totalActiveSessions =
    (quizMetrics?.activeSessions ?? 0) + (wcMetrics?.activeSessions ?? 0);
  const totalCompletedSessions =
    (quizMetrics?.completedSessions ?? 0) + (wcMetrics?.completedSessions ?? 0);
  const totalParticipations =
    (quizMetrics?.totalParticipations ?? 0) +
    (wcMetrics?.totalParticipations ?? 0);

  const translateItemStatus = (status: string) => {
    if (status === "published") return t("quiz:status.published", "Publicado");
    if (status === "draft") return t("quiz:status.draft", "Rascunho");
    if (status === "archived") return t("quiz:status.archived", "Arquivado");
    return status;
  };

  return (
    <div
      className={`flex flex-col bg-background text-foreground ${
        isWorkspace
          ? "h-full min-h-0 overflow-hidden"
          : "flex-1 min-h-0 overflow-y-auto"
      }`}
    >
      {/* Contextual Sub-Navigation Bar (outside immersive workspaces) */}
      {!isWorkspace && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card/60 px-4 py-2 sm:px-6 lg:px-8">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/60 p-1 text-xs">
            <button
              type="button"
              onClick={() => setView({ name: "hub" })}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
                view.name === "hub"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{t("common:hub", "Central")}</span>
            </button>
            <button
              type="button"
              onClick={() => setView({ name: "quiz-dashboard" })}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
                isQuizSection
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Quizzes</span>
            </button>
            <button
              type="button"
              onClick={() => setView({ name: "wc-dashboard" })}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
                isWcSection
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>Nuvem de palavras</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mx-auto w-full max-w-[1440px] shrink-0 px-4 pt-3 sm:px-6">
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        </div>
      )}

      {/* Live Interactions Hub */}
      {view.name === "hub" && (
        <div
          data-testid="interaction-hub"
          className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="text-xs text-muted-foreground">
                Engajamento ao vivo / Central de Interações
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Central de Interações
              </h1>
              <p className="text-sm text-muted-foreground">
                Gerencie Quizzes e Nuvens de Palavras, crie atividades
                rapidamente e acompanhe sessões em andamento.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setQuickCreateKind("quiz")}
                className="gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Novo Quiz
              </Button>
              <Button
                size="sm"
                onClick={() => setQuickCreateKind("wordcloud")}
                className="gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Nova Nuvem
              </Button>
            </div>
          </div>

          {/* Consolidated Dynamic KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: t("quiz:hub.availableQuizzes", "Quizzes disponíveis"),
                value: availableQuizzes,
                icon: Layers,
              },
              {
                label: t("quiz:hub.activeSessions", "Sessões ativas"),
                value: totalActiveSessions,
                icon: Radio,
              },
              {
                label: t("quiz:hub.completedSessions", "Sessões realizadas"),
                value: totalCompletedSessions,
                icon: BarChart3,
              },
              {
                label: t(
                  "quiz:hub.totalParticipations",
                  "Participações acumuladas",
                ),
                value: totalParticipations,
                icon: Users,
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3"
                >
                  <div>
                    <div className="text-xs text-muted-foreground">
                      {kpi.label}
                    </div>
                    <div className="text-2xl font-bold tabular-nums text-foreground">
                      {kpi.value}
                    </div>
                  </div>
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </div>
              );
            })}
          </div>

          {/* Modality Cards */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Quizzes Card */}
            <div className="flex flex-col justify-between space-y-5 rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  {quizMetrics && quizMetrics.activeSessions > 0 && (
                    <Badge variant="default" className="gap-1 text-xs">
                      <Radio className="h-3 w-3 animate-pulse" />
                      {quizMetrics.activeSessions} ativa(s)
                    </Badge>
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground">
                    Quiz Studio
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Competições interativas com perguntas, pontuação em tempo
                    real, temporizador e pódio ao vivo.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                <span className="text-xs tabular-nums text-muted-foreground">
                  {quizMetrics ? `${availableQuizzes} quiz(zes)` : "—"}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setQuickCreateKind("quiz")}
                    className="gap-1 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Criar
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setView({ name: "quiz-dashboard" })}
                    className="gap-1.5 text-xs"
                  >
                    <span>Abrir catálogo</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Word Cloud Card */}
            <div className="flex flex-col justify-between space-y-5 rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
                    <Cloud className="h-5 w-5" />
                  </div>
                  {wcMetrics && wcMetrics.activeSessions > 0 && (
                    <Badge variant="default" className="gap-1 text-xs">
                      <Radio className="h-3 w-3 animate-pulse" />
                      {wcMetrics.activeSessions} ativa(s)
                    </Badge>
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground">
                    Word Cloud Studio
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Colete palavras e opiniões da audiência com 6 visualizações,
                    normalização Unicode e moderação ao vivo.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                <span className="text-xs tabular-nums text-muted-foreground">
                  {wcMetrics ? `${wcMetrics.totalActivities} nuvem(ns)` : "—"}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setQuickCreateKind("wordcloud")}
                    className="gap-1 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Criar
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setView({ name: "wc-dashboard" })}
                    className="gap-1.5 text-xs"
                  >
                    <span>Abrir catálogo</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* Active & Interrupted Sessions */}
          {activeSessions.length > 0 && (
            <div className="space-y-3" data-testid="hub-active-sessions">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Radio className="h-4 w-4 text-emerald-500 animate-pulse" />
                  {t("quiz:hub.ongoingSessions", "Sessões em andamento")}
                  <Badge variant="secondary" className="text-[10px]">
                    {activeSessions.length}
                  </Badge>
                </h2>
              </div>

              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                {activeSessions.map((sess) => {
                  const statusMeta = SESSION_STATUS_LABELS[sess.status];
                  const isInterrupted = sess.status === "INTERRUPTED";
                  const stageHref = `/interactions/stage/${sess.joinCode}`;
                  return (
                    <div
                      key={sess.sessionId}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-semibold text-foreground">
                            {sess.quizTitle}
                          </span>
                          <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums">
                            #{sess.joinCode}
                          </span>
                          <Badge
                            variant={isInterrupted ? "destructive" : "default"}
                            className="gap-1 text-[10px]"
                          >
                            {isInterrupted && (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            {statusMeta
                              ? t(statusMeta.key, statusMeta.fallback)
                              : sess.status}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {sess.connectedCount}/{sess.participantCount}
                          </span>
                          <span>
                            {Math.min(
                              sess.currentItemIndex + 1,
                              Math.max(1, sess.totalItems),
                            )}
                            /{sess.totalItems || sess.totalQuestions}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {t(
                              "quiz:hub.lastActivity",
                              "Última atividade:",
                            )}{" "}
                            {formatRelativeTime(sess.lastActivityAt)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          className="h-7 gap-1 px-2.5 text-xs"
                          onClick={() =>
                            void handleResumeQuizSession(sess.sessionId)
                          }
                        >
                          <Play className="h-3 w-3" />
                          {t("quiz:hub.resume", "Retomar")}
                        </Button>
                        <a
                          href={stageHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                        >
                          <ExternalLink className="h-3 w-3" />
                          {t("quiz:hub.openStage", "Abrir telão")}
                        </a>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 px-2.5 text-xs text-destructive hover:text-destructive"
                          onClick={() =>
                            void handleCloseQuizSession(
                              sess.sessionId,
                              "finish",
                            )
                          }
                        >
                          <Square className="h-3 w-3" />
                          {t("quiz:hub.closeSession", "Encerrar")}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Segmented Section: Recent / History / Archived */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/50 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setHubTab("recent")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
                    hubTab === "recent"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>
                    {t("quiz:hub.recentInteractions", "Interações recentes")}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setHubTab("history")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
                    hubTab === "history"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  <span>
                    {t("quiz:hub.sessionHistory", "Histórico de sessões")}
                  </span>
                  {historySessions.length > 0 && (
                    <span className="text-[10px] opacity-75">
                      ({historySessions.length})
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setHubTab("archived")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
                    hubTab === "archived"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>{t("quiz:hub.archivedQuizzes", "Arquivados")}</span>
                  {archivedQuizzes.length > 0 && (
                    <span className="text-[10px] opacity-75">
                      ({archivedQuizzes.length})
                    </span>
                  )}
                </button>
              </div>
            </div>

            {loadingHub ? (
              <div className="h-24 animate-pulse rounded-xl border border-border bg-card" />
            ) : hubTab === "recent" ? (
              recentItems.length === 0 ? (
                <EngagementEmptyState
                  icon={<Layers className="h-5 w-5" />}
                  title="Nenhuma interação criada ainda"
                  description="Crie seu primeiro Quiz ou Nuvem de Palavras para começar a engajar sua audiência."
                  actionLabel="Novo Quiz"
                  onAction={() => setQuickCreateKind("quiz")}
                />
              ) : (
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                  {recentItems.map((item) => (
                    <div
                      key={`${item.kind}-${item.id}`}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          {item.kind === "quiz" ? (
                            <Sparkles className="h-4 w-4" />
                          ) : (
                            <Cloud className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {item.title}
                          </p>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span>
                              {item.kind === "quiz"
                                ? "Quiz"
                                : "Nuvem de palavras"}
                            </span>
                            <span>·</span>
                            <Badge variant="secondary" className="text-[10px]">
                              {translateItemStatus(item.status)}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 px-2.5 text-xs"
                          onClick={() =>
                            item.kind === "quiz"
                              ? setView({
                                  name: "quiz-builder",
                                  quizId: item.id,
                                })
                              : setView({
                                  name: "wc-builder",
                                  activityId: item.id,
                                })
                          }
                        >
                          <Edit3 className="h-3 w-3" />
                          Studio
                        </Button>
                        <Button
                          size="sm"
                          className="h-7 gap-1 px-2.5 text-xs"
                          onClick={() =>
                            item.kind === "quiz"
                              ? void handleStartQuizSession(item.id)
                              : void handleStartWcSession(item.id)
                          }
                        >
                          <Play className="h-3 w-3" />
                          Iniciar
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : hubTab === "history" ? (
              historySessions.length === 0 ? (
                <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
                  {t("quiz:hub.noHistory", "Nenhuma sessão finalizada ainda.")}
                </div>
              ) : (
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                  {historySessions.map((sess) => {
                    const statusMeta = SESSION_STATUS_LABELS[sess.status];
                    return (
                      <div
                        key={sess.sessionId}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted/30"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-foreground">
                              {sess.quizTitle}
                            </span>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              #{sess.joinCode}
                            </span>
                            <Badge variant="secondary" className="text-[10px]">
                              {statusMeta
                                ? t(statusMeta.key, statusMeta.fallback)
                                : sess.status}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
                            <span>{sess.participantCount} participantes</span>
                            <span>
                              {formatRelativeTime(
                                sess.finishedAt ?? sess.createdAt,
                              )}
                            </span>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 px-2.5 text-xs"
                          onClick={() =>
                            setView({
                              name: "quiz-results",
                              sessionId: sess.sessionId,
                            })
                          }
                        >
                          <BarChart3 className="h-3 w-3" />
                          {t("quiz:hub.viewResults", "Resultados")}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )
            ) : archivedQuizzes.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
                {t("quiz:hub.noArchived", "Nenhum quiz arquivado.")}
              </div>
            ) : (
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                {archivedQuizzes.map((quiz) => (
                  <div
                    key={quiz.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted/30"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-medium text-foreground">
                        {quiz.title}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="secondary" className="text-[10px]">
                          {t("quiz:status.archived", "Arquivado")}
                        </Badge>
                        <span>
                          {quiz.sessionsCount} sessão(ões) preservada(s)
                        </span>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 px-2.5 text-xs"
                      onClick={() => void handleRestoreArchivedQuiz(quiz.id)}
                    >
                      <RotateCcw className="h-3 w-3" />
                      {t("quiz:hub.restore", "Restaurar")}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quiz Views */}
      {view.name === "quiz-dashboard" && (
        <QuizDashboard
          onOpenBuilder={(quizId, createdAsDraft) =>
            setView({ name: "quiz-builder", quizId, createdAsDraft })
          }
          onStartSession={handleStartQuizSession}
          onOpenResults={(sessionId) =>
            setView({ name: "quiz-results", sessionId })
          }
        />
      )}

      {view.name === "quiz-builder" && (
        <QuizBuilder
          quizId={view.quizId}
          initialCreatedAsDraft={view.createdAsDraft}
          onBack={() => setView({ name: "quiz-dashboard" })}
          onStartSession={handleStartQuizSession}
        />
      )}

      {view.name === "quiz-lobby" && (
        <QuizSessionLobby
          sessionId={view.sessionId}
          hostToken={view.hostToken}
          onStarted={() =>
            setView({
              name: "quiz-control",
              sessionId: view.sessionId,
              hostToken: view.hostToken,
            })
          }
          onBack={() => setView({ name: "quiz-dashboard" })}
        />
      )}

      {view.name === "quiz-control" && (
        <QuizControlRoom
          sessionId={view.sessionId}
          hostToken={view.hostToken}
          onFinished={(sessionId) =>
            setView({
              name: "quiz-results",
              sessionId,
              hostToken: view.hostToken,
            })
          }
          onBack={() => setView({ name: "quiz-dashboard" })}
        />
      )}

      {view.name === "quiz-results" && (
        <QuizResultsView
          sessionId={view.sessionId}
          hostToken={view.hostToken}
          onBack={() => setView({ name: "quiz-dashboard" })}
        />
      )}

      {/* Word Cloud Views */}
      {view.name === "wc-dashboard" && (
        <WordCloudDashboard
          onOpenBuilder={(activityId) =>
            setView({ name: "wc-builder", activityId })
          }
          onStartSession={handleStartWcSession}
          onOpenResults={(sessionId) =>
            setView({ name: "wc-results", sessionId })
          }
        />
      )}

      {view.name === "wc-builder" && (
        <WordCloudBuilder
          activityId={view.activityId}
          onBack={() => setView({ name: "wc-dashboard" })}
          onStartSession={handleStartWcSession}
        />
      )}

      {view.name === "wc-control" && (
        <WordCloudControlRoom
          sessionId={view.sessionId}
          hostToken={view.hostToken}
          onFinished={(sessionId) => setView({ name: "wc-results", sessionId })}
          onBack={() => setView({ name: "wc-dashboard" })}
        />
      )}

      {view.name === "wc-results" && (
        <WordCloudResultsView
          sessionId={view.sessionId}
          onBack={() => setView({ name: "wc-dashboard" })}
        />
      )}

      <CreateResourceDialog
        open={Boolean(quickCreateKind)}
        onOpenChange={(open) => {
          if (!open) setQuickCreateKind(null);
        }}
        title={
          quickCreateKind === "quiz"
            ? "Criar novo Quiz"
            : "Criar nova Nuvem de Palavras"
        }
        description="Defina um nome para abrir diretamente o Studio de edição."
        nameLabel="Nome da atividade"
        namePlaceholder={
          quickCreateKind === "quiz"
            ? "Ex.: Quiz de Abertura"
            : "Ex.: Palavra do Dia"
        }
        submitLabel="Criar e abrir Studio"
        loading={creating}
        onSubmit={handleQuickCreate}
      />
    </div>
  );
}
