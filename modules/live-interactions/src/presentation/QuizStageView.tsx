import "./quiz-motion.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import confetti from "canvas-confetti";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Radio,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { SessionQRCode } from "@meetstack/ui";
import type { QuizPublicStateV2 } from "@meetstack/contracts";
import { usePublicOrigin } from "./usePublicOrigin.js";
import { quizApi } from "./quiz-client.js";
import { useQuizRealtime } from "./useQuizRealtime.js";
import { getAnswerStyle, resolveQuizThemeStyle } from "./quiz-themes.js";
import { StageAudioEngine } from "./stage-audio-engine.js";
import { CinematicPodium } from "./podium/CinematicPodium.js";

export interface QuizStageViewProps {
  code?: string;
  joinCode?: string;
}

function CountdownRing({
  remainingSeconds,
  totalSeconds,
  urgent,
  accentColor,
}: {
  remainingSeconds: number;
  totalSeconds: number;
  urgent: boolean;
  accentColor: string;
}) {
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const ratio =
    totalSeconds > 0
      ? Math.max(0, Math.min(1, remainingSeconds / totalSeconds))
      : 0;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div
      className={`relative inline-flex items-center justify-center w-24 h-24 shrink-0 ${
        urgent ? "quiz-animate-pulse-warning" : ""
      }`}
      aria-label={`${remainingSeconds}s`}
    >
      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 88 88">
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="7"
        />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke={urgent ? "#ef4444" : accentColor}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 220ms linear" }}
        />
      </svg>
      <span
        className={`absolute text-2xl font-extrabold tabular-nums ${
          urgent ? "text-red-400" : ""
        }`}
      >
        {remainingSeconds}
      </span>
    </div>
  );
}

export function QuizStageView({ code, joinCode }: QuizStageViewProps) {
  const { t } = useTranslation(["quiz", "common"]);
  const effectiveCode = (code ?? joinCode ?? "").trim();
  const [state, setState] = useState<QuizPublicStateV2 | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<StageAudioEngine | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const prevPodiumPhaseRef = useRef<string | null>(null);
  const prevQuestionIdxRef = useRef<number>(-1);
  const prevCountdownSecRef = useRef<number | null>(null);
  const prevParticipantCountRef = useRef<number>(0);
  const confettiFiredRef = useRef<boolean>(false);

  const [audioStatus, setAudioStatus] = useState({
    unlocked: false,
    blocked: false,
    muted: false,
    audioLeader: true,
    active: false,
    musicVolume: 0.5,
  });

  // Lazily create StageAudioEngine ONLY in Stage view
  useEffect(() => {
    const engine = new StageAudioEngine();
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  const applyState = useCallback((next: QuizPublicStateV2) => {
    setState(next);
    setClockOffsetMs(next.serverNow - Date.now());
    setError(null);
  }, []);

  const fetchByCodeOrId = useCallback(async () => {
    if (!effectiveCode) {
      throw new Error("Código de sessão ausente.");
    }
    const next = state?.sessionId
      ? await quizApi.getPublicState(state.sessionId)
      : await quizApi.getPublicByCode(effectiveCode);
    applyState(next);
    return next;
  }, [effectiveCode, state?.sessionId, applyState]);

  useEffect(() => {
    if (!effectiveCode) return;
    void quizApi
      .getPublicByCode(effectiveCode)
      .then(applyState)
      .catch((err: unknown) => {
        setError(
          err instanceof Error
            ? err.message
            : t("quiz:stage.connectError", "Erro ao conectar ao telão."),
        );
      });
  }, [effectiveCode, applyState, t]);

  const { connected, emitStageAudioStatus } =
    useQuizRealtime<QuizPublicStateV2>({
      sessionId: state?.sessionId ?? null,
      role: "screen",
      enabled: Boolean(state?.sessionId),
      onState: applyState,
      fallbackFetch: fetchByCodeOrId,
    });

  // Sync quiz audio settings into StageAudioEngine
  useEffect(() => {
    const engine = audioRef.current;
    if (!engine || !state?.settings.audio) return;
    engine.updateSettings(state.settings.audio);
    const s = engine.getStatus();
    setAudioStatus({
      unlocked: s.unlocked,
      blocked: s.blocked,
      muted: s.muted,
      audioLeader: s.audioLeader,
      active: s.active,
      musicVolume: s.musicVolume,
    });
    emitStageAudioStatus(s.active);
  }, [state?.settings.audio, emitStageAudioStatus]);

  // Smooth local clock tick for timer rendering
  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 150);
    return () => window.clearInterval(tick);
  }, []);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      /* ignore fullscreen errors */
    }
  };

  const handleUnlockAudio = async () => {
    const engine = audioRef.current;
    if (!engine) return;
    engine.updateSettings({ enabled: true });
    const ok = await engine.unlock();
    const s = engine.getStatus();
    setAudioStatus({
      unlocked: s.unlocked,
      blocked: s.blocked,
      muted: s.muted,
      audioLeader: s.audioLeader,
      active: s.active,
      musicVolume: s.musicVolume,
    });
    emitStageAudioStatus(s.active);
    if (ok && state) {
      if (state.status === "LOBBY") engine.startBgm("lobby");
      else if (state.status === "QUESTION_ACTIVE") engine.startBgm("question");
      else if (state.status === "FINISHED") engine.startBgm("celebration");
    }
  };

  const handleToggleMute = () => {
    const engine = audioRef.current;
    if (!engine) return;
    const nextMuted = !audioStatus.muted;
    engine.setMuted(nextMuted);
    const s = engine.getStatus();
    setAudioStatus({
      unlocked: s.unlocked,
      blocked: s.blocked,
      muted: s.muted,
      audioLeader: s.audioLeader,
      active: s.active,
      musicVolume: s.musicVolume,
    });
    emitStageAudioStatus(s.active);
  };

  const handleToggleAudioLeader = () => {
    const engine = audioRef.current;
    if (!engine) return;
    const nextLeader = !audioStatus.audioLeader;
    engine.setAudioLeader(nextLeader);
    const s = engine.getStatus();
    setAudioStatus({
      unlocked: s.unlocked,
      blocked: s.blocked,
      muted: s.muted,
      audioLeader: s.audioLeader,
      active: s.active,
      musicVolume: s.musicVolume,
    });
    emitStageAudioStatus(s.active);
  };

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

  // React to authoritative state transitions for Stage Audio & Confetti
  useEffect(() => {
    if (!state) return;
    const engine = audioRef.current;
    const prevStatus = prevStatusRef.current;
    const statusChanged =
      prevStatus !== state.status ||
      prevQuestionIdxRef.current !== state.currentItemIndex;

    if (statusChanged && engine) {
      const key = `${state.status}:${state.currentItemIndex}:${state.stateVersion}`;
      switch (state.status) {
        case "LOBBY":
          engine.playEvent("lobby_enter", key);
          break;
        case "QUESTION_READY":
        case "COUNTDOWN":
        case "ROUND_TRANSITION":
          engine.playEvent("question_intro", key);
          break;
        case "QUESTION_ACTIVE":
          engine.playEvent("question_start", key);
          break;
        case "QUESTION_PAUSED":
          engine.stopBgm();
          break;
        case "QUESTION_CLOSED":
          engine.playEvent("question_timeout", key);
          break;
        case "ANSWER_REVEALED":
          engine.playEvent("answer_reveal", key);
          break;
        case "LEADERBOARD":
          engine.playEvent("leaderboard_enter", key);
          break;
        case "FINISHED":
          if (!state.podiumState) {
            engine.playEvent("podium_reveal", key);
          }
          break;
        case "CANCELLED":
        case "INTERRUPTED":
          engine.playEvent("session_complete", key);
          break;
      }
    }

    // Podium Ceremony Phase Audio Choreography (only on fresh transitions)
    const currentPodiumPhase =
      state.status === "FINISHED" ? (state.podiumState?.phase ?? null) : null;
    const isArcadePodium = state.settings.podium?.style === "arcade";
    if (
      engine &&
      state.settings.podium?.sound !== false &&
      currentPodiumPhase &&
      currentPodiumPhase !== prevPodiumPhaseRef.current
    ) {
      const pKey = `podium:${currentPodiumPhase}:${state.stateVersion}`;
      const audioOpts = isArcadePodium ? { retro: true } : undefined;
      switch (currentPodiumPhase) {
        case "intro":
          engine.playEvent("podium_intro", pKey, audioOpts);
          break;
        case "bronze":
          engine.playEvent("bronze_reveal", pKey, audioOpts);
          break;
        case "silver":
          engine.playEvent("silver_reveal", pKey, audioOpts);
          break;
        case "champion_suspense":
          engine.playEvent("champion_suspense", pKey, audioOpts);
          break;
        case "champion":
          engine.playEvent("champion_reveal", pKey, audioOpts);
          break;
        case "finale":
          engine.playEvent("celebration", pKey, audioOpts);
          break;
        case "celebration_idle":
          engine.playEvent("podium_idle", pKey, audioOpts);
          break;
      }
    } else if (
      engine &&
      !currentPodiumPhase &&
      prevPodiumPhaseRef.current !== null
    ) {
      engine.playEvent("podium_exit", `podium:exit:${state.stateVersion}`);
    }
    prevPodiumPhaseRef.current = currentPodiumPhase;

    // Gentle participant join chime in Lobby only
    if (
      engine &&
      state.status === "LOBBY" &&
      prevParticipantCountRef.current > 0 &&
      state.participantCount > prevParticipantCountRef.current
    ) {
      engine.playEvent("participant_join", `join:${state.participantCount}`);
    }
    prevParticipantCountRef.current = state.participantCount;

    // Confetti ONLY on Champion reveal (not prematurely during suspense!)
    const shouldFireConfetti =
      state.status === "FINISHED" &&
      (currentPodiumPhase === "champion" ||
        currentPodiumPhase === "finale" ||
        (!state.podiumState && state.podium.length > 0));
    if (
      shouldFireConfetti &&
      !confettiFiredRef.current &&
      state.settings.enableConfetti !== false &&
      state.settings.podium?.confetti !== false &&
      !state.settings.reducedMotion &&
      state.settings.motionIntensity !== "reduced"
    ) {
      confettiFiredRef.current = true;
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (!prefersReduced) {
        void confetti({
          particleCount: 110,
          spread: 85,
          origin: { y: 0.62 },
        });
      }
    }
    if (
      state.status !== "FINISHED" ||
      currentPodiumPhase === "intro" ||
      currentPodiumPhase === "idle"
    ) {
      confettiFiredRef.current = false;
    }

    prevStatusRef.current = state.status;
    prevQuestionIdxRef.current = state.currentItemIndex;
  }, [state]);

  // Countdown tick & final 5s warning audio
  useEffect(() => {
    const engine = audioRef.current;
    if (!engine || !state || remainingSeconds === null) return;
    if (remainingSeconds === prevCountdownSecRef.current) return;
    prevCountdownSecRef.current = remainingSeconds;

    if (state.status === "COUNTDOWN" && remainingSeconds > 0) {
      engine.playEvent("countdown_tick", `cd:${remainingSeconds}`);
    } else if (
      state.status === "QUESTION_ACTIVE" &&
      remainingSeconds > 0 &&
      remainingSeconds <= 5
    ) {
      engine.playEvent("countdown_warning", `warn:${remainingSeconds}`);
    }
  }, [state, remainingSeconds]);

  const publicOrigin = usePublicOrigin();

  if (!state) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-8 text-center">
        <div className="w-12 h-12 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin mb-4" />
        <p className="text-lg opacity-80">
          {error ?? t("quiz:stage.loading", "Carregando telão do quiz...")}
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

  const joinUrl = publicOrigin
    ? `${publicOrigin}/interactions/session/${state.joinCode}`
    : typeof window !== "undefined"
      ? `${window.location.origin}/interactions/session/${state.joinCode}`
      : "";

  const question = state.publicQuestion;
  const totalAnswers = state.answerCount;
  const topN = state.settings.leaderboardTopN || 10;
  const accentColor = state.settings.accentColor || "#356C58";
  const participationPct =
    state.connectedCount > 0
      ? Math.min(
          100,
          Math.round((state.answerCount / state.connectedCount) * 100),
        )
      : 0;

  return (
    <div
      ref={containerRef}
      style={themeStyle}
      data-quiz-theme={state.settings.visualTheme ?? "classic"}
      data-motion={motionAttr}
      className="min-h-screen flex flex-col justify-between px-6 py-5 sm:px-10 sm:py-7 select-none overflow-x-hidden"
    >
      {/* Top Broadcast Header */}
      <header className="flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3.5 min-w-0">
          {state.settings.eventLogoUrl && (
            <img
              src={state.settings.eventLogoUrl}
              alt=""
              className="h-10 w-auto object-contain rounded-lg"
            />
          )}
          <div className="min-w-0">
            <h2 className="text-lg sm:text-2xl font-bold tracking-tight truncate">
              {state.quizTitle}
            </h2>
            {state.currentRound && (
              <p className="text-xs sm:text-sm opacity-75 truncate">
                {state.currentRound.title}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div
            style={{
              backgroundColor: "var(--quiz-surface)",
              borderColor: "var(--quiz-surface-border)",
            }}
            className="px-3.5 py-1.5 rounded-full border text-sm sm:text-base font-semibold inline-flex items-center gap-2 tabular-nums"
          >
            <Users className="w-4 h-4" style={{ color: accentColor }} />
            <span>{state.participantCount}</span>
          </div>

          <div
            style={{
              backgroundColor: "var(--quiz-surface)",
              borderColor: "var(--quiz-surface-border)",
            }}
            className="px-3.5 py-1.5 rounded-full border text-sm sm:text-base font-bold tracking-wider tabular-nums"
          >
            #{state.joinCode}
          </div>

          {/* Stage Audio Controls (Exclusive to Stage) */}
          {!audioStatus.unlocked ? (
            <button
              type="button"
              onClick={() => void handleUnlockAudio()}
              style={{
                backgroundColor: "var(--quiz-surface)",
                borderColor: "var(--quiz-surface-border)",
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity"
              aria-label={t("quiz:stage.enableAudio", "Ativar som")}
            >
              <Volume2 className="w-4 h-4" style={{ color: accentColor }} />
              <span className="hidden sm:inline">
                {t("quiz:stage.enableAudio", "Ativar som")}
              </span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleMute}
                style={{
                  backgroundColor: "var(--quiz-surface)",
                  borderColor: "var(--quiz-surface-border)",
                }}
                aria-label={
                  audioStatus.muted
                    ? t("quiz:stage.unmute", "Ativar áudio")
                    : t("quiz:stage.mute", "Silenciar áudio")
                }
                className="p-2 rounded-full border hover:opacity-90 transition-opacity"
              >
                {audioStatus.muted || !audioStatus.audioLeader ? (
                  <VolumeX className="w-4 h-4 text-amber-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                )}
              </button>
              <button
                type="button"
                onClick={handleToggleAudioLeader}
                title={t(
                  "quiz:stage.audioLeaderHint",
                  "Definir este telão como responsável pelo áudio",
                )}
                style={{
                  backgroundColor: "var(--quiz-surface)",
                  borderColor: "var(--quiz-surface-border)",
                }}
                className={`hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-xs font-medium ${
                  audioStatus.audioLeader ? "text-emerald-400" : "opacity-60"
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                {audioStatus.audioLeader
                  ? "Áudio principal"
                  : "Áudio secundário"}
              </button>
            </div>
          )}

          <span
            aria-label={connected ? "Conectado" : "Reconectando"}
            style={{
              backgroundColor: "var(--quiz-surface)",
              borderColor: "var(--quiz-surface-border)",
            }}
            className="p-2 rounded-full border"
          >
            {connected ? (
              <Wifi className="w-4 h-4 text-emerald-400" />
            ) : (
              <WifiOff className="w-4 h-4 text-red-400" />
            )}
          </span>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            style={{
              backgroundColor: "var(--quiz-surface)",
              borderColor: "var(--quiz-surface-border)",
            }}
            aria-label={
              isFullscreen
                ? t("quiz:stage.exitFullscreen", "Sair da tela cheia")
                : t("quiz:stage.fullscreen", "Tela cheia")
            }
            className="p-2 rounded-full border hover:opacity-90 transition-opacity"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main 16:9 Stage Canvas */}
      <main
        key={`${state.status}-${state.currentItemIndex}`}
        className="my-auto py-6 max-w-6xl w-full mx-auto quiz-animate-slide-up"
      >
        {/* 1. LOBBY */}
        {(state.status === "CREATED" || state.status === "LOBBY") && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 flex flex-col items-center">
              <div className="p-4 rounded-3xl bg-white shadow-2xl">
                <SessionQRCode
                  sessionCode={state.joinCode}
                  customUrl={joinUrl}
                  size="lg"
                  showCode={false}
                  showCopy={false}
                  showStatus={false}
                  theme="projector"
                />
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold uppercase tracking-widest bg-white/10">
                <Sparkles className="w-4 h-4" style={{ color: accentColor }} />
                {t(
                  "quiz:stage.joinPrompt",
                  "Escaneie o QR Code ou use o código",
                )}
              </div>

              <h1
                className="font-black tracking-[0.18em] tabular-nums leading-none"
                style={{ fontSize: "clamp(3rem, 7vw, 6rem)" }}
              >
                {state.joinCode}
              </h1>

              <p className="text-base sm:text-xl opacity-80 break-all font-medium">
                {joinUrl}
              </p>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-2">
                <div
                  style={{
                    backgroundColor: "var(--quiz-surface)",
                    borderColor: "var(--quiz-surface-border)",
                  }}
                  className="px-6 py-4 rounded-2xl border inline-flex items-center gap-4"
                >
                  <Users className="w-8 h-8" style={{ color: accentColor }} />
                  <div className="text-left">
                    <div className="text-3xl font-extrabold tabular-nums">
                      {state.participantCount}
                    </div>
                    <div className="text-xs uppercase tracking-wider opacity-70">
                      {t(
                        "quiz:lobby.participantsConnected",
                        "Participantes na sala",
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {state.settings.instructions && (
                <div
                  style={{
                    backgroundColor: "var(--quiz-surface)",
                    borderColor: "var(--quiz-surface-border)",
                  }}
                  className="p-4 rounded-2xl border text-base opacity-85"
                >
                  {state.settings.instructions}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. QUESTION INTRO / COUNTDOWN */}
        {(state.status === "QUESTION_READY" ||
          state.status === "COUNTDOWN" ||
          state.status === "ROUND_TRANSITION") && (
          <div className="flex flex-col items-center text-center space-y-6 py-8">
            <span
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-base font-bold"
              style={{
                backgroundColor: accentColor,
                color: "#ffffff",
              }}
            >
              <Sparkles className="w-5 h-5" />
              {state.status === "ROUND_TRANSITION"
                ? t("quiz:stage.newRound", "Nova rodada")
                : t(
                    "quiz:stage.questionOf",
                    "Pergunta {{current}} de {{total}}",
                    {
                      current: state.currentScorableNumber,
                      total: state.totalScorableQuestions,
                    },
                  )}
            </span>

            {state.status === "COUNTDOWN" && remainingSeconds !== null ? (
              <div
                key={remainingSeconds}
                className="w-40 h-40 rounded-full flex items-center justify-center text-7xl font-black tabular-nums shadow-2xl quiz-animate-countdown"
                style={{
                  backgroundColor: "var(--quiz-surface)",
                  border: `4px solid ${accentColor}`,
                }}
              >
                {Math.max(1, remainingSeconds)}
              </div>
            ) : (
              <h1
                className="font-extrabold tracking-tight"
                style={{ fontSize: "clamp(2.5rem, 6vw, 4.75rem)" }}
              >
                {state.status === "ROUND_TRANSITION" && state.currentRound
                  ? state.currentRound.title
                  : t("quiz:stage.getReady", "Prepare-se!")}
              </h1>
            )}

            {question && state.status !== "ROUND_TRANSITION" && (
              <p className="text-lg sm:text-2xl opacity-80 font-medium">
                {t("quiz:stage.maxPointsBanner", "Valendo até {{pts}} pontos", {
                  pts: Math.round(
                    question.maxPoints * question.scoreMultiplier,
                  ),
                })}
              </p>
            )}
          </div>
        )}

        {/* 3. QUESTION OPEN / PAUSED */}
        {(state.status === "QUESTION_ACTIVE" ||
          state.status === "QUESTION_PAUSED") &&
          question && (
            <div className="space-y-7">
              {state.settings.showProgress !== false &&
                state.totalScorableQuestions > 0 && (
                  <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.round(
                          (state.currentScorableNumber /
                            state.totalScorableQuestions) *
                            100,
                        )}%`,
                        backgroundColor: accentColor,
                      }}
                    />
                  </div>
                )}

              <div className="flex items-center justify-between gap-6">
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      style={{
                        backgroundColor: "var(--quiz-surface)",
                        borderColor: "var(--quiz-surface-border)",
                      }}
                      className="px-4 py-1 rounded-full border text-sm font-semibold"
                    >
                      {t(
                        "quiz:stage.questionOf",
                        "Pergunta {{current}} de {{total}}",
                        {
                          current: state.currentScorableNumber,
                          total: state.totalScorableQuestions,
                        },
                      )}
                    </span>
                    {state.status === "QUESTION_PAUSED" && (
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-500/20 text-amber-300 text-sm font-bold">
                        <Pause className="w-4 h-4" />
                        {t("quiz:stage.paused", "Pausado")}
                      </span>
                    )}
                    <span
                      style={{
                        backgroundColor: "var(--quiz-surface)",
                        borderColor: "var(--quiz-surface-border)",
                      }}
                      className="px-4 py-1 rounded-full border text-sm font-semibold tabular-nums"
                    >
                      {state.answerCount}/
                      {state.connectedCount || state.participantCount}{" "}
                      {t("quiz:stage.answered", "responderam")} (
                      {participationPct}%)
                    </span>
                  </div>

                  <h1
                    className="font-extrabold leading-tight tracking-tight"
                    style={{ fontSize: "clamp(1.75rem, 3.6vw, 3.35rem)" }}
                  >
                    {question.title}
                  </h1>
                </div>

                {remainingSeconds !== null && (
                  <CountdownRing
                    remainingSeconds={remainingSeconds}
                    totalSeconds={question.timeLimitSeconds ?? 30}
                    urgent={
                      remainingSeconds <= 5 &&
                      state.status === "QUESTION_ACTIVE"
                    }
                    accentColor={accentColor}
                  />
                )}
              </div>

              {state.settings.showImages && question.imageUrl && (
                <div className="flex justify-center">
                  <img
                    src={question.imageUrl}
                    alt={question.title}
                    className="max-h-64 rounded-2xl border border-white/15 object-contain shadow-xl"
                  />
                </div>
              )}

              {question.type !== "type_answer" ? (
                <div
                  className={`grid gap-4 ${
                    question.options.length <= 2
                      ? "grid-cols-1 sm:grid-cols-2"
                      : question.options.length <= 4
                        ? "grid-cols-1 sm:grid-cols-2"
                        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                  }`}
                >
                  {question.options.map((opt, idx) => {
                    const style = getAnswerStyle(idx);
                    return (
                      <div
                        key={opt.id}
                        style={{
                          backgroundColor: style.bg,
                          color: style.text,
                          animationDelay: `${idx * 60}ms`,
                          borderRadius: "var(--quiz-radius)",
                        }}
                        className="p-5 sm:p-6 shadow-xl flex items-center gap-4 text-left quiz-animate-option"
                      >
                        <span
                          className="w-12 h-12 rounded-xl bg-black/20 font-black text-2xl flex items-center justify-center shrink-0"
                          aria-hidden="true"
                        >
                          {style.shape}
                        </span>
                        <span className="text-xl sm:text-2xl font-bold leading-snug">
                          {opt.content}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div
                  style={{
                    backgroundColor: "var(--quiz-surface)",
                    borderColor: "var(--quiz-surface-border)",
                  }}
                  className="p-8 rounded-3xl border text-center text-2xl font-semibold opacity-90"
                >
                  {t(
                    "quiz:stage.sendFromPhone",
                    "Digite e envie sua resposta pelo celular!",
                  )}
                </div>
              )}
            </div>
          )}

        {/* 4. QUESTION CLOSED */}
        {state.status === "QUESTION_CLOSED" && (
          <div className="flex flex-col items-center text-center space-y-6 py-10">
            <div className="w-24 h-24 rounded-3xl bg-amber-500/20 text-amber-400 flex items-center justify-center shadow-xl">
              <Clock className="w-12 h-12" />
            </div>
            <h1
              className="font-black tracking-tight"
              style={{ fontSize: "clamp(2.5rem, 5vw, 4.5rem)" }}
            >
              {t("quiz:stage.timesUp", "Tempo encerrado!")}
            </h1>
            <p className="text-2xl opacity-80 tabular-nums font-semibold">
              {state.answerCount}{" "}
              {state.answerCount === 1
                ? t("quiz:stage.answerReceivedSingular", "resposta recebida")
                : t("quiz:stage.answerReceivedPlural", "respostas recebidas")}
            </p>
          </div>
        )}

        {/* 5. ANSWER REVEAL */}
        {state.status === "ANSWER_REVEALED" && question && (
          <div className="space-y-6">
            <div className="space-y-1.5">
              <span
                className="inline-flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider"
                style={{ color: accentColor }}
              >
                <CheckCircle2 className="w-4 h-4" />
                {t("quiz:stage.answerRevealed", "Resposta revelada")}
              </span>
              <h1
                className="font-extrabold leading-tight"
                style={{ fontSize: "clamp(1.6rem, 3.2vw, 2.85rem)" }}
              >
                {question.title}
              </h1>
            </div>

            {question.type !== "type_answer" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {question.options.map((opt, idx) => {
                  const style = getAnswerStyle(idx);
                  const isCorrect =
                    state.revealedCorrectOptionIds?.includes(opt.id) ?? false;
                  const count = state.optionCounts?.[opt.id] ?? 0;
                  const pct =
                    totalAnswers > 0
                      ? Math.round((count / totalAnswers) * 100)
                      : 0;

                  return (
                    <div
                      key={opt.id}
                      style={{
                        backgroundColor: isCorrect
                          ? "rgba(16, 185, 129, 0.22)"
                          : "var(--quiz-surface)",
                        borderColor: isCorrect
                          ? "#10b981"
                          : "var(--quiz-surface-border)",
                        borderRadius: "var(--quiz-radius)",
                      }}
                      className={`p-5 border-2 relative overflow-hidden transition-all ${
                        isCorrect
                          ? "ring-2 ring-emerald-400/50 quiz-animate-correct"
                          : "opacity-55"
                      }`}
                    >
                      <div
                        className="absolute inset-y-0 left-0 transition-all duration-700"
                        style={{
                          width: `${Math.min(100, pct)}%`,
                          backgroundColor: isCorrect
                            ? "rgba(16, 185, 129, 0.28)"
                            : style.bgSoft,
                        }}
                      />
                      <div className="relative flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span
                            style={{
                              backgroundColor: style.bg,
                              color: style.text,
                            }}
                            className="w-10 h-10 rounded-xl font-black text-lg flex items-center justify-center shrink-0"
                          >
                            {style.shape}
                          </span>
                          <span className="text-lg sm:text-xl font-bold truncate">
                            {opt.content}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                          {isCorrect && (
                            <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                          )}
                          <span className="text-lg font-extrabold">
                            {count} ({pct}%)
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                style={{
                  backgroundColor: "var(--quiz-surface)",
                  borderColor: "var(--quiz-surface-border)",
                }}
                className="p-6 rounded-2xl border space-y-3"
              >
                <p className="text-sm font-semibold opacity-75">
                  {t("quiz:stage.acceptedAnswers", "Respostas aceitas:")}
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {(state.revealedAcceptedAnswers ?? []).map((ans, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xl font-bold"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      {ans}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {state.settings.showExplanationAfterAnswer !== false &&
              state.revealedExplanation && (
                <div
                  style={{
                    backgroundColor: "var(--quiz-surface)",
                    borderColor: "var(--quiz-surface-border)",
                  }}
                  className="p-5 rounded-2xl border text-lg opacity-90"
                >
                  <strong className="opacity-100">
                    {t("quiz:stage.explanation", "Explicação:")}{" "}
                  </strong>
                  {state.revealedExplanation}
                </div>
              )}
          </div>
        )}

        {/* 6. LEADERBOARD */}
        {state.status === "LEADERBOARD" && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex items-center justify-center gap-3">
              <Trophy className="w-10 h-10 text-amber-400" />
              <h1
                className="font-black tracking-tight"
                style={{ fontSize: "clamp(2rem, 4vw, 3.25rem)" }}
              >
                {t("quiz:stage.leaderboard", "Placar")}
              </h1>
            </div>
            <ol className="space-y-3">
              {state.leaderboard.slice(0, topN).map((entry, idx) => (
                <li
                  key={entry.participantId}
                  style={{
                    backgroundColor:
                      entry.rank === 1
                        ? "rgba(245, 158, 11, 0.2)"
                        : "var(--quiz-surface)",
                    borderColor:
                      entry.rank === 1
                        ? "rgba(251, 191, 36, 0.6)"
                        : "var(--quiz-surface-border)",
                    animationDelay: `${idx * 55}ms`,
                  }}
                  className="px-6 py-4 rounded-2xl border flex items-center justify-between gap-4 text-xl font-bold quiz-animate-option"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span
                      className={`w-12 font-black tabular-nums ${
                        entry.rank === 1
                          ? "text-amber-400"
                          : entry.rank === 2
                            ? "text-slate-300"
                            : entry.rank === 3
                              ? "text-amber-600"
                              : "opacity-75"
                      }`}
                    >
                      #{entry.rank}
                    </span>
                    <span className="truncate">{entry.displayName}</span>
                    {entry.rankDelta > 0 ? (
                      <span className="inline-flex items-center text-xs font-bold text-emerald-400 gap-0.5">
                        <ArrowUp className="w-4 h-4" />+{entry.rankDelta}
                      </span>
                    ) : entry.rankDelta < 0 ? (
                      <span className="inline-flex items-center text-xs font-bold text-rose-400 gap-0.5">
                        <ArrowDown className="w-4 h-4" />
                        {entry.rankDelta}
                      </span>
                    ) : (
                      <Minus className="w-4 h-4 opacity-30 shrink-0" />
                    )}
                  </div>
                  <span className="tabular-nums text-2xl font-black">
                    {entry.score.toLocaleString("pt-BR")} pts
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* 7. FINAL PODIUM — Cinematic Podium 3D (Three.js lazy + 2D fallback) */}
        {state.status === "FINISHED" && (
          <div className="space-y-6">
            <CinematicPodium
              phase={state.podiumState?.phase ?? "celebration_idle"}
              revealedRanks={
                state.podiumState?.revealedRanks ??
                state.podium.map((e) => e.rank)
              }
              availableRanks={
                state.podiumState?.availableRanks ??
                state.podium.map((e) => e.rank)
              }
              podium={state.podium}
              totalParticipants={
                state.podiumState?.totalParticipants ?? state.participantCount
              }
              settings={
                state.settings.podium ?? {
                  enabled: true,
                  style: "awards",
                  durationSeconds: 20,
                  camera: true,
                  confetti: true,
                  particles: true,
                  trophy: true,
                  sound: true,
                  reveal: "auto",
                  quality: "auto",
                  effectsIntensity: "high",
                }
              }
              accentColor={accentColor}
              reducedMotion={motionAttr === "reduced"}
            />

            {state.leaderboard.length > 3 &&
              (state.podiumState?.ceremonyCompleted ||
                state.podiumState?.phase === "finale" ||
                state.podiumState?.phase === "celebration_idle") && (
                <ol className="max-w-3xl mx-auto space-y-2">
                  {state.leaderboard.slice(3, topN).map((entry) => (
                    <li
                      key={entry.participantId}
                      style={{
                        backgroundColor: "var(--quiz-surface)",
                        borderColor: "var(--quiz-surface-border)",
                      }}
                      className="px-5 py-3 rounded-xl border flex items-center justify-between text-base font-semibold"
                    >
                      <span className="flex items-center gap-3">
                        <span className="opacity-70 tabular-nums">
                          #{entry.rank}
                        </span>
                        <span>{entry.displayName}</span>
                      </span>
                      <span className="tabular-nums font-bold">
                        {entry.score.toLocaleString("pt-BR")} pts
                      </span>
                    </li>
                  ))}
                </ol>
              )}
          </div>
        )}

        {/* CANCELLED / INTERRUPTED */}
        {(state.status === "CANCELLED" || state.status === "INTERRUPTED") && (
          <div className="text-center space-y-3 py-10">
            <h1 className="text-4xl font-bold">
              {state.status === "INTERRUPTED"
                ? t(
                    "quiz:stage.sessionInterrupted",
                    "Sessão temporariamente pausada",
                  )
                : t("quiz:stage.sessionEnded", "Sessão encerrada")}
            </h1>
            <p className="text-lg opacity-75">
              {state.status === "INTERRUPTED"
                ? t(
                    "quiz:stage.waitingHostReconnect",
                    "Aguardando o apresentador retomar a sessão.",
                  )
                : t(
                    "quiz:stage.hostEndedSession",
                    "O apresentador encerrou esta sessão de quiz.",
                  )}
            </p>
          </div>
        )}
      </main>

      {/* Subtle Broadcast Footer */}
      <footer className="flex items-center justify-between text-xs opacity-60 shrink-0">
        <span>MeetStack Live Quiz 2.0</span>
        <span className="tabular-nums">#{state.joinCode}</span>
      </footer>
    </div>
  );
}
