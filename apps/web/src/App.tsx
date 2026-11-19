import { useState, useEffect } from "react";
import { NavRoute } from "./components/Sidebar.js";
import { CatalogView } from "./components/CatalogView.js";
import { DocsView } from "./components/DocsView.js";
import { DashboardLayout } from "./layouts/DashboardLayout.js";
import { StageLayout } from "./layouts/StageLayout.js";
import { AudienceLayout } from "./layouts/AudienceLayout.js";
import { RemoteLayout } from "./layouts/RemoteLayout.js";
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
      if (
        sessionCode.startsWith("PRES") ||
        localStorage.getItem(`meetstack_stage_cache_${sessionCode}`)
      ) {
        return "presentation";
      }
      if (
        sessionCode.startsWith("MEET") ||
        sessionCode.startsWith("RAF") ||
        sessionCode.startsWith("SORT")
      ) {
        return "raffle";
      }
    }
    return "presentation";
  });

  // Canonical tool discovery via GET /api/sessions/:code
  useEffect(() => {
    if (!sessionCode) return;
    fetch(`/api/sessions/${sessionCode}`)
      .then(async (res) => {
        if (res.ok) {
          const session = await res.json();
          if (session.toolId === "live-presentations") {
            setStageMode("presentation");
          } else if (session.toolId === "live-raffle") {
            setStageMode("raffle");
          }
        } else {
          // Fallback check
          fetch(`/api/presentations/${sessionCode}/public`)
            .then((r) => {
              if (r.ok) setStageMode("presentation");
              else {
                fetch(`/api/presentations/sessions/${sessionCode}/public`)
                  .then((r2) => {
                    if (r2.ok) setStageMode("presentation");
                    else if (!sessionCode.startsWith("PRES"))
                      setStageMode("raffle");
                  })
                  .catch(() => {});
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        // preserve local heuristics if network unavailable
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

  // 1. Dedicated Stage Projector Layout (/stage/:code)
  if (isStandaloneStage && sessionCode) {
    return (
      <StageLayout>
        {/* Discrete mode switcher pill for test/drill environments */}
        <div className="absolute top-3 right-3 z-50 opacity-30 hover:opacity-100 transition-opacity flex gap-1 bg-black/70 backdrop-blur-md p-1 rounded-xl text-[10px] border border-slate-800">
          <button
            type="button"
            onClick={() => setStageMode("presentation")}
            className={`px-2 py-0.5 rounded-lg transition-colors ${
              stageMode === "presentation"
                ? "bg-cyan-600 text-white font-semibold"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Apresentação
          </button>
          <button
            type="button"
            onClick={() => setStageMode("raffle")}
            className={`px-2 py-0.5 rounded-lg transition-colors ${
              stageMode === "raffle"
                ? "bg-purple-600 text-white font-semibold"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Sorteio
          </button>
        </div>

        {stageMode === "presentation" ? (
          <StageView sessionCode={sessionCode} />
        ) : (
          <StagePanel sessionCode={sessionCode} />
        )}
      </StageLayout>
    );
  }

  // 2. Dedicated Remote Control Layout (/remote/:code)
  if (isRemoteRoute && sessionCode) {
    return (
      <RemoteLayout>
        <RemoteControlView sessionCode={sessionCode} />
      </RemoteLayout>
    );
  }

  // 3. Dedicated Audience Participant Layout (/session/:code)
  if (isParticipantRoute && sessionCode) {
    return (
      <AudienceLayout>
        {stageMode === "presentation" ? (
          <AudienceView sessionCode={sessionCode} />
        ) : (
          <ParticipantView initialCode={sessionCode} />
        )}
      </AudienceLayout>
    );
  }

  // 4. Main Dashboard Layout (Catalog, Live Presentations, Live Raffle, Docs)
  return (
    <DashboardLayout currentRoute={currentRoute} onNavigate={handleNavigate}>
      {currentRoute === "catalog" && (
        <CatalogView onNavigate={handleNavigate} />
      )}

      {currentRoute === "live-presentations" && <PresentationShell />}

      {currentRoute === "live-raffle" && <RaffleShell />}

      {currentRoute === "docs" && <DocsView />}
    </DashboardLayout>
  );
}

export default App;
