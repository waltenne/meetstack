import type {
  QuizDefinition,
  QuizQuestionType,
  QuizQuestionV2,
} from "@meetstack/contracts";
import { Button, Input, Select, Textarea } from "@meetstack/ui";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  makeId,
  PICKER_QUESTION_TYPES,
  QUESTION_TYPE_META,
} from "./quiz-builder-fields.js";
import { SettingSwitch } from "./SettingSwitch.js";
export function QuestionEditor({
  selectedQuestion,
  updateSelected,
  quiz,
  promptRef,
  optionRefs,
}: {
  selectedQuestion: QuizQuestionV2 | null;
  updateSelected: (patch: Partial<QuizQuestionV2>) => void;
  quiz: QuizDefinition;
  promptRef: React.RefObject<HTMLTextAreaElement | null>;
  optionRefs: React.RefObject<Record<string, HTMLInputElement | null>>;
}) {
  const { t } = useTranslation(["quiz", "common"]);
  return (
    <main className="flex-1 min-w-0 min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-8">
      {!selectedQuestion ? (
        <div className="text-center py-12 text-sm text-muted-foreground">
          Selecione ou adicione uma pergunta para editar.
        </div>
      ) : (
        <div className="max-w-3xl mx-auto space-y-6 quiz-animate-fade">
          {/* 1. Type & Round Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={selectedQuestion.type}
                aria-label="Tipo de item"
                onChange={(e) => {
                  const nextType = e.target.value as QuizQuestionType;
                  const isChoice =
                    nextType === "single_choice" ||
                    nextType === "multiple_choice";
                  updateSelected({
                    type: nextType,
                    options:
                      isChoice && selectedQuestion.options.length < 2
                        ? [
                            {
                              id: makeId("opt"),
                              content: "",
                              position: 0,
                              isCorrect: true,
                            },
                            {
                              id: makeId("opt"),
                              content: "",
                              position: 1,
                              isCorrect: false,
                            },
                          ]
                        : selectedQuestion.options,
                    acceptedAnswers:
                      nextType === "type_answer" &&
                      selectedQuestion.acceptedAnswers.length === 0
                        ? [
                            {
                              id: makeId("ans"),
                              answer: "",
                              isPrimary: true,
                            },
                          ]
                        : selectedQuestion.acceptedAnswers,
                  });
                }}
                className="px-3 py-1.5 rounded-lg bg-card border border-border text-xs font-semibold text-foreground"
              >
                {PICKER_QUESTION_TYPES.map((k) => (
                  <option key={k} value={k}>
                    {t(
                      QUESTION_TYPE_META[k].labelKey,
                      QUESTION_TYPE_META[k].label,
                    )}
                  </option>
                ))}
              </Select>

              {quiz.rounds.length > 0 && (
                <Select
                  value={selectedQuestion.roundId ?? ""}
                  aria-label="Rodada"
                  onChange={(e) =>
                    updateSelected({
                      roundId: e.target.value || null,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-card border border-border text-xs text-foreground"
                >
                  <option value="">Sem rodada</option>
                  {quiz.rounds.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.scoreMultiplier}x)
                    </option>
                  ))}
                </Select>
              )}
            </div>

            <span className="text-xs text-muted-foreground">
              {t(
                QUESTION_TYPE_META[selectedQuestion.type].descKey,
                QUESTION_TYPE_META[selectedQuestion.type].description,
              )}
            </span>
          </div>

          {/* 2. Prominent Prompt */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              {t("quiz:builder.promptLabel", "Enunciado / Título")}
            </label>
            <Textarea
              ref={promptRef}
              rows={2}
              value={selectedQuestion.title}
              onChange={(e) => updateSelected({ title: e.target.value })}
              placeholder={t(
                "quiz:builder.promptPlaceholder",
                "Digite o enunciado da pergunta...",
              )}
              className="min-h-0 px-4 py-3 rounded-xl bg-card border-border text-base sm:text-lg font-semibold text-foreground"
            />
            {!selectedQuestion.title.trim() && (
              <p className="text-xs text-amber-500">
                {t(
                  "quiz:builder.promptRequired",
                  "Informe o enunciado para validar esta pergunta.",
                )}
              </p>
            )}
          </div>

          {/* 3. Optional Description & Image */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">
                Descrição complementar (opcional)
              </label>
              <Input
                type="text"
                value={selectedQuestion.description ?? ""}
                onChange={(e) =>
                  updateSelected({ description: e.target.value })
                }
                placeholder="Contexto adicional..."
                className="w-full px-3 py-2 rounded-lg bg-card border border-border text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">
                URL de imagem (opcional)
              </label>
              <Input
                type="url"
                value={selectedQuestion.imageUrl ?? ""}
                onChange={(e) =>
                  updateSelected({ imageUrl: e.target.value || null })
                }
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-lg bg-card border border-border text-sm"
              />
            </div>
          </div>

          {selectedQuestion.imageUrl && (
            <div className="rounded-xl border border-border bg-card p-2 flex items-center justify-between gap-3">
              <img
                src={selectedQuestion.imageUrl}
                alt={selectedQuestion.title || "Pré-visualização da imagem"}
                className="h-24 w-auto rounded-lg object-contain bg-background"
              />
              <Button
                variant="outline"
                type="button"
                onClick={() => updateSelected({ imageUrl: null })}
                className="h-auto px-2.5 py-1 rounded-md text-xs text-muted-foreground hover:text-destructive"
              >
                Remover imagem
              </Button>
            </div>
          )}

          {/* 4. Options Editor (Enter adds & focuses next option) */}
          {(selectedQuestion.type === "single_choice" ||
            selectedQuestion.type === "multiple_choice" ||
            selectedQuestion.type === "true_false") && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  Alternativas (
                  {selectedQuestion.type === "true_false"
                    ? "verdadeiro ou falso"
                    : selectedQuestion.type === "single_choice"
                      ? "escolha única"
                      : "múltipla escolha"}
                  )
                </span>
                {selectedQuestion.type !== "true_false" && (
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => {
                      const newOptId = makeId("opt");
                      updateSelected({
                        options: [
                          ...selectedQuestion.options,
                          {
                            id: newOptId,
                            content: "",
                            position: selectedQuestion.options.length,
                            isCorrect: false,
                          },
                        ],
                      });
                      setTimeout(
                        () => optionRefs.current[newOptId]?.focus(),
                        30,
                      );
                    }}
                    className="h-auto items-center gap-1 px-2.5 py-1 rounded-md bg-muted hover:bg-muted/80 text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar alternativa</span>
                  </Button>
                )}
              </div>

              <div
                role={
                  selectedQuestion.type === "multiple_choice"
                    ? "group"
                    : "radiogroup"
                }
                aria-label="Alternativas da pergunta"
                className="space-y-2"
              >
                {selectedQuestion.options.map((opt, oIdx) => {
                  const letter = String.fromCharCode(65 + oIdx);
                  return (
                    <div
                      key={opt.id}
                      className={`p-2 rounded-xl border flex items-center gap-2 transition-colors ${
                        opt.isCorrect
                          ? "bg-emerald-500/10 border-emerald-500/40"
                          : "bg-card border-border"
                      }`}
                    >
                      <Button
                        variant="ghost"
                        type="button"
                        role={
                          selectedQuestion.type === "multiple_choice"
                            ? "checkbox"
                            : "radio"
                        }
                        aria-checked={opt.isCorrect}
                        onClick={() => {
                          const nextOpts = selectedQuestion.options.map((o) => {
                            if (
                              selectedQuestion.type === "single_choice" ||
                              selectedQuestion.type === "true_false"
                            ) {
                              return {
                                ...o,
                                isCorrect: o.id === opt.id,
                              };
                            }
                            return o.id === opt.id
                              ? { ...o, isCorrect: !o.isCorrect }
                              : o;
                          });
                          updateSelected({ options: nextOpts });
                        }}
                        aria-label={`Marcar alternativa ${letter} como correta`}
                        className={`h-auto px-0 py-0 w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 border ${
                          opt.isCorrect
                            ? "bg-emerald-500 text-white border-emerald-500"
                            : "bg-muted text-muted-foreground border-border hover:border-foreground/30"
                        }`}
                      >
                        {opt.isCorrect ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          letter
                        )}
                      </Button>

                      <Input
                        ref={(el) => {
                          optionRefs.current[opt.id] = el;
                        }}
                        type="text"
                        value={opt.content}
                        onChange={(e) =>
                          updateSelected({
                            options: selectedQuestion.options.map((o) =>
                              o.id === opt.id
                                ? { ...o, content: e.target.value }
                                : o,
                            ),
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const newOptId = makeId("opt");
                            const nextOpts = [...selectedQuestion.options];
                            nextOpts.splice(oIdx + 1, 0, {
                              id: newOptId,
                              content: "",
                              position: oIdx + 1,
                              isCorrect: false,
                            });
                            updateSelected({
                              options: nextOpts.map((o, i) => ({
                                ...o,
                                position: i,
                              })),
                            });
                            setTimeout(
                              () => optionRefs.current[newOptId]?.focus(),
                              30,
                            );
                          }
                        }}
                        placeholder={`Alternativa ${letter}`}
                        className="flex-1 px-3 py-1.5 rounded-lg bg-background border border-border text-sm text-foreground"
                      />

                      {opt.isCorrect && (
                        <span className="text-[11px] font-semibold text-emerald-500 px-1.5 shrink-0">
                          Correta
                        </span>
                      )}

                      {selectedQuestion.options.length > 2 && (
                        <Button
                          variant="ghost"
                          type="button"
                          onClick={() =>
                            updateSelected({
                              options: selectedQuestion.options
                                .filter((o) => o.id !== opt.id)
                                .map((o, i) => ({ ...o, position: i })),
                            })
                          }
                          aria-label="Remover alternativa"
                          className="h-auto p-1.5 rounded-md hover:text-destructive text-muted-foreground shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Type Answer Accepted Answers */}
          {selectedQuestion.type === "type_answer" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  Respostas aceitas
                </span>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() =>
                    updateSelected({
                      acceptedAnswers: [
                        ...selectedQuestion.acceptedAnswers,
                        {
                          id: makeId("ans"),
                          answer: "",
                          isPrimary: false,
                        },
                      ],
                    })
                  }
                  className="h-auto items-center gap-1 px-2.5 py-1 rounded-md bg-muted text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar equivalente</span>
                </Button>
              </div>

              <div className="space-y-2">
                {selectedQuestion.acceptedAnswers.map((ans, aIdx) => (
                  <div key={ans.id} className="flex items-center gap-2">
                    <Input
                      type="text"
                      value={ans.answer}
                      onChange={(e) =>
                        updateSelected({
                          acceptedAnswers: selectedQuestion.acceptedAnswers.map(
                            (a) =>
                              a.id === ans.id
                                ? { ...a, answer: e.target.value }
                                : a,
                          ),
                        })
                      }
                      placeholder={
                        aIdx === 0
                          ? "Resposta principal (ex: Kubernetes)"
                          : "Resposta equivalente (ex: K8s)"
                      }
                      className="flex-1 px-3 py-2 rounded-lg bg-card border border-border text-sm"
                    />
                    {selectedQuestion.acceptedAnswers.length > 1 && (
                      <Button
                        variant="ghost"
                        type="button"
                        onClick={() =>
                          updateSelected({
                            acceptedAnswers:
                              selectedQuestion.acceptedAnswers.filter(
                                (a) => a.id !== ans.id,
                              ),
                          })
                        }
                        className="h-auto p-1.5 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-card border border-border p-3 grid grid-cols-1 sm:grid-cols-2 gap-1">
                <SettingSwitch
                  compact
                  label="Ignorar maiúsculas/minúsculas"
                  checked={selectedQuestion.normalization.caseInsensitive}
                  onChange={(v) =>
                    updateSelected({
                      normalization: {
                        ...selectedQuestion.normalization,
                        caseInsensitive: v,
                      },
                    })
                  }
                />
                <SettingSwitch
                  compact
                  label="Ignorar espaços extras"
                  checked={selectedQuestion.normalization.trimWhitespace}
                  onChange={(v) =>
                    updateSelected({
                      normalization: {
                        ...selectedQuestion.normalization,
                        trimWhitespace: v,
                      },
                    })
                  }
                />
                <SettingSwitch
                  compact
                  label="Ignorar acentuação"
                  checked={selectedQuestion.normalization.ignoreAccents}
                  onChange={(v) =>
                    updateSelected({
                      normalization: {
                        ...selectedQuestion.normalization,
                        ignoreAccents: v,
                      },
                    })
                  }
                />
                <SettingSwitch
                  compact
                  label="Ignorar pontuação"
                  checked={selectedQuestion.normalization.ignorePunctuation}
                  onChange={(v) =>
                    updateSelected({
                      normalization: {
                        ...selectedQuestion.normalization,
                        ignorePunctuation: v,
                      },
                    })
                  }
                />
              </div>
            </div>
          )}

          {/* 5. Explanation */}
          {QUESTION_TYPE_META[selectedQuestion.type].scorable && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Explicação da resposta correta (exibida após revelação)
              </label>
              <Textarea
                rows={2}
                value={selectedQuestion.explanation ?? ""}
                onChange={(e) =>
                  updateSelected({ explanation: e.target.value })
                }
                placeholder="Explique por que esta é a resposta correta..."
                className="min-h-0 rounded-lg bg-card border-border"
              />
            </div>
          )}
        </div>
      )}
    </main>
  );
}
