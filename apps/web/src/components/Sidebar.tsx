import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Presentation,
  Gift,
  BookOpen,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  Wrench,
  LayoutGrid,
  Sparkles,
  Cloud,
  Handshake,
  Calendar,
  Workflow,
} from "lucide-react";
import { cn, MeetStackLogo } from "@meetstack/ui";
import { livePresentationsManifest } from "@meetstack/module-live-presentations/manifest";
import { liveRaffleManifest } from "@meetstack/module-live-raffle/manifest";
import {
  liveQuizManifest,
  wordCloudManifest,
} from "@meetstack/module-live-interactions/manifest";
import { mascotRacerManifest } from "@meetstack/module-mascot-racer/manifest";
import type { ToolManifest } from "@meetstack/contracts";
import { Trophy } from "lucide-react";
import { useCapabilities } from "../context/CapabilitiesContext.js";
import { useUserPreferences } from "../context/UserPreferencesContext.js";

export type NavRoute =
  | "catalog"
  | "crm"
  | "live-presentations"
  | "live-quiz"
  | "word-cloud"
  | "raffle"
  | "live-raffle"
  | "sorteio"
  | "mascot-racer"
  | "docs"
  | "settings";

interface SidebarProps {
  currentRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const TOOL_ICONS: Record<string, typeof Presentation> = {
  "live-presentations": Presentation,
  "live-raffle": Gift,
  "live-quiz": Sparkles,
  "word-cloud": Cloud,
  "mascot-racer": Trophy,
};

export function Sidebar({
  currentRoute,
  onNavigate,
  isMobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const { t } = useTranslation(["navigation", "common"]);
  const { preferences, updatePreferences } = useUserPreferences();
  const [adaptiveCollapsed, setAdaptiveCollapsed] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 1279px)").matches
      : false,
  );
  const collapsed =
    preferences.sidebarBehavior === "collapsed" ||
    (preferences.sidebarBehavior === "adaptive" && adaptiveCollapsed);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1279px)");
    const sync = () => setAdaptiveCollapsed(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  // Tools list derived dynamically from manifests
  const registeredTools: ToolManifest[] = [
    livePresentationsManifest,
    liveRaffleManifest,
    mascotRacerManifest,
    liveQuizManifest,
    wordCloudManifest,
  ];

  const isCurrentRouteInTools =
    currentRoute === "live-presentations" ||
    currentRoute === "live-quiz" ||
    currentRoute === "word-cloud" ||
    currentRoute === "mascot-racer" ||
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
    if (toolId === "live-quiz") return "live-quiz";
    if (toolId === "word-cloud") return "word-cloud";
    if (toolId === "live-raffle") return "raffle";
    if (toolId === "mascot-racer") return "mascot-racer";
    return "catalog";
  };

  const isToolActive = (toolId: string) => {
    if (toolId === "live-presentations") {
      return currentRoute === "live-presentations";
    }
    if (toolId === "live-quiz") {
      return currentRoute === "live-quiz";
    }
    if (toolId === "word-cloud") {
      return currentRoute === "word-cloud";
    }
    if (toolId === "mascot-racer") {
      return currentRoute === "mascot-racer";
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
            <MeetStackLogo
              size="md"
              variant={collapsed ? "compact" : "full"}
              subtitle={t("navigation:brandSubtitle", "Event OS · MVP")}
              className="group-hover:opacity-95 transition-opacity"
            />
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
            onClick={() =>
              void updatePreferences({
                sidebarBehavior: collapsed ? "expanded" : "collapsed",
              })
            }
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
        <nav
          className="p-3 space-y-1.5"
          aria-label="Navegação Principal"
          data-density-surface
        >
          <SidebarNavItems
            currentRoute={currentRoute}
            collapsed={collapsed}
            toolsExpanded={toolsExpanded}
            toggleTools={toggleTools}
            isCurrentRouteInTools={isCurrentRouteInTools}
            registeredTools={registeredTools}
            getToolRoute={getToolRoute}
            isToolActive={isToolActive}
            handleSelect={handleSelect}
          />
        </nav>
      </div>

      {/* Footer System Info (Single location for infrastructure status: now inside Settings; redundant status dot removed) */}
      <div className="p-3 border-t border-border">
        {!collapsed ? (
          <div className="px-3 py-2 rounded-lg bg-secondary/50 text-[11px] text-muted-foreground font-mono flex items-center justify-between">
            <span className="truncate">v0.1.0 · Local</span>
          </div>
        ) : (
          <div
            className="flex justify-center py-1 text-[10px] font-mono text-muted-foreground"
            title="v0.1.0 · Local"
          >
            v1.0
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

const TOOL_FEATURE_MAP: Record<string, string> = {
  "live-presentations": "presentations",
  "live-quiz": "interactions",
  "word-cloud": "interactions",
  "live-raffle": "draws",
  "mascot-racer": "mascot_racer",
};

function SidebarNavItems({
  currentRoute,
  collapsed,
  toolsExpanded,
  toggleTools,
  isCurrentRouteInTools,
  registeredTools,
  getToolRoute,
  isToolActive,
  handleSelect,
}: {
  currentRoute: NavRoute;
  collapsed: boolean;
  toolsExpanded: boolean;
  toggleTools: () => void;
  isCurrentRouteInTools: boolean;
  registeredTools: ToolManifest[];
  getToolRoute: (toolId: string) => NavRoute;
  isToolActive: (toolId: string) => boolean;
  handleSelect: (route: NavRoute) => void;
}) {
  const { t } = useTranslation(["navigation", "common"]);
  const { isVisibleInNav } = useCapabilities();

  const visibleTools = registeredTools.filter((tool) =>
    isVisibleInNav(TOOL_FEATURE_MAP[tool.id] ?? tool.id, true),
  );
  const showLiveEngagement =
    isVisibleInNav("live_engagement", true) && visibleTools.length > 0;

  return (
    <>
      {isVisibleInNav("catalog", true) && (
        <button
          data-testid="sidebar-nav-catalog"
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
              currentRoute === "catalog"
                ? "text-primary"
                : "text-muted-foreground",
            )}
          />
          {!collapsed && (
            <span className="truncate">
              {t("navigation:catalog", "Catálogo")}
            </span>
          )}
        </button>
      )}

      {isVisibleInNav("erp", false) && (
        <div
          data-testid="sidebar-nav-erp"
          title={collapsed ? t("navigation:erp", "ERP") : undefined}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground/75 select-none"
        >
          <Workflow className="w-4 h-4 shrink-0 text-muted-foreground/70" />
          {!collapsed && (
            <span className="truncate">{t("navigation:erp", "ERP")}</span>
          )}
        </div>
      )}

      {isVisibleInNav("crm", false) && (
        <button
          type="button"
          data-testid="sidebar-nav-crm"
          onClick={() => handleSelect("crm")}
          title={collapsed ? t("navigation:crm", "CRM") : undefined}
          aria-current={currentRoute === "crm" ? "page" : undefined}
          className={cn(
            "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left",
            currentRoute === "crm"
              ? "bg-primary/10 text-primary font-semibold"
              : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
          )}
        >
          <Handshake
            className={cn(
              "w-4 h-4 shrink-0",
              currentRoute === "crm" ? "text-primary" : "text-muted-foreground",
            )}
          />
          {!collapsed && (
            <span className="truncate">{t("navigation:crm", "CRM")}</span>
          )}
        </button>
      )}

      {isVisibleInNav("event_management", false) && (
        <div
          data-testid="sidebar-nav-event_management"
          title={
            collapsed
              ? t("navigation:eventManagement", "Gestão de eventos")
              : undefined
          }
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground/75 select-none"
        >
          <Calendar className="w-4 h-4 shrink-0 text-muted-foreground/70" />
          {!collapsed && (
            <span className="truncate">
              {t("navigation:eventManagement", "Gestão de eventos")}
            </span>
          )}
        </div>
      )}

      {showLiveEngagement && (
        <div
          className="space-y-1 pt-1"
          data-testid="sidebar-nav-live_engagement"
        >
          <button
            type="button"
            onClick={toggleTools}
            aria-expanded={toolsExpanded}
            aria-controls="tools-collapsible-menu"
            title={
              collapsed
                ? t("navigation:liveEngagement", "Engajamento ao vivo")
                : undefined
            }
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
                <span className="truncate">
                  {t("navigation:liveEngagement", "Engajamento ao vivo")}
                </span>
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

          {toolsExpanded && (
            <div
              id="tools-collapsible-menu"
              className={cn(
                "space-y-1 transition-all duration-200",
                collapsed ? "pl-0" : "pl-3 border-l border-border/50 ml-3.5",
              )}
            >
              {visibleTools.map((tool) => {
                const Icon = TOOL_ICONS[tool.id] || Wrench;
                const targetRoute = getToolRoute(tool.id);
                const active = isToolActive(tool.id);
                const label =
                  tool.id === "live-presentations"
                    ? t("navigation:livePresentations", "Apresentações ao vivo")
                    : tool.id === "live-quiz"
                      ? t("navigation:liveQuiz", "Quiz ao vivo")
                      : tool.id === "word-cloud"
                        ? t("navigation:wordCloud", "Nuvem de palavras")
                        : tool.id === "mascot-racer"
                          ? t("navigation:mascotRacer", "Mascot Racer")
                          : t("navigation:liveRaffle", "Sorteios ao vivo");

                return (
                  <button
                    key={tool.id}
                    data-testid={`sidebar-nav-${tool.id}`}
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
      )}

      {isVisibleInNav("documentation", true) && (
        <div className="pt-1">
          <button
            data-testid="sidebar-nav-documentation"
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
                currentRoute === "docs"
                  ? "text-primary"
                  : "text-muted-foreground",
              )}
            />
            {!collapsed && (
              <span className="truncate">
                {t("navigation:docs", "Documentação")}
              </span>
            )}
          </button>
        </div>
      )}

      {isVisibleInNav("settings", true) && (
        <div className="pt-1">
          <button
            data-testid="sidebar-nav-settings"
            onClick={() => handleSelect("settings")}
            title={
              collapsed ? t("navigation:settings", "Configurações") : undefined
            }
            aria-current={currentRoute === "settings" ? "page" : undefined}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left",
              currentRoute === "settings"
                ? "bg-primary/10 text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
            )}
          >
            <Settings
              className={cn(
                "w-4 h-4 shrink-0",
                currentRoute === "settings"
                  ? "text-primary"
                  : "text-muted-foreground",
              )}
            />
            {!collapsed && (
              <span className="truncate">
                {t("navigation:settings", "Configurações")}
              </span>
            )}
          </button>
        </div>
      )}
    </>
  );
}

export default Sidebar;
