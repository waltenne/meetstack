import { Moon, Sun, Menu, PanelLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@meetstack/ui";
import { useTheme } from "../context/ThemeContext.js";
import { useUserPreferences } from "../context/UserPreferencesContext.js";
import { NavRoute } from "./Sidebar.js";
import { LanguageSelector } from "./LanguageSelector.js";

interface HeaderProps {
  currentRoute?: NavRoute;
  onOpenMobileMenu?: () => void;
}

export function Header({ currentRoute, onOpenMobileMenu }: HeaderProps) {
  const { resolvedTheme } = useTheme();
  const { updatePreferences } = useUserPreferences();
  const { t } = useTranslation(["common", "navigation"]);

  const themeActionLabel =
    resolvedTheme === "dark"
      ? t("common:themeDark", "Ativar tema claro")
      : t("common:themeLight", "Ativar tema escuro");

  const toggleTheme = () =>
    updatePreferences({ theme: resolvedTheme === "dark" ? "light" : "dark" });

  const breadcrumbs = getBreadcrumbs(currentRoute, t);
  const handleSidebarTrigger = () => {
    if (window.matchMedia("(max-width: 767px)").matches) {
      onOpenMobileMenu?.();
    } else {
      window.dispatchEvent(new Event("meetstack:toggle-sidebar"));
    }
  };

  return (
    <header className="h-14 border-b border-border bg-card/80 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 transition-colors">
      {/* Mobile Menu Trigger (preserved on narrow screens) */}
      <div className="flex min-w-0 items-center gap-3">
        {onOpenMobileMenu && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleSidebarTrigger}
            className="min-h-11 min-w-11 md:min-h-0 md:min-w-0 h-auto w-auto p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-0"
            aria-label={t("navigation:openMenu", "Abrir menu de navegação")}
          >
            <Menu className="w-4 h-4 md:hidden" />
            <PanelLeft className="hidden h-4 w-4 md:block" />
          </Button>
        )}
        <span className="h-5 w-px bg-border" aria-hidden="true" />
        <nav
          aria-label={t("navigation:breadcrumbs", "Breadcrumbs")}
          className="min-w-0 truncate text-sm"
        >
          {breadcrumbs.map((item, index) => (
            <span key={`${item}-${index}`}>
              {index > 0 && (
                <ChevronRight
                  className="mx-1 inline h-3.5 w-3.5 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
              <span
                aria-current={
                  index === breadcrumbs.length - 1 ? "page" : undefined
                }
                className={
                  index === breadcrumbs.length - 1
                    ? "font-medium text-foreground"
                    : "text-muted-foreground"
                }
              >
                {item}
              </span>
            </span>
          ))}
        </nav>
      </div>

      {/* Minimalist Right Controls: Language Selector and Theme Toggle */}
      <div className="flex items-center gap-2 sm:gap-3 ml-auto">
        <LanguageSelector />

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={toggleTheme}
          aria-label={themeActionLabel}
          title={themeActionLabel}
          className="min-h-11 min-w-11 md:min-h-0 md:min-w-0 h-auto w-auto p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-0"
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

function getBreadcrumbs(
  currentRoute: NavRoute | undefined,
  t: (key: string, fallback: string) => string,
) {
  const moduleRoutes: Partial<Record<NavRoute, string>> = {
    "live-presentations": t(
      "navigation:livePresentations",
      "Apresentações ao vivo",
    ),
    "live-quiz": t("navigation:liveQuiz", "Quiz ao vivo"),
    "word-cloud": t("navigation:wordCloud", "Nuvem de palavras"),
    raffle: t("navigation:liveRaffle", "Sorteios ao vivo"),
    "live-raffle": t("navigation:liveRaffle", "Sorteios ao vivo"),
    "mascot-racer": t("navigation:mascotRacer", "Mascot Racer"),
    crm: t("navigation:crm", "CRM"),
  };
  if (currentRoute === "docs") return [t("navigation:docs", "Documentação")];
  const root =
    currentRoute === "settings"
      ? t("navigation:settings", "Configurações")
      : t("navigation:overview", "Visão geral");
  return moduleRoutes[currentRoute ?? "catalog"]
    ? [
        t("navigation:liveEngagement", "Engajamento ao vivo"),
        moduleRoutes[currentRoute ?? "catalog"]!,
      ]
    : [root];
}

export default Header;
