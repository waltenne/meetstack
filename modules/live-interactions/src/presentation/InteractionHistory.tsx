import type { QuizDefinition, QuizSessionSummary } from "@meetstack/contracts";
import { Badge, Button, EmptyState, LoadingState } from "@meetstack/ui";
import {
  Activity,
  Archive,
  BarChart3,
  Cloud,
  Edit3,
  History,
  Layers,
  Play,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  RecentItem,
  SESSION_STATUS_LABELS,
  ShellView,
  formatRelativeTime,
} from "./interaction-history-model.js";
export function InteractionHistory({
  setHubTab,
  hubTab,
  historySessions,
  archivedQuizzes,
  loadingHub,
  recentItems,
  setQuickCreateKind,
  translateItemStatus,
  setView,
  handleStartQuizSession,
  handleStartWcSession,
  handleRestoreArchivedQuiz,
}: {
  setHubTab: React.Dispatch<
    React.SetStateAction<"archived" | "recent" | "history">
  >;
  hubTab: "archived" | "recent" | "history";
  historySessions: QuizSessionSummary[];
  archivedQuizzes: QuizDefinition[];
  loadingHub: boolean;
  recentItems: RecentItem[];
  setQuickCreateKind: React.Dispatch<
    React.SetStateAction<"quiz" | "wordcloud" | null>
  >;
  translateItemStatus: (status: string) => string;
  setView: React.Dispatch<React.SetStateAction<ShellView>>;
  handleStartQuizSession: (quizId: string) => Promise<void>;
  handleStartWcSession: (activityId: string) => Promise<void>;
  handleRestoreArchivedQuiz: (quizId: string) => Promise<void>;
}) {
  const { t } = useTranslation(["common", "quiz", "wordCloud"]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/50 p-1 text-xs">
          <Button
            variant="ghost"
            type="button"
            onClick={() => setHubTab("recent")}
            className={`h-auto items-center gap-1.5 rounded-md px-3 py-1 font-medium ${
              hubTab === "recent"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>
              {t("quiz:hub.recentInteractions", "Interações recentes")}
            </span>
          </Button>
          <Button
            variant="ghost"
            type="button"
            onClick={() => setHubTab("history")}
            className={`h-auto items-center gap-1.5 rounded-md px-3 py-1 font-medium ${
              hubTab === "history"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>{t("quiz:hub.sessionHistory", "Histórico de sessões")}</span>
            {historySessions.length > 0 && (
              <span className="text-[10px] opacity-75">
                ({historySessions.length})
              </span>
            )}
          </Button>
          <Button
            variant="ghost"
            type="button"
            onClick={() => setHubTab("archived")}
            className={`h-auto items-center gap-1.5 rounded-md px-3 py-1 font-medium ${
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
          </Button>
        </div>
      </div>

      {loadingHub ? (
        <LoadingState label={t("common:engagement.loading")} rows={1} />
      ) : hubTab === "recent" ? (
        recentItems.length === 0 ? (
          <EmptyState
            icon={<Layers className="h-5 w-5" />}
            title="Nenhuma interação criada ainda"
            description="Crie seu primeiro Quiz ou Nuvem de Palavras para começar a engajar sua audiência."
            action={
              <Button onClick={() => setQuickCreateKind("quiz")}>
                Novo Quiz
              </Button>
            }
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
                        {item.kind === "quiz" ? "Quiz" : "Nuvem de palavras"}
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
          <EmptyState
            className="border-0 bg-transparent p-4"
            title={t("quiz:hub.noHistory", "Nenhuma sessão finalizada ainda.")}
          />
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
                        {formatRelativeTime(sess.finishedAt ?? sess.createdAt)}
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
        <EmptyState
          className="border-0 bg-transparent p-4"
          title={t("quiz:hub.noArchived", "Nenhum quiz arquivado.")}
        />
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
                  <span>{quiz.sessionsCount} sessão(ões) preservada(s)</span>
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
  );
}
