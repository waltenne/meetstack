import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../context/ThemeContext.js";
import { NavRoute } from "./Sidebar.js";

interface HeaderProps {
  currentRoute: NavRoute;
}

export function Header({ currentRoute }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    const checkApi = async () => {
      try {
        const res = await fetch("http://localhost:3001/health");
        if (res.ok && mounted) {
          setApiOnline(true);
        } else if (mounted) {
          setApiOnline(false);
        }
      } catch {
        if (mounted) setApiOnline(false);
      }
    };

    checkApi();
    const interval = setInterval(checkApi, 10000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const routeTitles: Record<NavRoute, { title: string; subtitle: string }> = {
    catalog: {
      title: "Catálogo de Ferramentas",
      subtitle: "Módulos independentes registrados no MeetStack Core",
    },
    "live-presentations": {
      title: "Live Presentations",
      subtitle: "Módulo de Apresentações Interativas e Resiliência no Palco",
    },
    "live-raffle": {
      title: "Live Raffle",
      subtitle: "Módulo de Sorteios em Tempo Real e Aleatoriedade Segura",
    },
    docs: {
      title: "Documentação & Arquitetura",
      subtitle:
        "Diretrizes de extensão, contratos de sessão e princípios modulares",
    },
  };

  return (
    <header className="h-16 border-b border-border bg-card/60 backdrop-blur px-6 flex items-center justify-between sticky top-0 z-10">
      <div>
        <h2 className="text-sm font-bold tracking-tight text-foreground">
          {routeTitles[currentRoute].title}
        </h2>
        <p className="text-xs text-muted-foreground hidden sm:block">
          {routeTitles[currentRoute].subtitle}
        </p>
      </div>

      <div className="flex items-center gap-3">
        {/* API Status Indicator */}
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-muted border border-border text-xs">
          <span
            className={`w-2 h-2 rounded-full ${
              apiOnline === true
                ? "bg-emerald-500 shadow-sm shadow-emerald-500/50"
                : apiOnline === false
                  ? "bg-amber-500"
                  : "bg-slate-500 animate-pulse"
            }`}
          />
          <span className="text-[11px] font-mono text-muted-foreground">
            {apiOnline === true
              ? "API Conectada (:3001)"
              : apiOnline === false
                ? "Modo Local (In-Memory)"
                : "Verificando API..."}
          </span>
        </div>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          aria-label="Alternar tema claro e escuro"
          className="p-2 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          {theme === "dark" ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-slate-700" />
          )}
        </button>
      </div>
    </header>
  );
}
