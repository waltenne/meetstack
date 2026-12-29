import { createSerializedPoller } from "@meetstack/realtime";
import { RaceClock } from "./RaceClock.js";
import { studioFetch, Select, ConfirmDialog } from "@meetstack/ui";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Unlock,
  Users,
  Wifi,
} from "lucide-react";
import {
  AlertDialog,
  Badge,
  Button,
  Card,
  CardContent,
  EngagementCatalogHeader,
  Input,
  SessionQRCode,
  StudioHeader,
  Switch,
  cn,
  usePublicOrigin,
} from "@meetstack/ui";
import {
  ALL_MASCOT_PALETTES,
  ALL_MASCOT_SPECIES,
  type GraphicsQualityProfile,
  type RaceConfig,
  type RaceRecord,
  type RaceSessionPublicState,
  type RacerEntry,
  type TrackId,
} from "@meetstack/contracts";
import { MASCOT_CATALOG, PALETTE_PRESETS } from "../engine/mascot-registry.js";
import { TRACK_CATALOG } from "../engine/track-engine.js";
import { MascotRacerRenderer } from "../renderer/MascotRacerRenderer.js";
import { PixelMascotSprite } from "./PixelMascotSprite.js";

const DEFAULT_CONFIG: RaceConfig = {
  title: "",
  description: "",
  themeId: "duck",
  trackId: "countryside",
  mascotMode: "participant_choice",
  defaultSpecies: "capybara",
  defaultPalette: "original",
  graphicsQuality: "balanced",
  customMascotId: null,
  durationSeconds: 12,
  winnerCount: 1,
  allowRepeatWinners: false,
  showNames: true,
  soundEffects: true,
  animationIntensity: "normal",
  celebrationStyle: "confetti",
  allowMascotSelection: true,
  allowPaletteSelection: true,
  allowedSpecies: [...ALL_MASCOT_SPECIES],
  allowedPalettes: [...ALL_MASCOT_PALETTES],
  assignRandomOnJoin: true,
  selectionTimeoutSeconds: 30,
  allowDuplicateCombinations: true,
  celebrationDurationSeconds: 8,
};

const PREVIEW_RACERS: RacerEntry[] = [
  {
    id: "preview-1",
    name: "Capivara",
    racerNumber: 1,
    lane: 0,
    species: "capybara",
    palette: "original",
    readinessStatus: "READY",
    readyAt: null,
    selectionSource: "default",
    connected: true,
    assetVersion: "3.2",
    isPelotonRepresentative: true,
    pelotonSize: 1,
    speedProfile: [0.95, 1.05, 1.02, 1.08],
  },
  {
    id: "preview-2",
    name: "Pato",
    racerNumber: 2,
    lane: 1,
    species: "duck",
    palette: "blue",
    readinessStatus: "READY",
    readyAt: null,
    selectionSource: "default",
    connected: true,
    assetVersion: "3.2",
    isPelotonRepresentative: true,
    pelotonSize: 1,
    speedProfile: [0.98, 1.01, 1.06, 1.02],
  },
  {
    id: "preview-3",
    name: "Sapo",
    racerNumber: 3,
    lane: 2,
    species: "frog",
    palette: "mint",
    readinessStatus: "READY",
    readyAt: null,
    selectionSource: "default",
    connected: true,
    assetVersion: "3.2",
    isPelotonRepresentative: true,
    pelotonSize: 1,
    speedProfile: [0.92, 1.04, 1.1, 1.15],
  },
  {
    id: "preview-4",
    name: "Gato",
    racerNumber: 4,
    lane: 3,
    species: "cat",
    palette: "gold",
    readinessStatus: "READY",
    readyAt: null,
    selectionSource: "default",
    connected: true,
    assetVersion: "3.2",
    isPelotonRepresentative: true,
    pelotonSize: 1,
    speedProfile: [0.9, 0.98, 0.96, 0.94],
  },
];

import { useTranslation } from "react-i18next";

export function MascotRacerShell() {
  const { t } = useTranslation(["mascotRacer", "common"]);
  const { origin: publicOrigin } = usePublicOrigin();
  const [races, setRaces] = useState<RaceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);

  const [viewMode, setViewMode] = useState<"dashboard" | "editor" | "session">(
    "dashboard",
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    const isImmersive = viewMode === "editor";
    const root = document.documentElement;
    if (isImmersive) {
      root.dataset.studioImmersive = "true";
    } else {
      delete root.dataset.studioImmersive;
    }
    window.dispatchEvent(
      new CustomEvent("meetstack:studio-immersive", { detail: isImmersive }),
    );
    return () => {
      delete root.dataset.studioImmersive;
      window.dispatchEvent(
        new CustomEvent("meetstack:studio-immersive", { detail: false }),
      );
    };
  }, [viewMode]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<RaceConfig>(DEFAULT_CONFIG);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [previewRunning, setPreviewRunning] = useState(false);
  const [previewStartedAt, setPreviewStartedAt] = useState<string | null>(null);
  const [deviceQuality, setDeviceQuality] = useState<GraphicsQualityProfile>(
    () => {
      if (typeof window === "undefined") return "eco";
      const saved = localStorage.getItem("meetstack_racer_device_quality");
      if (saved === "eco" || saved === "balanced" || saved === "cinematic") {
        return saved;
      }
      return "eco";
    },
  );

  // Dashboard filter/sort
  const [raceSearch, setRaceSearch] = useState("");
  const [raceSort, setRaceSort] = useState<"recent" | "name">("recent");
  const [raceStatusFilter, setRaceStatusFilter] = useState<
    "active" | "disabled" | "all"
  >("active");
  const [deleteTarget, setDeleteTarget] = useState<RaceRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Live session state
  const [activeSession, setActiveSession] =
    useState<RaceSessionPublicState | null>(null);
  const [hostToken, setHostToken] = useState<string | null>(null);
  const [controlTab, setControlTab] = useState<
    "participants" | "invite" | "results"
  >("invite");
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [participantSearch, setParticipantSearch] = useState("");
  const [readinessFilter, setReadinessFilter] = useState<
    "ALL" | "READY" | "AUTO_READY" | "SELECTING" | "DISCONNECTED"
  >("ALL");
  const nowMs = Date.now();

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await studioFetch(
        "/api/mascot-racer/races?includeArchived=true",
      );
      if (res.ok) {
        const data = (await res.json()) as { races: RaceRecord[] };
        setRaces(data.races ?? []);
      }
    } catch {
      setError(
        t(
          "mascotRacer:loadRacesError",
          "Não foi possível carregar as corridas.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const handleStartSession = useCallback(async (raceId: string) => {
    const res = await studioFetch(
      `/api/mascot-racer/races/${encodeURIComponent(raceId)}/session`,
    );
    if (!res.ok) {
      setError(
        t(
          "mascotRacer:accessSessionError",
          "Erro ao acessar sessão de corrida.",
        ),
      );
      return;
    }
    const data = (await res.json()) as {
      hostToken: string;
      state: RaceSessionPublicState;
    };
    setHostToken(data.hostToken);
    setActiveSession(data.state);
    setViewMode("session");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("raceId", raceId);
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  useEffect(() => {
    void loadData();
    if (typeof window !== "undefined") {
      const raceId = new URLSearchParams(window.location.search).get("raceId");
      if (raceId) {
        void handleStartSession(raceId);
      }
    }
  }, [loadData, handleStartSession]);

  // Poll active live session
  useEffect(() => {
    if (viewMode !== "session" || !activeSession?.code || !hostToken) return;
    const poller = createSerializedPoller(
      async (signal) => {
        const res = await studioFetch(
          `/api/mascot-racer/sessions/${activeSession.code}/admin`,
          { headers: { Authorization: `Bearer ${hostToken}` }, signal },
        );
        if (res.ok) {
          setActiveSession((await res.json()) as RaceSessionPublicState);
        }
      },
      { intervalMs: 1000, maxBackoffMs: 5000 },
    );
    poller.start();
    return () => poller.stop();
  }, [viewMode, activeSession?.code, hostToken]);

  const handleSaveRace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || form.title.trim().length < 2) {
      setError(
        t(
          "mascotRacer:minTitleError",
          "Informe um nome com pelo menos 2 caracteres.",
        ),
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const url = editingId
        ? `/api/mascot-racer/races/${editingId}`
        : "/api/mascot-racer/races";
      const method = editingId ? "PATCH" : "POST";
      const res = await studioFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          mascotMode: "participant_choice",
          customMascotId: null,
        }),
      });
      if (!res.ok) {
        setError(t("mascotRacer:saveRaceError", "Erro ao salvar corrida."));
        return;
      }
      setViewMode("dashboard");
      setEditingId(null);
      setPreviewRunning(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (id: string) => {
    await studioFetch(`/api/mascot-racer/races/${id}/duplicate`, {
      method: "POST",
    });
    await loadData();
  };

  const handleToggleActive = async (race: RaceRecord) => {
    setError(null);
    try {
      const nextActive = Boolean(race.archived);
      const res = await studioFetch(
        `/api/mascot-racer/races/${encodeURIComponent(race.id)}/status`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active: nextActive }),
        },
      );
      if (!res.ok) {
        throw new Error("Não foi possível atualizar o status da corrida.");
      }
      await loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível atualizar o status da corrida.",
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await studioFetch(
        `/api/mascot-racer/races/${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" },
      );
      if (!res.ok && res.status !== 404) {
        throw new Error(
          t(
            "mascotRacer:deleteRaceError",
            "Não foi possível excluir a corrida.",
          ),
        );
      }
      const deletedId = deleteTarget.id;
      setDeleteTarget(null);
      setRaces((prev) => prev.filter((r) => r.id !== deletedId));
      await loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : t(
              "mascotRacer:deleteRaceError",
              "Não foi possível excluir a corrida.",
            ),
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleSessionAction = async (
    endpoint: string,
    body?: Record<string, unknown>,
  ) => {
    if (!activeSession || !hostToken) return;
    const res = await studioFetch(
      `/api/mascot-racer/sessions/${activeSession.code}/${endpoint}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify(body ?? {}),
      },
    );
    if (res.ok) {
      setActiveSession((await res.json()) as RaceSessionPublicState);
      setError(null);
    } else {
      const errBody = (await res.json().catch(() => ({}))) as {
        message?: string;
      };
      setError(
        errBody.message ??
          t("mascotRacer:operationNotAllowed", "Operação não permitida."),
      );
    }
  };

  const handleRemoveParticipant = async (participantId: string) => {
    if (!activeSession || !hostToken) return;
    const res = await studioFetch(
      `/api/mascot-racer/sessions/${activeSession.code}/participants/${encodeURIComponent(participantId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
    if (res.ok) {
      setActiveSession((await res.json()) as RaceSessionPublicState);
    }
  };

  if (viewMode === "session" && activeSession) {
    const joinOrigin =
      publicOrigin ||
      (typeof window !== "undefined" ? window.location.origin : "");
    const joinUrl = joinOrigin
      ? `${joinOrigin}/racer/join/${activeSession.code}`
      : `/racer/join/${activeSession.code}`;
    const stageUrl = `/racer/stage/${activeSession.code}`;

    const readiness = activeSession.readiness;
    const readyTotal = (readiness?.ready ?? 0) + (readiness?.autoReady ?? 0);
    const eligibleTotal = readiness?.eligible ?? activeSession.participantCount;
    const selectionRemainingMs = activeSession.selectionExpiresAt
      ? Math.max(
          0,
          new Date(activeSession.selectionExpiresAt).getTime() - nowMs,
        )
      : null;

    const filteredParticipants = activeSession.allParticipants.filter((p) => {
      if (readinessFilter === "DISCONNECTED") {
        if (p.connected) return false;
      } else if (
        readinessFilter !== "ALL" &&
        p.readinessStatus !== readinessFilter
      ) {
        return false;
      }
      if (participantSearch.trim()) {
        const q = participantSearch.trim().toLowerCase();
        const numMatch =
          `#${String(p.racerNumber).padStart(2, "0")}`.includes(q) ||
          String(p.racerNumber) === q;
        return p.name.toLowerCase().includes(q) || numMatch;
      }
      return true;
    });

    const statusLabelMap: Record<RaceSessionPublicState["status"], string> = {
      lobby: t("mascotRacer:registrationsOpen", "Inscrições abertas"),
      ready_check: "Ready Check",
      ready_to_start: t("mascotRacer:readyToStart", "Pronto para Largar"),
      locked: t("mascotRacer:roomLocked", "Sala Fechada"),
      countdown: t("mascotRacer:countdown", "Contagem regressiva"),
      racing: t("mascotRacer:inRace", "Em Corrida"),
      revealed: t("mascotRacer:officialResult", "Resultado oficial"),
      finished: t("mascotRacer:finished", "Encerrada"),
    };

    return (
      <div className="space-y-4" data-testid="mascot-racer-control-room">
        {/* Compact Single-Row Control Room Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setViewMode("dashboard");
                setActiveSession(null);
                if (typeof window !== "undefined") {
                  const url = new URL(window.location.href);
                  url.searchParams.delete("raceId");
                  window.history.replaceState({}, "", url.toString());
                }
                void loadData();
              }}
              className="gap-1.5 h-8"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t("common:back", "Voltar")}</span>
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold truncate">
                  {activeSession.config.title}
                </h2>
                <Badge variant="outline" className="text-[11px] font-mono">
                  {t("mascotRacer:roundNumber", "Rodada #{{number}}", {
                    number: activeSession.roundNumber,
                  })}
                </Badge>
                <Badge
                  variant="secondary"
                  className="text-[11px]"
                  data-testid="control-room-status-badge"
                >
                  {statusLabelMap[activeSession.status]}
                </Badge>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Wifi className="w-3 h-3" />
                  {t("mascotRacer:connected", "Conectado")}
                </span>
                <span>•</span>
                <span>
                  {activeSession.participantCount}{" "}
                  {t("mascotRacer:competitors", "competidores").toLowerCase()}
                </span>
                <span>•</span>
                <span
                  data-testid="mascot-racer-session-code"
                  className="font-mono"
                >
                  #{activeSession.code}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open(stageUrl, "_blank")}
              className="gap-1.5 text-xs h-8"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{t("mascotRacer:openStage", "Abrir Telão")}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-label={t(
                "mascotRacer:toggleSidePanel",
                "Alternar painel lateral",
              )}
              className="h-8 px-2"
            >
              {drawerOpen ? (
                <PanelRightClose className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </Button>
          </div>
        </div>

        {error && (
          <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
            {error}
          </div>
        )}

        {/* Contextual Action Bar */}
        <div className="p-3 rounded-xl border border-border bg-card flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            {activeSession.status === "lobby" && (
              <span className="text-muted-foreground">
                {t(
                  "mascotRacer:lobbyHint",
                  "Inscrições abertas — participantes entram e escolhem seu mascote e cor.",
                )}
              </span>
            )}
            {activeSession.status === "ready_check" && (
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-medium text-amber-300">
                  {t("mascotRacer:preparation", "Preparação")}: {readyTotal}/
                  {eligibleTotal}{" "}
                  {t("mascotRacer:readyCount", "Prontos").toLowerCase()}
                </span>
                {selectionRemainingMs !== null &&
                  activeSession.selectionExpiresAt && (
                    <Badge variant="outline" className="font-mono text-xs">
                      <RaceClock
                        targetTimeMs={new Date(
                          activeSession.selectionExpiresAt,
                        ).getTime()}
                      />
                    </Badge>
                  )}
              </div>
            )}
            {activeSession.status === "ready_to_start" && (
              <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {t(
                    "mascotRacer:allReadyCount",
                    "Todos estão prontos! ({{ready}}/{{eligible}})",
                    { ready: readyTotal, eligible: eligibleTotal },
                  )}
                </span>
              </div>
            )}
            {(activeSession.status === "countdown" ||
              activeSession.status === "racing") && (
              <span className="text-primary font-semibold">
                {t(
                  "mascotRacer:raceInProgressStageHint",
                  "Corrida em andamento — acompanhe no Telão!",
                )}
              </span>
            )}
            {(activeSession.status === "revealed" ||
              activeSession.status === "finished") && (
              <span className="text-amber-400 font-semibold">
                {t(
                  "mascotRacer:roundCompleted",
                  "Rodada #{{number}} concluída!",
                  { number: activeSession.roundNumber },
                )}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeSession.status === "lobby" && (
              <Button
                size="sm"
                data-testid="racer-close-reg-btn"
                onClick={() =>
                  void handleSessionAction("registration", { open: false })
                }
                className="gap-1.5 text-xs"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {t(
                    "mascotRacer:closeRegAndStartPrep",
                    "Fechar inscrições e iniciar preparação",
                  )}
                </span>
              </Button>
            )}

            {(activeSession.status === "ready_check" ||
              activeSession.status === "ready_to_start" ||
              activeSession.status === "locked") && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  data-testid="racer-reopen-reg-btn"
                  onClick={() =>
                    void handleSessionAction("registration", { open: true })
                  }
                  className="gap-1.5 text-xs"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>
                    {t("mascotRacer:reopenRegistrations", "Reabrir inscrições")}
                  </span>
                </Button>
                <Button
                  size="sm"
                  data-testid="racer-start-btn"
                  disabled={!readiness?.canStartRace}
                  title={readiness?.startBlockedReason ?? undefined}
                  onClick={() => void handleSessionAction("start")}
                  className="gap-1.5 text-xs"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{t("mascotRacer:startRace", "Iniciar corrida")}</span>
                </Button>
              </>
            )}

            {activeSession.status === "revealed" && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  data-testid="racer-next-round-btn"
                  onClick={() => void handleSessionAction("next-round")}
                  className="gap-1.5 text-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t("mascotRacer:newRound", "Nova rodada")}</span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="racer-finish-btn"
                  onClick={() => setConfirmFinishOpen(true)}
                  className="text-xs text-muted-foreground"
                >
                  {t("mascotRacer:endRace", "Encerrar corrida")}
                </Button>
                <ConfirmDialog
                  open={confirmFinishOpen}
                  onOpenChange={setConfirmFinishOpen}
                  title={t("mascotRacer:endRace", "Encerrar corrida")}
                  description={t(
                    "mascotRacer:endRaceConfirm",
                    "Deseja encerrar definitivamente esta corrida? Não será possível iniciar novas rodadas ou aceitar novos participantes.",
                  )}
                  confirmLabel={t("mascotRacer:endRace", "Encerrar corrida")}
                  variant="destructive"
                  onConfirm={async () => {
                    setConfirmFinishOpen(false);
                    await handleSessionAction("finish");
                  }}
                />
              </>
            )}
          </div>
        </div>

        {/* Main Workspace + Collapsible Tabbed Auxiliary Panel */}
        <div
          className={cn(
            "grid gap-4",
            drawerOpen ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1",
          )}
        >
          <div
            className={cn(
              "space-y-4",
              drawerOpen ? "lg:col-span-8" : "col-span-1",
            )}
          >
            <MascotRacerRenderer
              themeId={activeSession.config.themeId}
              trackId={activeSession.config.trackId}
              customMascot={activeSession.customMascot}
              status={activeSession.status}
              racers={activeSession.racers}
              durationSeconds={activeSession.config.durationSeconds}
              raceStartedAt={activeSession.raceStartedAt}
              countdownEndsAt={activeSession.countdownEndsAt}
              showNames={activeSession.config.showNames}
              animationIntensity={activeSession.config.animationIntensity}
              qualityProfile="eco"
            />

            {activeSession.winners.length > 0 && (
              <Card className="p-4 border border-amber-500/30 bg-amber-500/5">
                <div className="text-xs font-semibold text-amber-400 mb-2">
                  {t(
                    "mascotRacer:roundWinners",
                    "Vencedor(es) da Rodada #{{number}}",
                    { number: activeSession.roundNumber },
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeSession.winners.map((w) => (
                    <Badge
                      key={w.participantId}
                      variant="outline"
                      className="text-xs gap-1.5"
                    >
                      <Trophy className="w-3 h-3 text-amber-400" />
                      <span>
                        {w.position}º{" "}
                        {w.racerNumber
                          ? `#${String(w.racerNumber).padStart(2, "0")} `
                          : ""}
                        {w.name}
                      </span>
                    </Badge>
                  ))}
                </div>
              </Card>
            )}
          </div>

          {drawerOpen && (
            <Card className="lg:col-span-4 border border-border bg-card flex flex-col overflow-hidden">
              <div className="grid grid-cols-3 border-b border-border text-[11px] font-medium">
                {(
                  [
                    [
                      "participants",
                      `${t("mascotRacer:participants", "Participantes")} (${activeSession.participantCount})`,
                    ],
                    ["invite", t("mascotRacer:invite", "Convite")],
                    ["results", t("mascotRacer:results", "Resultados")],
                  ] as const
                ).map(([tabId, label]) => (
                  <Button
                    key={tabId}
                    type="button"
                    onClick={() => setControlTab(tabId)}
                    className={cn(
                      "py-2.5 px-1 text-center border-b-2 transition-colors truncate",
                      controlTab === tabId
                        ? "border-primary text-foreground bg-primary/5"
                        : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </Button>
                ))}
              </div>

              <CardContent className="p-4 flex-1 overflow-y-auto max-h-[520px] space-y-3">
                {controlTab === "invite" && (
                  <div className="flex flex-col items-center text-center">
                    {activeSession.registrationOpen ? (
                      <SessionQRCode
                        sessionCode={activeSession.code}
                        customUrl={joinUrl}
                        size="md"
                      />
                    ) : (
                      <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-2 w-full">
                        <Lock className="w-6 h-6 text-amber-400 mx-auto" />
                        <div className="text-xs font-semibold">
                          {t(
                            "mascotRacer:registrationsClosed",
                            "Inscrições encerradas",
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {t(
                            "mascotRacer:registrationsClosedHint",
                            "Novos participantes não podem entrar agora, mas quem já entrou pode reconectar pelo código #{{code}}.",
                            { code: activeSession.code },
                          )}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {controlTab === "participants" && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                      <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                        <div className="font-bold text-emerald-400">
                          {readiness?.ready ?? 0}
                        </div>
                        <div className="text-muted-foreground">
                          {t("mascotRacer:readyCount", "Prontos")}
                        </div>
                      </div>
                      <div className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
                        <div className="font-bold text-amber-400">
                          {readiness?.autoReady ?? 0}
                        </div>
                        <div className="text-muted-foreground">
                          {t("mascotRacer:auto", "Auto")}
                        </div>
                      </div>
                      <div className="p-1.5 rounded-lg bg-muted/50 border border-border">
                        <div className="font-bold">
                          {readiness?.selecting ?? 0}
                        </div>
                        <div className="text-muted-foreground">
                          {t("mascotRacer:selecting", "Escolhendo")}
                        </div>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                      <Input
                        value={participantSearch}
                        onChange={(e) => setParticipantSearch(e.target.value)}
                        placeholder={t(
                          "mascotRacer:searchParticipantPlaceholder",
                          "Buscar nome ou #número...",
                        )}
                        className="h-8 pl-8 text-xs"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ["ALL", t("common:all", "Todos")],
                          ["READY", t("mascotRacer:readyCount", "Prontos")],
                          ["AUTO_READY", t("mascotRacer:auto", "Auto")],
                          ["SELECTING", t("mascotRacer:pending", "Pendentes")],
                          [
                            "DISCONNECTED",
                            t("mascotRacer:disconnected", "Desconectados"),
                          ],
                        ] as const
                      ).map(([fId, fLabel]) => (
                        <Button
                          key={fId}
                          type="button"
                          onClick={() => setReadinessFilter(fId)}
                          className={cn(
                            "px-2 py-0.5 rounded text-[10px] border",
                            readinessFilter === fId
                              ? "border-primary bg-primary/15 text-primary font-semibold"
                              : "border-border text-muted-foreground",
                          )}
                        >
                          {fLabel}
                        </Button>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      {filteredParticipants.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-4">
                          {t(
                            "mascotRacer:noParticipantsFound",
                            "Nenhum participante encontrado.",
                          )}
                        </p>
                      ) : (
                        filteredParticipants.map((p) => {
                          const mascot = MASCOT_CATALOG[p.species];
                          const pal = PALETTE_PRESETS[p.palette];
                          return (
                            <div
                              key={p.id}
                              className="p-2 rounded-lg border border-border bg-background/50 flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <PixelMascotSprite
                                  species={p.species}
                                  palette={p.palette}
                                  animate={false}
                                  size={28}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold truncate">
                                    <span className="font-mono text-primary mr-1">
                                      #{String(p.racerNumber).padStart(2, "0")}
                                    </span>
                                    {p.name}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground truncate">
                                    {t(
                                      `mascotRacer:mascots.${p.species}`,
                                      mascot?.namePt ?? p.species,
                                    )}{" "}
                                    •{" "}
                                    {t(
                                      `mascotRacer:palettes.${p.palette}`,
                                      pal?.namePt ?? p.palette,
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "text-[10px] px-1.5 py-0",
                                    p.readinessStatus === "READY"
                                      ? "border-emerald-500/40 text-emerald-400"
                                      : p.readinessStatus === "AUTO_READY"
                                        ? "border-amber-500/40 text-amber-400"
                                        : "border-border text-muted-foreground",
                                  )}
                                >
                                  {p.readinessStatus === "READY"
                                    ? t("mascotRacer:ready", "Pronto")
                                    : p.readinessStatus === "AUTO_READY"
                                      ? t("mascotRacer:auto", "Auto")
                                      : t(
                                          "mascotRacer:selecting",
                                          "Escolhendo",
                                        )}
                                </Badge>
                                {(activeSession.status === "lobby" ||
                                  activeSession.status === "ready_check") && (
                                  <Button
                                    type="button"
                                    onClick={() =>
                                      void handleRemoveParticipant(p.id)
                                    }
                                    title={t(
                                      "mascotRacer:removeParticipant",
                                      "Remover participante",
                                    )}
                                    className="p-1 text-muted-foreground hover:text-rose-400"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {controlTab === "results" && (
                  <div className="space-y-2 text-xs">
                    {activeSession.history.length === 0 ? (
                      <p className="text-muted-foreground text-center py-4">
                        {t(
                          "mascotRacer:noRoundsCompleted",
                          "Nenhuma rodada concluída ainda.",
                        )}
                      </p>
                    ) : (
                      activeSession.history.map((h) => (
                        <div
                          key={h.roundNumber}
                          className="p-2.5 rounded-lg border border-border bg-background/50 space-y-1"
                        >
                          <div className="font-semibold">
                            {t(
                              "mascotRacer:roundNumber",
                              "Rodada #{{number}}",
                              { number: h.roundNumber },
                            )}{" "}
                            ({h.eligibleCount}{" "}
                            {t("mascotRacer:eligible", "elegíveis")})
                          </div>
                          {h.winners.length === 0 ? (
                            <div className="text-muted-foreground">
                              {t(
                                "mascotRacer:awaitingReveal",
                                "Aguardando revelação",
                              )}
                            </div>
                          ) : (
                            h.winners.map((w) => (
                              <div
                                key={w.participantId}
                                className="text-amber-400"
                              >
                                {w.position}º {w.name}
                              </div>
                            ))
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------
   * Race Builder (2-Column Responsive Layout with Sticky Live Preview)
   * ------------------------------------------------------------------ */
  if (viewMode === "editor") {
    const selectedTrack =
      TRACK_CATALOG[form.trackId] ?? TRACK_CATALOG.countryside;

    return (
      <form
        onSubmit={handleSaveRace}
        className="flex h-screen flex-col overflow-hidden bg-background"
        data-testid="mascot-racer-editor"
      >
        <StudioHeader
          title={
            form.title.trim() ||
            (editingId
              ? t("mascotRacer:editRace", "Editar corrida")
              : t("mascotRacer:createNewRace", "Criar Nova Corrida"))
          }
          subtitle="Mascot Racer Studio · Pixel-Art"
          statusLabel={editingId ? "Edição" : "Nova corrida"}
          saveState={saving ? "saving" : "idle"}
          onBack={() => {
            setViewMode("dashboard");
            setPreviewRunning(false);
          }}
          backLabel={t("common:cancel", "Voltar")}
          extraActions={
            <Button
              type="submit"
              size="sm"
              className="h-8 text-xs"
              disabled={saving || form.title.trim().length < 2}
              data-testid="racer-save-btn"
            >
              {saving
                ? t("common:saving", "Salvando...")
                : editingId
                  ? t("common:saveChanges", "Salvar alterações")
                  : t("mascotRacer:createRace", "Criar corrida")}
            </Button>
          }
        />

        <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-3">
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Column (45%): Compact Zero-Scroll Configuration */}
            <div className="lg:col-span-5 space-y-2.5">
              {/* Section A — General Info (Side-by-Side) */}
              <Card className="border border-border bg-card">
                <CardContent className="p-3 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium">
                        {t("mascotRacer:raceName", "Nome da corrida")}
                      </label>
                      <Input
                        value={form.title}
                        onChange={(e) =>
                          setForm({ ...form, title: e.target.value })
                        }
                        placeholder={t(
                          "mascotRacer:raceNamePlaceholder",
                          "Ex: Sorteio Encerramento",
                        )}
                        required
                        className="h-8 text-xs"
                        data-testid="racer-title-input"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-muted-foreground">
                        {t(
                          "mascotRacer:descriptionOptional",
                          "Descrição (opcional)",
                        )}
                      </label>
                      <Input
                        value={form.description}
                        onChange={(e) =>
                          setForm({ ...form, description: e.target.value })
                        }
                        placeholder={t(
                          "mascotRacer:descriptionPlaceholder",
                          "Contexto para participantes",
                        )}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Section B — Track / Scenario Selector (Compact 3x2 Grid) */}
              <Card className="border border-border bg-card">
                <CardContent className="p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {t("mascotRacer:scenario", "Cenário")}
                    </span>
                    <span className="text-[11px] font-medium text-primary">
                      {t(
                        `mascotRacer:scenarios.${form.trackId}`,
                        selectedTrack.namePt,
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(Object.keys(TRACK_CATALOG) as TrackId[]).map((trId) => {
                      const tr = TRACK_CATALOG[trId];
                      const selected = form.trackId === trId;
                      return (
                        <Button
                          key={trId}
                          type="button"
                          data-testid={`racer-track-${trId}`}
                          onClick={() => setForm({ ...form, trackId: trId })}
                          className={cn(
                            "group rounded-lg border overflow-hidden text-left transition-all",
                            selected
                              ? "border-primary ring-1 ring-primary bg-primary/5"
                              : "border-border bg-background/40 hover:border-primary/40",
                          )}
                        >
                          <div className="h-12 w-full overflow-hidden bg-slate-900">
                            <img
                              src={tr.thumbnailUrl}
                              alt={t(
                                `mascotRacer:scenarios.${trId}`,
                                tr.namePt,
                              )}
                              className="w-full h-full object-cover [image-rendering:pixelated]"
                            />
                          </div>
                          <div className="px-2 py-1">
                            <div className="text-[11px] font-semibold truncate">
                              {t(`mascotRacer:scenarios.${trId}`, tr.namePt)}
                            </div>
                          </div>
                        </Button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Section C & D — Race Rules & Participant Readiness */}
              <Card className="border border-border bg-card">
                <CardContent className="p-3 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium">
                        {t(
                          "mascotRacer:raceDurationSeconds",
                          "Duração da corrida (s)",
                        )}
                      </label>
                      <Input
                        type="number"
                        min={5}
                        max={60}
                        className="h-8 text-xs"
                        value={form.durationSeconds}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            durationSeconds: Math.max(
                              5,
                              Math.min(60, Number(e.target.value) || 12),
                            ),
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium">
                        {t(
                          "mascotRacer:winnerCount",
                          "Quantidade de vencedores",
                        )}
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={20}
                        className="h-8 text-xs"
                        value={form.winnerCount}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            winnerCount: Math.max(
                              1,
                              Math.min(20, Number(e.target.value) || 1),
                            ),
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-border/60 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-medium">
                        {t(
                          "mascotRacer:selectionTimeLabel",
                          "Tempo para escolha do mascote e cor",
                        )}
                      </label>
                      <span className="text-[10px] text-muted-foreground">
                        {t(
                          "mascotRacer:autoCompletesOnExpire",
                          "Auto-conclui ao expirar",
                        )}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {[15, 30, 45, 60, 90, 120].map((sec) => (
                        <Button
                          key={sec}
                          type="button"
                          data-testid={`racer-timeout-preset-${sec}`}
                          onClick={() =>
                            setForm({ ...form, selectionTimeoutSeconds: sec })
                          }
                          className={cn(
                            "px-2 py-0.5 rounded text-[11px] border transition-colors",
                            form.selectionTimeoutSeconds === sec
                              ? "border-primary bg-primary/15 text-primary font-semibold"
                              : "border-border text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {sec}s
                        </Button>
                      ))}
                      <Input
                        type="number"
                        min={10}
                        max={300}
                        value={form.selectionTimeoutSeconds}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            selectionTimeoutSeconds: Math.max(
                              10,
                              Math.min(300, Number(e.target.value) || 30),
                            ),
                          })
                        }
                        className="w-16 h-6 text-[11px] px-2"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Section E — Rules & Advanced Options (Collapsed by default) */}
              <Card className="border border-border bg-card">
                <Button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-foreground"
                >
                  <span>
                    {t(
                      "mascotRacer:rulesAndAdvanced",
                      "Regras e opções avançadas",
                    )}
                  </span>
                  {showAdvanced ? (
                    <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                  )}
                </Button>
                {showAdvanced && (
                  <CardContent className="px-3 pb-3 pt-0 space-y-2 border-t border-border/60">
                    <div className="flex items-center justify-between text-xs pt-2">
                      <span>
                        {t(
                          "mascotRacer:allowRepeatWinners",
                          "Permitir repetição de vencedores",
                        )}
                      </span>
                      <Switch
                        checked={form.allowRepeatWinners}
                        onCheckedChange={(v) =>
                          setForm({ ...form, allowRepeatWinners: v })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span>
                        {t(
                          "mascotRacer:showNamesOnTrack",
                          "Exibir nomes na pista",
                        )}
                      </span>
                      <Switch
                        checked={form.showNames}
                        onCheckedChange={(v) =>
                          setForm({ ...form, showNames: v })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span>
                        {t("mascotRacer:soundEffects", "Efeitos sonoros")}
                      </span>
                      <Switch
                        checked={form.soundEffects}
                        onCheckedChange={(v) =>
                          setForm({ ...form, soundEffects: v })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span>
                        {t("mascotRacer:reducedAnimation", "Animação reduzida")}
                      </span>
                      <Switch
                        checked={form.animationIntensity === "reduced"}
                        onCheckedChange={(v) =>
                          setForm({
                            ...form,
                            animationIntensity: v ? "reduced" : "normal",
                          })
                        }
                      />
                    </div>
                  </CardContent>
                )}
              </Card>
            </div>

            {/* Right Column (55%): Compact Live Preview */}
            <div className="lg:col-span-7 lg:sticky lg:top-3">
              <Card className="border border-border bg-card overflow-hidden">
                <CardContent className="p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-primary" />
                      <span className="text-xs font-bold">
                        {t(
                          "mascotRacer:scenarioPreview",
                          "Pré-visualização do cenário",
                        )}
                      </span>
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-amber-500/10 text-amber-400 border-amber-500/25"
                      >
                        {t(
                          "mascotRacer:simulationNotice",
                          "Simulação — não executa sorteio real",
                        )}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2">
                      <Select
                        aria-label={t(
                          "mascotRacer:graphicsQuality",
                          "Qualidade gráfica",
                        )}
                        value={deviceQuality}
                        onChange={(e) => {
                          const val = e.target.value as GraphicsQualityProfile;
                          setDeviceQuality(val);
                          if (typeof window !== "undefined") {
                            localStorage.setItem(
                              "meetstack_racer_device_quality",
                              val,
                            );
                          }
                        }}
                        className="h-7 rounded-md border border-border bg-background px-2 text-[11px]"
                      >
                        <option value="eco">
                          {t("mascotRacer:qualityEco", "Econômica")}
                        </option>
                        <option value="balanced">
                          {t("mascotRacer:qualityBalanced", "Equilibrada")}
                        </option>
                        <option value="cinematic">
                          {t("mascotRacer:qualityCinematic", "Alta qualidade")}
                        </option>
                      </Select>
                      <Button
                        type="button"
                        size="sm"
                        variant={previewRunning ? "outline" : "default"}
                        onClick={() => {
                          if (previewRunning) {
                            setPreviewRunning(false);
                            setPreviewStartedAt(null);
                          } else {
                            setPreviewStartedAt(new Date().toISOString());
                            setPreviewRunning(true);
                          }
                        }}
                        className="h-7 px-2.5 text-xs gap-1"
                      >
                        {previewRunning ? (
                          <>
                            <RotateCcw className="w-3 h-3" />
                            <span>{t("mascotRacer:restart", "Reiniciar")}</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3" />
                            <span>
                              {t("mascotRacer:simulateRace", "Simular corrida")}
                            </span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  <MascotRacerRenderer
                    themeId={form.themeId}
                    trackId={form.trackId}
                    customMascot={null}
                    status={previewRunning ? "racing" : "lobby"}
                    racers={PREVIEW_RACERS}
                    durationSeconds={form.durationSeconds}
                    raceStartedAt={previewStartedAt}
                    countdownEndsAt={null}
                    showNames={form.showNames}
                    animationIntensity={form.animationIntensity}
                    qualityProfile={deviceQuality}
                    heightClassName="h-[300px] sm:h-[340px] lg:h-[380px]"
                  />

                  {/* Compact Summary Strip */}
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    <div className="px-2.5 py-1.5 rounded-lg bg-muted/40 border border-border/60">
                      <div className="text-[10px] text-muted-foreground">
                        {t("mascotRacer:scenario", "Cenário")}
                      </div>
                      <div className="font-semibold truncate">
                        {t(
                          `mascotRacer:scenarios.${form.trackId}`,
                          selectedTrack.namePt,
                        )}
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-lg bg-muted/40 border border-border/60">
                      <div className="text-[10px] text-muted-foreground">
                        {t("mascotRacer:duration", "Duração")}
                      </div>
                      <div className="font-mono font-semibold">
                        {form.durationSeconds}s
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-lg bg-muted/40 border border-border/60">
                      <div className="text-[10px] text-muted-foreground">
                        {t("mascotRacer:winners", "Vencedores")}
                      </div>
                      <div className="font-mono font-semibold">
                        {form.winnerCount}
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-lg bg-muted/40 border border-border/60">
                      <div className="text-[10px] text-muted-foreground">
                        {t("mascotRacer:choice", "Escolha")}
                      </div>
                      <div className="font-mono font-semibold">
                        {form.selectionTimeoutSeconds}s
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </form>
    );
  }

  /* ------------------------------------------------------------------
   * Dashboard (Clean Central Management + Intentional Empty State)
   * ------------------------------------------------------------------ */
  const statusCounts = {
    all: races.length,
    active: races.filter((r) => !r.archived).length,
    disabled: races.filter((r) => Boolean(r.archived)).length,
  };

  const visibleRaces = races
    .filter((r) => {
      if (raceStatusFilter === "active" && r.archived) return false;
      if (raceStatusFilter === "disabled" && !r.archived) return false;
      return raceSearch.trim()
        ? r.title.toLowerCase().includes(raceSearch.trim().toLowerCase())
        : true;
    })
    .sort((a, b) =>
      raceSort === "name"
        ? a.title.localeCompare(b.title)
        : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );

  return (
    <div className="space-y-6" data-testid="mascot-racer-dashboard">
      <EngagementCatalogHeader
        title={t("mascotRacer:title", "Mascot Racer")}
        description={t(
          "mascotRacer:dashboardSubtitle",
          "Sorteios gamificados com corridas animadas e participação pelo celular.",
        )}
        extraActions={
          <Button
            size="sm"
            data-testid="racer-new-btn"
            onClick={() => {
              setEditingId(null);
              setForm(DEFAULT_CONFIG);
              setPreviewRunning(false);
              setViewMode("editor");
            }}
            className="gap-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t("mascotRacer:newRace", "Nova corrida")}</span>
          </Button>
        }
      />

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-muted-foreground">
          {t("mascotRacer:loadingRaces", "Carregando corridas...")}
        </p>
      ) : races.length === 0 ? (
        /* Intentional Empty State using native mascots */
        <Card
          className="border border-dashed border-border bg-card/50"
          data-testid="mascot-racer-empty-state"
        >
          <CardContent className="py-12 px-6 flex flex-col items-center text-center gap-4">
            <div className="flex items-center gap-3">
              <PixelMascotSprite
                species="capybara"
                palette="original"
                animation="idle"
                size={56}
              />
              <PixelMascotSprite
                species="duck"
                palette="original"
                animation="victory"
                size={64}
              />
              <PixelMascotSprite
                species="frog"
                palette="original"
                animation="idle"
                size={56}
              />
            </div>
            <div className="space-y-1 max-w-md">
              <h2 className="text-base font-bold">
                {t("mascotRacer:createFirstRace", "Crie sua primeira corrida")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t(
                  "mascotRacer:createFirstRaceDesc",
                  "Organize um sorteio divertido com mascotes animados e participação pelo celular.",
                )}
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setEditingId(null);
                setForm(DEFAULT_CONFIG);
                setPreviewRunning(false);
                setViewMode("editor");
              }}
              className="gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{t("mascotRacer:createRace", "Criar corrida")}</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Status Filter Tabs + Search & Sort Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label={t(
                "mascotRacer:filterByStatus",
                "Filtrar corridas por status",
              )}
              className="flex items-center gap-1 p-1 rounded-lg bg-muted/60 border border-border overflow-x-auto"
            >
              {(
                [
                  { id: "active", label: t("common:activePlural", "Ativas") },
                  {
                    id: "disabled",
                    label: t("common:disabledPlural", "Desativadas"),
                  },
                  { id: "all", label: t("common:all", "Todas") },
                ] as const
              ).map((tab) => {
                const active = raceStatusFilter === tab.id;
                const count = statusCounts[tab.id];
                return (
                  <Button
                    key={tab.id}
                    type="button"
                    variant="ghost"
                    size="xs"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setRaceStatusFilter(tab.id)}
                    className={cn(
                      "rounded-md font-medium whitespace-nowrap",
                      active
                        ? "bg-card text-foreground shadow-sm hover:bg-card"
                        : "text-muted-foreground hover:text-foreground hover:bg-transparent",
                    )}
                  >
                    <span>{tab.label}</span>
                    {count > 0 && (
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {count}
                      </span>
                    )}
                  </Button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  value={raceSearch}
                  onChange={(e) => setRaceSearch(e.target.value)}
                  placeholder={t(
                    "mascotRacer:searchRacePlaceholder",
                    "Buscar corrida...",
                  )}
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Select
                aria-label={t("mascotRacer:sortRaces", "Ordenar corridas")}
                value={raceSort}
                onChange={(e) =>
                  setRaceSort(e.target.value as "recent" | "name")
                }
                wrapperClassName="w-auto"
                className="h-8 rounded-md border border-border bg-card px-2.5 text-xs"
              >
                <option value="recent">
                  {t("mascotRacer:sortRecent", "Mais recentes")}
                </option>
                <option value="name">
                  {t("mascotRacer:sortName", "Nome (A–Z)")}
                </option>
              </Select>
            </div>
          </div>

          {visibleRaces.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card/50 p-8 text-center text-xs text-muted-foreground">
              {t(
                "mascotRacer:noRacesForFilter",
                "Nenhuma corrida encontrada para este filtro.",
              )}
            </div>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleRaces.map((race) => {
              const track =
                TRACK_CATALOG[race.trackId] ?? TRACK_CATALOG.countryside;
              const statusMeta = (() => {
                switch (race.sessionStatus) {
                  case "lobby":
                    return {
                      badge: t(
                        "mascotRacer:registrationsOpen",
                        "Inscrições abertas",
                      ),
                      cta: t("mascotRacer:openRoom", "Acessar sala"),
                      tone: "bg-emerald-500/90 text-white border-emerald-400/40",
                    };
                  case "ready_check":
                  case "ready_to_start":
                  case "locked":
                    return {
                      badge: t("mascotRacer:preparation", "Preparação"),
                      cta: t(
                        "mascotRacer:continuePreparation",
                        "Continuar preparação",
                      ),
                      tone: "bg-amber-500/90 text-slate-950 border-amber-400/40",
                    };
                  case "countdown":
                  case "racing":
                    return {
                      badge: t("mascotRacer:live", "Ao vivo"),
                      cta: t("mascotRacer:followRace", "Acompanhar corrida"),
                      tone: "bg-sky-500/90 text-white border-sky-400/40",
                    };
                  case "revealed":
                    return {
                      badge: t("mascotRacer:result", "Resultado"),
                      cta: t("mascotRacer:viewResult", "Acessar resultado"),
                      tone: "bg-violet-500/90 text-white border-violet-400/40",
                    };
                  case "finished":
                    return {
                      badge: t("mascotRacer:finished", "Encerrada"),
                      cta: t("mascotRacer:history", "Ver histórico"),
                      tone: "bg-slate-700/90 text-slate-200 border-slate-500/40",
                    };
                  default:
                    return {
                      badge: t("mascotRacer:ready", "Pronta"),
                      cta: t("mascotRacer:accessRace", "Acessar corrida"),
                      tone: "bg-black/70 text-white border-white/15",
                    };
                }
              })();
              return (
                <Card
                  key={race.id}
                  data-testid={`racer-card-${race.id}`}
                  className="border border-border bg-card overflow-hidden flex flex-col justify-between"
                >
                  <div className="aspect-[16/7] w-full overflow-hidden bg-slate-900 relative">
                    <img
                      src={track.thumbnailUrl}
                      alt={t(
                        `mascotRacer:scenarios.${race.trackId}`,
                        track.namePt,
                      )}
                      className="w-full h-full object-cover [image-rendering:pixelated]"
                    />
                    <Badge
                      variant="secondary"
                      className="absolute bottom-2 left-2 text-[10px] bg-black/70 text-white border-white/15"
                    >
                      {t(`mascotRacer:scenarios.${race.trackId}`, track.namePt)}
                    </Badge>
                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      {race.activeSessionCode && (
                        <Badge
                          variant="secondary"
                          data-testid={`racer-code-${race.id}`}
                          className="text-[10px] font-mono bg-black/80 text-white border-white/20"
                        >
                          #{race.activeSessionCode}
                        </Badge>
                      )}
                      <Badge
                        variant="secondary"
                        className={cn(
                          "text-[10px] border",
                          race.archived
                            ? "bg-amber-500/85 text-slate-950 border-amber-400/40"
                            : statusMeta.tone,
                        )}
                      >
                        {race.archived ? "Desativada" : statusMeta.badge}
                      </Badge>
                    </div>
                  </div>

                  <CardContent className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="text-sm font-bold truncate">
                        {race.title}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2">
                        <span>
                          {race.participantCount ?? 0}{" "}
                          {t(
                            "mascotRacer:competitors",
                            "competidores",
                          ).toLowerCase()}
                        </span>
                        <span>•</span>
                        <span>
                          {t("mascotRacer:roundNumber", "Rodada #{{number}}", {
                            number: race.roundNumber ?? 1,
                          })}
                        </span>
                        <span>•</span>
                        <span>{race.durationSeconds}s</span>
                        <span>•</span>
                        <span>
                          {race.winnerCount}{" "}
                          {t("mascotRacer:winnerOrWinners", "vencedor(es)")}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          data-testid={`racer-edit-${race.id}`}
                          onClick={() => {
                            setEditingId(race.id);
                            setForm({
                              ...DEFAULT_CONFIG,
                              ...race,
                              mascotMode: "participant_choice",
                              customMascotId: null,
                            });
                            setPreviewRunning(false);
                            setViewMode("editor");
                          }}
                          className="h-7 px-2 text-xs gap-1"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{t("common:edit", "Editar")}</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDuplicate(race.id)}
                          className="h-7 px-2 text-xs"
                        >
                          {t("common:duplicate", "Duplicar")}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleToggleActive(race)}
                          className="h-7 px-2 text-xs"
                        >
                          {race.archived ? "Ativar" : "Desativar"}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          data-testid={`racer-delete-${race.id}`}
                          aria-label={`${t("mascotRacer:deleteRace", "Excluir corrida")}: ${race.title}`}
                          onClick={() => setDeleteTarget(race)}
                          className="h-7 px-2 text-xs text-rose-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>

                      <Button
                        size="sm"
                        disabled={Boolean(race.archived)}
                        data-testid={`racer-launch-${race.id}`}
                        onClick={() => void handleStartSession(race.id)}
                        className="h-7 px-3 text-xs gap-1"
                      >
                        <Users className="w-3 h-3" />
                        <span>{statusMeta.cta}</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
        title={t("mascotRacer:deleteRaceTitle", "Excluir corrida?")}
        description={t(
          "mascotRacer:deleteRaceConfirm",
          `A corrida "${deleteTarget?.title ?? ""}" será removida permanentemente e seu código de participação será invalidado.`,
        )}
        confirmLabel={
          deleting
            ? t("common:deleting", "Excluindo...")
            : t("common:delete", "Excluir")
        }
        variant="danger"
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
