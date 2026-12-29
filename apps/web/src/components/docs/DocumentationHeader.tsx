import type { MouseEvent } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Menu,
  Moon,
  PanelLeftOpen,
  Search,
  Sun,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, MeetStackLogo } from "@meetstack/ui";
import { useTheme } from "../../context/ThemeContext.js";
import { useUserPreferences } from "../../context/UserPreferencesContext.js";
import { LanguageSelector } from "../LanguageSelector.js";

export interface DocumentationBreadcrumb {
  label: string;
  href?: string;
  onClick?: () => void;
}

interface DocumentationHeaderProps {
  returnPath: string;
  onSelectHome: () => void;
  onReturnToWorkspace: (path: string) => void;
  onOpenSearch: () => void;
  onOpenMobileSidebar?: () => void;
  sidebarCollapsed?: boolean;
  onToggleSidebarCollapse?: () => void;
  breadcrumbs?: DocumentationBreadcrumb[];
}

function isUnmodifiedLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

export function DocumentationHeader({
  returnPath,
  onSelectHome,
  onReturnToWorkspace,
  onOpenSearch,
  onOpenMobileSidebar,
  sidebarCollapsed = false,
  onToggleSidebarCollapse,
  breadcrumbs = [],
}: DocumentationHeaderProps) {
  const { resolvedTheme } = useTheme();
  const { updatePreferences } = useUserPreferences();
  const { t } = useTranslation(["docs", "common"]);

  const themeActionLabel =
    resolvedTheme === "dark"
      ? t("common:themeDark", "Ativar tema claro")
      : t("common:themeLight", "Ativar tema escuro");

  const toggleTheme = () =>
    updatePreferences({ theme: resolvedTheme === "dark" ? "light" : "dark" });

  return (
    <header
      data-testid="docs-portal-header"
      className="sticky top-0 z-30 h-14 border-b border-border bg-background/95 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-3 transition-colors"
    >
      {/* Left: Mobile trigger + compact logo (< lg) OR Desktop expand trigger + Breadcrumbs (>= lg) */}
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        {onOpenMobileSidebar && (
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label={t("docs:openSidebar", "Abrir menu da documentação")}
            data-testid="docs-mobile-menu-trigger"
            className="lg:hidden p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        <a
          href="/docs"
          onClick={(e) => {
            if (!isUnmodifiedLeftClick(e)) return;
            e.preventDefault();
            onSelectHome();
          }}
          className="lg:hidden flex items-center gap-2 min-w-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <MeetStackLogo size="sm" variant="compact" />
          <span className="font-semibold tracking-tight text-sm text-foreground truncate">
            MeetStack
          </span>
        </a>

        {sidebarCollapsed && onToggleSidebarCollapse && (
          <button
            type="button"
            onClick={onToggleSidebarCollapse}
            aria-label={t("docs:expandSidebar", "Expandir menu lateral")}
            title={t("docs:expandSidebar", "Expandir menu lateral")}
            data-testid="docs-header-expand-sidebar"
            className="hidden lg:inline-flex p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}

        <nav
          aria-label="Breadcrumbs"
          data-testid="docs-header-breadcrumbs"
          className="hidden lg:flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground min-w-0 truncate"
        >
          <a
            href="/docs"
            onClick={(e) => {
              if (!isUnmodifiedLeftClick(e)) return;
              e.preventDefault();
              onSelectHome();
            }}
            className={`transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded ${
              breadcrumbs.length === 0
                ? "font-medium text-foreground"
                : "hover:text-foreground"
            }`}
          >
            {t("docs:home.breadcrumbsRoot", "Documentação")}
          </a>
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span
                key={`${crumb.label}-${idx}`}
                className="flex items-center gap-1.5 min-w-0"
              >
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-muted-foreground/70" />
                {crumb.href && crumb.onClick && !isLast ? (
                  <a
                    href={crumb.href}
                    onClick={(e) => {
                      if (!isUnmodifiedLeftClick(e)) return;
                      e.preventDefault();
                      crumb.onClick?.();
                    }}
                    className="truncate hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                  >
                    {crumb.label}
                  </a>
                ) : (
                  <span
                    className={`truncate ${
                      isLast ? "font-medium text-foreground" : ""
                    }`}
                  >
                    {crumb.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      {/* Right: Search (mobile or collapsed desktop), Mobile Return, Language, Theme */}
      <div className="flex items-center gap-2 sm:gap-2.5 ml-auto shrink-0">
        <button
          type="button"
          onClick={onOpenSearch}
          data-testid="docs-header-search-trigger"
          aria-label={t("docs:searchPlaceholder", "Buscar na documentação...")}
          className={`${
            sidebarCollapsed ? "inline-flex" : "inline-flex lg:hidden"
          } items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
        >
          <Search className="w-3.5 h-3.5 text-primary shrink-0" />
          <span className="hidden sm:inline">
            {t("docs:searchPlaceholder", "Buscar na documentação...")}
          </span>
          <kbd className="hidden md:inline-flex rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-mono">
            {t("docs:searchShortcut", "Ctrl+K")}
          </kbd>
        </button>

        <a
          href={returnPath}
          onClick={(e) => {
            if (!isUnmodifiedLeftClick(e)) return;
            e.preventDefault();
            onReturnToWorkspace(returnPath);
          }}
          data-testid="docs-mobile-return"
          aria-label={t("docs:backToMeetStack", "Voltar ao MeetStack")}
          title={t("docs:backToMeetStack", "Voltar ao MeetStack")}
          className="lg:hidden inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">
            {t("docs:backToMeetStack", "Voltar ao MeetStack")}
          </span>
        </a>

        <LanguageSelector />

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={toggleTheme}
          aria-label={themeActionLabel}
          title={themeActionLabel}
          data-testid="docs-theme-toggle"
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
