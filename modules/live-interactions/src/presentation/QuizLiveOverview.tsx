import type { QuizHostStateV2 } from "@meetstack/contracts";
import { Button, EmptyState } from "@meetstack/ui";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
} from "lucide-react";
import { useTranslation } from "react-i18next";
const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

export function QuizLiveOverview({
  state,
  runPodiumAction,
  busyAction,
  question,
  remainingSeconds,
  totalResponses,
  maxOptionCount,
}: {
  state: QuizHostStateV2;
  runPodiumAction: (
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
  ) => Promise<void>;
  busyAction: string | null;
  question: QuizHostStateV2["privateQuestion"];
  remainingSeconds: number | null;
  totalResponses: number;
  maxOptionCount: number;
}) {
  const { t } = useTranslation(["quiz", "common"]);
  return (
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
              <Button
                variant="primary"
                type="button"
                onClick={() => void runPodiumAction("start")}
                disabled={busyAction !== null}
                className="h-auto items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {t("quiz:podium.start", "Iniciar Pódio")}
              </Button>
            )}

            {state.podiumState &&
              state.podiumState.phase !== "idle" &&
              !state.podiumState.ceremonyCompleted && (
                <Button
                  variant="outline"
                  type="button"
                  onClick={() =>
                    void runPodiumAction(
                      state.podiumState?.pausedAt !== null ? "resume" : "pause",
                    )
                  }
                  disabled={busyAction !== null}
                  className="h-auto items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  {state.podiumState.pausedAt !== null ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : (
                    <Pause className="w-3.5 h-3.5" />
                  )}
                  {state.podiumState.pausedAt !== null
                    ? t("quiz:podium.resume", "Retomar")
                    : t("quiz:podium.pause", "Pausar")}
                </Button>
              )}

            {state.podiumState && !state.podiumState.ceremonyCompleted && (
              <Button
                variant="primary"
                type="button"
                onClick={() => void runPodiumAction("next")}
                disabled={busyAction !== null}
                className="h-auto items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <SkipForward className="w-3.5 h-3.5" />
                {t("quiz:podium.next", "Próxima etapa")}
              </Button>
            )}

            <Button
              variant="outline"
              type="button"
              onClick={() => void runPodiumAction("skip")}
              disabled={busyAction !== null}
              className="h-auto items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
            >
              <SkipForward className="w-3.5 h-3.5" />
              {t("quiz:podium.skip", "Pular para Final")}
            </Button>

            <Button
              variant="outline"
              type="button"
              onClick={() => void runPodiumAction("replay")}
              disabled={busyAction !== null}
              className="h-auto items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t("quiz:podium.replay", "Replay")}
            </Button>

            <Button
              variant="outline"
              type="button"
              onClick={() => void runPodiumAction("prepare")}
              disabled={busyAction !== null}
              className="h-auto items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-background text-xs font-medium hover:bg-muted disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t("quiz:podium.prepare", "Preparar Pódio")}
            </Button>
          </div>

          {/* Direct Rank Reveal Controls */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">
              {t("quiz:podium.manualReveals", "Revelação direta no telão")}
            </p>
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant="ghost"
                type="button"
                onClick={() => void runPodiumAction("reveal-bronze")}
                disabled={busyAction !== null}
                className="h-auto px-2.5 py-2 rounded-lg border border-amber-700/40 bg-amber-700/10 text-xs font-semibold hover:bg-amber-700/20 disabled:opacity-50"
              >
                🥉 {t("quiz:podium.revealBronze", "Revelar 3º")}
              </Button>
              <Button
                variant="ghost"
                type="button"
                onClick={() => void runPodiumAction("reveal-silver")}
                disabled={busyAction !== null}
                className="h-auto px-2.5 py-2 rounded-lg border border-slate-400/40 bg-slate-400/10 text-xs font-semibold hover:bg-slate-400/20 disabled:opacity-50"
              >
                🥈 {t("quiz:podium.revealSilver", "Revelar 2º")}
              </Button>
              <Button
                variant="ghost"
                type="button"
                onClick={() => void runPodiumAction("reveal-champion")}
                disabled={busyAction !== null}
                className="h-auto px-2.5 py-2 rounded-lg border border-amber-400/50 bg-amber-400/15 text-xs font-semibold hover:bg-amber-400/25 disabled:opacity-50"
              >
                🥇 {t("quiz:podium.revealChampion", "Revelar 1º")}
              </Button>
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
              <EmptyState
                className="border-0 bg-transparent p-4"
                title={t(
                  "quiz:podium.noParticipants",
                  "Nenhum participante pontuou nesta sessão.",
                )}
              />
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
            <Button
              variant="ghost"
              type="button"
              onClick={() => void runPodiumAction("exit")}
              disabled={busyAction !== null}
              className="h-auto w-full items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <BarChart3 className="w-4 h-4" />
              {t(
                "quiz:podium.exitToResults",
                "Ver Resultados Completos e Encerrar Apresentação",
              )}
            </Button>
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
                  remainingSeconds <= 5 && state.status === "QUESTION_ACTIVE"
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
  );
}
