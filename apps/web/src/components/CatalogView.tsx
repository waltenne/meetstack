import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Search,
  Presentation,
  Gift,
  ArrowRight,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { ToolManifest } from "@meetstack/contracts";
import { livePresentationsManifest } from "@meetstack/module-live-presentations/manifest";
import { liveRaffleManifest } from "@meetstack/module-live-raffle/manifest";
import { Card, Button, Badge, Input } from "@meetstack/ui";
import { NavRoute } from "./Sidebar.js";

interface CatalogViewProps {
  onNavigate: (route: NavRoute) => void;
}

export function CatalogView({ onNavigate }: CatalogViewProps) {
  const { t, i18n } = useTranslation(["catalog", "common"]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [expandedDetails, setExpandedDetails] = useState<
    Record<string, boolean>
  >({});

  const registeredTools: ToolManifest[] = useMemo(() => {
    return [livePresentationsManifest, liveRaffleManifest];
  }, []);

  const isEnglish = i18n.language === "en";

  const getToolDescription = (tool: ToolManifest) => {
    if (isEnglish) {
      if (tool.id === "live-presentations") {
        return "Interactive presentations with stage sync, mobile speaker remote, private notes, and audience reactions via QR Code.";
      }
      if (tool.id === "live-raffle") {
        return "Interactive raffles with animated stage screen, 6-character code, instant mobile check-in, and cryptographic fairness.";
      }
    }
    return tool.description;
  };

  const filteredTools = useMemo(() => {
    return registeredTools.filter((tool) => {
      const desc = getToolDescription(tool);
      const matchesSearch =
        tool.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        desc.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tool.capabilities.some((cap) =>
          cap.toLowerCase().includes(searchQuery.toLowerCase()),
        );

      const matchesCategory =
        selectedCategory === "all" || tool.category === selectedCategory;

      return matchesSearch && matchesCategory;
    });
  }, [registeredTools, searchQuery, selectedCategory, isEnglish]);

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

  return (
    <div className="space-y-6 max-w-6xl mx-auto animate-in fade-in-0 duration-200">
      {/* Editorial Header (Linear/Notion minimal) */}
      <div className="pb-6 border-b border-border space-y-1">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {t("catalog:title", "A caixa de ferramentas para seus eventos de tecnologia")}
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          {t("catalog:subtitle", "Gerencie apresentações, sorteios e experiências interativas para seus eventos.")}
        </p>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="text"
            placeholder={t("catalog:searchPlaceholder", "Buscar por nome, descrição ou capacidade...")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 text-xs h-9 bg-card border-border"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground mr-1 hidden sm:block" />
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                selectedCategory === cat.id
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "bg-secondary/60 text-muted-foreground hover:text-foreground hover:bg-secondary"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tools Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredTools.map((tool) => {
          const isExpanded = expandedDetails[tool.id] ?? false;
          const isPresentation = tool.id === "live-presentations";
          const Icon = isPresentation ? Presentation : Gift;
          const targetRoute: NavRoute = isPresentation
            ? "live-presentations"
            : "raffle";
          const toolDisplayName = isPresentation ? "Live Presentations" : "Live Raffle";

          return (
            <Card
              key={tool.id}
              className={`p-5 rounded-xl border transition-all duration-150 flex flex-col justify-between ${
                isPresentation
                  ? "border-border hover:border-teal/50 bg-card"
                  : "border-border hover:border-terracotta/50 bg-card"
              }`}
            >
              <div className="space-y-4">
                {/* Header Card */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                        isPresentation
                          ? "bg-teal/10 border-teal/20 text-teal"
                          : "bg-terracotta/10 border-terracotta/20 text-terracotta"
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        {toolDisplayName}
                      </h3>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        v{tool.version} ·{" "}
                        {tool.category === "presentation"
                          ? t("catalog:categoryPresentation", "Apresentação")
                          : t("catalog:categoryEngagement", "Engajamento")}
                      </span>
                    </div>
                  </div>

                  <Badge
                    variant="outline"
                    className={`text-[10px] font-mono font-medium px-2 py-0.5 ${
                      isPresentation
                        ? "text-emerald-500 border-emerald-500/30 bg-emerald-500/5"
                        : "text-amber-500 border-amber-500/30 bg-amber-500/5"
                    }`}
                  >
                    {isPresentation
                      ? t("catalog:statusAvailable", "Disponível")
                      : t("catalog:statusBeta", "Beta")}
                  </Badge>
                </div>

                {/* Description */}
                <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                  {getToolDescription(tool)}
                </p>

                {/* Capabilities Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {tool.capabilities.slice(0, 3).map((cap, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-md bg-secondary text-[11px] text-muted-foreground font-mono"
                    >
                      {cap}
                    </span>
                  ))}
                </div>

                {/* Technical Accordion Toggle */}
                <button
                  type="button"
                  onClick={() => toggleDetails(tool.id)}
                  className="flex items-center gap-1.5 text-[11px] text-muted-foreground/80 hover:text-foreground font-medium pt-1 transition-colors"
                >
                  <span>
                    {isExpanded
                      ? t("catalog:hideDetails", "Ocultar Detalhes")
                      : t("catalog:viewDetails", "Ver Detalhes Técnicos & Rotas")}
                  </span>
                  {isExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                {/* Collapsed Technical Details */}
                {isExpanded && (
                  <div className="pt-2 border-t border-border space-y-2 text-xs animate-in fade-in-0 duration-150">
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2 rounded-lg bg-secondary/60">
                        <span className="text-muted-foreground block text-[10px] uppercase font-mono">
                          {isEnglish ? "WebSocket Channel" : "Canal WebSocket"}
                        </span>
                        <span className="font-mono text-foreground">
                          {isPresentation ? "presentation:*" : "raffle:*"}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-secondary/60">
                        <span className="text-muted-foreground block text-[10px] uppercase font-mono">
                          {isEnglish ? "Persistence" : "Armazenamento"}
                        </span>
                        <span className="font-mono text-foreground">
                          PostgreSQL + Local Cache
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-muted-foreground block text-[10px] uppercase font-mono">
                        {isEnglish ? "Module Routes:" : "Rotas do Módulo:"}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {tool.routes.map((r, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded bg-muted text-[10px] font-mono text-foreground border border-border"
                          >
                            {r.path}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Button */}
              <div className="pt-4 mt-4 border-t border-border flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">
                  Local-first · Offline ready
                </span>
                <Button
                  onClick={() => onNavigate(targetRoute)}
                  size="sm"
                  className={`text-xs gap-1.5 h-8 px-3 font-medium ${
                    isPresentation
                      ? "bg-teal text-white hover:opacity-90"
                      : "bg-terracotta text-white hover:opacity-90"
                  }`}
                >
                  <span>{t("catalog:openTool", "Acessar Ferramenta")}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export default CatalogView;
