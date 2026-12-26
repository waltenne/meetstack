import { ChevronRight, Menu, Moon, PanelLeft, Search, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@meetstack/ui";
import { useTheme } from "../../context/ThemeContext.js";
import { useUserPreferences } from "../../context/UserPreferencesContext.js";
import { LanguageSelector } from "../LanguageSelector.js";

export interface AdminBreadcrumb {
  label: string;
  onClick?: () => void;
}

interface AdminHeaderProps {
  breadcrumbs: AdminBreadcrumb[];
  onOpenSearch: () => void;
  onOpenMobileSidebar: () => void;
  onToggleSidebarCollapse: () => void;
}

export function AdminHeader({
  breadcrumbs,
  onOpenSearch,
  onOpenMobileSidebar,
  onToggleSidebarCollapse,
}: AdminHeaderProps) {
  const { t } = useTranslation(["settings", "common", "navigation"]);
  const { resolvedTheme } = useTheme();
  const { updatePreferences } = useUserPreferences();

  const themeActionLabel =
    resolvedTheme === "dark"
      ? t("common:themeDark", "Ativar tema claro")
      : t("common:themeLight", "Ativar tema escuro");

  const toggleTheme = () =>
    updatePreferences({ theme: resolvedTheme === "dark" ? "light" : "dark" });

  return (
    <header
      data-testid="admin-header"
      className="sticky top-0 z-30 h-14 border-b border-border bg-card/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3 transition-colors"
    >
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label={t("navigation:openMenu", "Abrir menu de navegação")}
          data-testid="admin-mobile-menu-trigger"
          className="lg:hidden p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Menu className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleSidebarCollapse}
          aria-label={t("navigation:collapseSidebar", "Alternar barra lateral")}
          data-testid="admin-sidebar-toggle"
          className="hidden lg:inline-flex p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <span className="h-5 w-px bg-border" aria-hidden="true" />

        <nav
          aria-label={t("navigation:breadcrumbs", "Breadcrumbs")}
          data-testid="admin-breadcrumbs"
          className="flex min-w-0 items-center gap-1.5 text-xs sm:text-sm truncate"
        >
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span
                key={`${crumb.label}-${idx}`}
                className="flex items-center gap-1.5 min-w-0"
              >
                {idx > 0 && (
                  <ChevronRight
                    className="w-3.5 h-3.5 shrink-0 text-muted-foreground/70"
                    aria-hidden="true"
                  />
                )}
                {crumb.onClick && !isLast ? (
                  <button
                    type="button"
                    onClick={crumb.onClick}
                    className="truncate text-muted-foreground hover:text-foreground transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {crumb.label}
                  </button>
                ) : (
                  <span
                    className={
                      isLast
                        ? "truncate font-medium text-foreground"
                        : "truncate text-muted-foreground"
                    }
                  >
                    {crumb.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 ml-auto shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenSearch}
          data-testid="admin-search-trigger"
          aria-label={t(
            "settings:searchPlaceholder",
            "Buscar configurações...",
          )}
          className="h-auto inline-flex items-center gap-2 rounded-lg border border-border bg-background/80 px-2.5 py-1.5 text-xs font-normal text-muted-foreground hover:bg-transparent hover:text-foreground hover:border-primary/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
        >
          <Search className="w-3.5 h-3.5 text-primary shrink-0" />
          <span className="hidden sm:inline">
            {t("settings:searchPlaceholder", "Buscar configurações...")}
          </span>
          <kbd className="hidden md:inline-flex rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-mono">
            Ctrl+K
          </kbd>
        </Button>

        <LanguageSelector />

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={toggleTheme}
          aria-label={themeActionLabel}
          title={themeActionLabel}
          data-testid="admin-theme-toggle"
          className="h-auto w-auto p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
        >
          {resolvedTheme === "dark" ? (
            <Sun className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-slate-700" />
          )}
        </Button>
      </div>
    </header>
  );
}
