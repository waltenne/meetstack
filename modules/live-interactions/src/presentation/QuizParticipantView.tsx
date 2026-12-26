import { Input } from "@meetstack/ui";
import "./quiz-motion.css";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Pause,
  Send,
  Sparkles,
  Trophy,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import type {
  QuizAnswerPayload,
  QuizPublicStateV2,
} from "@meetstack/contracts";
import {
  getStoredParticipantSession,
  quizApi,
  storeParticipantSession,
} from "./quiz-client.js";
import { useQuizRealtime } from "./useQuizRealtime.js";
import { getAnswerStyle, resolveQuizThemeStyle } from "./quiz-themes.js";

export interface QuizParticipantViewProps {
  code: string;
}

/**
 * Mobile-First Participant Experience 2.0.
 * Zero audio playback, zero automatic vibration, zero premature score/answer leakage.
 */
export function QuizParticipantView({ code }: QuizParticipantViewProps) {
  const { t } = useTranslation(["quiz", "common"]);
  const [storedSession, setStoredSession] = useState<{
    sessionId: string;
    participantId: string;
    participantToken: string;
  } | null>(() => getStoredParticipantSession(code));

  const [state, setState] = useState<QuizPublicStateV2 | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [joining, setJoining] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedMultiple, setSelectedMultiple] = useState<string[]>([]);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const currentQuestionId = state?.publicQuestion?.id ?? null;
  useEffect(() => {
    setSelectedMultiple([]);
    setTypedAnswer("");
  }, [currentQuestionId]);

  const applyState = useCallback((next: QuizPublicStateV2) => {
    setState(next);
    setClockOffsetMs(next.serverNow - Date.now());
    setError(null);
  }, []);

  const fetchState = useCallback(async () => {
    if (!storedSession) {
      throw new Error("Sessão local não encontrada.");
    }
    const next = await quizApi.getPublicState(
      storedSession.sessionId,
      storedSession.participantId,
      storedSession.participantToken,
    );
    applyState(next);
    return next;
  }, [storedSession, applyState]);

  const { connected, reconnecting } = useQuizRealtime<QuizPublicStateV2>({
    sessionId: storedSession?.sessionId ?? null,
    role: "participant",
    participantId: storedSession?.participantId,
    participantToken: storedSession?.participantToken,
    enabled: Boolean(storedSession),
    onState: applyState,
    fallbackFetch: fetchState,
  });

  useEffect(() => {
    if (!storedSession) return;
    void fetchState().catch((err: unknown) => {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:participant.syncError", "Erro ao sincronizar sessão."),
      );
    });
  }, [storedSession, fetchState, t]);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 200);
    return () => window.clearInterval(tick);
  }, []);

  const remainingSeconds = useMemo(() => {
    if (!state) return null;
    if (state.status === "COUNTDOWN" && state.preparationEndsAt !== null) {
      const serverEstimatedNow = nowMs + clockOffsetMs;
      return Math.max(
        0,
        Math.ceil((state.preparationEndsAt - serverEstimatedNow) / 1000),
      );
    }
    if (state.status === "QUESTION_PAUSED" && state.remainingMs !== null) {
      return Math.max(0, Math.ceil(state.remainingMs / 1000));
    }
    if (state.questionDeadlineAt !== null) {
      const serverEstimatedNow = nowMs + clockOffsetMs;
      return Math.max(
        0,
        Math.ceil((state.questionDeadlineAt - serverEstimatedNow) / 1000),
      );
    }
    if (state.remainingMs !== null) {
      return Math.max(0, Math.ceil(state.remainingMs / 1000));
    }
    return null;
  }, [state, nowMs, clockOffsetMs]);

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setError(
        t("quiz:participant.nameRequired", "Informe seu nome para entrar."),
      );
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const res = await quizApi.joinByCode(code, { displayName: trimmed });
      const sessionData = {
        sessionId: res.sessionId,
        participantId: res.participantId,
        participantToken: res.participantToken,
      };
      storeParticipantSession(code, sessionData);
      setStoredSession(sessionData);
      applyState(res.state);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:participant.joinError", "Não foi possível entrar no quiz."),
      );
    } finally {
      setJoining(false);
    }
  };

  const sendAnswer = async (payload: QuizAnswerPayload) => {
    if (
      !storedSession ||
      !state ||
      submitting ||
      state.myParticipant?.answeredCurrent
    ) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await quizApi.submitAnswer(state.sessionId, {
        participantId: storedSession.participantId,
        participantToken: storedSession.participantToken,
        payload,
      });
      applyState(res.state);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:participant.submitError", "Erro ao enviar resposta."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMultipleOption = (optionId: string) => {
    setSelectedMultiple((prev) =>
      prev.includes(optionId)
        ? prev.filter((id) => id !== optionId)
        : [...prev, optionId],
    );
  };

  // Join Screen
  if (!storedSession) {
    return (
      <div className="min-h-[100dvh] bg-background text-foreground flex items-center justify-center p-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <div className="w-full max-w-md p-6 rounded-2xl bg-card border border-border shadow-lg space-y-6 quiz-animate-slide-up">
          <div className="text-center space-y-1.5">
            <span className="inline-block px-3.5 py-1 rounded-full bg-primary/15 text-primary text-xs font-bold tracking-wider">
              {t("quiz:participant.roomCode", "Sala #{{code}}", {
                code: code.toUpperCase(),
              })}
            </span>
            <h1 className="text-2xl font-extrabold text-foreground pt-2">
              {t("quiz:participant.joinTitle", "Entrar no Quiz")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t(
                "quiz:participant.enterName",
                "Digite seu nome ou apelido para participar.",
              )}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-sm"
            >
              {error}
            </div>
          )}

          <form onSubmit={(e) => void handleJoin(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="quiz-display-name"
                className="block text-sm font-medium text-foreground"
              >
                {t("quiz:participant.yourName", "Seu nome")}
              </label>
              <Input
                id="quiz-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t(
                  "quiz:participant.namePlaceholder",
                  "Ex: Ana Silva",
                )}
                maxLength={40}
                autoFocus
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-background border border-border text-base text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <button
              type="submit"
              disabled={joining}
              className="w-full min-h-[52px] py-3.5 px-4 rounded-xl bg-primary text-primary-foreground text-base font-bold hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {joining && <Loader2 className="w-4 h-4 animate-spin" />}
              {joining
                ? t("quiz:participant.joining", "Entrando...")
                : t("quiz:participant.joinButton", "Entrar")}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="min-h-[100dvh] bg-background text-foreground flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="w-9 h-9 text-primary animate-spin mb-3" />
        <p className="text-sm text-muted-foreground">
          {error ?? t("quiz:participant.connecting", "Conectando à sessão...")}
        </p>
      </div>
    );
  }

  const { style: themeStyle, motionAttr } = resolveQuizThemeStyle({
    visualTheme: state.settings.visualTheme,
    colorMode: state.settings.theme,
    accentColor: state.settings.accentColor,
    motionIntensity: state.settings.motionIntensity,
    reducedMotion: state.settings.reducedMotion,
  });

  const me = state.myParticipant;

  if (me && (me.status === "removed" || me.status === "blocked")) {
    return (
      <div
        style={themeStyle}
        data-motion={motionAttr}
        className="min-h-[100dvh] flex items-center justify-center p-6"
      >
        <div
          style={{
            backgroundColor: "var(--quiz-surface)",
            borderColor: "var(--quiz-surface-border)",
          }}
          className="max-w-sm w-full p-6 rounded-2xl border text-center space-y-3"
        >
          <XCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h1 className="text-xl font-bold">
            {t("quiz:participant.accessEnded", "Acesso encerrado")}
          </h1>
          <p className="text-sm opacity-80">
            {t(
              "quiz:participant.removedByHost",
              "Você foi removido desta sessão pelo apresentador.",
            )}
          </p>
        </div>
      </div>
    );
  }

  const question = state.publicQuestion;
  const accentColor = state.settings.accentColor || "#356C58";
  const totalAnswered = (me?.correctCount ?? 0) + (me?.wrongCount ?? 0);
  const accuracyPct =
    totalAnswered > 0
      ? Math.round(((me?.correctCount ?? 0) / totalAnswered) * 100)
      : 0;

  return (
    <div
      style={themeStyle}
      data-quiz-theme={state.settings.visualTheme ?? "classic"}
      data-motion={motionAttr}
      className="min-h-[100dvh] flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      {/* Compact Mobile Header */}
      <header
        style={{
          backgroundColor: "var(--quiz-surface)",
          borderColor: "var(--quiz-surface-border)",
        }}
        className="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
      >
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider opacity-70 truncate">
            {state.quizTitle}
          </p>
          <p className="text-sm font-bold truncate">
            {me?.displayName ??
              t("quiz:participant.defaultName", "Participante")}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {me && (
            <span
              className="px-3 py-1 rounded-full text-xs font-bold tabular-nums text-white"
              style={{ backgroundColor: accentColor }}
            >
              {me.score} pts{me.rank !== null ? ` · #${me.rank}` : ""}
            </span>
          )}
          {me && (me.streak ?? 0) >= 2 && (
            <span
              className="inline-flex items-center gap-0.5 px-2 py-1 rounded-full bg-amber-500/20 text-amber-400 text-xs font-bold tabular-nums"
              title="Acertos consecutivos"
            >
              <Flame className="w-3.5 h-3.5" />
              {me.streak}
            </span>
          )}
          <span
            aria-label={
              connected
                ? t("quiz:participant.connected", "Conectado")
                : t("quiz:participant.reconnecting", "Reconectando")
            }
            className={`p-1.5 rounded-full ${
              connected
                ? "text-emerald-400 bg-emerald-500/15"
                : "text-rose-400 bg-rose-500/15"
            }`}
          >
            {connected ? (
              <Wifi className="w-4 h-4" />
            ) : (
              <WifiOff className="w-4 h-4" />
            )}
          </span>
        </div>
      </header>

      {/* Reconnecting Banner */}
      {reconnecting && (
        <div
          role="status"
          className="px-4 py-2 bg-amber-500/20 border-b border-amber-500/40 text-amber-200 text-xs font-semibold flex items-center justify-center gap-2"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          {t("quiz:participant.reconnecting", "Reconectando à sessão...")}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mx-4 mt-3 p-3 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-200 text-xs font-medium"
        >
          {error}
        </div>
      )}

      {/* Main Mobile Content */}
      <main
        key={`${state.status}-${state.currentItemIndex}`}
        className="flex-1 flex flex-col justify-center p-4 max-w-lg w-full mx-auto quiz-animate-slide-up"
      >
        {/* 1. LOBBY */}
        {(state.status === "CREATED" || state.status === "LOBBY") && (
          <div
            style={{
              backgroundColor: "var(--quiz-surface)",
              borderColor: "var(--quiz-surface-border)",
            }}
            className="p-6 rounded-3xl border text-center space-y-4"
          >
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto text-white"
              style={{ backgroundColor: accentColor }}
            >
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-extrabold">
                {t("quiz:participant.inRoomTitle", "Você está na sala!")}
              </h1>
              <p className="text-sm opacity-80">
                {t(
                  "quiz:participant.waitingHost",
                  "Aguardando o apresentador iniciar o quiz...",
                )}
              </p>
            </div>
            {me && (
              <div className="pt-2 text-xs opacity-75">
                {t("quiz:participant.connectedAs", "Conectado como")}{" "}
                <strong className="opacity-100">{me.displayName}</strong>
              </div>
            )}
          </div>
        )}

        {/* 2. QUESTION INTRO / COUNTDOWN */}
        {(state.status === "QUESTION_READY" ||
          state.status === "COUNTDOWN" ||
          state.status === "ROUND_TRANSITION") && (
          <div
            style={{
              backgroundColor: "var(--quiz-surface)",
              borderColor: "var(--quiz-surface-border)",
            }}
            className="p-7 rounded-3xl border text-center space-y-4"
          >
            {state.status === "COUNTDOWN" && remainingSeconds !== null ? (
              <div
                key={remainingSeconds}
                className="w-24 h-24 mx-auto rounded-full flex items-center justify-center text-5xl font-black tabular-nums quiz-animate-countdown"
                style={{ border: `4px solid ${accentColor}` }}
              >
                {Math.max(1, remainingSeconds)}
              </div>
            ) : (
              <Sparkles
                className="w-10 h-10 mx-auto"
                style={{ color: accentColor }}
              />
            )}
            <h1 className="text-2xl font-extrabold">
              {state.status === "ROUND_TRANSITION" && state.currentRound
                ? state.currentRound.title
                : t("quiz:participant.getReady", "Prepare-se!")}
            </h1>
            <p className="text-sm opacity-80">
              {t(
                "quiz:participant.nextQuestionSoon",
                "A pergunta vai abrir em instantes...",
              )}
            </p>
          </div>
        )}

        {/* 3. QUESTION OPEN / SUBMITTING / ANSWER SUBMITTED */}
        {state.status === "QUESTION_ACTIVE" && question && (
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
                <Loader2
                  className="w-10 h-10 mx-auto animate-spin"
                  style={{ color: accentColor }}
                />
                <h2 className="text-lg font-bold">
                  {t("quiz:participant.submitting", "Enviando resposta...")}
                </h2>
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
                    <button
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
                      className="w-full min-h-[64px] p-4 rounded-2xl shadow-lg active:scale-[0.98] transition-transform flex items-center gap-3.5 text-left disabled:opacity-50 quiz-animate-option"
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
                    </button>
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
                      <button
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
                        className="w-full min-h-[60px] p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 text-left disabled:opacity-50"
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
                          <span className="text-base font-bold">
                            {opt.content}
                          </span>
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
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={submitting || selectedMultiple.length === 0}
                  onClick={() =>
                    void sendAnswer({
                      type: "multiple_choice",
                      selectedOptionIds: selectedMultiple,
                    })
                  }
                  style={{ backgroundColor: accentColor }}
                  className="w-full min-h-[54px] py-3.5 px-4 rounded-2xl text-white font-extrabold text-base hover:opacity-90 disabled:opacity-45"
                >
                  {t("quiz:participant.confirmAnswer", "Confirmar resposta")}
                </button>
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
                <button
                  type="submit"
                  disabled={submitting || !typedAnswer.trim()}
                  style={{ backgroundColor: accentColor }}
                  className="w-full min-h-[54px] py-3.5 px-4 rounded-2xl text-white font-extrabold text-base hover:opacity-90 disabled:opacity-45 inline-flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  {t("quiz:participant.sendAnswer", "Enviar resposta")}
                </button>
              </form>
            )}
          </div>
        )}

        {/* 4. PAUSED */}
        {(state.status === "QUESTION_PAUSED" ||
          state.status === "INTERRUPTED") && (
          <div
            style={{
              backgroundColor: "var(--quiz-surface)",
              borderColor: "var(--quiz-surface-border)",
            }}
            className="p-7 rounded-3xl border text-center space-y-3"
          >
            <Pause className="w-12 h-12 text-amber-400 mx-auto" />
            <h1 className="text-2xl font-extrabold">
              {t("quiz:participant.questionPaused", "Sessão pausada")}
            </h1>
            <p className="text-sm opacity-80">
              {t(
                "quiz:participant.waitResume",
                "Aguarde o apresentador retomar o quiz.",
              )}
            </p>
          </div>
        )}

        {/* 5. TIME EXPIRED (QUESTION_CLOSED) */}
        {state.status === "QUESTION_CLOSED" && (
          <div
            style={{
              backgroundColor: "var(--quiz-surface)",
              borderColor: "var(--quiz-surface-border)",
            }}
            className="p-7 rounded-3xl border text-center space-y-3"
          >
            <Clock className="w-12 h-12 text-amber-400 mx-auto" />
            <h1 className="text-2xl font-extrabold">
              {t("quiz:participant.timesUp", "Tempo encerrado!")}
            </h1>
            <p className="text-sm opacity-80">
              {t(
                "quiz:participant.waitingReveal",
                "Aguardando o apresentador revelar a resposta...",
              )}
            </p>
          </div>
        )}

        {/* 6. ANSWER REVEALED (Correct / Incorrect / Unanswered) */}
        {state.status === "ANSWER_REVEALED" && me && (
          <div
            style={{
              backgroundColor: "var(--quiz-surface)",
              borderColor: "var(--quiz-surface-border)",
            }}
            className="p-7 rounded-3xl border text-center space-y-5"
          >
            {me.isCorrectCurrent === true ? (
              <div className="space-y-2 quiz-animate-correct">
                <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
                <h1 className="text-2xl font-black text-emerald-400">
                  {t("quiz:participant.correct", "Resposta correta!")}
                </h1>
                {me.pointsAwardedCurrent !== null && (
                  <p className="text-lg font-extrabold tabular-nums">
                    {t("quiz:participant.pointsAwarded", "+{{points}} pontos", {
                      points: me.pointsAwardedCurrent,
                    })}
                  </p>
                )}
              </div>
            ) : me.isCorrectCurrent === false ? (
              <div className="space-y-2">
                <XCircle className="w-14 h-14 text-rose-400 mx-auto" />
                <h1 className="text-2xl font-black text-rose-400">
                  {t("quiz:participant.incorrect", "Resposta incorreta")}
                </h1>
                <p className="text-xs opacity-75">
                  {t(
                    "quiz:participant.keepGoing",
                    "Continue focado na próxima pergunta!",
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <Clock className="w-14 h-14 text-amber-400 mx-auto" />
                <h1 className="text-2xl font-extrabold">
                  {t("quiz:participant.unanswered", "Questão não respondida")}
                </h1>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3.5 rounded-2xl bg-black/15 border border-white/10">
                <p className="text-xs opacity-70">
                  {t("quiz:participant.totalScore", "Pontuação total")}
                </p>
                <p className="text-xl font-black tabular-nums">{me.score}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-black/15 border border-white/10">
                <p className="text-xs opacity-70">
                  {t("quiz:participant.yourRank", "Sua posição")}
                </p>
                <p className="text-xl font-black tabular-nums">
                  {me.rank !== null ? `#${me.rank}` : "—"}
                </p>
              </div>
            </div>

            {state.settings.showExplanationAfterAnswer !== false &&
              state.revealedExplanation && (
                <div className="p-4 rounded-2xl bg-black/15 border border-white/10 text-left text-xs opacity-85">
                  <strong className="opacity-100">
                    {t("quiz:participant.explanation", "Explicação:")}{" "}
                  </strong>
                  {state.revealedExplanation}
                </div>
              )}
          </div>
        )}

        {/* 7. LEADERBOARD / COMPLETED (2D synchronized podium, zero Three.js) */}
        {state.status === "FINISHED" &&
          me &&
          state.podiumState &&
          !state.podiumState.ceremonyCompleted &&
          state.podiumState.phase !== "finale" &&
          state.podiumState.phase !== "celebration_idle" && (
            <div
              data-testid="participant-podium-ceremony"
              style={{
                backgroundColor: "var(--quiz-surface)",
                borderColor: "var(--quiz-surface-border)",
              }}
              className="p-7 rounded-3xl border text-center space-y-4"
            >
              <Sparkles
                className="w-12 h-12 mx-auto"
                style={{ color: accentColor }}
              />
              <h1 className="text-2xl font-black">
                {state.podiumState.phase === "champion_suspense"
                  ? t("quiz:podium.championSuspense", "E o grande campeão é...")
                  : state.podiumState.phase === "champion"
                    ? t("quiz:podium.championBanner", "Grande Campeão!")
                    : t("quiz:podium.introBanner", "E os vencedores são...")}
              </h1>
              <p className="text-sm opacity-75">
                {t("quiz:podium.watchStage", "Acompanhe a revelação no telão!")}
              </p>
              {state.podium.length > 0 && (
                <div className="space-y-2 text-left">
                  {[...state.podium]
                    .sort((a, b) => b.rank - a.rank)
                    .map((entry) => (
                      <div
                        key={entry.participantId}
                        className="px-4 py-2.5 rounded-2xl bg-black/20 border border-white/15 flex items-center justify-between text-sm font-bold quiz-animate-podium"
                      >
                        <span className="truncate">
                          {entry.rank === 1
                            ? "🥇"
                            : entry.rank === 2
                              ? "🥈"
                              : "🥉"}{" "}
                          {entry.displayName}
                        </span>
                        <span className="tabular-nums text-amber-300">
                          {entry.score} pts
                        </span>
                      </div>
                    ))}
                </div>
              )}
              <div className="p-3.5 rounded-2xl bg-black/15 border border-white/10">
                <p className="text-xs opacity-70">
                  {t("quiz:participant.finalScore", "Sua pontuação")}
                </p>
                <p className="text-xl font-black tabular-nums">
                  {me.score} pts
                </p>
              </div>
            </div>
          )}

        {(state.status === "LEADERBOARD" ||
          (state.status === "FINISHED" &&
            (!state.podiumState ||
              state.podiumState.ceremonyCompleted ||
              state.podiumState.phase === "finale" ||
              state.podiumState.phase === "celebration_idle"))) &&
          me && (
            <div
              style={{
                backgroundColor: "var(--quiz-surface)",
                borderColor: "var(--quiz-surface-border)",
              }}
              className="p-7 rounded-3xl border text-center space-y-5"
            >
              {state.status === "FINISHED" &&
                me.rank !== null &&
                me.rank <= 3 && (
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/20 text-amber-300 text-xs font-extrabold uppercase tracking-wider quiz-animate-correct">
                    <Trophy className="w-4 h-4" />
                    {t(
                      "quiz:podium.youMadePodium",
                      "Você subiu ao Pódio! #{{rank}}",
                      { rank: me.rank },
                    )}
                  </div>
                )}
              {state.status === "FINISHED" ? (
                <Award className="w-14 h-14 text-amber-400 mx-auto" />
              ) : (
                <Trophy className="w-14 h-14 text-amber-400 mx-auto" />
              )}
              <div className="space-y-1">
                <h1 className="text-2xl font-black">
                  {state.status === "FINISHED"
                    ? t("quiz:participant.quizFinished", "Quiz finalizado!")
                    : t(
                        "quiz:participant.partialLeaderboard",
                        "Placar parcial",
                      )}
                </h1>
                <p className="text-sm opacity-75">
                  {t(
                    "quiz:participant.checkPerformance",
                    "Confira seu desempenho",
                  )}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-black/15 border border-white/10">
                  <p className="text-xs opacity-70">
                    {t("quiz:participant.finalScore", "Pontuação")}
                  </p>
                  <p className="text-xl font-black tabular-nums">{me.score}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-black/15 border border-white/10">
                  <p className="text-xs opacity-70">
                    {t("quiz:participant.rank", "Posição")}
                  </p>
                  <p className="text-xl font-black tabular-nums">
                    {me.rank !== null ? `#${me.rank}` : "—"}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-black/15 border border-white/10">
                  <p className="text-xs opacity-70">
                    {t("quiz:participant.correctCount", "Acertos")}
                  </p>
                  <p className="text-xl font-black text-emerald-400 tabular-nums">
                    {me.correctCount}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-black/15 border border-white/10">
                  <p className="text-xs opacity-70">
                    {t("quiz:participant.wrongCount", "Erros")}
                  </p>
                  <p className="text-xl font-black text-rose-400 tabular-nums">
                    {me.wrongCount}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-black/15 border border-white/10 text-sm font-semibold">
                {t("quiz:participant.accuracy", "Aproveitamento:")}{" "}
                <strong className="tabular-nums">{accuracyPct}%</strong>
              </div>
            </div>
          )}

        {/* 8. CANCELLED */}
        {state.status === "CANCELLED" && (
          <div
            style={{
              backgroundColor: "var(--quiz-surface)",
              borderColor: "var(--quiz-surface-border)",
            }}
            className="p-7 rounded-3xl border text-center space-y-2"
          >
            <h1 className="text-2xl font-extrabold">
              {t("quiz:participant.sessionEnded", "Sessão encerrada")}
            </h1>
            <p className="text-sm opacity-75">
              {t(
                "quiz:participant.hostEnded",
                "O apresentador encerrou este quiz.",
              )}
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
