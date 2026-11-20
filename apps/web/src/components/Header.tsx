import { Moon, Sun, Menu } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTheme } from "../context/ThemeContext.js";
import { NavRoute } from "./Sidebar.js";
import { InfrastructureStatus } from "./InfrastructureStatus.js";
import { LanguageSelector } from "./LanguageSelector.js";

interface HeaderProps {
  currentRoute: NavRoute;
  onOpenMobileMenu?: () => void;
}

export function Header({ currentRoute, onOpenMobileMenu }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { t } = useTranslation(["navigation", "common"]);

  const getRouteInfo = (route: NavRoute) => {
    switch (route) {
      case "live-presentations":
        return {
          title: t(
            "navigation:routeTitles.livePresentations.title",
            "Live Presentations",
          ),
          subtitle: t(
            "navigation:routeTitles.livePresentations.subtitle",
            "Apresentações interativas com controle remoto e resiliência no palco",
          ),
          category: t(
            "navigation:routeTitles.livePresentations.category",
            "Apresentações",
          ),
        };
      case "raffle":
      case "live-raffle":
      case "sorteio":
        return {
          title: t("navigation:routeTitles.raffle.title", "Live Raffle"),
          subtitle: t(
            "navigation:routeTitles.raffle.subtitle",
            "Sorteios ao vivo com telão animado, Fisher-Yates e revelação em tempo real",
          ),
          category: t("navigation:routeTitles.raffle.category", "Engajamento"),
        };
      case "docs":
        return {
          title: t(
            "navigation:routeTitles.docs.title",
            "Documentação & Arquitetura",
          ),
          subtitle: t(
            "navigation:routeTitles.docs.subtitle",
            "Especificações técnicas e guias operacionais para organizadores",
          ),
          category: t("navigation:routeTitles.docs.category", "Documentação"),
        };
      case "catalog":
      default:
        return {
          title: t(
            "navigation:routeTitles.catalog.title",
            "Catálogo de Ferramentas",
          ),
          subtitle: t(
            "navigation:routeTitles.catalog.subtitle",
            "Gerencie apresentações, sorteios e experiências interativas para seus eventos",
          ),
          category: t(
            "navigation:routeTitles.catalog.category",
            "MeetStack Core",
          ),
        };
    }
  };

  const current = getRouteInfo(currentRoute);

  return (
    <header className="h-14 border-b border-border bg-card/80 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 transition-colors">
      <div className="flex items-center gap-3">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="md:hidden p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label={t("navigation:openMenu", "Abrir menu de navegação")}
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono font-medium text-muted-foreground uppercase tracking-wider hidden sm:inline">
              {current.category}
            </span>
            <span className="text-muted-foreground/30 hidden sm:inline">/</span>
            <h2 className="text-xs sm:text-sm font-semibold tracking-tight text-foreground">
              {current.title}
            </h2>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {/* Real Live Infrastructure Status Popover */}
        <InfrastructureStatus />

        {/* Global Language Selector with Flags */}
        <LanguageSelector />

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={t(
            "common:toggleTheme",
            "Alternar tema claro e escuro",
          )}
          title={
            theme === "dark"
              ? t("common:themeDark", "Mudar para tema claro")
              : t("common:themeLight", "Mudar para tema escuro")
          }
          className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {theme === "dark" ? (
            <Sun className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-slate-700" />
          )}
        </button>
      </div>
    </header>
  );
}

export default Header;
