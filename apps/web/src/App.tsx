import { useState, useEffect } from "react";
import { Sidebar, NavRoute } from "./components/Sidebar.js";
import { Header } from "./components/Header.js";
import { CatalogView } from "./components/CatalogView.js";
import { DocsView } from "./components/DocsView.js";
import { PresentationShell } from "@meetstack/module-live-presentations";
import {
  RaffleShell,
  ParticipantView,
  StagePanel,
} from "@meetstack/module-live-raffle";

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

  const [sessionCode, setSessionCode] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const match = window.location.pathname.match(
        /\/(?:session|stage)\/([A-Za-z0-9]{6})/i,
      );
      return match && match[1] ? match[1].toUpperCase() : null;
    }
    return null;
  });

  const [isStandaloneStage, setIsStandaloneStage] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return /^\/stage\/[A-Za-z0-9]{6}/i.test(window.location.pathname);
    }
    return false;
  });

  const [isParticipantRoute, setIsParticipantRoute] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return /^\/session\/[A-Za-z0-9]{6}/i.test(window.location.pathname);
    }
    return false;
  });

  const handleNavigate = (route: NavRoute) => {
    setCurrentRoute(route);
    setIsParticipantRoute(false);
    setIsStandaloneStage(false);
    setSessionCode(null);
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
      const sessionMatch = path.match(/^\/session\/([A-Za-z0-9]{6})/i);
      const stageMatch = path.match(/^\/stage\/([A-Za-z0-9]{6})/i);

      if (sessionMatch && sessionMatch[1]) {
        setIsParticipantRoute(true);
        setIsStandaloneStage(false);
        setSessionCode(sessionMatch[1].toUpperCase());
      } else if (stageMatch && stageMatch[1]) {
        setIsStandaloneStage(true);
        setIsParticipantRoute(false);
        setSessionCode(stageMatch[1].toUpperCase());
      } else {
        setIsParticipantRoute(false);
        setIsStandaloneStage(false);
        setSessionCode(null);
        if (path.includes("live-presentations")) {
          setCurrentRoute("live-presentations");
        } else if (path.includes("live-raffle")) {
          setCurrentRoute("live-raffle");
        } else if (path.includes("docs")) {
          setCurrentRoute("docs");
        } else {
          setCurrentRoute("catalog");
        }
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Standalone Telão Stage view (Fullscreen projector)
  if (isStandaloneStage && sessionCode) {
    return (
      <div className="min-h-screen bg-slate-950 p-4 md:p-8 flex flex-col justify-center">
        <StagePanel sessionCode={sessionCode} />
      </div>
    );
  }

  // Standalone Participant view (Mobile attendee QR entry)
  if (isParticipantRoute && sessionCode) {
    return (
      <div className="min-h-screen bg-background text-foreground p-4 md:p-6 flex flex-col items-center justify-center">
        <div className="w-full max-w-md">
          <ParticipantView initialCode={sessionCode} />
        </div>
      </div>
    );
  }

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
