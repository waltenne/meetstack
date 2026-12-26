import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { Badge, Button, SessionQRCode, usePublicOrigin } from "@meetstack/ui";
import { createSerializedPoller } from "@meetstack/realtime";
import type { RaceSessionPublicState } from "@meetstack/contracts";
import { MASCOT_CATALOG, PALETTE_PRESETS } from "../engine/mascot-registry.js";
import { TRACK_CATALOG } from "../engine/track-engine.js";
import { retroAudio } from "../engine/audio-engine.js";
import { MascotRacerRenderer } from "../renderer/MascotRacerRenderer.js";
import { PixelMascotSprite } from "./PixelMascotSprite.js";

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

import { useTranslation } from "react-i18next";

export function MascotRacerStageView({ code }: { code: string }) {
  const { t } = useTranslation(["mascotRacer", "common"]);
  const { origin: publicOrigin } = usePublicOrigin();
  const [state, setState] = useState<RaceSessionPublicState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastStatusRef = useRef<string | null>(null);

  const fetchState = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch(
          `/api/mascot-racer/sessions/${encodeURIComponent(code)}/public`,
          { signal },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as RaceSessionPublicState;
        if (!signal?.aborted) {
          setState(data);
          setError(null);
        }
      } catch (err) {
        if (
          err &&
          typeof err === "object" &&
          (err as { name?: unknown }).name === "AbortError"
        ) {
          return;
        }
        if (!signal?.aborted) {
          setError(t("mascotRacer:sessionNotFound", "Sessão não encontrada."));
        }
      }
    },
    [code, t],
  );

  useEffect(() => {
    const poller = createSerializedPoller(
      async (signal) => {
        await fetchState(signal);
      },
      { intervalMs: 1000, maxBackoffMs: 5000 },
    );
    poller.start();
    return () => poller.stop();
  }, [fetchState]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!state) return;
    retroAudio.setMuted(!state.config.soundEffects);

    if (lastStatusRef.current !== state.status) {
      if (state.status === "countdown") {
        retroAudio.playCountdownBeep();
      } else if (state.status === "racing") {
        retroAudio.playStartHorn();
      } else if (state.status === "revealed") {
        retroAudio.playVictoryFanfare();
      }
      lastStatusRef.current = state.status;
    }
  }, [state]);

  const toggleFullscreen = async () => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  if (!state) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <Trophy className="w-10 h-10 text-muted-foreground mx-auto" />
          <p className="text-sm text-muted-foreground">
            {error ??
              t("mascotRacer:loadingStage", "Carregando telão da corrida...")}
          </p>
        </div>
      </div>
    );
  }

  const trackMeta =
    TRACK_CATALOG[state.config.trackId] ?? TRACK_CATALOG.countryside;
  const joinOrigin =
    publicOrigin ||
    (typeof window !== "undefined" ? window.location.origin : "");
  const joinUrl = joinOrigin
    ? `${joinOrigin}/racer/join/${state.code}`
    : `/racer/join/${state.code}`;

  const readyCount =
    (state.readiness?.ready ?? 0) + (state.readiness?.autoReady ?? 0);
  const eligibleCount = state.readiness?.eligible ?? state.participantCount;
  const readyPct =
    eligibleCount > 0 ? Math.round((readyCount / eligibleCount) * 100) : 0;

  const selectionRemainingMs = state.selectionExpiresAt
    ? Math.max(0, new Date(state.selectionExpiresAt).getTime() - nowMs)
    : null;
  const raceRemainingMs = state.raceEndsAt
    ? Math.max(0, new Date(state.raceEndsAt).getTime() - nowMs)
    : null;

  const isPrepPhase =
    state.status === "lobby" ||
    state.status === "ready_check" ||
    state.status === "ready_to_start" ||
    state.status === "locked";

  const isRacePhase = state.status === "countdown" || state.status === "racing";

  const isResultsPhase =
    state.status === "revealed" || state.status === "finished";

  return (
    <div
      className="min-h-screen bg-background text-foreground flex flex-col justify-between p-4 sm:p-6 gap-4"
      data-testid="mascot-racer-stage"
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <PixelMascotSprite
              species={state.config.defaultSpecies}
              palette={state.config.defaultPalette}
              animation={isResultsPhase ? "victory" : "idle"}
              size={32}
            />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
              {state.config.title}
            </h1>
            <p className="text-xs text-muted-foreground">
              {t(
                `mascotRacer:scenarios.${state.config.trackId}`,
                trackMeta.namePt,
              )}{" "}
              •{" "}
              {t("mascotRacer:roundNumber", "Rodada #{{number}}", {
                number: state.roundNumber,
              })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {isRacePhase && raceRemainingMs !== null && (
            <Badge
              variant="secondary"
              className="gap-1.5 px-3 py-1.5 text-sm font-mono"
            >
              <Clock className="w-4 h-4 text-primary" />
              <span>{formatClock(raceRemainingMs)}</span>
            </Badge>
          )}
          <Badge variant="secondary" className="gap-1.5 px-3 py-1.5 text-sm">
            <Users className="w-4 h-4 text-primary" />
            <span>
              {state.participantCount}{" "}
              {t("mascotRacer:competitors", "competidores").toLowerCase()}
            </span>
          </Badge>
          <Badge
            variant="outline"
            className="px-3 py-1.5 text-sm font-mono font-bold"
          >
            #{state.code}
          </Badge>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void toggleFullscreen()}
            aria-label={t(
              "mascotRacer:toggleFullscreen",
              "Alternar tela cheia",
            )}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </Button>
        </div>
      </header>

      {/* Lobby / Ready Check: Dominant 2.5D Track + Docked QR / Ready Check HUD */}
      {isPrepPhase && (
        <div className="flex-1 flex flex-col gap-4 justify-center">
          {/* Ready Check / Lobby Status Banner */}
          {state.status === "ready_check" && (
            <div
              className="p-3.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row items-center justify-between gap-3"
              data-testid="stage-ready-check-banner"
            >
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <div className="text-sm font-bold text-amber-300">
                    {t("mascotRacer:prepareMascot", "Prepare seu mascote!")}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t(
                      "mascotRacer:readyCountOfEligible",
                      "{{ready}} de {{eligible}} competidores prontos",
                      { ready: readyCount, eligible: eligibleCount },
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 w-full sm:w-auto">
                <div className="flex-1 sm:w-44 h-2.5 rounded-full bg-background/60 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${readyPct}%` }}
                  />
                </div>
                {selectionRemainingMs !== null && (
                  <span className="font-mono text-base font-bold text-amber-300 shrink-0">
                    {formatClock(selectionRemainingMs)}
                  </span>
                )}
              </div>
            </div>
          )}

          {state.status === "ready_to_start" && (
            <div
              className="p-3.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/15 flex items-center justify-center gap-2.5 text-emerald-300 font-bold text-sm sm:text-base"
              data-testid="stage-all-ready-banner"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                {t(
                  "mascotRacer:allReadyWaitingOrganizer",
                  "Todos preparados! ({{ready}}/{{eligible}}) — Aguardando o organizador iniciar a corrida.",
                  { ready: readyCount, eligible: eligibleCount },
                )}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div
              className={
                state.registrationOpen ? "lg:col-span-9" : "lg:col-span-12"
              }
            >
              <MascotRacerRenderer
                themeId={state.config.themeId}
                trackId={state.config.trackId}
                customMascot={state.customMascot}
                status={state.status}
                racers={state.racers}
                durationSeconds={state.config.durationSeconds}
                raceStartedAt={state.raceStartedAt}
                countdownEndsAt={state.countdownEndsAt}
                showNames={state.config.showNames}
                animationIntensity={state.config.animationIntensity}
                qualityProfile={state.config.graphicsQuality}
              />
            </div>

            {state.registrationOpen && (
              <aside className="lg:col-span-3 p-4 rounded-2xl border border-border bg-card shadow-xl text-center space-y-2.5">
                <Badge
                  variant="outline"
                  className="bg-primary/10 text-primary border-primary/20 text-[11px]"
                >
                  {t("mascotRacer:registrationsOpen", "Inscrições abertas")}
                </Badge>
                <div className="flex justify-center">
                  <SessionQRCode
                    sessionCode={state.code}
                    customUrl={joinUrl}
                    size="md"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "mascotRacer:scanToJoin",
                    "Escaneie para entrar e escolher seu mascote!",
                  )}
                </p>
              </aside>
            )}
          </div>
        </div>
      )}

      {/* Countdown & Live Racing */}
      {isRacePhase && (
        <div className="flex-1 flex flex-col justify-center gap-2">
          {state.participantCount > 24 && (
            <div className="text-xs text-muted-foreground text-center">
              {t(
                "mascotRacer:representingPlatoon",
                "Representando {{participants}} competidores elegíveis em {{platoons}} pelotões na pista",
                {
                  participants: state.participantCount,
                  platoons: state.racers.length,
                },
              )}
            </div>
          )}
          <MascotRacerRenderer
            themeId={state.config.themeId}
            trackId={state.config.trackId}
            customMascot={state.customMascot}
            status={state.status}
            racers={state.racers}
            durationSeconds={state.config.durationSeconds}
            raceStartedAt={state.raceStartedAt}
            countdownEndsAt={state.countdownEndsAt}
            showNames={state.config.showNames}
            animationIntensity={state.config.animationIntensity}
            qualityProfile={state.config.graphicsQuality}
          />
        </div>
      )}

      {/* Dedicated Centered Victory Celebration & Persistent Results */}
      {isResultsPhase && (
        <div
          className="flex-1 flex flex-col items-center justify-center gap-6 py-4"
          data-testid="mascot-racer-stage-winners"
        >
          <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35 text-sm font-bold shadow-sm">
            <Sparkles className="w-4 h-4" />
            <span>
              {t("mascotRacer:officialResult", "Resultado oficial")} —{" "}
              {t("mascotRacer:roundNumber", "Rodada #{{number}}", {
                number: state.roundNumber,
              })}
            </span>
          </div>

          <div
            className={`w-full mx-auto grid gap-5 ${
              state.winners.length === 1
                ? "max-w-md grid-cols-1"
                : state.winners.length === 2
                  ? "max-w-2xl grid-cols-1 sm:grid-cols-2"
                  : state.winners.length === 3
                    ? "max-w-4xl grid-cols-1 sm:grid-cols-3"
                    : "max-w-5xl grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
            }`}
          >
            {state.winners.map((winner) => {
              const racerInfo =
                state.allParticipants.find(
                  (r) => r.id === winner.participantId,
                ) ?? state.racers.find((r) => r.id === winner.participantId);
              const species =
                winner.species ??
                racerInfo?.species ??
                state.config.defaultSpecies;
              const palette =
                winner.palette ??
                racerInfo?.palette ??
                state.config.defaultPalette;
              const racerNum = winner.racerNumber ?? racerInfo?.racerNumber;
              const mascotMeta =
                MASCOT_CATALOG[species] ?? MASCOT_CATALOG.capybara;
              const paletteMeta =
                PALETTE_PRESETS[palette] ?? PALETTE_PRESETS.original;
              const isHero = state.winners.length === 1;

              return (
                <div
                  key={winner.participantId}
                  className={`relative rounded-3xl border border-amber-500/40 bg-gradient-to-b from-amber-500/15 via-card to-card text-center shadow-2xl flex flex-col items-center justify-center gap-3 ${
                    isHero ? "p-8 sm:p-10" : "p-6"
                  }`}
                >
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>
                      {state.winners.length === 1
                        ? t("mascotRacer:grandChampion", "Grande Campeão")
                        : t("mascotRacer:nthPlace", "{{position}}º Lugar", {
                            position: winner.position,
                          })}
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-background/60 border border-amber-500/25">
                    <PixelMascotSprite
                      species={species}
                      palette={palette}
                      animation="victory"
                      size={isHero ? 112 : 84}
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-center gap-2">
                      {racerNum && (
                        <Badge
                          variant="secondary"
                          className="font-mono text-xs"
                        >
                          #{String(racerNum).padStart(2, "0")}
                        </Badge>
                      )}
                      <h2
                        className={`font-black text-foreground ${
                          isHero ? "text-3xl" : "text-xl"
                        }`}
                      >
                        {winner.name}
                      </h2>
                    </div>
                    <div className="text-xs text-muted-foreground flex items-center justify-center gap-1.5">
                      <span>
                        {t(`mascotRacer:mascots.${species}`, mascotMeta.namePt)}
                      </span>
                      <span>•</span>
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-full border border-white/25"
                        style={{ backgroundColor: paletteMeta.swatchHex }}
                      />
                      <span>
                        {t(
                          `mascotRacer:palettes.${palette}`,
                          paletteMeta.namePt,
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <footer className="text-center text-xs text-muted-foreground">
        MeetStack Mascot Racer •{" "}
        {t(
          "mascotRacer:cryptographicallySecureSelection",
          "Seleção criptograficamente segura",
        )}
      </footer>
    </div>
  );
}
