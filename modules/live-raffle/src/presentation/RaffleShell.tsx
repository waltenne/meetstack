import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Edit3,
  Gift,
  Play,
  Radio,
  Ticket,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import {
  AlertDialog,
  Badge,
  Button,
  CreateResourceDialog,
  EngagementCatalogHeader,
  EngagementEmptyState,
  EngagementResourceCard,
  EngagementResourceTable,
  Input,
  type CatalogViewMode,
  type EngagementTableColumn,
} from "@meetstack/ui";
import { StagePanel } from "./StagePanel.js";
import { DrawStudioView, type DrawDraftConfig } from "./DrawStudioView.js";

const STORAGE_KEY = "meetstack_draw_studio_configs_v1";

function loadSavedDraws(): DrawDraftConfig[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as DrawDraftConfig[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    /* ignore */
  }
  return [
    {
      id: "draw_default_1",
      title: "Sorteio Principal do Evento",
      eventName: "MeetStack Live",
      winnersCount: 1,
      excludePreviousWinners: true,
      celebrationStyle: "confetti",
      themeTone: "primary",
      prizes: ["Kit Swag Exclusivo"],
      sampleParticipants: [],
      updatedAt: new Date().toISOString(),
    },
  ];
}

export function RaffleShell() {
  const { t } = useTranslation(["raffle"]);
  const [draws, setDraws] = useState<DrawDraftConfig[]>(loadSavedDraws);
  const [mode, setMode] = useState<"catalog" | "studio" | "live">("catalog");
  const [activeHostSession, setActiveHostSession] = useState<{
    code: string;
    drawId?: string;
  } | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const active = localStorage.getItem("meetstack_host_session");
      if (active) {
        const parsed = JSON.parse(active) as { code?: string; drawId?: string };
        if (parsed?.code && parsed.code.length === 6) {
          return { code: parsed.code, drawId: parsed.drawId };
        }
      }
    } catch {
      /* ignore */
    }
    return null;
  });
  const [selectedId, setSelectedId] = useState<string | null>(
    () => draws[0]?.id ?? null,
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "active" | "disabled" | "all"
  >("active");
  const [viewMode, setViewMode] = useState<CatalogViewMode>("grid");
  const [createOpen, setCreateOpen] = useState(false);
  const [newEventName, setNewEventName] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DrawDraftConfig | null>(
    null,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draws));
    } catch {
      /* ignore */
    }
  }, [draws]);

  useEffect(() => {
    if (activeHostSession) setMode("live");
  }, [activeHostSession]);

  const liveSessionId = useMemo(() => {
    if (!activeHostSession) return null;
    return activeHostSession.drawId ?? draws[0]?.id ?? null;
  }, [draws, activeHostSession]);

  const handleCloseLiveSession = () => {
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("meetstack_host_session");
      } catch {
        /* ignore */
      }
    }
    setActiveHostSession(null);
  };

  const isDrawDisabled = (d: DrawDraftConfig) =>
    Boolean((d as DrawDraftConfig & { disabled?: boolean }).disabled);

  const handleToggleDrawActive = (drawId: string) => {
    const next = draws.map((d) =>
      d.id === drawId
        ? ({
            ...d,
            disabled: !isDrawDisabled(d),
            updatedAt: new Date().toISOString(),
          } as DrawDraftConfig)
        : d,
    );
    setDraws(next);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    }
  };

  const statusCounts = useMemo(
    () => ({
      all: draws.length,
      active: draws.filter((d) => !isDrawDisabled(d)).length,
      disabled: draws.filter((d) => isDrawDisabled(d)).length,
    }),
    [draws],
  );

  const filteredDraws = useMemo(() => {
    const q = search.trim().toLowerCase();
    return draws.filter((d) => {
      if (statusFilter === "active" && isDrawDisabled(d)) return false;
      if (statusFilter === "disabled" && !isDrawDisabled(d)) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.eventName.toLowerCase().includes(q)
      );
    });
  }, [draws, search, statusFilter]);

  const activeDraft =
    draws.find((d) => d.id === selectedId) ?? draws[0] ?? null;

  const handleCreate = (title: string) => {
    const next: DrawDraftConfig = {
      id: `draw_${Date.now()}`,
      title,
      eventName: newEventName.trim() || "MeetStack Live",
      winnersCount: 1,
      excludePreviousWinners: true,
      celebrationStyle: "confetti",
      themeTone: "primary",
      prizes: [],
      sampleParticipants: [],
      updatedAt: new Date().toISOString(),
    };
    setDraws((prev) => [next, ...prev]);
    setSelectedId(next.id);
    setNewEventName("");
    setCreateOpen(false);
    setMode("studio");
  };

  if (mode === "studio" && activeDraft) {
    return (
      <DrawStudioView
        draft={activeDraft}
        onChange={(updated) =>
          setDraws((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item)),
          )
        }
        onBack={() => setMode("catalog")}
        onLaunchLive={() => setMode("live")}
      />
    );
  }

  if (mode === "live") {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-border bg-card px-4 py-2">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMode("catalog")}
              className="gap-1.5"
            >
              <ArrowLeft className="h-4 w-4" />
              Catálogo de Sorteios
            </Button>
            {activeDraft && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setMode("studio")}
                className="gap-1.5"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Abrir Studio
              </Button>
            )}
          </div>
          <Badge variant="default" className="gap-1 text-xs">
            <Radio className="h-3 w-3 animate-pulse" />
            Live Control Room
          </Badge>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <StagePanel />
        </div>
      </div>
    );
  }

  const columns: EngagementTableColumn<DrawDraftConfig>[] = [
    {
      key: "title",
      header: "Sorteio",
      render: (d) => (
        <div>
          <p className="font-medium text-foreground">{d.title}</p>
          <p className="text-xs text-muted-foreground">{d.eventName}</p>
        </div>
      ),
    },
    {
      key: "winners",
      header: "Vencedores / rodada",
      render: (d) => (
        <span className="tabular-nums text-muted-foreground">
          {d.winnersCount}
        </span>
      ),
    },
    {
      key: "prizes",
      header: "Prêmios",
      render: (d) => (
        <span className="tabular-nums text-muted-foreground">
          {d.prizes.length}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Ações",
      className: "text-right",
      render: (d) => (
        <div
          className="inline-flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSelectedId(d.id);
              setMode("studio");
            }}
          >
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSelectedId(d.id);
              setMode("live");
            }}
          >
            <Play className="h-3.5 w-3.5 text-primary" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`${t("raffle:deleteDraw", "Excluir sorteio")}: ${d.title}`}
            onClick={() => setDeleteTarget(d)}
          >
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 px-2 py-2 sm:px-4">
      {activeHostSession && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm">
            <Radio className="h-4 w-4 text-primary" />
            <span className="font-medium text-foreground">
              Sessão de sorteio em andamento
            </span>
            <Badge variant="secondary" className="font-mono text-xs">
              #{activeHostSession.code}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => setMode("live")}
              className="h-7 gap-1 px-2.5 text-xs"
            >
              <Play className="h-3 w-3" />
              Voltar à sessão
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleCloseLiveSession}
              className="h-7 px-2.5 text-xs text-destructive"
            >
              Encerrar
            </Button>
          </div>
        </div>
      )}
      <EngagementCatalogHeader
        title="Draw Studio — Sorteios ao vivo"
        description="Configure regras, prêmios e elegibilidade no Studio e conduza sorteios auditáveis via CSRNG no Live Control Room."
        createLabel="Novo sorteio"
        onCreate={() => setCreateOpen(true)}
        extraActions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMode("live")}
            className="gap-1.5"
          >
            <Radio className="h-3.5 w-3.5 text-primary" />
            Live Control Room
          </Button>
        }
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Buscar sorteios..."
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        metrics={
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Sorteios", value: draws.length, icon: Ticket },
              {
                label: "Prêmios cadastrados",
                value: draws.reduce((a, b) => a + b.prizes.length, 0),
                icon: Gift,
              },
              {
                label: "Vencedores/rodada",
                value: activeDraft?.winnersCount ?? 1,
                icon: Trophy,
              },
              { label: "Seleção segura", value: "CSRNG", icon: Users },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3"
                >
                  <div>
                    <div className="text-xs text-muted-foreground">
                      {kpi.label}
                    </div>
                    <div className="text-xl font-bold tabular-nums text-foreground">
                      {kpi.value}
                    </div>
                  </div>
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </div>
              );
            })}
          </div>
        }
      />

      {draws.length > 0 && (
        <div
          role="tablist"
          aria-label="Filtrar sorteios por status"
          className="flex items-center gap-1 p-1 rounded-lg bg-muted/60 border border-border overflow-x-auto w-fit"
        >
          {(
            [
              { id: "active", label: "Ativos" },
              { id: "disabled", label: "Desativados" },
              { id: "all", label: "Todos" },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            const count = statusCounts[tab.id];
            return (
              <Button
                key={tab.id}
                type="button"
                variant="ghost"
                size="xs"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md font-medium whitespace-nowrap ${
                  active
                    ? "bg-card text-foreground shadow-sm hover:bg-card"
                    : "text-muted-foreground hover:text-foreground hover:bg-transparent"
                }`}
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
      )}

      {filteredDraws.length === 0 ? (
        <EngagementEmptyState
          icon={<Ticket className="h-5 w-5" />}
          title="Crie seu primeiro sorteio ao vivo"
          description="Configure participantes, prêmios e simule a revelação antes de ir ao vivo."
          actionLabel="Novo sorteio"
          onAction={() => setCreateOpen(true)}
        />
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDraws.map((d) => (
            <EngagementResourceCard
              key={d.id}
              title={d.title}
              subtitle={d.eventName}
              statusLabel={
                isDrawDisabled(d)
                  ? "Desativado"
                  : liveSessionId === d.id
                    ? "Ao vivo"
                    : "Ativo"
              }
              statusVariant={isDrawDisabled(d) ? "outline" : "secondary"}
              onOpen={() => {
                setSelectedId(d.id);
                setMode("studio");
              }}
              preview={
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-primary/15 via-card to-muted/60 p-4 text-center">
                  <Trophy className="h-7 w-7 text-primary" />
                  <p className="line-clamp-1 text-xs font-semibold text-foreground">
                    {d.prizes[0] || "Sorteio ao vivo CSRNG"}
                  </p>
                  <span className="rounded-full border border-border bg-card/80 px-2 py-0.5 text-[10px] text-muted-foreground">
                    {d.excludePreviousWinners
                      ? "Sem repetição"
                      : "Repetição liberada"}
                  </span>
                </div>
              }
              meta={
                <>
                  <span>{d.prizes.length} prêmio(s)</span>
                  <span>·</span>
                  <span>Tema: {d.themeTone}</span>
                </>
              }
              actions={
                <>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedId(d.id);
                        setMode("studio");
                      }}
                      className="h-7 gap-1 px-2.5 text-xs"
                    >
                      <Edit3 className="h-3 w-3" />
                      Studio
                    </Button>
                    <Button
                      size="sm"
                      disabled={isDrawDisabled(d)}
                      onClick={() => {
                        setSelectedId(d.id);
                        setMode("live");
                      }}
                      className="h-7 gap-1 px-2.5 text-xs"
                    >
                      <Play className="h-3 w-3" />
                      Ao vivo
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleToggleDrawActive(d.id)}
                      className="h-7 px-2 text-xs"
                    >
                      {isDrawDisabled(d) ? "Ativar" : "Desativar"}
                    </Button>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0 text-destructive"
                    aria-label={`${t("raffle:deleteDraw", "Excluir sorteio")}: ${d.title}`}
                    onClick={() => setDeleteTarget(d)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </>
              }
            />
          ))}
        </div>
      ) : (
        <EngagementResourceTable
          items={filteredDraws}
          keyExtractor={(d) => d.id}
          columns={columns}
          onRowClick={(d) => {
            setSelectedId(d.id);
            setMode("studio");
          }}
        />
      )}

      <CreateResourceDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Novo sorteio ao vivo"
        description="Configure o nome do sorteio e abra o Draw Studio."
        nameLabel="Título do sorteio"
        namePlaceholder="Ex.: Sorteio Encerramento Keynote"
        submitLabel="Criar e abrir Studio"
        onSubmit={handleCreate}
        extraFields={
          <div className="space-y-1.5">
            <label
              htmlFor="draw-event-name"
              className="block text-xs font-medium text-foreground"
            >
              Evento (opcional)
            </label>
            <Input
              id="draw-event-name"
              value={newEventName}
              onChange={(e) => setNewEventName(e.target.value)}
              placeholder="Ex.: MeetStack Conf 2026"
            />
          </div>
        }
      />

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Excluir configuração de sorteio?"
        description={`A configuração "${deleteTarget?.title ?? ""}" será removida do catálogo local.`}
        confirmLabel="Excluir"
        variant="danger"
        onConfirm={() => {
          if (!deleteTarget) return;
          const targetId = deleteTarget.id;
          const next = draws.filter((d) => d.id !== targetId);
          setDraws(next);
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
              if (
                activeHostSession &&
                (activeHostSession.drawId === targetId || next.length === 0)
              ) {
                localStorage.removeItem("meetstack_host_session");
                setActiveHostSession(null);
              }
            } catch {
              /* ignore */
            }
          }
          if (selectedId === targetId) {
            setSelectedId(next[0]?.id ?? null);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

export default RaffleShell;
