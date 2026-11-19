import { useState, useMemo } from "react";
import {
  Search,
  Presentation,
  Gift,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Tv,
  Smartphone,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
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
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [expandedDetails, setExpandedDetails] = useState<
    Record<string, boolean>
  >({});

  const registeredTools: ToolManifest[] = useMemo(() => {
    return [livePresentationsManifest, liveRaffleManifest];
  }, []);

  const filteredTools = useMemo(() => {
    return registeredTools.filter((tool) => {
      const matchesSearch =
        tool.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tool.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tool.capabilities.some((cap) =>
          cap.toLowerCase().includes(searchQuery.toLowerCase()),
        );

      const matchesCategory =
        selectedCategory === "all" || tool.category === selectedCategory;

      return matchesSearch && matchesCategory;
    });
  }, [registeredTools, searchQuery, selectedCategory]);

  const categories = [
    { id: "all", label: "Todas as Ferramentas" },
    { id: "presentation", label: "Apresentações" },
    { id: "engagement", label: "Engajamento & Sorteios" },
  ];

  const toggleDetails = (toolId: string) => {
    setExpandedDetails((prev) => ({ ...prev, [toolId]: !prev[toolId] }));
  };

  return (
    <div className="space-y-8 animate-in fade-in-0 duration-200">
      {/* Hero Section */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-card via-card to-primary/5 border border-border p-6 sm:p-10 shadow-sm">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>MeetStack Event OS · Plataforma Interativa</span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-foreground">
            A caixa de ferramentas para seus eventos de tecnologia
          </h1>

          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
            Execute apresentações sincronizadas em tempo real e sorteios
            auditáveis com resiliência local-first para palcos, projetores e
            participação por QR Code.
          </p>

          <div className="pt-2 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Telão com resiliência offline</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Controle remoto mobile ergonômico</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Sorteios com aleatoriedade segura</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="text"
            placeholder="Buscar por nome, descrição ou capacidade..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <SlidersHorizontal className="w-4 h-4 text-muted-foreground mr-1 hidden sm:block" />
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                selectedCategory === cat.id
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-accent"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Modern Tools Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredTools.map((tool) => {
          const isPresentations = tool.id === "live-presentations";
          const routeTarget: NavRoute = isPresentations
            ? "live-presentations"
            : "live-raffle";
          const isExpanded = !!expandedDetails[tool.id];

          return (
            <Card
              key={tool.id}
              className="flex flex-col justify-between overflow-hidden border border-border/80 bg-card hover:border-primary/40 hover:shadow-lg transition-all group"
            >
              <div className="p-6 space-y-4">
                {/* Header */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-3 rounded-xl border ${
                        isPresentations
                          ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/20"
                          : "bg-purple-500/10 text-purple-400 border-purple-500/20"
                      }`}
                    >
                      {isPresentations ? (
                        <Presentation className="w-6 h-6" />
                      ) : (
                        <Gift className="w-6 h-6" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors">
                        {tool.name}
                      </h3>
                      <span className="text-xs text-muted-foreground">
                        {isPresentations
                          ? "Apresentações & Slides"
                          : "Sorteios em Tempo Real"}
                      </span>
                    </div>
                  </div>

                  <Badge variant={isPresentations ? "info" : "default"}>
                    {tool.status === "available" ? "Disponível" : "Beta"}
                  </Badge>
                </div>

                {/* Clean Description */}
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {tool.description}
                </p>

                {/* Key Highlights */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {isPresentations ? (
                    <>
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-accent/40 text-xs text-foreground">
                        <Tv className="w-4 h-4 text-cyan-400 shrink-0" />
                        <span>Telão 16:9 c/ Cache</span>
                      </div>
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-accent/40 text-xs text-foreground">
                        <Smartphone className="w-4 h-4 text-cyan-400 shrink-0" />
                        <span>Controle Teleprompter</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-accent/40 text-xs text-foreground">
                        <Tv className="w-4 h-4 text-purple-400 shrink-0" />
                        <span>Telão c/ Roleta</span>
                      </div>
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-accent/40 text-xs text-foreground">
                        <Smartphone className="w-4 h-4 text-purple-400 shrink-0" />
                        <span>Inscrição por QR Code</span>
                      </div>
                    </>
                  )}
                </div>

                {/* Expandable Technical Manifest Drawer */}
                <div className="pt-2 border-t border-border/50">
                  <button
                    type="button"
                    onClick={() => toggleDetails(tool.id)}
                    className="flex items-center justify-between w-full text-xs text-muted-foreground hover:text-foreground py-1 transition-colors"
                  >
                    <span>
                      Especificação do Módulo ({tool.capabilities.length}{" "}
                      capacidades)
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="mt-2 space-y-2.5 pt-2 border-t border-border/40 text-xs animate-in fade-in-0 duration-150">
                      <div>
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block mb-1">
                          Capacidades Declaradas
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {tool.capabilities.map((cap) => (
                            <span
                              key={cap}
                              className="px-2 py-0.5 rounded text-[10px] font-mono bg-muted text-muted-foreground border border-border"
                            >
                              {cap}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block mb-1">
                          Rotas Registradas
                        </span>
                        <div className="space-y-0.5 font-mono text-[11px] text-muted-foreground">
                          {tool.routes.map((r) => (
                            <div key={r.path} className="flex justify-between">
                              <span className="text-foreground/90">
                                {r.path}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {r.label}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Footer */}
              <div className="p-4 bg-muted/20 border-t border-border flex items-center gap-2">
                <Button
                  onClick={() => onNavigate(routeTarget)}
                  className="flex-1 text-xs gap-2"
                >
                  <span>Abrir Painel do Organizador</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
