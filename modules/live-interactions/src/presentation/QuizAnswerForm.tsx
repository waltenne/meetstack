import type {
  QuizAnswerPayload,
  QuizPublicStateV2,
} from "@meetstack/contracts";
import { Button, Input, LoadingState } from "@meetstack/ui";
import { Check, Clock, Send } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getAnswerStyle } from "./quiz-themes.js";
export function QuizAnswerForm({
  state,
  remainingSeconds,
  question,
  submitting,
  accentColor,
  me,
  sendAnswer,
  selectedMultiple,
  toggleMultipleOption,
  typedAnswer,
  setTypedAnswer,
}: {
  state: QuizPublicStateV2;
  remainingSeconds: number | null;
  question: NonNullable<QuizPublicStateV2["publicQuestion"]>;
  submitting: boolean;
  accentColor: string;
  me: QuizPublicStateV2["myParticipant"];
  sendAnswer: (payload: QuizAnswerPayload) => Promise<void>;
  selectedMultiple: string[];
  toggleMultipleOption: (optionId: string) => void;
  typedAnswer: string;
  setTypedAnswer: React.Dispatch<React.SetStateAction<string>>;
}) {
  const { t } = useTranslation(["quiz", "common"]);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-semibold opacity-85">
        <span>
          {t(
            "quiz:participant.questionOf",
            "Pergunta {{current}} de {{total}}",
            {
              current: state.currentScorableNumber,
              total: state.totalScorableQuestions,
            },
          )}
        </span>
        {remainingSeconds !== null && (
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-extrabold tabular-nums ${
              remainingSeconds <= 5
                ? "bg-rose-500 text-white quiz-animate-pulse-warning"
                : "bg-white/15"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {remainingSeconds}s
          </span>
        )}
      </div>

      <h1 className="text-xl sm:text-2xl font-extrabold leading-snug">
        {question.title}
      </h1>

      {submitting ? (
        <div
          style={{
            backgroundColor: "var(--quiz-surface)",
            borderColor: "var(--quiz-surface-border)",
          }}
          className="p-7 rounded-3xl border text-center space-y-3"
        >
          <LoadingState
            className="border-0 bg-transparent"
            label={t("quiz:participant.submitting", "Enviando resposta...")}
          />
        </div>
      ) : me?.answeredCurrent ? (
        <div
          style={{
            backgroundColor: "var(--quiz-surface)",
            borderColor: "var(--quiz-surface-border)",
          }}
          className="p-7 rounded-3xl border text-center space-y-3"
        >
          <div
            className="w-14 h-14 rounded-full mx-auto flex items-center justify-center text-white quiz-animate-check"
            style={{ backgroundColor: accentColor }}
          >
            <Check className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold">
            {t("quiz:participant.answerSubmitted", "Resposta enviada!")}
          </h2>
          <p className="text-sm opacity-75">
            {t(
              "quiz:participant.resultWhenRevealed",
              "Aguarde o encerramento do tempo para a revelação.",
            )}
          </p>
        </div>
      ) : question.type === "single_choice" ||
        question.type === "true_false" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {question.options.map((opt, idx) => {
            const style = getAnswerStyle(idx);
            return (
              <Button
                variant="ghost"
                key={opt.id}
                type="button"
                disabled={submitting}
                onClick={() =>
                  void sendAnswer({
                    type:
                      question.type === "true_false"
                        ? "true_false"
                        : "single_choice",
                    selectedOptionId: opt.id,
                  })
                }
                style={{
                  backgroundColor: style.bg,
                  color: style.text,
                  animationDelay: `${idx * 45}ms`,
                }}
                className="h-auto w-full min-h-[64px] p-4 rounded-2xl shadow-lg active:scale-[0.98] transition-transform flex items-center justify-start gap-3.5 text-left quiz-animate-option"
              >
                <span
                  className="w-10 h-10 rounded-xl bg-black/20 font-black text-xl flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  {style.shape}
                </span>
                <span className="text-base sm:text-lg font-bold leading-snug">
                  {opt.content}
                </span>
              </Button>
            );
          })}
        </div>
      ) : question.type === "multiple_choice" ? (
        <div className="space-y-4">
          <p className="text-xs opacity-75">
            {t(
              "quiz:participant.selectMultiple",
              "Selecione uma ou mais alternativas e confirme.",
            )}
          </p>
          <div className="space-y-2.5">
            {question.options.map((opt, idx) => {
              const style = getAnswerStyle(idx);
              const selected = selectedMultiple.includes(opt.id);
              return (
                <Button
                  variant="ghost"
                  key={opt.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => toggleMultipleOption(opt.id)}
                  aria-pressed={selected}
                  style={{
                    backgroundColor: selected
                      ? style.bg
                      : "var(--quiz-surface)",
                    borderColor: selected
                      ? style.bg
                      : "var(--quiz-surface-border)",
                    color: selected ? style.text : "var(--quiz-fg)",
                  }}
                  className="h-auto w-full min-h-[60px] p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 text-left disabled:opacity-50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      style={{
                        backgroundColor: selected
                          ? "rgba(0,0,0,0.22)"
                          : style.bg,
                        color: style.text,
                      }}
                      className="w-9 h-9 rounded-xl font-black text-base flex items-center justify-center shrink-0"
                    >
                      {style.shape}
                    </span>
                    <span className="text-base font-bold">{opt.content}</span>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 ${
                      selected
                        ? "bg-white text-slate-900 border-white"
                        : "border-white/30"
                    }`}
                  >
                    {selected && <Check className="w-4 h-4" />}
                  </span>
                </Button>
              );
            })}
          </div>
          <Button
            variant="ghost"
            type="button"
            disabled={submitting || selectedMultiple.length === 0}
            onClick={() =>
              void sendAnswer({
                type: "multiple_choice",
                selectedOptionIds: selectedMultiple,
              })
            }
            style={{ backgroundColor: accentColor }}
            className="h-auto w-full min-h-[54px] py-3.5 px-4 rounded-2xl text-white font-extrabold text-base hover:opacity-90 disabled:opacity-45"
          >
            {t("quiz:participant.confirmAnswer", "Confirmar resposta")}
          </Button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!typedAnswer.trim()) return;
            void sendAnswer({
              type: "type_answer",
              text: typedAnswer.trim(),
            });
          }}
          className="space-y-3"
        >
          <label
            htmlFor="quiz-type-answer"
            className="block text-xs font-semibold opacity-80"
          >
            {t("quiz:participant.typeAnswerLabel", "Digite sua resposta")}
          </label>
          <Input
            id="quiz-type-answer"
            type="text"
            value={typedAnswer}
            onChange={(e) => setTypedAnswer(e.target.value)}
            placeholder={t(
              "quiz:participant.typeAnswerPlaceholder",
              "Escreva aqui...",
            )}
            maxLength={500}
            style={{
              backgroundColor: "var(--quiz-surface)",
              borderColor: "var(--quiz-surface-border)",
            }}
            className="w-full min-h-[52px] px-4 py-3 rounded-2xl border text-base focus:outline-none focus:ring-2"
          />
          <Button
            variant="ghost"
            type="submit"
            disabled={submitting || !typedAnswer.trim()}
            style={{ backgroundColor: accentColor }}
            className="h-auto w-full min-h-[54px] py-3.5 px-4 rounded-2xl text-white font-extrabold text-base hover:opacity-90 disabled:opacity-45 items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            {t("quiz:participant.sendAnswer", "Enviar resposta")}
          </Button>
        </form>
      )}
    </div>
  );
}
