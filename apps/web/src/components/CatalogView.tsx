import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Search,
  Presentation,
  Gift,
  Sparkles,
  Cloud,
  Trophy,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from "lucide-react";
import { ToolManifest } from "@meetstack/contracts";
import { livePresentationsManifest } from "@meetstack/module-live-presentations/manifest";
import { liveRaffleManifest } from "@meetstack/module-live-raffle/manifest";
import {
  liveQuizManifest,
  wordCloudManifest,
} from "@meetstack/module-live-interactions/manifest";
import { mascotRacerManifest } from "@meetstack/module-mascot-racer/manifest";
import { crmManifest } from "@meetstack/module-crm/manifest";
import { Card, Button, Input, cn } from "@meetstack/ui";
import { NavRoute } from "./Sidebar.js";
import { useCapabilities } from "../context/CapabilitiesContext.js";

const TOOL_FEATURE_KEY: Record<string, string> = {
  crm: "crm",
  "live-presentations": "presentations",
  "live-raffle": "draws",
  "mascot-racer": "mascot_racer",
  "live-quiz": "interactions",
  "word-cloud": "interactions",
};

interface CatalogViewProps {
  onNavigate: (route: NavRoute) => void;
}

export function CatalogView({ onNavigate }: CatalogViewProps) {
  const { t } = useTranslation(["catalog", "common"]);
  const { isAllowed } = useCapabilities();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [expandedDetails, setExpandedDetails] = useState<
    Record<string, boolean>
  >({});

  const registeredTools: ToolManifest[] = useMemo(() => {
    return [
      crmManifest,
      livePresentationsManifest,
      liveRaffleManifest,
      mascotRacerManifest,
      liveQuizManifest,
      wordCloudManifest,
    ].filter((tool) => isAllowed(TOOL_FEATURE_KEY[tool.id] ?? tool.id, true));
  }, [isAllowed]);

  const getToolDescription = (tool: ToolManifest) => {
    return t(`catalog:descriptions.${tool.id}`, tool.description);
  };

  const getCapabilityLabel = (cap: string) => {
    return t(`catalog:capabilities.${cap}`, cap);
  };

  const filteredTools = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return registeredTools.filter((tool) => {
      const desc = getToolDescription(tool);
      const matchesCategory =
        selectedCategory === "all" || tool.category === selectedCategory;

      if (!query) {
        return matchesCategory;
      }

      const categoryLabel = (
        tool.category === "presentation"
          ? t("catalog:categoryPresentation", "Apresentação")
          : t("catalog:categoryEngagement", "Engajamento & Sorteios")
      ).toLowerCase();
      const matchesCategoryName =
        tool.category.toLowerCase().includes(query) ||
        categoryLabel.includes(query);

      const matchesName = tool.name.toLowerCase().includes(query);
      const matchesDesc = desc.toLowerCase().includes(query);
      const matchesCap = tool.capabilities.some((cap) => {
        const rawMatch = cap.toLowerCase().includes(query);
        const translatedMatch = getCapabilityLabel(cap)
          .toLowerCase()
          .includes(query);
        return rawMatch || translatedMatch;
      });

      return (
        (matchesName || matchesDesc || matchesCap || matchesCategoryName) &&
        matchesCategory
      );
    });
  }, [registeredTools, searchQuery, selectedCategory, t]);

  const categories = [
    { id: "all", label: t("catalog:categories.all", "Todas") },
    {
      id: "presentation",
      label: t("catalog:categories.presentation", "Apresentações"),
    },
    {
      id: "engagement",
      label: t("catalog:categories.engagement", "Engajamento & Sorteios"),
    },
  ];

  const toggleDetails = (toolId: string) => {
    setExpandedDetails((prev) => ({ ...prev, [toolId]: !prev[toolId] }));
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedCategory("all");
  };

  const renderStatusBadge = (status: ToolManifest["status"]) => {
    // Show badge only when it helps decision-making (e.g. Unavailable)
    if (status === "deprecated" || (status as string) === "unavailable") {
      return (
        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-destructive/10 text-destructive border border-destructive/20 shrink-0">
          {t("catalog:statusUnavailable", "Indisponível")}
        </span>
      );
    }
    // "available" / default tools do not show a redundant badge
    return null;
  };

  return (
    <div className="w-full max-w-[1120px] mx-auto space-y-6 sm:space-y-8 animate-in fade-in-0 duration-150 motion-reduce:transition-none">
      {/* Page Header */}
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {t("catalog:title", "Catálogo")}
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          {t(
            "catalog:subtitle",
            "Ferramentas para apresentações, sorteios e interações ao vivo",
          )}
        </p>
      </div>

      {/* Compact Search and Filters Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        {/* Full width on narrow screens, compact on larger screens */}
        <div className="relative flex-1 w-full sm:max-w-sm">
          <label htmlFor="catalog-search-input" className="sr-only">
            {t("catalog:searchAriaLabel", "Buscar ferramentas")}
          </label>
          <Search
            className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            id="catalog-search-input"
            type="search"
            aria-label={t("catalog:searchAriaLabel", "Buscar ferramentas")}
            placeholder={t("catalog:searchPlaceholder", "Buscar ferramentas…")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 text-sm h-10 w-full bg-card border-border transition-colors duration-150 motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        {/* Filter categories pills with wrap */}
        <div
          role="group"
          aria-label={t("catalog:categoriesLabel", "Filtrar por categoria")}
          className="flex items-center flex-wrap gap-2"
        >
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                aria-pressed={isSelected}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded-lg transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background",
                  isSelected
                    ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                    : "bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/80",
                )}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tools Grid or Empty State */}
      {filteredTools.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-xl border border-dashed border-border bg-card/50">
          <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground mb-3">
            <Search className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-foreground mb-1">
            {t("catalog:noToolsFound", "Nenhuma ferramenta encontrada")}
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-sm mb-4">
            {t(
              "catalog:noToolsFoundDesc",
              "Tente ajustar os termos de busca ou remover os filtros aplicados.",
            )}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={handleClearFilters}
            className="gap-2 transition-colors duration-150 motion-reduce:transition-none"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t("catalog:clearFilters", "Limpar busca e filtros")}</span>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6">
          {filteredTools.map((tool) => {
            const isExpanded = expandedDetails[tool.id] ?? false;
            const isPresentation = tool.id === "live-presentations";
            const isQuiz = tool.id === "live-quiz";
            const isWordCloud = tool.id === "word-cloud";
            const isMascotRacer = tool.id === "mascot-racer";
            const isCrm = tool.id === "crm";
            const Icon = isPresentation
              ? Presentation
              : isQuiz
                ? Sparkles
                : isWordCloud
                  ? Cloud
                  : isMascotRacer
                    ? Trophy
                    : Gift;
            const targetRoute: NavRoute = isPresentation
              ? "live-presentations"
              : isQuiz
                ? "live-quiz"
                : isWordCloud
                  ? "word-cloud"
                  : isMascotRacer
                    ? "mascot-racer"
                    : isCrm
                      ? "crm"
                      : "raffle";
            const isOfflineCapable =
              tool.capabilities.includes("offline_capable");

            return (
              <Card
                key={tool.id}
                className="group p-5 sm:p-6 rounded-xl border border-border/70 bg-card text-card-foreground shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:border-border hover:shadow-sm transition-all duration-150 motion-reduce:transition-none flex flex-col justify-between"
              >
                <div>
                  {/* Card Header: Minimalist Icon, Title, and Status Badge */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-secondary/80 text-foreground border border-border/50">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <h2 className="text-base font-semibold text-foreground tracking-tight">
                        {tool.name}
                      </h2>
                    </div>
                    {renderStatusBadge(tool.status)}
                  </div>

                  {/* Usage-oriented Short Description */}
                  <p className="text-sm text-muted-foreground leading-relaxed mt-3">
                    {getToolDescription(tool)}
                  </p>

                  {/* Collapsible Technical Details */}
                  {isExpanded && (
                    <div
                      id={`details-${tool.id}`}
                      className="mt-4 pt-3.5 border-t border-border/50 space-y-3 text-xs animate-in fade-in-0 duration-150 motion-reduce:transition-none"
                    >
                      {/* Version and Tool Identifier */}
                      <div className="flex items-center justify-between text-muted-foreground text-[11px] font-mono">
                        <span>
                          {t("catalog:version", {
                            version: tool.version,
                            defaultValue: `v${tool.version}`,
                          })}
                        </span>
                        <span className="text-muted-foreground/70">
                          {tool.id}
                        </span>
                      </div>

                      {/* Offline operation conditions */}
                      {isOfflineCapable ? (
                        <div className="p-2.5 rounded-lg bg-muted/40 border border-border/50 space-y-1">
                          <span className="text-[11px] font-medium text-foreground flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            {t(
                              "catalog:offlineReadyTitle",
                              "Funcionamento offline",
                            )}
                          </span>
                          <p className="text-[11px] text-muted-foreground leading-normal">
                            {t(
                              "catalog:offlineNotePresentations",
                              "Suporta execução offline no modo Telão com cache local (IndexedDB), permitindo apresentar mesmo sem internet.",
                            )}
                          </p>
                        </div>
                      ) : (
                        <div className="p-2.5 rounded-lg bg-muted/30 border border-border/40 space-y-1">
                          <span className="text-[11px] font-medium text-foreground flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                            {t(
                              "catalog:networkRequiredTitle",
                              "Requisito de rede",
                            )}
                          </span>
                          <p className="text-[11px] text-muted-foreground leading-normal">
                            {t(
                              "catalog:offlineNoteRaffle",
                              "Requer rede local ou internet para entrada de participantes e sincronização em tempo real.",
                            )}
                          </p>
                        </div>
                      )}

                      {/* Readable Technical Capabilities */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-muted-foreground block">
                          {t(
                            "catalog:capabilitiesTitle",
                            "Capacidades técnicas",
                          )}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {tool.capabilities.map((cap) => (
                            <span
                              key={cap}
                              className="px-2 py-0.5 rounded-md bg-muted/60 text-[11px] text-muted-foreground font-medium"
                            >
                              {getCapabilityLabel(cap)}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Module Routes */}
                      {tool.routes && tool.routes.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-medium text-muted-foreground block">
                            {t("catalog:routesTitle", "Rotas da ferramenta")}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {tool.routes.map((r, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded bg-muted/40 text-[10px] font-mono text-muted-foreground border border-border/40"
                                title={r.description}
                              >
                                {r.path}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Card Footer: Balanced & Minimalist Actions */}
                <div className="mt-6 pt-3.5 border-t border-border/50 flex items-center justify-between gap-3">
                  {/* Independent "Ver detalhes" Accordion Trigger */}
                  <button
                    type="button"
                    onClick={() => toggleDetails(tool.id)}
                    aria-expanded={isExpanded}
                    aria-controls={`details-${tool.id}`}
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground font-medium py-1 transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                  >
                    <span>
                      {isExpanded
                        ? t("catalog:hideDetails", "Ocultar detalhes")
                        : t("catalog:viewDetails", "Ver detalhes")}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>

                  {/* Primary Navigation Action */}
                  <Button
                    onClick={() => onNavigate(targetRoute)}
                    size="sm"
                    className="gap-1.5 h-8 px-3 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all duration-150 motion-reduce:transition-none shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <span>{t("catalog:openTool", "Abrir ferramenta")}</span>
                    <ArrowRight
                      className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default CatalogView;
