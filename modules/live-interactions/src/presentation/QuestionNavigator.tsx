import type {
  QuizDefinition,
  QuizQuestionType,
  QuizQuestionV2,
} from "@meetstack/contracts";
import { Button, Input } from "@meetstack/ui";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Copy,
  GripVertical,
  Layers,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  getLocalQuestionIssues,
  LayoutPrefs,
  PICKER_QUESTION_TYPES,
  QUESTION_TYPE_META,
} from "./quiz-builder-fields.js";
export function QuestionNavigator({
  layout,
  quiz,
  handleAddRound,
  setTypePickerOpen,
  typePickerOpen,
  handleAddQuestion,
  navSearch,
  setNavSearch,
  collapsedRounds,
  setCollapsedRounds,
  scheduleAutosave,
  filteredQuestions,
  selectedQuestion,
  setDragIndex,
  dragIndex,
  moveQuestion,
  setSelectedId,
  setMobileNavOpen,
  handleDuplicateQuestion,
  handleDeleteQuestion,
  startResize,
}: {
  layout: LayoutPrefs;
  quiz: QuizDefinition;
  handleAddRound: () => void;
  setTypePickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  typePickerOpen: boolean;
  handleAddQuestion: (type: QuizQuestionType, roundId?: string | null) => void;
  navSearch: string;
  setNavSearch: React.Dispatch<React.SetStateAction<string>>;
  collapsedRounds: Set<string>;
  setCollapsedRounds: React.Dispatch<React.SetStateAction<Set<string>>>;
  scheduleAutosave: (next: QuizDefinition) => void;
  filteredQuestions: QuizQuestionV2[];
  selectedQuestion: QuizQuestionV2 | null;
  setDragIndex: React.Dispatch<React.SetStateAction<number | null>>;
  dragIndex: number | null;
  moveQuestion: (fromIdx: number, toIdx: number) => void;
  setSelectedId: React.Dispatch<React.SetStateAction<string | null>>;
  setMobileNavOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleDuplicateQuestion: (qId: string) => void;
  handleDeleteQuestion: (qId: string) => void;
  startResize: (side: "left" | "right", startX: number) => void;
}) {
  const { t } = useTranslation(["quiz", "common"]);
  return (
    <aside
      style={{
        width:
          typeof window !== "undefined" && window.innerWidth >= 1024
            ? `${layout.leftWidth}px`
            : undefined,
      }}
      className="w-full lg:shrink-0 border-b lg:border-b-0 lg:border-r border-border bg-card flex flex-col min-h-0 max-h-72 lg:max-h-none relative"
    >
      <div className="p-3 border-b border-border flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">
          {t("quiz:builder.questionsCount", "Perguntas ({{count}})", {
            count: quiz.questions.length,
          })}
        </span>
        <div className="flex items-center gap-1 relative">
          <Button
            variant="outline"
            type="button"
            onClick={handleAddRound}
            className="h-auto px-2 py-1 rounded-md text-[11px] hover:bg-muted"
          >
            {t("quiz:builder.addRound", "+ Rodada")}
          </Button>
          <Button
            variant="primary"
            type="button"
            onClick={() => setTypePickerOpen((o) => !o)}
            className="h-auto quiz-pressable items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t("quiz:builder.addQuestion", "Adicionar")}</span>
          </Button>

          {typePickerOpen && (
            <div className="quiz-animate-scale-in absolute left-0 lg:left-auto lg:right-0 top-9 z-40 w-72 rounded-xl bg-popover border border-border shadow-2xl p-2 space-y-1">
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {t("quiz:builder.questionType", "Tipo de pergunta")}
              </div>
              {PICKER_QUESTION_TYPES.map((typeKey) => {
                const meta = QUESTION_TYPE_META[typeKey];
                const Icon = meta.icon;
                return (
                  <Button
                    variant="ghost"
                    key={typeKey}
                    type="button"
                    onClick={() => handleAddQuestion(typeKey)}
                    className="h-auto w-full p-2 rounded-lg hover:bg-muted text-left flex justify-start items-start gap-2.5 transition-colors"
                  >
                    <Icon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground">
                        {t(meta.labelKey, meta.label)}
                      </div>
                      <div className="text-[11px] text-muted-foreground leading-tight">
                        {t(meta.descKey, meta.description)}
                      </div>
                    </div>
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {quiz.questions.length > 6 && (
        <div className="px-2.5 pt-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Filtrar perguntas..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-background border border-border text-xs"
            />
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {quiz.rounds.length > 0 && (
          <div className="space-y-1 pb-2 border-b border-border">
            {quiz.rounds.map((r) => {
              const collapsed = collapsedRounds.has(r.id);
              return (
                <div
                  key={r.id}
                  className="px-2.5 py-1.5 rounded-lg bg-muted/50 border border-border text-xs flex items-center justify-between"
                >
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() =>
                      setCollapsedRounds((prev) => {
                        const n = new Set(prev);
                        if (n.has(r.id)) n.delete(r.id);
                        else n.add(r.id);
                        return n;
                      })
                    }
                    className="h-auto px-0 py-0 font-semibold text-foreground flex items-center gap-1.5 min-w-0"
                  >
                    <Layers className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="truncate">{r.title}</span>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {r.scoreMultiplier}x
                    </span>
                  </Button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={() => handleAddQuestion("single_choice", r.id)}
                      title="Adicionar pergunta nesta rodada"
                      className="h-auto p-1 hover:bg-muted rounded"
                    >
                      <Plus className="w-3 h-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={() =>
                        scheduleAutosave({
                          ...quiz,
                          rounds: quiz.rounds.filter((x) => x.id !== r.id),
                          questions: quiz.questions.map((q) =>
                            q.roundId === r.id ? { ...q, roundId: null } : q,
                          ),
                        })
                      }
                      title="Remover rodada"
                      className="h-auto p-1 hover:text-destructive rounded"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                    {collapsed ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronUp className="w-3 h-3" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {filteredQuestions.map((q) => {
          const qIdx = quiz.questions.findIndex((x) => x.id === q.id);
          const meta = QUESTION_TYPE_META[q.type];
          const Icon = meta.icon;
          const qIssues = getLocalQuestionIssues(q);
          const isSelected = selectedQuestion?.id === q.id;
          if (q.roundId && collapsedRounds.has(q.roundId)) return null;

          return (
            <div
              key={q.id}
              role="button"
              aria-current={isSelected ? "true" : undefined}
              draggable
              onDragStart={() => setDragIndex(qIdx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null) moveQuestion(dragIndex, qIdx);
                setDragIndex(null);
              }}
              onClick={() => {
                setSelectedId(q.id);
                setMobileNavOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedId(q.id);
                  setMobileNavOpen(false);
                }
              }}
              tabIndex={0}
              className={`group px-2.5 py-2 rounded-lg border cursor-pointer transition-colors ${
                isSelected
                  ? "bg-primary/10 border-primary/50"
                  : "bg-background border-border/80 hover:bg-muted/40"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-foreground min-w-0">
                  <GripVertical className="w-3 h-3 text-muted-foreground/60 shrink-0" />
                  <span className="tabular-nums text-muted-foreground shrink-0">
                    {qIdx + 1}.
                  </span>
                  <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate">
                    {q.title.trim() || "Sem enunciado"}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {meta.scorable && q.timeLimitSeconds && (
                    <span className="text-[10px] tabular-nums text-muted-foreground">
                      {q.timeLimitSeconds}s
                    </span>
                  )}
                  <span
                    className={`w-2 h-2 rounded-full ${
                      qIssues.length === 0 ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                    title={qIssues.length === 0 ? "Válida" : qIssues[0]}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-0.5 mt-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                <Button
                  variant="ghost"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    moveQuestion(qIdx, qIdx - 1);
                  }}
                  disabled={qIdx === 0}
                  aria-label="Mover para cima"
                  className="h-auto p-0.5 hover:bg-muted rounded disabled:opacity-30"
                >
                  <ArrowUp className="w-3 h-3" />
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    moveQuestion(qIdx, qIdx + 1);
                  }}
                  disabled={qIdx === quiz.questions.length - 1}
                  aria-label="Mover para baixo"
                  className="h-auto p-0.5 hover:bg-muted rounded disabled:opacity-30"
                >
                  <ArrowDown className="w-3 h-3" />
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDuplicateQuestion(q.id);
                  }}
                  aria-label="Duplicar pergunta"
                  className="h-auto p-0.5 hover:bg-muted rounded"
                >
                  <Copy className="w-3 h-3" />
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteQuestion(q.id);
                  }}
                  aria-label="Excluir pergunta"
                  className="h-auto p-0.5 hover:text-destructive rounded"
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Resize Handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        onMouseDown={(e) => startResize("left", e.clientX)}
        className="hidden lg:block absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary/40 transition-colors"
      />
    </aside>
  );
}
