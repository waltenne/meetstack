import { useState, useEffect } from "react";
import { Sidebar, NavRoute } from "./components/Sidebar.js";
import { Header } from "./components/Header.js";
import { CatalogView } from "./components/CatalogView.js";
import { DocsView } from "./components/DocsView.js";
import { PresentationShell } from "@meetstack/module-live-presentations";
import { RaffleShell } from "@meetstack/module-live-raffle";

export function App() {
  const [currentRoute, setCurrentRoute] = useState<NavRoute>(() => {
    if (typeof window !== "undefined") {
      const path = window.location.pathname;
      if (path.includes("live-presentations")) return "live-presentations";
      if (path.includes("live-raffle")) return "live-raffle";
      if (path.includes("docs")) return "docs";
    }
    return "catalog";
  });

  const handleNavigate = (route: NavRoute) => {
    setCurrentRoute(route);
    if (typeof window !== "undefined") {
      const pathMap: Record<NavRoute, string> = {
        catalog: "/",
        "live-presentations": "/tools/live-presentations",
        "live-raffle": "/tools/live-raffle",
        docs: "/docs",
      };
      window.history.pushState({}, "", pathMap[route]);
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      if (path.includes("live-presentations")) {
        setCurrentRoute("live-presentations");
      } else if (path.includes("live-raffle")) {
        setCurrentRoute("live-raffle");
      } else if (path.includes("docs")) {
        setCurrentRoute("docs");
      } else {
        setCurrentRoute("catalog");
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Accessible Sidebar */}
      <Sidebar currentRoute={currentRoute} onNavigate={handleNavigate} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <Header currentRoute={currentRoute} />

        <main className="flex-1 p-6 md:p-8 max-w-7xl w-full mx-auto">
          {currentRoute === "catalog" && (
            <CatalogView onNavigate={handleNavigate} />
          )}

          {currentRoute === "live-presentations" && <PresentationShell />}

          {currentRoute === "live-raffle" && <RaffleShell />}

          {currentRoute === "docs" && <DocsView />}
        </main>
      </div>
    </div>
  );
}

export default App;
