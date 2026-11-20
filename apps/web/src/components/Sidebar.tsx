import { useState } from "react";
import {
  Boxes,
  Presentation,
  Gift,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { cn } from "@meetstack/ui";

export type NavRoute =
  | "catalog"
  | "live-presentations"
  | "raffle"
  | "live-raffle"
  | "sorteio"
  | "docs";

interface SidebarProps {
  currentRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({
  currentRoute,
  onNavigate,
  isMobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  const mainTools: Array<{
    route: NavRoute;
    label: string;
    icon: typeof Boxes;
  }> = [
    {
      route: "catalog",
      label: "Catálogo",
      icon: Boxes,
    },
    {
      route: "live-presentations",
      label: "Live Presentations",
      icon: Presentation,
    },
    {
      route: "raffle",
      label: "Raffle",
      icon: Gift,
    },
  ];

  const resourceItems: Array<{
    route: NavRoute;
    label: string;
    icon: typeof BookOpen;
  }> = [
    {
      route: "docs",
      label: "Documentação",
      icon: BookOpen,
    },
  ];

  const handleSelect = (route: NavRoute) => {
    onNavigate(route);
    if (onCloseMobile) onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full bg-card select-none">
      <div>
        {/* Brand Header */}
        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between">
          <button
            onClick={() => handleSelect("catalog")}
            className="flex items-center gap-3 text-left group overflow-hidden"
          >
            <div className="w-8 h-8 rounded-lg bg-primary/15 text-primary border border-primary/20 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Boxes className="w-4 h-4" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="text-sm font-semibold tracking-tight text-foreground block truncate">
                  MeetStack
                </span>
                <span className="text-[10px] font-mono tracking-wider uppercase text-muted-foreground block">
                  Event OS · MVP
                </span>
              </div>
            )}
          </button>

          {/* Close button on mobile */}
          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="md:hidden p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
            >
              <X className="w-5 h-5" />
            </button>
          )}

          {/* Desktop collapse toggle */}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden md:flex p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            title={
              collapsed ? "Expandir barra lateral" : "Recolher barra lateral"
            }
            aria-label={
              collapsed ? "Expandir barra lateral" : "Recolher barra lateral"
            }
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Navigation Sections */}
        <div className="p-3 space-y-6">
          {/* Main Tools Group */}
          <div>
            {!collapsed && (
              <div className="px-3 pb-2 text-[10px] font-mono font-medium tracking-wider uppercase text-muted-foreground/70">
                Ferramentas
              </div>
            )}
            <nav className="space-y-1">
              {mainTools.map((item) => {
                const Icon = item.icon;
                const isActive =
                  currentRoute === item.route ||
                  (item.route === "raffle" &&
                    (currentRoute === "live-raffle" ||
                      currentRoute === "sorteio"));
                return (
                  <button
                    key={item.route}
                    onClick={() => handleSelect(item.route)}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left",
                      isActive
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
                    )}
                  >
                    <Icon className={cn("w-4 h-4 shrink-0", isActive ? "text-primary" : "text-muted-foreground")} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Resources Group */}
          <div>
            {!collapsed && (
              <div className="px-3 pb-2 text-[10px] font-mono font-medium tracking-wider uppercase text-muted-foreground/70">
                Recursos
              </div>
            )}
            <nav className="space-y-1">
              {resourceItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentRoute === item.route;
                return (
                  <button
                    key={item.route}
                    onClick={() => handleSelect(item.route)}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left",
                      isActive
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
                    )}
                  >
                    <Icon className={cn("w-4 h-4 shrink-0", isActive ? "text-primary" : "text-muted-foreground")} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </div>

      {/* Footer System Info */}
      <div className="p-3 border-t border-border">
        {!collapsed ? (
          <div className="px-3 py-2 rounded-lg bg-secondary/50 text-[11px] text-muted-foreground flex items-center justify-between">
            <span className="font-mono">v1.0.0 · Local</span>
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500/80" />
          </div>
        ) : (
          <div className="flex justify-center py-1">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500/80" title="Sistema Online" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden md:block border-r border-border h-screen sticky top-0 transition-all duration-200 shrink-0",
          collapsed ? "w-16" : "w-60"
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Backdrop & Overlay */}
      {isMobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
          onClick={onCloseMobile}
        />
      )}

      {/* Mobile Drawer Sheet */}
      <div
        className={cn(
          "md:hidden fixed inset-y-0 left-0 z-50 w-72 bg-card border-r border-border shadow-2xl transform transition-transform duration-200 ease-in-out",
          isMobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {sidebarContent}
      </div>
    </>
  );
}
export default Sidebar;
