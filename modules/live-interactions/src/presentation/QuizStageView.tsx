import type { QuizPublicStateV2 } from "@meetstack/contracts";
import {
  Button,
  ErrorState,
  LoadingState,
  StatusBadge,
  usePublicOrigin,
} from "@meetstack/ui";
import confetti from "canvas-confetti";
import {
  Maximize2,
  Minimize2,
  Radio,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { QuizStageCanvas } from "./QuizStageCanvas.js";
import { quizApi } from "./quiz-client.js";
import "./quiz-motion.css";
import { resolveQuizThemeStyle } from "./quiz-themes.js";
import { StageAudioEngine } from "./stage-audio-engine.js";
import { useQuizRealtime } from "./useQuizRealtime.js";

export interface QuizStageViewProps {
  code?: string;
  joinCode?: string;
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
        {error ? (
          <ErrorState title={error} />
        ) : (
          <LoadingState
            label={t("quiz:stage.loading", "Carregando telão do quiz...")}
          />
        )}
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
            <Button
              variant="ghost"
              type="button"
              onClick={() => void handleUnlockAudio()}
              style={{
                backgroundColor: "var(--quiz-surface)",
                borderColor: "var(--quiz-surface-border)",
              }}
              className="h-auto items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity"
              aria-label={t("quiz:stage.enableAudio", "Ativar som")}
            >
              <Volume2 className="w-4 h-4" style={{ color: accentColor }} />
              <span className="hidden sm:inline">
                {t("quiz:stage.enableAudio", "Ativar som")}
              </span>
            </Button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <Button
                variant="ghost"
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
                className="h-auto p-2 rounded-full border hover:opacity-90 transition-opacity"
              >
                {audioStatus.muted || !audioStatus.audioLeader ? (
                  <VolumeX className="w-4 h-4 text-amber-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                )}
              </Button>
              <Button
                variant="ghost"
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
                className={`h-auto hidden lg:items-center gap-1 px-2.5 py-1.5 rounded-full border text-xs font-medium ${
                  audioStatus.audioLeader ? "text-emerald-400" : "opacity-60"
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                {audioStatus.audioLeader
                  ? "Áudio principal"
                  : "Áudio secundário"}
              </Button>
            </div>
          )}

          <StatusBadge
            status={connected ? "online" : "connecting"}
            label={
              connected
                ? t("quiz:participant.connected", "Conectado")
                : t("quiz:participant.reconnecting", "Reconectando")
            }
            className="p-2 [&>span:last-child]:sr-only sm:[&>span:last-child]:not-sr-only"
          />

          <Button
            variant="ghost"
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
            className="h-auto p-2 rounded-full border hover:opacity-90 transition-opacity"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </Button>
        </div>
      </header>

      {/* Main 16:9 Stage Canvas */}
      <QuizStageCanvas
        state={state}
        joinUrl={joinUrl}
        accentColor={accentColor}
        remainingSeconds={remainingSeconds}
        question={question}
        participationPct={participationPct}
        totalAnswers={totalAnswers}
        topN={topN}
        motionAttr={motionAttr}
      />

      {/* Subtle Broadcast Footer */}
      <footer className="flex items-center justify-between text-xs opacity-60 shrink-0">
        <span>MeetStack Live Quiz 2.0</span>
        <span className="tabular-nums">#{state.joinCode}</span>
      </footer>
    </div>
  );
}
