import type { QuizSessionAnalytics } from "@meetstack/contracts";
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@meetstack/ui";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEngagementPermissions } from "./EngagementAccess.js";
import { quizApi } from "./quiz-client.js";

export interface QuizResultsViewProps {
  sessionId: string;
  hostToken?: string;
  onBack: () => void;
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0.0s";
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatPct(rate: number): string {
  if (!Number.isFinite(rate)) return "0%";
  return `${Math.round(rate * 100)}%`;
}

export function QuizResultsView({
  sessionId,
  hostToken,
  onBack,
}: QuizResultsViewProps) {
  const can = useEngagementPermissions();
  const { t } = useTranslation(["quiz", "common"]);
  const [analytics, setAnalytics] = useState<QuizSessionAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const data = await quizApi.getAnalytics(sessionId, hostToken);
        if (!active) return;
        setAnalytics(data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : t(
                "quiz:results.loadError",
                "Erro ao carregar resultados da sessão.",
              ),
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [sessionId, hostToken]);

  if (loading) {
    return (
      <div className="min-h-[420px] flex flex-col items-center justify-center p-8 text-center">
        {
          <LoadingState
            label={t(
              "quiz:results.loading",
              "Carregando analytics da sessão...",
            )}
          />
        }
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div className="max-w-xl mx-auto p-8 text-center space-y-4">
        <ErrorState
          title={
            error ?? t("quiz:results.unavailable", "Resultados indisponíveis.")
          }
        />
        <Button
          variant="outline"
          type="button"
          onClick={onBack}
          className="h-auto items-center gap-2 px-4 py-2 rounded-lg bg-card text-foreground text-sm font-medium hover:bg-muted transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {t("quiz:actions.back", "Voltar")}
        </Button>
      </div>
    );
  }

  const exportItems = [
    { label: t("quiz:actions.exportJson", "Exportar JSON"), format: "json" },
    {
      label: t("quiz:results.exportLeaderboardCsv", "Placar (CSV)"),
      format: "leaderboard_csv",
    },
    {
      label: t("quiz:results.exportParticipantsCsv", "Participantes (CSV)"),
      format: "participants_csv",
    },
    {
      label: t("quiz:results.exportResponsesCsv", "Respostas (CSV)"),
      format: "responses_csv",
    },
  ] as const;

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            type="button"
            onClick={onBack}
            className="h-auto items-center gap-1.5 px-3 py-2 rounded-lg bg-card text-foreground text-sm font-medium hover:bg-muted transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t("quiz:actions.back", "Voltar")}
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-foreground">
                {analytics.quizTitle}
              </h1>
              <span className="px-2 py-0.5 rounded-md bg-muted text-xs font-semibold tabular-nums">
                #{analytics.joinCode}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t(
                "quiz:results.postSessionReport",
                "Relatório pós-sessão • {{count}} respostas registradas",
                { count: analytics.totalResponses },
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {can("results.export") &&
            exportItems.map((item) => (
              <a
                key={item.format}
                href={`/api/quiz-sessions/${sessionId}/export?format=${item.format}`}
                download
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-foreground text-xs font-medium hover:bg-muted transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                {item.label}
              </a>
            ))}
        </div>
      </div>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4 rounded-xl bg-card border border-border space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{t("quiz:results.participants", "Participantes")}</span>
            <Users className="w-4 h-4 text-primary" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-foreground">
            {analytics.totalParticipants}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {t("quiz:results.completedCount", "{{count}} concluíram", {
              count: analytics.completedParticipants,
            })}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-card border border-border space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{t("quiz:results.completionRate", "Taxa de conclusão")}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-foreground">
            {formatPct(analytics.completionRate)}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-card border border-border space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{t("quiz:results.accuracyRate", "Taxa de acerto")}</span>
            <Target className="w-4 h-4 text-primary" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-foreground">
            {formatPct(analytics.accuracyRate)}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-card border border-border space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{t("quiz:results.averageScore", "Pontuação média")}</span>
            <Trophy className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-foreground">
            {Math.round(analytics.averageScore)}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-card border border-border space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{t("quiz:results.averageTime", "Tempo médio")}</span>
            <Clock className="w-4 h-4 text-muted-foreground" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-foreground">
            {formatMs(analytics.averageResponseTimeMs)}
          </p>
        </div>
      </section>

      {/* Hardest & Easiest Question Highlights */}
      {(analytics.hardestQuestion || analytics.easiestQuestion) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {analytics.easiestQuestion && (
            <div className="p-4 rounded-xl bg-card border border-border flex items-start gap-3">
              <div className="p-2 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">
                  {t(
                    "quiz:results.easiestQuestion",
                    "Pergunta mais fácil ({{rate}} de acerto)",
                    { rate: formatPct(analytics.easiestQuestion.accuracyRate) },
                  )}
                </p>
                <p className="text-sm font-semibold text-foreground mt-0.5 truncate">
                  {analytics.easiestQuestion.title}
                </p>
              </div>
            </div>
          )}

          {analytics.hardestQuestion && (
            <div className="p-4 rounded-xl bg-card border border-border flex items-start gap-3">
              <div className="p-2 rounded-lg bg-destructive/15 text-destructive shrink-0">
                <TrendingDown className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">
                  {t(
                    "quiz:results.hardestQuestion",
                    "Pergunta mais difícil ({{rate}} de acerto)",
                    { rate: formatPct(analytics.hardestQuestion.accuracyRate) },
                  )}
                </p>
                <p className="text-sm font-semibold text-foreground mt-0.5 truncate">
                  {analytics.hardestQuestion.title}
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Breakdown & Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Per-question Breakdown */}
        <section className="lg:col-span-7 p-5 rounded-xl bg-card border border-border space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary" />
            <h2 className="text-base font-semibold text-foreground">
              {t("quiz:results.questionBreakdown", "Desempenho por pergunta")}
            </h2>
          </div>

          {analytics.questionBreakdown.length === 0 ? (
            <EmptyState
              className="border-0 bg-transparent p-4"
              title={t(
                "quiz:results.noQuestionsEvaluated",
                "Nenhuma pergunta avaliada nesta sessão.",
              )}
            />
          ) : (
            <div className="overflow-x-auto">
              <Table className="w-full text-sm text-left">
                <TableHeader>
                  <TableRow className="border-b border-border text-xs text-muted-foreground">
                    <TableHead className="py-2.5 pr-3 font-medium">
                      {t("quiz:results.colQuestion", "Pergunta")}
                    </TableHead>
                    <TableHead className="py-2.5 px-2 font-medium text-right">
                      {t("quiz:results.colResponses", "Resp.")}
                    </TableHead>
                    <TableHead className="py-2.5 px-2 font-medium text-right">
                      {t("quiz:results.colAccuracy", "Acerto")}
                    </TableHead>
                    <TableHead className="py-2.5 px-2 font-medium text-right">
                      {t("quiz:results.colTime", "Tempo")}
                    </TableHead>
                    <TableHead className="py-2.5 pl-2 font-medium text-right">
                      {t("quiz:results.colAvgPoints", "Pts méd.")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {analytics.questionBreakdown.map((q, idx) => (
                    <TableRow key={q.questionId}>
                      <TableCell className="py-3 pr-3 max-w-[260px]">
                        <p className="font-medium text-foreground truncate">
                          {idx + 1}. {q.title}
                        </p>
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-primary rounded-full"
                            style={{
                              width: `${Math.round(q.accuracyRate * 100)}%`,
                            }}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="py-3 px-2 text-right tabular-nums text-muted-foreground">
                        {q.totalResponses}
                      </TableCell>
                      <TableCell className="py-3 px-2 text-right tabular-nums font-semibold">
                        {formatPct(q.accuracyRate)}
                      </TableCell>
                      <TableCell className="py-3 px-2 text-right tabular-nums text-muted-foreground">
                        {formatMs(q.averageTimeMs)}
                      </TableCell>
                      <TableCell className="py-3 pl-2 text-right tabular-nums text-muted-foreground">
                        {Math.round(q.averagePoints)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>

        {/* Leaderboard Table */}
        <section className="lg:col-span-5 p-5 rounded-xl bg-card border border-border space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-semibold text-foreground">
              {t("quiz:results.finalLeaderboard", "Classificação final")}
            </h2>
          </div>

          {analytics.leaderboard.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              {t(
                "quiz:results.noScoredParticipants",
                "Sem participantes pontuados.",
              )}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table className="w-full text-sm text-left">
                <TableHeader>
                  <TableRow className="border-b border-border text-xs text-muted-foreground">
                    <TableHead className="py-2.5 pr-2 font-medium">#</TableHead>
                    <TableHead className="py-2.5 px-2 font-medium">
                      {t("quiz:results.colParticipant", "Participante")}
                    </TableHead>
                    <TableHead className="py-2.5 px-2 font-medium text-right">
                      {t("quiz:results.colCorrect", "Acertos")}
                    </TableHead>
                    <TableHead className="py-2.5 pl-2 font-medium text-right">
                      {t("quiz:results.colPoints", "Pontos")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {analytics.leaderboard.map((entry) => (
                    <TableRow key={entry.participantId}>
                      <TableCell className="py-2.5 pr-2 font-bold tabular-nums text-muted-foreground">
                        #{entry.rank}
                      </TableCell>
                      <TableCell className="py-2.5 px-2 font-medium text-foreground truncate max-w-[160px]">
                        {entry.displayName}
                      </TableCell>
                      <TableCell className="py-2.5 px-2 text-right tabular-nums text-muted-foreground">
                        {entry.correctCount}
                      </TableCell>
                      <TableCell className="py-2.5 pl-2 text-right tabular-nums font-semibold text-primary">
                        {entry.score}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
