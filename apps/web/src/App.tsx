import { useState, useEffect, useRef } from "react";
import { NavRoute } from "./components/Sidebar.js";
import { CatalogView } from "./components/CatalogView.js";
import { DocsView } from "./components/DocsView.js";
import { SettingsView } from "./components/SettingsView.js";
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
import {
  QuizShell,
  WordCloudShell,
  InteractionRemoteView,
  QuizStageView,
  QuizParticipantView,
  WordCloudStageView,
  WordCloudParticipantView,
} from "@meetstack/module-live-interactions";
import { CrmShell } from "@meetstack/module-crm";
import {
  MascotRacerShell,
  MascotRacerStageView,
  MascotRacerParticipantView,
} from "@meetstack/module-mascot-racer";
import { CapabilitiesProvider } from "./context/CapabilitiesContext.js";
import { useCapabilities } from "./context/CapabilitiesContext.js";
import {
  UserPreferencesProvider,
  useUserPreferences,
} from "./context/UserPreferencesContext.js";
import { WorkspaceSettingsProvider } from "./context/WorkspaceSettingsContext.js";
import { RouteFeatureBoundary } from "./components/FeatureGuard.js";

export function App() {
  return (
    <UserPreferencesProvider>
      <WorkspaceSettingsProvider>
        <CapabilitiesProvider>
          <AppContent />
        </CapabilitiesProvider>
      </WorkspaceSettingsProvider>
    </UserPreferencesProvider>
  );
}

function AppContent() {
  const {
    preferences,
    loading: preferencesLoading,
    updatePreferences,
  } = useUserPreferences();
  const { loading: capabilitiesLoading, isAllowed } = useCapabilities();
  const appliedDefaultRoute = useRef(false);
  const [currentRoute, setCurrentRoute] = useState<NavRoute>(() => {
    if (typeof window !== "undefined") {
      const path = window.location.pathname;
      if (path.includes("live-presentations")) return "live-presentations";
      if (path.includes("word-cloud")) return "word-cloud";
      if (path.includes("live-quiz")) return "live-quiz";
      if (path.includes("live-interactions")) {
        const params = new URLSearchParams(window.location.search);
        return params.get("tool") === "wordcloud" ? "word-cloud" : "live-quiz";
      }
      if (path.includes("mascot-racer")) return "mascot-racer";
      if (path.includes("/tools/crm")) return "crm";
      if (path.includes("raffle") || path.includes("sorteio")) return "raffle";
      if (path.includes("docs")) return "docs";
      if (path.includes("settings") || path.includes("configuracoes"))
        return "settings";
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
      return /^\/(?:session|raffle|sorteio)\/[A-Za-z0-9]{6}/i.test(
        window.location.pathname,
      );
    }
    return false;
  });

  const [isRemoteRoute, setIsRemoteRoute] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return /^\/remote\/[A-Za-z0-9]{6}/i.test(window.location.pathname);
    }
    return false;
  });

  // Track whether stage/session is Presentation, Raffle, or Not Found
  const [stageMode, setStageMode] = useState<
    "presentation" | "raffle" | "not_found"
  >(() => {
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
            const pRes = await fetch(
              `/api/presentations/${sessionCode}/public`,
            );
            if (pRes.ok) {
              setStageMode("presentation");
              return;
            }
          } catch {
            /* ignore */
          }
          setStageMode("not_found");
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
        crm: "/tools/crm",
        "live-presentations": "/tools/live-presentations",
        "live-quiz": "/tools/live-quiz",
        "word-cloud": "/tools/word-cloud",
        "live-raffle": "/tools/raffle",
        raffle: "/tools/raffle",
        sorteio: "/tools/raffle",
        "mascot-racer": "/tools/mascot-racer",
        docs: "/docs",
        settings: "/settings",
      };
      window.history.pushState({}, "", pathMap[route]);
    }
  };

  useEffect(() => {
    if (
      appliedDefaultRoute.current ||
      preferencesLoading ||
      capabilitiesLoading ||
      window.location.pathname !== "/"
    ) {
      return;
    }
    appliedDefaultRoute.current = true;
    const featureByRoute: Partial<Record<NavRoute, string>> = {
      catalog: "catalog",
      crm: "crm",
      "live-presentations": "presentations",
      "live-quiz": "interactions",
      "word-cloud": "interactions",
      raffle: "draws",
    };
    const rawPreferred = preferences.defaultRoute;
    const preferredRoute: NavRoute =
      rawPreferred === "live-interactions"
        ? "live-quiz"
        : (rawPreferred as NavRoute);
    const featureKey = featureByRoute[preferredRoute];
    if (featureKey && isAllowed(featureKey, preferredRoute === "catalog")) {
      handleNavigate(preferredRoute);
      return;
    }
    handleNavigate("catalog");
    if (preferences.defaultRoute !== "catalog") {
      void updatePreferences({ defaultRoute: "catalog" });
    }
  }, [
    capabilitiesLoading,
    isAllowed,
    preferences.defaultRoute,
    preferencesLoading,
    updatePreferences,
  ]);

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      const sessionMatch = path.match(
        /^\/(?:session|raffle|sorteio)\/([A-Za-z0-9]{6})/i,
      );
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
        } else if (path.includes("word-cloud")) {
          setCurrentRoute("word-cloud");
        } else if (path.includes("live-quiz")) {
          setCurrentRoute("live-quiz");
        } else if (path.includes("live-interactions")) {
          const params = new URLSearchParams(window.location.search);
          setCurrentRoute(
            params.get("tool") === "wordcloud" ? "word-cloud" : "live-quiz",
          );
        } else if (path.includes("mascot-racer")) {
          setCurrentRoute("mascot-racer");
        } else if (path.includes("/tools/crm") || path === "/crm") {
          setCurrentRoute("crm");
        } else if (path.includes("raffle") || path.includes("sorteio")) {
          setCurrentRoute("raffle");
        } else if (path.includes("docs")) {
          setCurrentRoute("docs");
        } else if (
          path.includes("settings") ||
          path.includes("configuracoes")
        ) {
          setCurrentRoute("settings");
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
        {stageMode === "not_found" ? (
          <div
            data-testid="stage-session-ended"
            className="min-h-screen bg-[#111513] text-[#F1F3EE] flex flex-col items-center justify-center p-6 text-center"
          >
            <div className="max-w-md w-full p-8 rounded-2xl bg-[#1D2420] border border-[#334139] shadow-2xl space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-[#A8C5AE] font-bold">
                MeetStack Stage · #{sessionCode}
              </div>
              <h1 className="text-xl font-bold text-white">
                Sessão não encontrada
              </h1>
              <p className="text-sm text-[#A1AAA2] leading-relaxed">
                Esta apresentação foi encerrada, excluída ou o código informado
                não está mais disponível.
              </p>
            </div>
          </div>
        ) : stageMode === "presentation" ? (
          <StageView sessionCode={sessionCode} />
        ) : (
          <StagePanel sessionCode={sessionCode} />
        )}
      </StageLayout>
    );
  }

  // 2. Dedicated Remote Control Layout (/remote/:code)
  if (isRemoteRoute && sessionCode) {
    if (stageMode === "not_found") {
      return (
        <RemoteLayout>
          <div
            data-testid="remote-session-ended"
            className="min-h-screen bg-[#111513] text-[#F1F3EE] flex flex-col items-center justify-center p-6 text-center"
          >
            <div className="max-w-sm w-full p-6 rounded-2xl bg-[#1D2420] border border-[#334139] shadow-2xl space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#A8C5AE] font-bold">
                MeetStack Remote · #{sessionCode}
              </div>
              <h1 className="text-lg font-bold text-white">
                Sessão não encontrada
              </h1>
              <p className="text-xs text-[#A1AAA2] leading-relaxed">
                Esta apresentação foi encerrada, excluída ou o código informado
                não está mais disponível.
              </p>
            </div>
          </div>
        </RemoteLayout>
      );
    }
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
        {stageMode === "not_found" ? (
          <div
            data-testid="audience-session-ended"
            className="min-h-screen bg-[#111513] text-[#F1F3EE] flex flex-col items-center justify-center p-6 text-center"
          >
            <div className="max-w-sm w-full p-6 rounded-2xl bg-[#1D2420] border border-[#334139] shadow-2xl space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#A8C5AE] font-bold">
                MeetStack Live · #{sessionCode}
              </div>
              <h1 className="text-lg font-bold text-white">
                Sessão não encontrada
              </h1>
              <p className="text-xs text-[#A1AAA2] leading-relaxed">
                Esta sessão foi encerrada, excluída ou o código informado não
                está mais disponível.
              </p>
            </div>
          </div>
        ) : stageMode === "presentation" ? (
          <AudienceView sessionCode={sessionCode} />
        ) : (
          <ParticipantView initialCode={sessionCode} />
        )}
      </AudienceLayout>
    );
  }

  // 0. Dedicated Live Interactions & Quiz 2.0 / Word Cloud / Mascot Racer External Routes
  if (typeof window !== "undefined") {
    const p = window.location.pathname;
    const racerStage = p.match(/^\/racer\/stage\/([A-Za-z0-9]{6})/i);
    if (racerStage?.[1]) {
      return (
        <RouteFeatureBoundary featureKey="mascot_racer">
          <MascotRacerStageView code={racerStage[1].toUpperCase()} />
        </RouteFeatureBoundary>
      );
    }
    const racerJoin = p.match(/^\/racer\/join\/([A-Za-z0-9]{6})/i);
    if (racerJoin?.[1]) {
      return (
        <RouteFeatureBoundary featureKey="mascot_racer">
          <MascotRacerParticipantView code={racerJoin[1].toUpperCase()} />
        </RouteFeatureBoundary>
      );
    }
    const wcStage = p.match(/^\/interactions\/wc-stage\/([A-Za-z0-9]{6})/i);
    if (wcStage?.[1]) {
      return <WordCloudStageView code={wcStage[1].toUpperCase()} />;
    }
    const wcJoin = p.match(/^\/interactions\/wc\/([A-Za-z0-9]{6})/i);
    if (wcJoin?.[1]) {
      return <WordCloudParticipantView code={wcJoin[1].toUpperCase()} />;
    }
    const iStage = p.match(
      /^\/(?:interactions|quiz)\/stage\/([A-Za-z0-9]{6})/i,
    );
    if (iStage?.[1]) {
      return <QuizStageView code={iStage[1].toUpperCase()} />;
    }
    const iRemote = p.match(/^\/interactions\/remote\/([A-Za-z0-9]{6})/i);
    if (iRemote?.[1]) {
      const tok =
        new URLSearchParams(window.location.search).get("token") || "";
      return (
        <InteractionRemoteView
          code={iRemote[1].toUpperCase()}
          hostToken={tok}
        />
      );
    }
    const iSession = p.match(
      /^\/(?:interactions\/session|quiz\/join|join)\/([A-Za-z0-9]{6})/i,
    );
    if (iSession?.[1]) {
      return <QuizParticipantView code={iSession[1].toUpperCase()} />;
    }
  }

  // 4. Main Dashboard Layout (Catalog, Live Presentations, Live Raffle, Docs)
  return (
    <DashboardLayout currentRoute={currentRoute} onNavigate={handleNavigate}>
      {currentRoute === "catalog" && (
        <RouteFeatureBoundary
          featureKey="catalog"
          onNavigateHome={() => handleNavigate("catalog")}
        >
          <CatalogView onNavigate={handleNavigate} />
        </RouteFeatureBoundary>
      )}

      {currentRoute === "live-presentations" && (
        <RouteFeatureBoundary
          featureKey="presentations"
          onNavigateHome={() => handleNavigate("catalog")}
        >
          <PresentationShell
            betaImportModes={preferences.presentationBetaImportModes}
            enabledFormats={preferences.presentationEnabledFormats}
          />
        </RouteFeatureBoundary>
      )}

      {currentRoute === "live-quiz" && (
        <RouteFeatureBoundary
          featureKey="interactions"
          onNavigateHome={() => handleNavigate("catalog")}
        >
          <QuizShell />
        </RouteFeatureBoundary>
      )}

      {currentRoute === "word-cloud" && (
        <RouteFeatureBoundary
          featureKey="interactions"
          onNavigateHome={() => handleNavigate("catalog")}
        >
          <WordCloudShell />
        </RouteFeatureBoundary>
      )}

      {currentRoute === "crm" && (
        <RouteFeatureBoundary
          featureKey="crm"
          onNavigateHome={() => handleNavigate("catalog")}
        >
          <CrmShell />
        </RouteFeatureBoundary>
      )}

      {(currentRoute === "raffle" ||
        currentRoute === "sorteio" ||
        currentRoute === "live-raffle") && (
        <RouteFeatureBoundary
          featureKey="draws"
          onNavigateHome={() => handleNavigate("catalog")}
        >
          <RaffleShell />
        </RouteFeatureBoundary>
      )}

      {currentRoute === "mascot-racer" && (
        <RouteFeatureBoundary
          featureKey="mascot_racer"
          onNavigateHome={() => handleNavigate("catalog")}
        >
          <MascotRacerShell />
        </RouteFeatureBoundary>
      )}

      {currentRoute === "docs" && (
        <RouteFeatureBoundary
          featureKey="documentation"
          onNavigateHome={() => handleNavigate("catalog")}
        >
          <DocsView />
        </RouteFeatureBoundary>
      )}

      {currentRoute === "settings" && <SettingsView />}
    </DashboardLayout>
  );
}

export default App;
