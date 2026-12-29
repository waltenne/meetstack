import { useCallback, useEffect, useMemo, useState } from "react";
import { createSerializedPoller } from "@meetstack/realtime";
import { RaceClock } from "./RaceClock.js";
import {
  Check,
  CheckCircle2,
  Clock,
  Dices,
  Pause,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  Zap,
} from "lucide-react";
import { Badge, Button, Card, CardContent, Input } from "@meetstack/ui";
import type {
  MascotPaletteId,
  MascotSpeciesId,
  RaceSessionPublicState,
} from "@meetstack/contracts";
import { RACE_THEMES } from "../domain/race-themes.js";
import { MASCOT_CATALOG, PALETTE_PRESETS } from "../engine/mascot-registry.js";
import {
  computeTimelineSnapshot,
  interpolateRacerProgress,
} from "../engine/race-timeline.js";
import {
  PixelMascotSprite,
  type MascotAnimationMode,
} from "./PixelMascotSprite.js";

const DEFAULT_STAGE_STYLE = {
  sky: "from-sky-900/60 via-emerald-950/50 to-emerald-900/40",
  ground: "bg-amber-800/80 border-t-2 border-emerald-500/50",
  stripe: "bg-emerald-500/20",
  label: "Campo Clássico",
  scenarioKey: "duck",
};

const TRACK_STAGE_STYLES: Record<
  string,
  {
    sky: string;
    ground: string;
    stripe: string;
    label: string;
    scenarioKey: string;
  }
> = {
  countryside: DEFAULT_STAGE_STYLE,
  "enchanted-forest": {
    sky: "from-indigo-950/80 via-purple-950/60 to-emerald-950/60",
    ground: "bg-stone-800/90 border-t-2 border-purple-400/40",
    stripe: "bg-fuchsia-500/15",
    label: "Floresta Encantada",
    scenarioKey: "capybara",
  },
  "community-festival": {
    sky: "from-sky-900/70 via-amber-950/40 to-rose-950/40",
    ground: "bg-amber-700/80 border-t-2 border-amber-300/60",
    stripe: "bg-pink-500/20",
    label: "Festival da Comunidade",
    scenarioKey: "penguin",
  },
  "cyber-city": {
    sky: "from-slate-950 via-indigo-950/80 to-cyan-950/60",
    ground: "bg-slate-900 border-t-2 border-cyan-400/60",
    stripe: "bg-cyan-400/15",
    label: "Cidade Tecnológica",
    scenarioKey: "robot",
  },
  beach: {
    sky: "from-sky-800/60 via-cyan-900/50 to-amber-900/30",
    ground: "bg-amber-200/25 border-t-2 border-amber-300/50",
    stripe: "bg-sky-400/20",
    label: "Praia Tropical",
    scenarioKey: "space",
  },
  cerrado: {
    sky: "from-orange-950/70 via-amber-950/50 to-lime-950/40",
    ground: "bg-orange-900/75 border-t-2 border-yellow-400/50",
    stripe: "bg-yellow-400/15",
    label: "Aventura no Cerrado",
    scenarioKey: "retro",
  },
};

import { useTranslation } from "react-i18next";

interface RacerCredentials {
  participantId: string;
  participantToken: string;
}

// Legacy entries stored only the participant id (no token); they are ignored
// so the participant rejoins and receives a token.
function readStoredCredentials(storageKey: string): RacerCredentials | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(
      localStorage.getItem(storageKey) ?? "null",
    ) as Partial<RacerCredentials> | null;
    return parsed?.participantId && parsed.participantToken
      ? {
          participantId: parsed.participantId,
          participantToken: parsed.participantToken,
        }
      : null;
  } catch {
    return null;
  }
}

export function MascotRacerParticipantView({ code }: { code: string }) {
  const { t } = useTranslation(["mascotRacer", "common"]);
  const storageKey = `meetstack_racer_participant_${code.toUpperCase()}`;
  const [credentials, setCredentials] = useState<RacerCredentials | null>(() =>
    readStoredCredentials(storageKey),
  );
  const participantId = credentials?.participantId ?? null;
  const [nameInput, setNameInput] = useState("");
  const [state, setState] = useState<RaceSessionPublicState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savingSelection, setSavingSelection] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewAnim, setPreviewAnim] = useState<MascotAnimationMode>("idle");
  const [draftSpecies, setDraftSpecies] = useState<MascotSpeciesId | null>(
    null,
  );
  const [draftPalette, setDraftPalette] = useState<MascotPaletteId | null>(
    null,
  );
  const [switchPulse, setSwitchPulse] = useState(false);
  const nowMs = Date.now();

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/mascot-racer/sessions/${encodeURIComponent(code)}/public`,
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as RaceSessionPublicState;
      setState(data);
    } catch {
      setError(t("mascotRacer:raceNotFound", "Corrida não encontrada."));
    }
  }, [code]);

  useEffect(() => {
    const poller = createSerializedPoller(
      async (signal) => {
        if (signal.aborted) return;
        await fetchState();
      },
      { intervalMs: 1200, maxBackoffMs: 6000 },
    );
    poller.start();
    return () => poller.stop();
  }, [fetchState]);

  // 500ms clock tick moved to RaceClock leaf component (0 root re-renders)

  const myParticipant = useMemo(() => {
    if (!state || !participantId) return undefined;
    return (
      state.allParticipants.find((p) => p.id === participantId) ??
      state.racers.find((r) => r.id === participantId)
    );
  }, [state, participantId]);

  useEffect(() => {
    if (myParticipant) {
      setDraftSpecies(myParticipant.species);
      setDraftPalette(myParticipant.palette);
    }
  }, [myParticipant?.id, myParticipant?.species, myParticipant?.palette]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/mascot-racer/sessions/${encodeURIComponent(code)}/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: nameInput.trim() }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as {
        participantId?: string;
        participantToken?: string;
        message?: string;
        state?: RaceSessionPublicState;
      };
      if (!res.ok || !body.participantId || !body.participantToken) {
        throw new Error(
          body.message ??
            t("mascotRacer:joinFailed", "Não foi possível entrar na corrida"),
        );
      }
      const next = {
        participantId: body.participantId,
        participantToken: body.participantToken,
      };
      localStorage.setItem(storageKey, JSON.stringify(next));
      setCredentials(next);
      if (body.state) setState(body.state);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("mascotRacer:joinError", "Erro ao entrar"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const sendSelection = async (payload: {
    species?: MascotSpeciesId;
    palette?: MascotPaletteId;
    ready?: boolean;
    randomize?: boolean;
  }) => {
    if (!credentials) return;
    setSavingSelection(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/mascot-racer/sessions/${encodeURIComponent(code)}/participants/${encodeURIComponent(credentials.participantId)}/selection`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${credentials.participantToken}`,
          },
          body: JSON.stringify(payload),
        },
      );
      const body = (await res.json().catch(() => ({}))) as {
        message?: string;
        state?: RaceSessionPublicState;
        participant?: { species: MascotSpeciesId; palette: MascotPaletteId };
      };
      if (!res.ok) {
        throw new Error(
          body.message ??
            t(
              "mascotRacer:updateChoiceFailed",
              "Não foi possível atualizar a escolha",
            ),
        );
      }
      if (body.participant) {
        setDraftSpecies(body.participant.species);
        setDraftPalette(body.participant.palette);
      }
      if (body.state) setState(body.state);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("mascotRacer:saveChoiceError", "Erro ao salvar escolha"),
      );
    } finally {
      setSavingSelection(false);
    }
  };

  if (!state) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-background text-foreground">
        <p className="text-xs text-muted-foreground">
          {error ??
            t("mascotRacer:connectingToRace", "Conectando à corrida...")}
        </p>
      </div>
    );
  }

  const theme = RACE_THEMES[state.config.themeId] ?? RACE_THEMES.duck;
  const activeSpecies =
    draftSpecies ?? myParticipant?.species ?? state.config.defaultSpecies;
  const activePalette =
    draftPalette ?? myParticipant?.palette ?? state.config.defaultPalette;
  const myMascotMeta = MASCOT_CATALOG[activeSpecies] ?? MASCOT_CATALOG.capybara;
  const myPaletteMeta =
    PALETTE_PRESETS[activePalette] ?? PALETTE_PRESETS.original;

  const allowedSpecies =
    state.config.allowedSpecies?.length > 0
      ? state.config.allowedSpecies
      : (Object.keys(MASCOT_CATALOG) as MascotSpeciesId[]);
  const allowedPalettes =
    state.config.allowedPalettes?.length > 0
      ? state.config.allowedPalettes
      : (Object.keys(PALETTE_PRESETS) as MascotPaletteId[]);

  const readyCount =
    (state.readiness?.ready ?? 0) + (state.readiness?.autoReady ?? 0);
  const eligibleCount = state.readiness?.eligible ?? state.participantCount;
  const readyPct =
    eligibleCount > 0 ? Math.round((readyCount / eligibleCount) * 100) : 0;

  const selectionRemainingMs = state.selectionExpiresAt
    ? Math.max(0, new Date(state.selectionExpiresAt).getTime() - nowMs)
    : null;

  const wonRound =
    Boolean(participantId) &&
    state.winners.some((w) => w.participantId === participantId);

  const primaryWinner = state.winners[0];
  const primaryWinnerSpecies =
    primaryWinner?.species ??
    state.racers.find((r) => r.id === primaryWinner?.participantId)?.species ??
    state.config.defaultSpecies;
  const primaryWinnerPalette =
    primaryWinner?.palette ??
    state.racers.find((r) => r.id === primaryWinner?.participantId)?.palette ??
    state.config.defaultPalette;

  const isSelectingPhase =
    myParticipant &&
    myParticipant.readinessStatus === "SELECTING" &&
    (state.status === "lobby" ||
      state.status === "ready_check" ||
      state.status === "ready_to_start" ||
      state.status === "locked");

  const isWaitingReadyPhase =
    myParticipant &&
    (myParticipant.readinessStatus === "READY" ||
      myParticipant.readinessStatus === "AUTO_READY") &&
    (state.status === "lobby" ||
      state.status === "ready_check" ||
      state.status === "ready_to_start" ||
      state.status === "locked");

  const stageStyle =
    TRACK_STAGE_STYLES[state.config.trackId] ?? DEFAULT_STAGE_STYLE;
  const totalSelectionMs = (state.config.selectionTimeoutSeconds ?? 30) * 1000;
  const timerPct =
    selectionRemainingMs !== null && totalSelectionMs > 0
      ? Math.max(
          0,
          Math.min(100, (selectionRemainingMs / totalSelectionMs) * 100),
        )
      : 100;

  const triggerSwitchFeedback = () => {
    setSwitchPulse(true);
    window.setTimeout(() => setSwitchPulse(false), 180);
  };

  return (
    <div
      className="min-h-[100dvh] bg-background text-foreground flex items-start sm:items-center justify-center p-2.5 sm:p-5"
      data-testid="mascot-racer-participant"
    >
      <Card
        className={`w-full border border-border bg-card shadow-xl transition-[max-width] duration-200 ${
          isSelectingPhase ? "max-w-4xl" : "max-w-lg"
        }`}
      >
        <CardContent className="p-3.5 sm:p-6 space-y-4">
          {/* Compact Session Header */}
          <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-primary">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {t("mascotRacer:roundNumber", "Rodada #{{number}}", {
                    number: state.roundNumber,
                  })}
                </span>
                {myParticipant && (
                  <>
                    <span className="text-muted-foreground">•</span>
                    <span className="font-mono text-foreground">
                      #{String(myParticipant.racerNumber).padStart(2, "0")}{" "}
                      {myParticipant.name}
                    </span>
                  </>
                )}
              </div>
              <h1 className="text-base sm:text-lg font-bold truncate">
                {state.config.title}
              </h1>
              <span className="sr-only">{theme.namePt}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className="inline-flex items-center gap-1 text-[11px] text-emerald-400"
                title={t("mascotRacer:connected", "Conectado")}
              >
                <Wifi className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {t("mascotRacer:live", "Ao vivo")}
                </span>
              </span>
              <Badge
                variant="outline"
                className="hidden xs:inline-flex font-mono text-[11px]"
              >
                #{state.code}
              </Badge>
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Users className="w-3 h-3" />
                {state.participantCount}
              </span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs text-center"
            >
              {error}
            </div>
          )}

          {/* Step 1: Identification */}
          {!participantId || !myParticipant ? (
            <form onSubmit={handleJoin} className="space-y-4 py-2">
              <div className="text-center space-y-2">
                <PixelMascotSprite
                  species={state.config.defaultSpecies}
                  palette={state.config.defaultPalette}
                  animation="idle"
                  size={80}
                  className="mx-auto"
                />
                <p className="text-xs text-muted-foreground">
                  {t(
                    "mascotRacer:enterNamePrompt",
                    "Digite seu nome ou apelido para entrar na pista e escolher seu mascote.",
                  )}
                </p>
              </div>
              <Input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={t(
                  "mascotRacer:namePlaceholder",
                  "Seu nome ou apelido",
                )}
                disabled={!state.registrationOpen || submitting}
                data-testid="racer-join-name"
                className="h-11 text-sm"
              />
              <Button
                type="submit"
                disabled={
                  !state.registrationOpen ||
                  submitting ||
                  nameInput.trim().length < 2
                }
                data-testid="racer-join-submit"
                className="w-full h-11 font-semibold"
              >
                {state.registrationOpen
                  ? t("mascotRacer:joinRace", "Participar")
                  : t(
                      "mascotRacer:registrationsClosed",
                      "Inscrições encerradas",
                    )}
              </Button>
            </form>
          ) : isSelectingPhase ? (
            /* Step 2: Character Selection Experience 2.0 */
            <div className="space-y-4" data-testid="racer-mascot-selector">
              {/* Authoritative Personalization Timer / Pre-Ready Notice */}
              {state.status === "ready_check" &&
              selectionRemainingMs !== null ? (
                <div
                  className={`p-3 rounded-xl border transition-colors ${
                    selectionRemainingMs <= 7000
                      ? "bg-amber-500/15 border-amber-400/50"
                      : "bg-muted/40 border-border"
                  }`}
                  data-testid="racer-ready-timer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-amber-300">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>
                        {t(
                          "mascotRacer:chooseCharacter",
                          "Escolha seu personagem",
                        )}
                      </span>
                    </div>
                    <RaceClock
                      targetTimeMs={
                        state.selectionExpiresAt
                          ? new Date(state.selectionExpiresAt).getTime()
                          : null
                      }
                      format="clock"
                      className="font-mono text-sm font-bold text-amber-300"
                    />
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-background/60 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-300"
                      style={{ width: `${timerPct}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {t(
                      "mascotRacer:autoAssignNotice",
                      "Ao terminar o prazo, as escolhas pendentes serão completadas automaticamente.",
                    )}
                  </p>
                </div>
              ) : (
                <div className="px-3 py-2 rounded-xl bg-muted/35 border border-border/70 text-[11px] text-muted-foreground flex items-center justify-between gap-2">
                  <span>
                    {t(
                      "mascotRacer:customizeWhileOpen",
                      "Personalize seu mascote e cor enquanto a sala está aberta.",
                    )}
                  </span>
                  <span className="font-medium text-foreground shrink-0">
                    {t(
                      `mascotRacer:scenarios.${stageStyle.scenarioKey}`,
                      stageStyle.label,
                    )}
                  </span>
                </div>
              )}

              {/* 2-Column Desktop / Single-Column Mobile Workspace */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                {/* Left Column: Hero Character Preview */}
                <div className="md:col-span-5 space-y-3">
                  <div
                    className={`relative overflow-hidden rounded-2xl border border-border bg-gradient-to-b ${stageStyle.sky} p-4 flex flex-col items-center justify-between min-h-[210px]`}
                  >
                    <div className="w-full flex items-center justify-between text-[11px] z-10">
                      <Badge
                        variant="secondary"
                        className="font-mono text-[11px] bg-background/70 backdrop-blur-sm"
                      >
                        #{String(myParticipant.racerNumber).padStart(2, "0")}{" "}
                        {myParticipant.name}
                      </Badge>
                      <span className="px-2 py-0.5 rounded-full bg-background/60 text-foreground/90 font-medium text-[10px]">
                        {t(
                          `mascotRacer:scenarios.${stageStyle.scenarioKey}`,
                          stageStyle.label,
                        )}
                      </span>
                    </div>

                    {/* Pixel-Art Mascot Hero Stage */}
                    <div
                      className={`relative z-10 my-2 flex flex-col items-center transition-transform duration-200 motion-reduce:transition-none ${
                        switchPulse
                          ? "scale-95 opacity-80"
                          : "scale-100 opacity-100"
                      }`}
                    >
                      <PixelMascotSprite
                        species={activeSpecies}
                        palette={activePalette}
                        animation={previewAnim}
                        size={112}
                      />
                      <div className="w-20 h-3 -mt-2 rounded-full bg-black/40 blur-[1px]" />
                    </div>

                    {/* Ground Strip */}
                    <div
                      className={`absolute inset-x-0 bottom-0 h-8 ${stageStyle.ground}`}
                    >
                      <div className={`h-2 w-full ${stageStyle.stripe}`} />
                    </div>

                    {/* Species & Color Label */}
                    <div className="relative z-10 w-full flex items-center justify-center gap-2 pt-1 text-xs">
                      <span className="font-bold text-foreground">
                        {t(
                          `mascotRacer:mascots.${activeSpecies}`,
                          myMascotMeta.namePt,
                        )}
                      </span>
                      <span className="text-muted-foreground">•</span>
                      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/30"
                          style={{
                            backgroundColor:
                              activePalette === "original"
                                ? `rgb(${myMascotMeta.defaultColors.primary.join(",")})`
                                : myPaletteMeta.swatchHex,
                          }}
                        />
                        <span>
                          {t(
                            `mascotRacer:palettes.${activePalette}`,
                            myPaletteMeta.namePt,
                          )}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Animation Mode Controls (PT-BR, Lucide Icons) */}
                  <div
                    role="group"
                    aria-label={t(
                      "mascotRacer:previewAnimation",
                      "Visualizar animação",
                    )}
                    className="grid grid-cols-3 gap-1.5"
                  >
                    {(
                      [
                        {
                          id: "idle",
                          label: t("mascotRacer:idle", "Repouso"),
                          Icon: Pause,
                        },
                        {
                          id: "run",
                          label: t("mascotRacer:running", "Corrida"),
                          Icon: Zap,
                        },
                        {
                          id: "victory",
                          label: t("mascotRacer:victory", "Vitória"),
                          Icon: Trophy,
                        },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <Button
                        key={id}
                        type="button"
                        aria-pressed={previewAnim === id}
                        onClick={() => setPreviewAnim(id)}
                        className={`px-2.5 py-2 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          previewAnim === id
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-background/40 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{label}</span>
                      </Button>
                    ))}
                  </div>
                </div>

                {/* Right Column: Mascot Catalog + Visual Color Selector */}
                <div className="md:col-span-7 space-y-4">
                  {state.config.allowMascotSelection && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold flex items-center justify-between">
                        <span>
                          {t("mascotRacer:chooseMascot", "Escolha seu mascote")}
                        </span>
                        <span className="text-[11px] font-normal text-muted-foreground">
                          {t(
                            "mascotRacer:availableCount",
                            "{{count}} disponíveis",
                            { count: allowedSpecies.length },
                          )}
                        </span>
                      </div>
                      <div
                        role="radiogroup"
                        aria-label={t(
                          "mascotRacer:mascotCatalog",
                          "Catálogo de mascotes",
                        )}
                        data-testid="selector-mascot-grid"
                        className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2"
                      >
                        {allowedSpecies.map((spId) => {
                          const entry = MASCOT_CATALOG[spId];
                          if (!entry) return null;
                          const selected = activeSpecies === spId;
                          return (
                            <Button
                              key={spId}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              data-testid={`selector-mascot-${spId}`}
                              title={t(
                                `mascotRacer:mascots.${spId}`,
                                entry.namePt,
                              )}
                              onClick={() => {
                                triggerSwitchFeedback();
                                setDraftSpecies(spId);
                                void sendSelection({
                                  species: spId,
                                  palette: activePalette,
                                });
                              }}
                              className={`relative p-2 rounded-xl border flex flex-col items-center justify-center gap-1 min-w-0 min-h-[86px] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                                selected
                                  ? "border-primary bg-primary/15 ring-1 ring-primary shadow-sm"
                                  : "border-border/70 bg-background/40 hover:border-primary/40 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0"
                              }`}
                            >
                              {selected && (
                                <span
                                  aria-hidden="true"
                                  className="absolute top-1 right-1 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center"
                                >
                                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                                </span>
                              )}
                              <div className="w-12 h-12 flex items-center justify-center shrink-0">
                                <PixelMascotSprite
                                  species={spId}
                                  palette={activePalette}
                                  animation={selected ? "run" : "idle"}
                                  animate={selected}
                                  size={48}
                                />
                              </div>
                              <span className="text-[10px] leading-tight font-medium text-center line-clamp-2 w-full">
                                {t(`mascotRacer:mascots.${spId}`, entry.namePt)}
                              </span>
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {state.config.allowPaletteSelection && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold">
                        {t("mascotRacer:chooseColor", "Escolha sua cor")}
                      </div>
                      <div
                        role="radiogroup"
                        aria-label={t(
                          "mascotRacer:colorPalette",
                          "Paleta de cores",
                        )}
                        className="grid grid-cols-2 sm:grid-cols-3 gap-2"
                      >
                        {allowedPalettes.map((palId) => {
                          const pal = PALETTE_PRESETS[palId];
                          if (!pal) return null;
                          const selected = activePalette === palId;
                          const primaryColor =
                            palId === "original"
                              ? `rgb(${myMascotMeta.defaultColors.primary.join(",")})`
                              : `rgb(${pal.primary.join(",")})`;
                          const secondaryColor =
                            palId === "original"
                              ? `rgb(${myMascotMeta.defaultColors.secondary.join(",")})`
                              : `rgb(${pal.secondary.join(",")})`;
                          return (
                            <Button
                              key={palId}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              data-testid={`selector-palette-${palId}`}
                              onClick={() => {
                                triggerSwitchFeedback();
                                setDraftPalette(palId);
                                void sendSelection({
                                  species: activeSpecies,
                                  palette: palId,
                                });
                              }}
                              className={`min-h-[44px] px-2.5 py-2 rounded-xl border flex items-center gap-2.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                                selected
                                  ? "border-primary bg-primary/15 text-foreground ring-1 ring-primary"
                                  : "border-border/70 bg-background/40 text-muted-foreground hover:text-foreground hover:border-primary/40"
                              }`}
                            >
                              <span
                                className="w-7 h-7 rounded-full shrink-0 border border-white/25 flex items-center justify-center shadow-inner"
                                style={{
                                  background: `linear-gradient(135deg, ${primaryColor} 55%, ${secondaryColor} 55%)`,
                                }}
                              >
                                {selected && (
                                  <Check className="w-3.5 h-3.5 text-white drop-shadow" />
                                )}
                              </span>
                              <span className="whitespace-nowrap">
                                {t(`mascotRacer:palettes.${palId}`, pal.namePt)}
                              </span>
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Mobile Action Bar / Desktop Footer */}
              <div className="sticky bottom-0 z-20 -mx-3.5 sm:mx-0 px-3.5 sm:px-0 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-0 bg-card border-t border-border/80 sm:border-t-0 flex items-center gap-2.5 shadow-[0_-8px_20px_rgba(0,0,0,0.35)] sm:shadow-none">
                {(state.config.allowMascotSelection ||
                  state.config.allowPaletteSelection) && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingSelection}
                    data-testid="racer-randomize-btn"
                    onClick={() => {
                      triggerSwitchFeedback();
                      void sendSelection({ randomize: true });
                    }}
                    className="gap-1.5 text-xs h-11 px-4"
                  >
                    <Dices className="w-4 h-4" />
                    <span>{t("mascotRacer:randomSelection", "Aleatório")}</span>
                  </Button>
                )}
                <Button
                  type="button"
                  disabled={savingSelection}
                  data-testid="racer-ready-btn"
                  onClick={() =>
                    void sendSelection({
                      species: activeSpecies,
                      palette: activePalette,
                      ready: true,
                    })
                  }
                  className="flex-1 h-11 font-semibold gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {savingSelection
                      ? t("mascotRacer:confirming", "Confirmando...")
                      : t("mascotRacer:imReady", "Estou pronto!")}
                  </span>
                </Button>
              </div>
            </div>
          ) : isWaitingReadyPhase ? (
            /* Step 3: Refined Waiting Room */
            <div
              className="space-y-4 text-center py-1"
              data-testid="racer-waiting-room"
            >
              <div
                className={`p-5 rounded-2xl border border-emerald-500/30 bg-gradient-to-b ${stageStyle.sky} space-y-3`}
              >
                <div className="w-28 h-28 mx-auto rounded-2xl bg-background/85 border border-emerald-500/25 flex items-center justify-center shadow-inner">
                  <PixelMascotSprite
                    species={myParticipant.species}
                    palette={myParticipant.palette}
                    animation="idle"
                    size={96}
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-center gap-1.5">
                    <Badge variant="secondary" className="font-mono text-xs">
                      #{String(myParticipant.racerNumber).padStart(2, "0")}
                    </Badge>
                    <span className="text-base font-bold">
                      {myParticipant.name}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t(
                      `mascotRacer:mascots.${myParticipant.species}`,
                      MASCOT_CATALOG[myParticipant.species]?.namePt ??
                        myParticipant.species,
                    )}{" "}
                    •{" "}
                    {t(
                      `mascotRacer:palettes.${myParticipant.palette}`,
                      PALETTE_PRESETS[myParticipant.palette]?.namePt ??
                        myParticipant.palette,
                    )}
                  </div>
                </div>

                {myParticipant.readinessStatus === "AUTO_READY" ? (
                  <div
                    className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-300 font-medium"
                    data-testid="racer-auto-ready-msg"
                  >
                    {t(
                      "mascotRacer:timeUpAutoReady",
                      "Tempo encerrado! Seu mascote foi preparado automaticamente.",
                    )}
                  </div>
                ) : (
                  <div
                    className="space-y-0.5"
                    data-testid="racer-manual-ready-msg"
                  >
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {t(
                          "mascotRacer:youAreReadyToRace",
                          "Você está pronto para correr!",
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {t(
                        "mascotRacer:waitingOtherCompetitors",
                        "Aguardando os demais competidores.",
                      )}
                    </p>
                  </div>
                )}
              </div>

              {/* Global Readiness Progress */}
              <div className="space-y-1.5 text-left">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    {state.status === "ready_to_start" ||
                    state.readiness?.allEligibleReady
                      ? t(
                          "mascotRacer:allReadyWaitingStart",
                          "Todos prontos! Aguardando a largada.",
                        )
                      : t(
                          "mascotRacer:participantsReadyCount",
                          "{{ready}} de {{eligible}} participantes estão prontos",
                          { ready: readyCount, eligible: eligibleCount },
                        )}
                  </span>
                  <span className="font-mono font-semibold">{readyPct}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${readyPct}%` }}
                  />
                </div>
                {state.selectionExpiresAt && state.status === "ready_check" && (
                  <div className="text-[11px] text-muted-foreground text-right font-mono">
                    {t("mascotRacer:timeRemaining", "Tempo restante")}:{" "}
                    <RaceClock
                      targetTimeMs={new Date(
                        state.selectionExpiresAt,
                      ).getTime()}
                      format="clock"
                    />
                  </div>
                )}
              </div>

              {myParticipant.readinessStatus === "READY" &&
                (state.status === "lobby" || state.status === "ready_check") &&
                (selectionRemainingMs === null ||
                  selectionRemainingMs > 1000) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={savingSelection}
                    onClick={() => void sendSelection({ ready: false })}
                    className="text-xs text-muted-foreground"
                  >
                    {t("mascotRacer:changeChoice", "Alterar minha escolha")}
                  </Button>
                )}
            </div>
          ) : state.status === "countdown" || state.status === "racing" ? (
            /* Step 4: Lightweight 2D Live Race Status with Synchronized Progress Track */
            (() => {
              const snap = computeTimelineSnapshot(
                state.status,
                state.raceStartedAt,
                state.countdownEndsAt,
                state.config.durationSeconds,
                nowMs,
              );
              const myLiveRacer =
                state.racers.find((r) => r.id === participantId) ??
                myParticipant;
              const myProgressPct =
                state.status === "racing"
                  ? Math.round(
                      interpolateRacerProgress(
                        myLiveRacer?.speedProfile ?? [],
                        snap.tNorm,
                      ) * 100,
                    )
                  : 0;
              return (
                <div
                  className="space-y-4 text-center py-2"
                  data-testid="racer-live-racing"
                >
                  <div className="p-5 rounded-2xl bg-primary/10 border border-primary/25 space-y-3">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <Wifi className="w-3.5 h-3.5" />
                        {t("mascotRacer:live", "Ao vivo")}
                      </span>
                      {state.raceEndsAt && (
                        <RaceClock
                          targetTimeMs={new Date(state.raceEndsAt).getTime()}
                          format="clock"
                          className="font-mono font-semibold"
                        />
                      )}
                    </div>
                    <PixelMascotSprite
                      species={myParticipant.species}
                      palette={myParticipant.palette}
                      animation={state.status === "racing" ? "sprint" : "idle"}
                      size={80}
                      className="mx-auto"
                    />
                    <div>
                      <div className="text-sm font-bold">
                        #{String(myParticipant.racerNumber).padStart(2, "0")}{" "}
                        {myParticipant.name}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {state.status === "countdown"
                          ? t(
                              "mascotRacer:getReadyCountdown",
                              "Prepare-se! A largada vai começar!",
                            )
                          : t(
                              "mascotRacer:raceInProgressWatchStage",
                              "Corrida em andamento — acompanhe pelo telão!",
                            )}
                      </p>
                    </div>
                    {state.status === "racing" && (
                      <div className="pt-1 space-y-1 text-left">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>
                            {t(
                              "mascotRacer:trackProgress",
                              "Progresso na pista",
                            )}
                          </span>
                          <span className="font-mono font-semibold">
                            {myProgressPct}%
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-background/70 border border-border overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-300"
                            style={{ width: `${myProgressPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            /* Step 5: Persistent Results (strictly by participantId) */
            <div
              className="space-y-3 text-center py-2"
              data-testid="racer-results"
            >
              {wonRound ? (
                <div className="p-5 rounded-2xl bg-amber-500/15 border border-amber-500/35 space-y-3">
                  <Trophy className="w-8 h-8 text-amber-400 mx-auto" />
                  <PixelMascotSprite
                    species={myParticipant.species}
                    palette={myParticipant.palette}
                    animation="victory"
                    size={84}
                    className="mx-auto"
                  />
                  <div className="text-lg font-bold text-amber-300">
                    {t("mascotRacer:congratsYouWon", "Parabéns! Você venceu!")}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {state.config.title} •{" "}
                    {t("mascotRacer:roundNumber", "Rodada #{{number}}", {
                      number: state.roundNumber,
                    })}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-3">
                  <div className="text-sm font-semibold">
                    {t("mascotRacer:raceEnded", "Corrida encerrada!")}
                  </div>
                  {primaryWinner && (
                    <div className="p-3 rounded-xl bg-background/70 border border-amber-500/25 flex items-center gap-3 text-left">
                      <PixelMascotSprite
                        species={primaryWinnerSpecies}
                        palette={primaryWinnerPalette}
                        animation="victory"
                        size={48}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] text-amber-400 font-semibold uppercase">
                          {t("mascotRacer:officialWinner", "Vencedor Oficial")}
                        </div>
                        <div className="text-sm font-bold truncate">
                          {primaryWinner.racerNumber
                            ? `#${String(primaryWinner.racerNumber).padStart(2, "0")} `
                            : ""}
                          {primaryWinner.name}
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                    <PixelMascotSprite
                      species={myParticipant.species}
                      palette={myParticipant.palette}
                      animation="idle"
                      size={32}
                    />
                    <span>
                      {t(
                        "mascotRacer:waitForNewRound",
                        "Aguarde o organizador iniciar uma nova rodada.",
                      )}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
