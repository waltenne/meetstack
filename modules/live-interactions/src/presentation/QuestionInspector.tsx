import type {
  QuizDefinition,
  QuizQuestionV2,
  QuizScoringMode,
} from "@meetstack/contracts";
import { Button, Input } from "@meetstack/ui";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  LayoutPrefs,
  QUESTION_TYPE_META,
  TIME_PRESETS,
} from "./quiz-builder-fields.js";
import { SettingSwitch } from "./SettingSwitch.js";
export function QuestionInspector({
  layout,
  startResize,
  selectedQuestion,
  updateSelected,
  quiz,
  setOpenConfigSection,
  openConfigSection,
}: {
  layout: LayoutPrefs;
  startResize: (side: "left" | "right", startX: number) => void;
  selectedQuestion: QuizQuestionV2 | null;
  updateSelected: (patch: Partial<QuizQuestionV2>) => void;
  quiz: QuizDefinition;
  setOpenConfigSection: React.Dispatch<
    React.SetStateAction<"timing" | "scoring" | "behavior">
  >;
  openConfigSection: "timing" | "scoring" | "behavior";
}) {
  const { t } = useTranslation(["quiz", "common"]);
  return (
    <aside
      style={{
        width:
          typeof window !== "undefined" && window.innerWidth >= 1024
            ? `${layout.rightWidth}px`
            : undefined,
      }}
      className="w-full lg:shrink-0 border-t lg:border-t-0 lg:border-l border-border bg-card overflow-y-auto p-4 space-y-3 relative"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        onMouseDown={(e) => startResize("right", e.clientX)}
        className="hidden lg:block absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary/40 transition-colors"
      />

      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t("quiz:builder.inspector", "Inspector")}
        </h3>
        {selectedQuestion &&
          QUESTION_TYPE_META[selectedQuestion.type].scorable && (
            <Button
              variant="ghost"
              type="button"
              onClick={() =>
                updateSelected({
                  timeLimitSeconds: quiz.settings.defaultTimeLimitSeconds,
                  scoringMode: quiz.settings.defaultScoringMode,
                  maxPoints: quiz.settings.defaultMaxPoints,
                  minPoints: quiz.settings.defaultMinPoints,
                  scoreMultiplier: 1,
                })
              }
              className="h-auto px-0 py-0 text-[11px] text-muted-foreground hover:text-foreground"
            >
              {t("quiz:builder.restoreDefaults", "Restaurar padrões")}
            </Button>
          )}
      </div>

      {selectedQuestion &&
      QUESTION_TYPE_META[selectedQuestion.type].scorable ? (
        <>
          {/* Timing with Presets */}
          <div className="rounded-xl border border-border overflow-hidden">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setOpenConfigSection("timing")}
              className="h-auto w-full px-3 py-2 bg-muted/40 text-xs font-semibold flex items-center justify-between"
            >
              <span>Tempo & Multiplicador</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </Button>
            {openConfigSection === "timing" && (
              <div className="p-3 space-y-3 text-xs">
                <div className="space-y-1.5">
                  <label className="font-medium text-foreground">
                    Tempo limite
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {TIME_PRESETS.map((sec) => (
                      <Button
                        variant="ghost"
                        key={sec}
                        type="button"
                        onClick={() =>
                          updateSelected({ timeLimitSeconds: sec })
                        }
                        className={`h-auto px-0 py-1 rounded-md border text-xs tabular-nums ${
                          selectedQuestion.timeLimitSeconds === sec
                            ? "bg-primary/15 border-primary text-primary font-semibold"
                            : "bg-background border-border text-muted-foreground"
                        }`}
                      >
                        {sec}s
                      </Button>
                    ))}
                  </div>
                  <Input
                    type="number"
                    min={5}
                    max={600}
                    aria-label="Tempo limite personalizado"
                    value={selectedQuestion.timeLimitSeconds ?? 30}
                    onChange={(e) =>
                      updateSelected({
                        timeLimitSeconds: Number(e.target.value) || 30,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-background border border-border tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-foreground">
                    Multiplicador
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {[1, 1.5, 2].map((mult) => (
                      <Button
                        variant="ghost"
                        key={mult}
                        type="button"
                        onClick={() =>
                          updateSelected({ scoreMultiplier: mult })
                        }
                        className={`h-auto px-0 py-1 rounded-md border text-xs tabular-nums ${
                          selectedQuestion.scoreMultiplier === mult
                            ? "bg-primary/15 border-primary text-primary font-semibold"
                            : "bg-background border-border text-muted-foreground"
                        }`}
                      >
                        {mult}x
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Segmented Scoring Mode */}
          <div className="rounded-xl border border-border overflow-hidden">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setOpenConfigSection("scoring")}
              className="h-auto w-full px-3 py-2 bg-muted/40 text-xs font-semibold flex items-center justify-between"
            >
              <span>Pontuação</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </Button>
            {openConfigSection === "scoring" && (
              <div className="p-3 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: "time_based", label: "Por tempo" },
                      { id: "fixed", label: "Fixa" },
                      ...(selectedQuestion.type === "multiple_choice"
                        ? [{ id: "partial", label: "Parcial" }]
                        : []),
                      { id: "none", label: "Nenhuma" },
                    ] as Array<{ id: QuizScoringMode; label: string }>
                  ).map((mode) => (
                    <Button
                      variant="ghost"
                      key={mode.id}
                      type="button"
                      onClick={() => updateSelected({ scoringMode: mode.id })}
                      className={`h-auto py-1.5 px-2 rounded-md border text-xs ${
                        selectedQuestion.scoringMode === mode.id
                          ? "bg-primary/15 border-primary text-primary font-semibold"
                          : "bg-background border-border text-muted-foreground"
                      }`}
                    >
                      {mode.label}
                    </Button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="font-medium">Máxima</label>
                    <Input
                      type="number"
                      min={0}
                      max={10000}
                      value={selectedQuestion.maxPoints}
                      onChange={(e) =>
                        updateSelected({
                          maxPoints: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg bg-background border border-border tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Mínima</label>
                    <Input
                      type="number"
                      min={0}
                      max={10000}
                      value={selectedQuestion.minPoints}
                      onChange={(e) =>
                        updateSelected({
                          minPoints: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg bg-background border border-border tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Behavior Switches */}
          <div className="rounded-xl border border-border overflow-hidden">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setOpenConfigSection("behavior")}
              className="h-auto w-full px-3 py-2 bg-muted/40 text-xs font-semibold flex items-center justify-between"
            >
              <span>Exibição & Fluxo</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </Button>
            {openConfigSection === "behavior" && (
              <div className="p-3 space-y-1">
                {(selectedQuestion.type === "single_choice" ||
                  selectedQuestion.type === "multiple_choice") && (
                  <SettingSwitch
                    compact
                    label="Randomizar alternativas"
                    checked={selectedQuestion.settings.randomizeOptions}
                    onChange={(v) =>
                      updateSelected({
                        settings: {
                          ...selectedQuestion.settings,
                          randomizeOptions: v,
                        },
                      })
                    }
                  />
                )}
                <SettingSwitch
                  compact
                  label="Exibir explicação"
                  checked={selectedQuestion.settings.showExplanation}
                  onChange={(v) =>
                    updateSelected({
                      settings: {
                        ...selectedQuestion.settings,
                        showExplanation: v,
                      },
                    })
                  }
                />
                <SettingSwitch
                  compact
                  label="Exibir ranking após pergunta"
                  checked={selectedQuestion.settings.showLeaderboardAfter}
                  onChange={(v) =>
                    updateSelected({
                      settings: {
                        ...selectedQuestion.settings,
                        showLeaderboardAfter: v,
                      },
                    })
                  }
                />
                <SettingSwitch
                  compact
                  label="Encerrar quando todos responderem"
                  checked={selectedQuestion.settings.autoCloseOnAllAnswered}
                  onChange={(v) =>
                    updateSelected({
                      settings: {
                        ...selectedQuestion.settings,
                        autoCloseOnAllAnswered: v,
                      },
                    })
                  }
                />
              </div>
            )}
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          Elemento auxiliar não pontuável. Edite o título e descrição no painel
          central.
        </p>
      )}
    </aside>
  );
}
