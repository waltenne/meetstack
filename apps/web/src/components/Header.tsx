import { Moon, Sun, Menu } from "lucide-react";
import { useTheme } from "../context/ThemeContext.js";
import { NavRoute } from "./Sidebar.js";
import { InfrastructureStatus } from "./InfrastructureStatus.js";

interface HeaderProps {
  currentRoute: NavRoute;
  onOpenMobileMenu?: () => void;
}

export function Header({ currentRoute, onOpenMobileMenu }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();

  const routeTitles: Record<
    NavRoute,
    { title: string; subtitle: string; category?: string }
  > = {
    catalog: {
      title: "Catálogo de Ferramentas",
      subtitle: "Gerencie apresentações, sorteios e experiências interativas para seus eventos",
      category: "MeetStack Core",
    },
    "live-presentations": {
      title: "Live Presentations",
      subtitle:
        "Apresentações interativas com controle remoto e resiliência no palco",
      category: "Apresentações",
    },
    "live-raffle": {
      title: "Raffle",
      subtitle:
        "Sorteios ao vivo com telão animado, Fisher-Yates e revelação em tempo real",
      category: "Engajamento",
    },
    raffle: {
      title: "Raffle",
      subtitle:
        "Sorteios ao vivo com telão animado, Fisher-Yates e revelação em tempo real",
      category: "Engajamento",
    },
    sorteio: {
      title: "Raffle",
      subtitle:
        "Sorteios ao vivo com telão animado, Fisher-Yates e revelação em tempo real",
      category: "Engajamento",
    },
    docs: {
      title: "Documentação & Arquitetura",
      subtitle:
        "Especificações técnicas e guias operacionais para organizadores",
      category: "Documentação",
    },
  };

  const current = routeTitles[currentRoute] ?? routeTitles.catalog;

  return (
    <header className="h-14 border-b border-border bg-card/80 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 transition-colors">
      <div className="flex items-center gap-3">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="md:hidden p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Abrir menu de navegação"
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

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alternar tema claro e escuro"
          title={
            theme === "dark"
              ? "Mudar para tema claro"
              : "Mudar para tema escuro"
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
