import { useState, useEffect } from "react";
import { Sidebar, NavRoute } from "./components/Sidebar.js";
import { Header } from "./components/Header.js";
import { CatalogView } from "./components/CatalogView.js";
import { DocsView } from "./components/DocsView.js";
import {
  PresentationShell,
  StageView,
  RemoteControlView,
  AudienceView,
} from "@meetstack/module-live-presentations";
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
        /\/(?:session|stage|remote)\/([A-Za-z0-9]{6})/i,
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

  const [isRemoteRoute, setIsRemoteRoute] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return /^\/remote\/[A-Za-z0-9]{6}/i.test(window.location.pathname);
    }
    return false;
  });

  // Track whether stage/session is Presentation or Raffle
  const [stageMode, setStageMode] = useState<"presentation" | "raffle">(() => {
    if (typeof window !== "undefined" && sessionCode) {
      if (localStorage.getItem(`meetstack_stage_cache_${sessionCode}`)) {
        return "presentation";
      }
    }
    return "presentation";
  });

  useEffect(() => {
    if (!sessionCode) return;
    // Check if session exists in presentations
    fetch(`/api/presentations/sessions/${sessionCode}/public`)
      .then((res) => {
        if (res.ok) setStageMode("presentation");
        else setStageMode("raffle");
      })
      .catch(() => {
        // keep current mode
      });
  }, [sessionCode]);

  const handleNavigate = (route: NavRoute) => {
    setCurrentRoute(route);
    setIsParticipantRoute(false);
    setIsStandaloneStage(false);
    setIsRemoteRoute(false);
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
      const remoteMatch = path.match(/^\/remote\/([A-Za-z0-9]{6})/i);

      if (sessionMatch && sessionMatch[1]) {
        setIsParticipantRoute(true);
        setIsStandaloneStage(false);
        setIsRemoteRoute(false);
        setSessionCode(sessionMatch[1].toUpperCase());
      } else if (stageMatch && stageMatch[1]) {
        setIsStandaloneStage(true);
        setIsParticipantRoute(false);
        setIsRemoteRoute(false);
        setSessionCode(stageMatch[1].toUpperCase());
      } else if (remoteMatch && remoteMatch[1]) {
        setIsRemoteRoute(true);
        setIsStandaloneStage(false);
        setIsParticipantRoute(false);
        setSessionCode(remoteMatch[1].toUpperCase());
      } else {
        setIsParticipantRoute(false);
        setIsStandaloneStage(false);
        setIsRemoteRoute(false);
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
      <div className="relative min-h-screen bg-slate-950 flex flex-col justify-center">
        {/* Toggle bar at top right for testing/manual switch */}
        <div className="absolute top-2 right-2 z-50 opacity-40 hover:opacity-100 transition-opacity flex gap-1 bg-black/60 p-1 rounded text-[10px]">
          <button
            onClick={() => setStageMode("presentation")}
            className={`px-2 py-0.5 rounded ${stageMode === "presentation" ? "bg-blue-600 text-white" : "text-zinc-400"}`}
          >
            Apresentação
          </button>
          <button
            onClick={() => setStageMode("raffle")}
            className={`px-2 py-0.5 rounded ${stageMode === "raffle" ? "bg-amber-600 text-white" : "text-zinc-400"}`}
          >
            Sorteio
          </button>
        </div>

        {stageMode === "presentation" ? (
          <StageView sessionCode={sessionCode} />
        ) : (
          <div className="p-4 md:p-8 flex flex-col justify-center">
            <StagePanel sessionCode={sessionCode} />
          </div>
        )}
      </div>
    );
  }

  // Standalone Remote Control view (Mobile Host Teleprompter)
  if (isRemoteRoute && sessionCode) {
    return <RemoteControlView sessionCode={sessionCode} />;
  }

  // Standalone Participant view (Mobile attendee QR entry)
  if (isParticipantRoute && sessionCode) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col justify-center">
        {stageMode === "presentation" ? (
          <AudienceView sessionCode={sessionCode} />
        ) : (
          <div className="p-4 md:p-6 flex flex-col items-center justify-center">
            <div className="w-full max-w-md">
              <ParticipantView initialCode={sessionCode} />
            </div>
          </div>
        )}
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
