import { useState, useMemo } from "react";
import {
  Search,
  Presentation,
  Gift,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Info,
} from "lucide-react";
import { ToolManifest } from "@meetstack/contracts";
import { livePresentationsManifest } from "@meetstack/module-live-presentations/manifest";
import { liveRaffleManifest } from "@meetstack/module-live-raffle/manifest";
import { NavRoute } from "./Sidebar.js";

interface CatalogViewProps {
  onNavigate: (route: NavRoute) => void;
}

export function CatalogView({ onNavigate }: CatalogViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");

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

      const matchesStatus =
        selectedStatus === "all" || tool.status === selectedStatus;

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [registeredTools, searchQuery, selectedCategory, selectedStatus]);

  const categories = [
    { id: "all", label: "Todas as Categorias" },
    { id: "presentation", label: "Apresentações" },
    { id: "engagement", label: "Engajamento" },
    { id: "utility", label: "Utilidades" },
  ];

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-card via-card to-primary/5 border border-border p-8 md:p-10 shadow-sm">
        <div className="max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>MeetStack Event OS · Fundação Modular</span>
          </div>

          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-foreground">
            A caixa de ferramentas para seus eventos de tecnologia
          </h1>

          <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
            Plataforma extensível com arquitetura orientada a módulos
            independentes. Telão, controle remoto móvel, apresentações e
            sorteios interativos conectados por contratos tipados.
          </p>

          <div className="pt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Modularidade real sem dependências circulares</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Resiliência offline para telões e palcos</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Aleatoriedade criptográfica no backend</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nome, descrição ou capacidade..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                selectedCategory === cat.id
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tools Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredTools.map((tool) => {
          const isPresentations = tool.id === "live-presentations";
          const routeTarget: NavRoute = isPresentations
            ? "live-presentations"
            : "live-raffle";

          return (
            <div
              key={tool.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-card p-6 shadow-sm hover:border-primary/40 hover:shadow-md transition-all group"
            >
              <div className="space-y-4">
                {/* Card Header */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-3 rounded-xl border ${
                        isPresentations
                          ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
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
                      <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors">
                        {tool.name}
                      </h3>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        id: {tool.id} · v{tool.version}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                      tool.status === "available"
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                    }`}
                  >
                    {tool.status === "available" ? "Disponível" : "Beta"}
                  </span>
                </div>

                {/* Description */}
                <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
                  {tool.description}
                </p>

                {/* Capabilities Tags */}
                <div>
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">
                    Capacidades Declaradas
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {tool.capabilities.slice(0, 5).map((cap) => (
                      <span
                        key={cap}
                        className="px-2 py-0.5 rounded text-[10px] font-mono bg-muted/60 text-muted-foreground border border-border"
                      >
                        {cap}
                      </span>
                    ))}
                    {tool.capabilities.length > 5 && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-muted/30 text-muted-foreground">
                        +{tool.capabilities.length - 5}
                      </span>
                    )}
                  </div>
                </div>

                {/* Declared Routes */}
                <div className="border-t border-border pt-3">
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">
                    Rotas do Módulo ({tool.routes.length})
                  </span>
                  <div className="space-y-1">
                    {tool.routes.map((route) => (
                      <div
                        key={route.path}
                        className="flex items-center justify-between text-xs text-muted-foreground py-0.5"
                      >
                        <span className="font-mono text-[11px] text-foreground/80">
                          {route.path}
                        </span>
                        <span className="text-[10px] px-1.5 rounded bg-muted">
                          {route.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <div className="pt-6 border-t border-border mt-4">
                <button
                  onClick={() => onNavigate(routeTarget)}
                  className="w-full py-2 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold flex items-center justify-center gap-2 hover:bg-primary/90 transition-colors shadow-sm"
                >
                  <span>Abrir Ferramenta</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Empty State */}
      {filteredTools.length === 0 && (
        <div className="text-center py-12 rounded-xl border border-dashed border-border bg-card/40 space-y-3">
          <Info className="w-8 h-8 text-muted-foreground mx-auto" />
          <h4 className="text-sm font-semibold text-foreground">
            Nenhuma ferramenta encontrada
          </h4>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            Não encontramos nenhum módulo registrado correspondente aos
            critérios de busca "{searchQuery}".
          </p>
          <button
            onClick={() => {
              setSearchQuery("");
              setSelectedCategory("all");
              setSelectedStatus("all");
            }}
            className="text-xs text-primary font-medium hover:underline pt-2 inline-block"
          >
            Limpar filtros
          </button>
        </div>
      )}
    </div>
  );
}
