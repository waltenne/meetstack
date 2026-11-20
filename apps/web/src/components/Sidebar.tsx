import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Boxes,
  Presentation,
  Gift,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  Wrench,
  LayoutGrid,
} from "lucide-react";
import { cn } from "@meetstack/ui";
import { livePresentationsManifest } from "@meetstack/module-live-presentations/manifest";
import { liveRaffleManifest } from "@meetstack/module-live-raffle/manifest";
import type { ToolManifest } from "@meetstack/contracts";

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

const TOOL_ICONS: Record<string, typeof Presentation> = {
  "live-presentations": Presentation,
  "live-raffle": Gift,
};

export function Sidebar({
  currentRoute,
  onNavigate,
  isMobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const { t } = useTranslation(["navigation", "common"]);
  const [collapsed, setCollapsed] = useState(false);

  // Tools list derived dynamically from manifests
  const registeredTools: ToolManifest[] = [
    livePresentationsManifest,
    liveRaffleManifest,
  ];

  const isCurrentRouteInTools =
    currentRoute === "live-presentations" ||
    currentRoute === "raffle" ||
    currentRoute === "live-raffle" ||
    currentRoute === "sorteio";

  // Tools collapsible state with persistence in localStorage and auto-expansion
  const [toolsExpanded, setToolsExpanded] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("meetstack_sidebar_tools_expanded");
      if (saved !== null) {
        return saved === "true";
      }
    }
    return true;
  });

  // Auto-expand Tools group when active route belongs to any tool
  useEffect(() => {
    if (isCurrentRouteInTools && !toolsExpanded) {
      setToolsExpanded(true);
    }
  }, [currentRoute, isCurrentRouteInTools]);

  const toggleTools = () => {
    setToolsExpanded((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("meetstack_sidebar_tools_expanded", String(next));
      }
      return next;
    });
  };

  const handleSelect = (route: NavRoute) => {
    onNavigate(route);
    if (onCloseMobile) onCloseMobile();
  };

  const getToolRoute = (toolId: string): NavRoute => {
    if (toolId === "live-presentations") return "live-presentations";
    if (toolId === "live-raffle") return "raffle";
    return "catalog";
  };

  const isToolActive = (toolId: string) => {
    if (toolId === "live-presentations") {
      return currentRoute === "live-presentations";
    }
    if (toolId === "live-raffle") {
      return (
        currentRoute === "raffle" ||
        currentRoute === "live-raffle" ||
        currentRoute === "sorteio"
      );
    }
    return false;
  };

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full bg-card select-none">
      <div>
        {/* Brand Header */}
        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between">
          <button
            onClick={() => handleSelect("catalog")}
            className="flex items-center gap-3 text-left group overflow-hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-lg"
          >
            <div className="w-8 h-8 rounded-lg bg-primary/15 text-primary border border-primary/20 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Boxes className="w-4 h-4" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="text-sm font-semibold tracking-tight text-foreground block truncate">
                  {t("navigation:brandName", "MeetStack")}
                </span>
                <span className="text-[10px] font-mono tracking-wider uppercase text-muted-foreground block">
                  {t("navigation:brandSubtitle", "Event OS · MVP")}
                </span>
              </div>
            )}
          </button>

          {/* Close button on mobile */}
          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              aria-label={t("navigation:closeMenu", "Fechar menu")}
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
              collapsed
                ? t("navigation:expandSidebar", "Expandir barra lateral")
                : t("navigation:collapseSidebar", "Recolher barra lateral")
            }
            aria-label={
              collapsed
                ? t("navigation:expandSidebar", "Expandir barra lateral")
                : t("navigation:collapseSidebar", "Recolher barra lateral")
            }
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Navigation Structure */}
        <nav className="p-3 space-y-1.5" aria-label="Navegação Principal">
          {/* 1. Catálogo / Catalog */}
          <button
            onClick={() => handleSelect("catalog")}
            title={collapsed ? t("navigation:catalog", "Catálogo") : undefined}
            aria-current={currentRoute === "catalog" ? "page" : undefined}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left",
              currentRoute === "catalog"
                ? "bg-primary/10 text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
            )}
          >
            <LayoutGrid
              className={cn(
                "w-4 h-4 shrink-0",
                currentRoute === "catalog" ? "text-primary" : "text-muted-foreground",
              )}
            />
            {!collapsed && (
              <span className="truncate">{t("navigation:catalog", "Catálogo")}</span>
            )}
          </button>

          {/* 2. Tools ▾ (Collapsible Menu) */}
          <div className="space-y-1 pt-1">
            <button
              type="button"
              onClick={toggleTools}
              aria-expanded={toolsExpanded}
              aria-controls="tools-collapsible-menu"
              title={collapsed ? t("navigation:tools", "Tools") : undefined}
              className={cn(
                "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-colors text-left",
                isCurrentRouteInTools
                  ? "text-foreground bg-accent/40"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/40",
              )}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Wrench className="w-4 h-4 shrink-0 text-muted-foreground" />
                {!collapsed && (
                  <span className="truncate">{t("navigation:tools", "Tools")}</span>
                )}
              </div>
              {!collapsed && (
                <ChevronDown
                  className={cn(
                    "w-3.5 h-3.5 text-muted-foreground transition-transform duration-200",
                    toolsExpanded ? "rotate-0" : "-rotate-90",
                  )}
                />
              )}
            </button>

            {/* Submenu for Tools */}
            {toolsExpanded && (
              <div
                id="tools-collapsible-menu"
                className={cn(
                  "space-y-1 transition-all duration-200",
                  collapsed ? "pl-0" : "pl-3 border-l border-border/50 ml-3.5",
                )}
              >
                {registeredTools.map((tool) => {
                  const Icon = TOOL_ICONS[tool.id] || Wrench;
                  const targetRoute = getToolRoute(tool.id);
                  const active = isToolActive(tool.id);
                  // Product names Live Presentations and Live Raffle preserved in both languages as required
                  const label =
                    tool.id === "live-presentations"
                      ? t("navigation:livePresentations", "Live Presentations")
                      : t("navigation:liveRaffle", "Live Raffle");

                  return (
                    <button
                      key={tool.id}
                      onClick={() => handleSelect(targetRoute)}
                      title={collapsed ? label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-left",
                        active
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
                      )}
                    >
                      <Icon
                        className={cn(
                          "w-3.5 h-3.5 shrink-0",
                          active ? "text-primary" : "text-muted-foreground",
                        )}
                      />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Documentação / Documentation */}
          <div className="pt-1">
            <button
              onClick={() => handleSelect("docs")}
              title={collapsed ? t("navigation:docs", "Documentação") : undefined}
              aria-current={currentRoute === "docs" ? "page" : undefined}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left",
                currentRoute === "docs"
                  ? "bg-primary/10 text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
              )}
            >
              <BookOpen
                className={cn(
                  "w-4 h-4 shrink-0",
                  currentRoute === "docs" ? "text-primary" : "text-muted-foreground",
                )}
              />
              {!collapsed && (
                <span className="truncate">{t("navigation:docs", "Documentação")}</span>
              )}
            </button>
          </div>
        </nav>
      </div>

      {/* Footer System Info */}
      <div className="p-3 border-t border-border">
        {!collapsed ? (
          <div className="px-3 py-2 rounded-lg bg-secondary/50 text-[11px] text-muted-foreground flex items-center justify-between">
            <span className="font-mono">v1.0.0 · Local</span>
            <span
              className="inline-block w-2 h-2 rounded-full bg-emerald-500/80"
              title="Online"
            />
          </div>
        ) : (
          <div className="flex justify-center py-1">
            <span
              className="inline-block w-2 h-2 rounded-full bg-emerald-500/80"
              title="Online"
            />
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
          collapsed ? "w-16" : "w-60",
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
          isMobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {sidebarContent}
      </div>
    </>
  );
}

export default Sidebar;
