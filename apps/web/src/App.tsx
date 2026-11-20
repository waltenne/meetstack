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
      if (path.includes("raffle") || path.includes("sorteio")) return "raffle";
      if (path.includes("docs")) return "docs";
    }
    return "catalog";
  });

  const [sessionCode, setSessionCode] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const match = window.location.pathname.match(
        /\/(?:session|stage|remote|raffle|sorteio)\/([A-Za-z0-9]{6})/i,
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
      return /^\/(?:session|raffle|sorteio)\/[A-Za-z0-9]{6}/i.test(window.location.pathname);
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
    if (typeof window !== "undefined") {
      if (
        window.location.pathname.startsWith("/raffle/") ||
        window.location.pathname.startsWith("/sorteio/")
      ) {
        return "raffle";
      }
      if (sessionCode) {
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
    }
    return "raffle"; // Default raffle if opened via QR
  });

  // Canonical tool discovery via GET /api/sessions/:code with direct probe fallback
  useEffect(() => {
    if (!sessionCode) return;
    fetch(`/api/sessions/${sessionCode}`)
      .then(async (res) => {
        if (res.ok) {
          const session = await res.json();
          if (session.toolId === "live-presentations") {
            setStageMode("presentation");
          } else if (
            session.toolId === "live-raffle" ||
            session.toolId === "raffle" ||
            session.toolId === "sorteio"
          ) {
            setStageMode("raffle");
          }
        } else {
          try {
            const rRes = await fetch(`/api/raffle/${sessionCode}/public`);
            if (rRes.ok) {
              setStageMode("raffle");
              return;
            }
          } catch {
            /* ignore */
          }
          try {
            const pRes = await fetch(`/api/presentations/${sessionCode}/public`);
            if (pRes.ok) {
              setStageMode("presentation");
            }
          } catch {
            /* ignore */
          }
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
        "live-raffle": "/tools/raffle",
        raffle: "/tools/raffle",
        sorteio: "/tools/raffle",
        docs: "/docs",
      };
      window.history.pushState({}, "", pathMap[route]);
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      const sessionMatch = path.match(/^\/(?:session|raffle|sorteio)\/([A-Za-z0-9]{6})/i);
      const stageMatch = path.match(/^\/stage\/([A-Za-z0-9]{6})/i);
      const remoteMatch = path.match(/^\/remote\/([A-Za-z0-9]{6})/i);

      if (sessionMatch && sessionMatch[1]) {
        setIsParticipantRoute(true);
        setIsStandaloneStage(false);
        setIsRemoteRoute(false);
        setSessionCode(sessionMatch[1].toUpperCase());
        if (path.startsWith("/raffle/") || path.startsWith("/sorteio/")) {
          setStageMode("raffle");
        }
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
        } else if (path.includes("raffle") || path.includes("sorteio")) {
          setCurrentRoute("raffle");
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
    if (stageMode === "raffle") {
      return (
        <RemoteLayout>
          <div className="min-h-screen flex items-center justify-center p-4">
            <div className="max-w-md w-full p-6 rounded-2xl bg-card border border-border text-center space-y-3">
              <h2 className="text-base font-bold text-foreground">
                Acesso Não Permitido
              </h2>
              <p className="text-xs text-muted-foreground">
                O controle remoto está disponível exclusivamente para
                apresentações de slides (Live Presentations). A sessão{" "}
                {sessionCode} é do tipo Live Raffle.
              </p>
              <a
                href={`/session/${sessionCode}`}
                className="inline-block mt-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
              >
                Ir para a Tela de Participação
              </a>
            </div>
          </div>
        </RemoteLayout>
      );
    }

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

      {(currentRoute === "raffle" ||
        currentRoute === "sorteio" ||
        currentRoute === "live-raffle") && <RaffleShell />}

      {currentRoute === "docs" && <DocsView />}
    </DashboardLayout>
  );
}

export default App;
