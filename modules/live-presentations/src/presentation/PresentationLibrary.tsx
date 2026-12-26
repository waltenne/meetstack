import { useMemo, useState } from "react";
import {
  Presentation,
  Tv,
  ExternalLink,
  Layers,
  Clock,
  Trash2,
  Play,
  Radio,
  Wifi,
  WifiOff,
  Sparkles,
  Edit3,
} from "lucide-react";
import type { PresentationDeck } from "@meetstack/contracts";
import {
  AlertDialog,
  Badge,
  Button,
  EngagementCatalogHeader,
  EngagementEmptyState,
  EngagementResourceCard,
  EngagementResourceTable,
  type CatalogViewMode,
  type EngagementTableColumn,
} from "@meetstack/ui";
import type { CreatePresentationSessionResult } from "./client.js";

interface PresentationLibraryProps {
  decks: PresentationDeck[];
  activeSession: CreatePresentationSessionResult | null;
  onSelectDeck: (deck: PresentationDeck) => void;
  onOpenCreateModal: () => void;
  onLoadDemo: () => void;
  onDeleteDeck: (id: string) => void;
  onEndSession: () => void;
}

const SOURCE_LABELS: Record<string, string> = {
  pdf: "PDF",
  pptx: "PPTX",
  markdown: "Markdown",
  google_slides: "Google Slides",
  slidev: "Slidev",
  canva: "Canva",
  native: "Nativa",
};

export function PresentationLibrary({
  decks,
  activeSession,
  onSelectDeck,
  onOpenCreateModal,
  onLoadDemo,
  onDeleteDeck,
  onEndSession,
}: PresentationLibraryProps) {
  const [deckToDelete, setDeckToDelete] = useState<PresentationDeck | null>(
    null,
  );
  const [endSessionConfirm, setEndSessionConfirm] = useState(false);
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<
    "active" | "disabled" | "all"
  >("active");
  const [disabledIds, setDisabledIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem("meetstack_disabled_decks_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(String);
      }
    } catch {
      /* ignore */
    }
    return [];
  });
  const [viewMode, setViewMode] = useState<CatalogViewMode>("grid");

  const activeDeck = activeSession
    ? decks.find(
        (d) => d.id === (activeSession as { deckId?: string }).deckId,
      ) || decks[0]
    : null;

  const isDeckDisabled = (deckId: string) => disabledIds.includes(deckId);

  const handleToggleDeckActive = (deckId: string) => {
    const next = isDeckDisabled(deckId)
      ? disabledIds.filter((id) => id !== deckId)
      : [...disabledIds, deckId];
    setDisabledIds(next);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          "meetstack_disabled_decks_v1",
          JSON.stringify(next),
        );
      } catch {
        /* ignore */
      }
    }
  };

  const statusCounts = useMemo(
    () => ({
      all: decks.length,
      active: decks.filter((d) => !disabledIds.includes(d.id)).length,
      disabled: decks.filter((d) => disabledIds.includes(d.id)).length,
    }),
    [decks, disabledIds],
  );

  const filteredDecks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return decks.filter((d) => {
      const disabled = disabledIds.includes(d.id);
      if (statusFilter === "active" && disabled) return false;
      if (statusFilter === "disabled" && !disabled) return false;
      const src = d.source ?? "native";
      if (sourceFilter !== "all" && src !== sourceFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.description ?? "").toLowerCase().includes(q) ||
        (d.author ?? "").toLowerCase().includes(q)
      );
    });
  }, [decks, search, sourceFilter, statusFilter, disabledIds]);

  const totalSlides = useMemo(
    () => decks.reduce((acc, d) => acc + d.slides.length, 0),
    [decks],
  );
  const offlineCount = useMemo(
    () =>
      decks.filter((d) => d.source !== "google_slides" && d.source !== "canva")
        .length,
    [decks],
  );

  const columns: EngagementTableColumn<PresentationDeck>[] = [
    {
      key: "title",
      header: "Apresentação",
      render: (d) => (
        <div>
          <p className="font-medium text-foreground">{d.title}</p>
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {d.author ? `${d.author} · ` : ""}
            {d.description || "Apresentação interativa MeetStack"}
          </p>
        </div>
      ),
    },
    {
      key: "source",
      header: "Formato",
      render: (d) => (
        <Badge variant="secondary" className="text-[11px]">
          {SOURCE_LABELS[d.source ?? "native"] ?? "Nativa"}
        </Badge>
      ),
    },
    {
      key: "slides",
      header: "Slides",
      render: (d) => (
        <span className="tabular-nums text-muted-foreground">
          {d.slides.length}
        </span>
      ),
    },
    {
      key: "duration",
      header: "Duração",
      className: "hidden md:table-cell",
      render: (d) => (
        <span className="tabular-nums text-xs text-muted-foreground">
          ~{d.targetDurationMinutes || 20} min
        </span>
      ),
    },
    {
      key: "actions",
      header: "Ações",
      className: "text-right",
      render: (d) => (
        <div
          className="inline-flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onSelectDeck(d)}
            title="Abrir Studio"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeckToDelete(d)}
            title="Excluir"
          >
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  const renderCover = (d: PresentationDeck) => {
    const coverSlide = d.slides[0];
    const isExternal = d.source === "google_slides" || d.source === "canva";
    if (coverSlide?.imageUrl) {
      return (
        <img
          src={coverSlide.imageUrl}
          alt={d.title}
          className="h-full w-full object-contain bg-background p-1 transition-transform duration-300 group-hover:scale-[1.02]"
          loading="lazy"
        />
      );
    }
    if (coverSlide?.externalEmbedUrl) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-primary/10 via-card to-muted p-4 text-center">
          <Tv className="h-6 w-6 text-primary" />
          <span className="font-mono text-[11px] text-muted-foreground">
            {d.source === "slidev"
              ? "Slidev Bundle"
              : `Embed ${d.source === "canva" ? "Canva" : "Google Slides"}`}
          </span>
        </div>
      );
    }
    return (
      <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-primary/10 via-card to-muted/70 p-4">
        <span className="w-fit rounded-full border border-border bg-card/80 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          {SOURCE_LABELS[d.source ?? "native"] ?? "Nativa"}
        </span>
        <p className="line-clamp-2 text-xs font-bold text-foreground">
          {coverSlide?.showAudienceQr ? d.title : coverSlide?.title || d.title}
        </p>
        <span className="font-mono text-[10px] text-muted-foreground">
          {isExternal
            ? "Player externo"
            : `${d.slides.filter((s) => !s.showAudienceQr).length} slides`}
        </span>
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 px-2 py-2 sm:px-4">
      {/* Active Session Banner */}
      {activeSession && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-primary/30 bg-primary/10 p-4 md:flex-row md:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/20 text-primary">
              <Radio className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Sessão ao Vivo Ativa
                </span>
                <span className="rounded border border-primary/30 bg-card px-2 py-0.5 font-mono text-xs font-bold text-foreground">
                  {activeSession.code}
                </span>
              </div>
              <p className="mt-0.5 text-sm font-semibold text-foreground">
                {activeDeck ? activeDeck.title : "Apresentação em execução"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeDeck && (
              <Button
                size="sm"
                onClick={() => onSelectDeck(activeDeck)}
                className="gap-1.5"
              >
                <Play className="h-3.5 w-3.5" />
                Voltar à sessão
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                window.open(
                  `/stage/${activeSession.code}`,
                  "_blank",
                  "noopener,noreferrer",
                )
              }
              className="gap-1.5"
            >
              <Tv className="h-3.5 w-3.5" />
              Abrir Telão
              <ExternalLink className="h-3 w-3 opacity-60" />
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setEndSessionConfirm(true)}
            >
              Encerrar
            </Button>
          </div>
        </div>
      )}

      <EngagementCatalogHeader
        title="Presentation Studio"
        description="Gerencie apresentações nativas, Slidev, PDF, PPTX, Google Slides e Canva com controle offline-first."
        createLabel="Nova apresentação"
        onCreate={onOpenCreateModal}
        extraActions={
          <Button
            variant="outline"
            size="sm"
            onClick={onLoadDemo}
            className="gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Carregar Demo
          </Button>
        }
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Buscar apresentações..."
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        metrics={
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                label: "Apresentações",
                value: decks.length,
                icon: Presentation,
              },
              { label: "Total de slides", value: totalSlides, icon: Layers },
              { label: "100% Offline", value: offlineCount, icon: WifiOff },
              {
                label: "Sessão ativa",
                value: activeSession ? activeSession.code : "—",
                icon: Radio,
              },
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
        filters={
          <div className="flex items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted/50 p-0.5">
            {(
              [
                ["all", "Todas"],
                ["slidev", "Slidev"],
                ["markdown", "Markdown"],
                ["pdf", "PDF"],
                ["pptx", "PPTX"],
                ["google_slides", "Google Slides"],
                ["canva", "Canva"],
              ] as Array<[string, string]>
            ).map(([key, label]) => (
              <Button
                key={key}
                type="button"
                variant={sourceFilter === key ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setSourceFilter(key)}
                className={`h-7 whitespace-nowrap px-2.5 text-xs ${
                  sourceFilter === key
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </Button>
            ))}
          </div>
        }
      />

      {decks.length > 0 && (
        <div
          role="tablist"
          aria-label="Filtrar apresentações por status"
          className="flex items-center gap-1 p-1 rounded-lg bg-muted/60 border border-border overflow-x-auto w-fit"
        >
          {(
            [
              { id: "active", label: "Ativas" },
              { id: "disabled", label: "Desativadas" },
              { id: "all", label: "Todas" },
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

      {filteredDecks.length === 0 ? (
        <EngagementEmptyState
          icon={<Presentation className="h-5 w-5" />}
          title="Nenhuma apresentação encontrada"
          description="Crie ou importe uma apresentação em Markdown, Slidev, PDF, PPTX, Google Slides ou Canva."
          actionLabel="Nova apresentação"
          onAction={onOpenCreateModal}
        />
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredDecks.map((d) => {
            const isDeckActive = Boolean(
              activeSession && activeDeck?.id === d.id,
            );
            const isExternal: boolean =
              d.source === "google_slides" || d.source === "canva";
            return (
              <EngagementResourceCard
                key={d.id}
                title={d.title}
                subtitle={
                  (d.author ? `${d.author} · ` : "") +
                  (d.description || "Apresentação interativa MeetStack")
                }
                statusLabel={
                  isDeckDisabled(d.id)
                    ? "Desativada"
                    : isDeckActive
                      ? "Ao vivo"
                      : "Ativa"
                }
                statusVariant={
                  isDeckDisabled(d.id)
                    ? "outline"
                    : isDeckActive
                      ? "default"
                      : "secondary"
                }
                preview={renderCover(d)}
                onOpen={() => onSelectDeck(d)}
                meta={
                  <>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3 w-3" />
                      {d.slides.length} slides
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />~
                      {d.targetDurationMinutes || 20}m
                    </span>
                    <span className="inline-flex items-center gap-1">
                      {isExternal ? (
                        <Wifi className="h-3 w-3 text-amber-500" />
                      ) : (
                        <WifiOff className="h-3 w-3 text-emerald-500" />
                      )}
                      {isExternal ? "Online" : "Offline"}
                    </span>
                  </>
                }
                actions={
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isDeckDisabled(d.id)}
                      onClick={() => onSelectDeck(d)}
                      className="h-7 gap-1 px-2.5 text-xs"
                    >
                      <Edit3 className="h-3 w-3" />
                      Abrir Studio
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleToggleDeckActive(d.id)}
                      className="h-7 px-2 text-xs"
                    >
                      {isDeckDisabled(d.id) ? "Ativar" : "Desativar"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 text-destructive"
                      onClick={() => setDeckToDelete(d)}
                      title="Excluir apresentação"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </>
                }
              />
            );
          })}
        </div>
      ) : (
        <EngagementResourceTable
          items={filteredDecks}
          keyExtractor={(d) => d.id}
          columns={columns}
          onRowClick={(d) => onSelectDeck(d)}
        />
      )}

      <AlertDialog
        open={Boolean(deckToDelete)}
        onOpenChange={(open) => {
          if (!open) setDeckToDelete(null);
        }}
        title="Excluir apresentação?"
        description={`A apresentação "${deckToDelete?.title ?? ""}" será removida permanentemente.`}
        confirmLabel="Excluir"
        variant="danger"
        onConfirm={() => {
          if (!deckToDelete) return;
          onDeleteDeck(deckToDelete.id);
          setDeckToDelete(null);
        }}
      />

      <AlertDialog
        open={endSessionConfirm}
        onOpenChange={setEndSessionConfirm}
        title="Encerrar sessão ao vivo?"
        description="O telão e os participantes conectados serão desconectados da sessão atual."
        confirmLabel="Encerrar sessão"
        variant="danger"
        onConfirm={() => {
          setEndSessionConfirm(false);
          onEndSession();
        }}
      />
    </div>
  );
}
