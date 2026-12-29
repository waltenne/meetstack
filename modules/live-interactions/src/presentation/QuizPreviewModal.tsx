import type { QuizDefinition, QuizValidationIssue } from "@meetstack/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  EmptyState,
  Input,
} from "@meetstack/ui";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  PanelRightClose,
  PanelRightOpen,
  Sliders,
  Smartphone,
  Tv,
  X,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface QuizPreviewModalProps {
  quiz: QuizDefinition;
  issues: QuizValidationIssue[];
  onClose: () => void;
  onJumpToQuestion: (questionId: string) => void;
  onPublish?: () => void;
}

type SimPhase = "lobby" | "active" | "submitted" | "revealed" | "leaderboard";

export function QuizPreviewModal({
  quiz,
  issues,
  onClose,
  onJumpToQuestion,
  onPublish,
}: QuizPreviewModalProps) {
  const { t } = useTranslation(["quiz", "common"]);
  const [mode, setMode] = useState<"participant" | "stage" | "host">(
    "participant",
  );
  const [mobileWidth, setMobileWidth] = useState<360 | 390 | 430 | 768>(390);
  const [stageRatio, setStageRatio] = useState<"16:9" | "16:10" | "4:3">(
    "16:9",
  );
  const [simPhase, setSimPhase] = useState<SimPhase>("active");
  const [showChecklist, setShowChecklist] = useState(true);
  const [idx, setIdx] = useState(0);
  const [simSelected, setSimSelected] = useState<string[]>([]);
  const [simTyped, setSimTyped] = useState("");

  const q = quiz.questions[idx];
  const errors = issues.filter((i) => i.severity === "error");

  const goTo = (nextIdx: number) => {
    setIdx(nextIdx);
    setSimSelected([]);
    setSimTyped("");
    setSimPhase("active");
  };

  const ratioClass =
    stageRatio === "16:9"
      ? "aspect-video"
      : stageRatio === "16:10"
        ? "aspect-[16/10]"
        : "aspect-[4/3]";

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        hideCloseButton
        aria-describedby={undefined}
        aria-label={t("quiz:preview.ariaLabel", "Pré-visualização do quiz")}
        className="w-[96vw] max-w-6xl h-[92vh] p-0 gap-0 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <DialogTitle className="text-sm font-bold text-foreground truncate">
              {t("quiz:preview.title", "Simulação — {{title}}", {
                title: quiz.title,
              })}
            </DialogTitle>
            <span className="px-2 py-0.5 rounded-md bg-muted text-[11px] text-muted-foreground border border-border">
              {t(
                "quiz:preview.simulationMode",
                "Modo simulação (não grava dados)",
              )}
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-muted border border-border">
            {[
              {
                id: "participant" as const,
                label: t("quiz:preview.tabParticipant", "Participante"),
                icon: Smartphone,
              },
              {
                id: "stage" as const,
                label: t("quiz:preview.tabStage", "Telão"),
                icon: Tv,
              },
              {
                id: "host" as const,
                label: t("quiz:preview.tabHost", "Apresentador"),
                icon: Sliders,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <Button
                  variant="ghost"
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={`h-auto items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium ${
                    mode === tab.id
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </Button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setShowChecklist((v) => !v)}
              title={t("quiz:preview.toggleChecklist", "Alternar checklist")}
              className="h-auto p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
            >
              {showChecklist ? (
                <PanelRightClose className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </Button>
            <Button
              variant="ghost"
              type="button"
              onClick={onClose}
              aria-label={t(
                "quiz:preview.closeAria",
                "Fechar pré-visualização",
              )}
              className="h-auto p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Simulation Controls Bar */}
        <div className="px-4 py-2 border-b border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: "lobby", label: t("quiz:preview.phaseLobby", "Lobby") },
                {
                  id: "active",
                  label: t("quiz:preview.phaseActive", "Pergunta ativa"),
                },
                {
                  id: "submitted",
                  label: t("quiz:preview.phaseSubmitted", "Enviada"),
                },
                {
                  id: "revealed",
                  label: t("quiz:preview.phaseRevealed", "Revelada"),
                },
                {
                  id: "leaderboard",
                  label: t("quiz:preview.phaseLeaderboard", "Ranking"),
                },
              ] as Array<{ id: SimPhase; label: string }>
            ).map((p) => (
              <Button
                variant="ghost"
                key={p.id}
                type="button"
                onClick={() => setSimPhase(p.id)}
                className={`h-auto px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                  simPhase === p.id
                    ? "bg-primary/15 border-primary text-primary"
                    : "bg-card border-border text-muted-foreground"
                }`}
              >
                {p.label}
              </Button>
            ))}
          </div>

          {mode === "participant" && (
            <div className="flex items-center gap-1">
              {([360, 390, 430, 768] as const).map((w) => (
                <Button
                  variant="ghost"
                  key={w}
                  type="button"
                  onClick={() => setMobileWidth(w)}
                  className={`h-auto px-2 py-0.5 rounded border text-[11px] tabular-nums ${
                    mobileWidth === w
                      ? "bg-card border-primary text-foreground"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {w}px
                </Button>
              ))}
            </div>
          )}

          {mode === "stage" && (
            <div className="flex items-center gap-1">
              {(["16:9", "16:10", "4:3"] as const).map((r) => (
                <Button
                  variant="ghost"
                  key={r}
                  type="button"
                  onClick={() => setStageRatio(r)}
                  className={`h-auto px-2 py-0.5 rounded border text-[11px] tabular-nums ${
                    stageRatio === r
                      ? "bg-card border-primary text-foreground"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {r}
                </Button>
              ))}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          <div className="flex-1 min-w-0 overflow-y-auto p-6 bg-background flex flex-col items-center justify-between gap-4">
            {!q ? (
              <EmptyState
                className="border-0 bg-transparent p-4"
                title={t(
                  "quiz:preview.noQuestionsYet",
                  "Nenhuma pergunta adicionada ainda.",
                )}
              />
            ) : (
              <>
                <div
                  style={
                    mode === "participant"
                      ? { maxWidth: `${mobileWidth}px`, width: "100%" }
                      : undefined
                  }
                  className={`my-auto rounded-2xl border border-border bg-card p-6 space-y-5 shadow-sm ${
                    mode === "stage"
                      ? `w-full max-w-4xl ${ratioClass} flex flex-col justify-center`
                      : "w-full max-w-3xl"
                  }`}
                >
                  {simPhase === "lobby" ? (
                    <div className="text-center space-y-3 py-8">
                      <span className="px-3 py-1 rounded-full bg-muted text-xs font-medium">
                        {t(
                          "quiz:preview.simulatedCode",
                          "Código simulado: #SIM210",
                        )}
                      </span>
                      <h3 className="text-xl font-bold text-foreground">
                        {quiz.title}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {quiz.settings.instructions ||
                          t(
                            "quiz:preview.waitingHost",
                            "Aguardando o apresentador iniciar o quiz...",
                          )}
                      </p>
                    </div>
                  ) : simPhase === "leaderboard" ? (
                    <div className="space-y-3">
                      <h3 className="text-lg font-bold text-foreground">
                        {t(
                          "quiz:preview.simulatedLeaderboard",
                          "Ranking Simulado",
                        )}
                      </h3>
                      {[
                        { rank: 1, name: "Ana (Simulada)", score: 1950 },
                        { rank: 2, name: "Bruno (Simulado)", score: 1720 },
                        { rank: 3, name: "Carla (Simulada)", score: 1500 },
                      ].map((row) => (
                        <div
                          key={row.rank}
                          className="p-3 rounded-xl bg-background border border-border flex items-center justify-between text-sm"
                        >
                          <span>
                            <strong className="tabular-nums mr-2">
                              #{row.rank}
                            </strong>
                            {row.name}
                          </span>
                          <span className="font-bold tabular-nums text-primary">
                            {row.score} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                          {t(
                            "quiz:preview.itemOf",
                            "Item {{current}} de {{total}}",
                            { current: idx + 1, total: quiz.questions.length },
                          )}
                        </span>
                        <span className="tabular-nums">
                          {q.timeLimitSeconds
                            ? `${q.timeLimitSeconds}s`
                            : t("quiz:preview.noTimeLimit", "Sem limite")}{" "}
                          · {q.maxPoints} pts
                        </span>
                      </div>

                      <h3
                        className={`font-bold text-foreground ${
                          mode === "stage" ? "text-2xl sm:text-3xl" : "text-lg"
                        }`}
                      >
                        {q.title ||
                          t("quiz:preview.noTitle", "(Sem enunciado)")}
                      </h3>
                      {q.description && (
                        <p className="text-sm text-muted-foreground">
                          {q.description}
                        </p>
                      )}

                      {simPhase === "submitted" && mode === "participant" ? (
                        <div className="p-5 rounded-xl bg-muted/50 border border-border text-center space-y-1">
                          <p className="text-sm font-semibold text-foreground">
                            {t(
                              "quiz:preview.answerSubmitted",
                              "Resposta registrada!",
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t(
                              "quiz:preview.waitingReveal",
                              "Aguardando o apresentador revelar o gabarito.",
                            )}
                          </p>
                        </div>
                      ) : (
                        <>
                          {(q.type === "single_choice" ||
                            q.type === "multiple_choice") && (
                            <div
                              className={`grid gap-2.5 ${
                                mode === "stage"
                                  ? "grid-cols-1 sm:grid-cols-2"
                                  : "grid-cols-1"
                              }`}
                            >
                              {q.options.map((opt, oIdx) => {
                                const letter = String.fromCharCode(65 + oIdx);
                                const selected = simSelected.includes(opt.id);
                                const showKey =
                                  mode === "host" || simPhase === "revealed";
                                return (
                                  <Button
                                    variant="ghost"
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      if (q.type === "single_choice") {
                                        setSimSelected([opt.id]);
                                      } else {
                                        setSimSelected((prev) =>
                                          prev.includes(opt.id)
                                            ? prev.filter((id) => id !== opt.id)
                                            : [...prev, opt.id],
                                        );
                                      }
                                    }}
                                    className={`h-auto p-3.5 rounded-xl border text-left text-sm font-medium flex items-center justify-between ${
                                      showKey && opt.isCorrect
                                        ? "bg-emerald-500/15 border-emerald-500 text-foreground"
                                        : selected
                                          ? "bg-primary/15 border-primary text-foreground"
                                          : "bg-background border-border text-foreground"
                                    }`}
                                  >
                                    <span className="flex items-center gap-2.5">
                                      <span className="w-6 h-6 rounded-md bg-muted text-xs font-semibold flex items-center justify-center">
                                        {letter}
                                      </span>
                                      <span>
                                        {opt.content ||
                                          t(
                                            "quiz:preview.emptyOption",
                                            "(Vazia)",
                                          )}
                                      </span>
                                    </span>
                                    {showKey && opt.isCorrect && (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                    )}
                                  </Button>
                                );
                              })}
                            </div>
                          )}

                          {q.type === "type_answer" && (
                            <div className="space-y-2">
                              <Input
                                type="text"
                                value={simTyped}
                                onChange={(e) => setSimTyped(e.target.value)}
                                placeholder={t(
                                  "quiz:preview.typeSimulatedPlaceholder",
                                  "Digite a resposta simulada...",
                                )}
                                className="w-full px-3.5 py-2.5 rounded-lg bg-background border border-border text-sm"
                              />
                              {(mode === "host" || simPhase === "revealed") && (
                                <div className="text-xs text-emerald-500">
                                  {t(
                                    "quiz:preview.acceptedAnswers",
                                    "Respostas aceitas:",
                                  )}{" "}
                                  {q.acceptedAnswers
                                    .map((a) => a.answer)
                                    .join(", ") || "—"}
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}

                      {simPhase === "revealed" && q.explanation && (
                        <div className="p-3 rounded-lg bg-muted text-xs text-muted-foreground">
                          <strong className="text-foreground">
                            {t("quiz:preview.explanation", "Explicação:")}
                          </strong>{" "}
                          {q.explanation}
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="w-full max-w-4xl flex items-center justify-between pt-2 border-t border-border">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      type="button"
                      disabled={idx === 0}
                      onClick={() => goTo(idx - 1)}
                      className="h-auto items-center gap-1 px-3 py-1.5 rounded-lg text-xs disabled:opacity-40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>{t("quiz:preview.previous", "Anterior")}</span>
                    </Button>
                    <Button
                      variant="outline"
                      type="button"
                      disabled={idx >= quiz.questions.length - 1}
                      onClick={() => goTo(idx + 1)}
                      className="h-auto items-center gap-1 px-3 py-1.5 rounded-lg text-xs disabled:opacity-40"
                    >
                      <span>{t("quiz:preview.next", "Próxima")}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {t(
                      "quiz:preview.questionOf",
                      "Pergunta {{current}} / {{total}}",
                      { current: idx + 1, total: quiz.questions.length },
                    )}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Collapsible Validation Checklist */}
          {showChecklist && (
            <aside className="w-full lg:w-80 shrink-0 p-5 border-t lg:border-t-0 lg:border-l border-border bg-card overflow-y-auto space-y-4">
              <h3 className="text-sm font-bold text-foreground">
                {t("quiz:preview.publishChecklist", "Checklist de publicação")}
              </h3>
              {errors.length === 0 ? (
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-500 text-xs space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {t(
                        "quiz:preview.readyToPublish",
                        "Quiz pronto para publicação!",
                      )}
                    </span>
                  </div>
                  <p>
                    {t(
                      "quiz:preview.allValid",
                      "Todas as perguntas, alternativas e gabaritos estão válidos.",
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {errors.map((err, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-xl bg-destructive/10 border border-destructive/25 text-xs space-y-1.5"
                    >
                      <div className="flex items-start gap-2 text-destructive font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{err.message}</span>
                      </div>
                      {err.questionId && (
                        <Button
                          variant="ghost"
                          type="button"
                          onClick={() => {
                            onJumpToQuestion(err.questionId!);
                            onClose();
                          }}
                          className="h-auto px-0 py-0 items-center gap-1 text-primary font-semibold hover:underline"
                        >
                          <span>
                            {t("quiz:preview.fixQuestion", "Corrigir pergunta")}
                          </span>
                          <ArrowRight className="w-3 h-3" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {onPublish && (
                <Button
                  variant="primary"
                  type="button"
                  disabled={errors.length > 0}
                  onClick={() => {
                    onPublish();
                    onClose();
                  }}
                  className="h-auto px-0 quiz-pressable w-full py-2.5 rounded-lg text-sm font-semibold disabled:opacity-40"
                >
                  {t("quiz:preview.publishQuiz", "Publicar quiz")}
                </Button>
              )}
            </aside>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
