import {
  ArrowLeft,
  BookOpen,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, MeetStackLogo, cn } from "@meetstack/ui";
import type { SettingsCategoryId } from "@meetstack/contracts";

export interface AdminNavItem {
  id: SettingsCategoryId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  testId?: string;
  visible: boolean;
}

export interface AdminNavGroup {
  id: string;
  label: string;
  items: AdminNavItem[];
}

interface AdminSidebarProps {
  groups: AdminNavGroup[];
  activeCategory: SettingsCategoryId;
  collapsed: boolean;
  isMobileDrawer?: boolean;
  onSelectCategory: (cat: SettingsCategoryId) => void;
  onOpenDocs: () => void;
  onReturnToWorkspace: () => void;
  onToggleCollapse: () => void;
  onCloseMobile?: () => void;
}

export function AdminSidebar({
  groups,
  activeCategory,
  collapsed,
  isMobileDrawer = false,
  onSelectCategory,
  onOpenDocs,
  onReturnToWorkspace,
  onToggleCollapse,
  onCloseMobile,
}: AdminSidebarProps) {
  const { t } = useTranslation(["settings", "navigation"]);
  const effectiveCollapsed = !isMobileDrawer && collapsed;

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground"
      data-testid={isMobileDrawer ? "admin-mobile-sidebar" : "admin-sidebar"}
    >
      {/* Header */}
      <div
        className={cn(
          "flex shrink-0 items-center border-b border-sidebar-border",
          effectiveCollapsed
            ? "flex-col gap-2 px-2 py-3"
            : "justify-between gap-2 px-4 py-3.5",
        )}
      >
        <button
          type="button"
          onClick={() => onSelectCategory("overview")}
          className="flex min-w-0 items-center gap-2.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <MeetStackLogo
            size="sm"
            variant={effectiveCollapsed ? "compact" : "full"}
            subtitle={t("settings:adminCenter.badge", "Admin Center")}
          />
        </button>

        {isMobileDrawer && onCloseMobile ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCloseMobile}
            aria-label={t("navigation:closeMenu", "Fechar menu")}
            className="h-auto w-auto rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={
              effectiveCollapsed
                ? t("navigation:expandSidebar", "Expandir barra lateral")
                : t("navigation:collapseSidebar", "Recolher barra lateral")
            }
            title={
              effectiveCollapsed
                ? t("navigation:expandSidebar", "Expandir barra lateral")
                : t("navigation:collapseSidebar", "Recolher barra lateral")
            }
            className="hidden lg:inline-flex rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {effectiveCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Scrollable Navigation */}
      <nav
        aria-label={t(
          "settings:adminCenter.navLabel",
          "Navegação administrativa",
        )}
        data-testid="settings-contextual-nav"
        data-density-surface
        className={cn(
          "flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain [scrollbar-width:thin]",
          effectiveCollapsed ? "px-2 py-3 space-y-4" : "px-3 py-4 space-y-5",
        )}
      >
        {groups.map((group) => {
          const visibleItems = group.items.filter((item) => item.visible);
          if (visibleItems.length === 0) return null;
          return (
            <section key={group.id} className="space-y-1">
              {!effectiveCollapsed && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeCategory === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={item.testId ?? `settings-nav-${item.id}`}
                      aria-current={isActive ? "page" : undefined}
                      title={effectiveCollapsed ? item.label : undefined}
                      onClick={() => {
                        onSelectCategory(item.id);
                        onCloseMobile?.();
                      }}
                      className={cn(
                        "flex w-full items-center rounded-lg text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        effectiveCollapsed
                          ? "h-9 justify-center px-0"
                          : "gap-2.5 px-2.5 py-2",
                        isActive
                          ? "bg-selected text-selected-foreground font-semibold shadow-[inset_2px_0_0_hsl(var(--primary))]"
                          : "text-muted-foreground font-medium hover:bg-accent/70 hover:text-foreground",
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          isActive
                            ? "text-selected-foreground"
                            : "text-muted-foreground",
                        )}
                      />
                      {!effectiveCollapsed && (
                        <span className="min-w-0 truncate">{item.label}</span>
                      )}
                    </button>
                  );
                })}
                {group.id === "info" && (
                  <button
                    type="button"
                    data-testid="settings-nav-docs"
                    title={
                      effectiveCollapsed
                        ? t("settings:nav.docs", "Documentação")
                        : undefined
                    }
                    onClick={() => {
                      onOpenDocs();
                      onCloseMobile?.();
                    }}
                    className={cn(
                      "flex w-full items-center rounded-lg text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      effectiveCollapsed
                        ? "h-9 justify-center px-0"
                        : "gap-2.5 px-2.5 py-2",
                    )}
                  >
                    <BookOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
                    {!effectiveCollapsed && (
                      <span className="min-w-0 truncate">
                        {t("settings:nav.docs", "Documentação")}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </nav>

      {/* Footer: Return to Workspace */}
      <footer
        className={cn(
          "shrink-0 border-t border-sidebar-border bg-sidebar/60",
          effectiveCollapsed ? "p-2" : "p-3 space-y-2",
        )}
      >
        <button
          type="button"
          onClick={onReturnToWorkspace}
          data-testid="admin-return-workspace-btn"
          title={
            effectiveCollapsed
              ? t("settings:adminCenter.backToWorkspace", "Voltar ao workspace")
              : undefined
          }
          className={cn(
            "flex w-full items-center rounded-lg border border-border bg-card text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            effectiveCollapsed
              ? "h-9 justify-center px-0"
              : "gap-2.5 px-3 py-2",
          )}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-primary" />
          {!effectiveCollapsed && (
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate font-semibold">
                {t(
                  "settings:adminCenter.backToWorkspace",
                  "Voltar ao workspace",
                )}
              </span>
              <span className="block truncate text-[10px] text-muted-foreground">
                {t("settings:adminCenter.accessTools", "Acessar ferramentas")}
              </span>
            </span>
          )}
        </button>

        {!effectiveCollapsed && (
          <div className="flex items-center gap-1.5 px-1 text-[10px] text-muted-foreground">
            <ShieldCheck className="h-3 w-3 shrink-0 text-primary" />
            <span className="truncate">
              {t("settings:adminCenter.footerScope", "Ambiente administrativo")}
            </span>
          </div>
        )}
      </footer>
    </div>
  );
}
