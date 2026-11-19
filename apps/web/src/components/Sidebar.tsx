import { Boxes, Presentation, Gift, BookOpen } from "lucide-react";

export type NavRoute =
  "catalog" | "live-presentations" | "live-raffle" | "docs";

interface SidebarProps {
  currentRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
}

export function Sidebar({ currentRoute, onNavigate }: SidebarProps) {
  return (
    <aside className="w-64 border-r border-border bg-card flex flex-col justify-between h-screen shrink-0 sticky top-0">
      <div>
        {/* Brand Header */}
        <div className="p-6 border-b border-border">
          <button
            onClick={() => onNavigate("catalog")}
            className="flex items-center gap-3 text-left group"
          >
            <div className="p-2 rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/20 group-hover:scale-105 transition-transform">
              <Boxes className="w-6 h-6" />
            </div>
            <div>
              <span className="text-lg font-black tracking-tight text-foreground block">
                MeetStack
              </span>
              <span className="text-[10px] font-mono tracking-wider uppercase text-primary font-bold">
                Event OS · MVP
              </span>
            </div>
          </button>
        </div>

        {/* Navigation Sections */}
        <nav className="p-4 space-y-6">
          <div>
            <span className="px-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block mb-2">
              Plataforma
            </span>
            <div className="space-y-1">
              <button
                onClick={() => onNavigate("catalog")}
                className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors text-left ${
                  currentRoute === "catalog"
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Boxes className="w-4 h-4" />
                Catálogo de Ferramentas
              </button>
              <button
                onClick={() => onNavigate("docs")}
                className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors text-left ${
                  currentRoute === "docs"
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <BookOpen className="w-4 h-4" />
                Arquitetura & Docs
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between px-3 mb-2">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Módulos Ativos (2)
              </span>
              <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.2 rounded font-mono">
                Fase 0
              </span>
            </div>
            <div className="space-y-1">
              <button
                onClick={() => onNavigate("live-presentations")}
                className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors text-left ${
                  currentRoute === "live-presentations"
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Presentation className="w-4 h-4 text-blue-400" />
                  <span>Live Presentations</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  Beta
                </span>
              </button>

              <button
                onClick={() => onNavigate("live-raffle")}
                className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors text-left ${
                  currentRoute === "live-raffle"
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Gift className="w-4 h-4 text-purple-400" />
                  <span>Live Raffle</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">
                  Pronto
                </span>
              </button>
            </div>
          </div>
        </nav>
      </div>

      {/* Footer Info */}
      <div className="p-4 border-t border-border bg-muted/20 space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Core Runtime
          </span>
          <span className="font-mono text-[11px]">v0.1.0</span>
        </div>
        <p className="text-[11px] text-muted-foreground leading-tight">
          Caixa de ferramentas modular para comunidades e conferências.
        </p>
      </div>
    </aside>
  );
}
