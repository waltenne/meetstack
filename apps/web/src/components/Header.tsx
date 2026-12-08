import { Moon, Sun, Menu } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTheme } from "../context/ThemeContext.js";
import { useUserPreferences } from "../context/UserPreferencesContext.js";
import { NavRoute } from "./Sidebar.js";
import { LanguageSelector } from "./LanguageSelector.js";

interface HeaderProps {
  currentRoute?: NavRoute;
  onOpenMobileMenu?: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const { resolvedTheme } = useTheme();
  const { updatePreferences } = useUserPreferences();
  const { t } = useTranslation(["common", "navigation"]);

  const themeActionLabel =
    resolvedTheme === "dark"
      ? t("common:themeDark", "Ativar tema claro")
      : t("common:themeLight", "Ativar tema escuro");

  const toggleTheme = () =>
    updatePreferences({ theme: resolvedTheme === "dark" ? "light" : "dark" });

  return (
    <header className="h-14 border-b border-border bg-card/80 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 transition-colors">
      {/* Mobile Menu Trigger (preserved on narrow screens) */}
      <div className="flex items-center">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="md:hidden p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label={t("navigation:openMenu", "Abrir menu de navegação")}
          >
            <Menu className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Minimalist Right Controls: Language Selector and Theme Toggle */}
      <div className="flex items-center gap-2 sm:gap-3 ml-auto">
        <LanguageSelector />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={themeActionLabel}
          title={themeActionLabel}
          className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {resolvedTheme === "dark" ? (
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
