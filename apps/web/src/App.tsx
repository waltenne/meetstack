import { Suspense, lazy, useState, useEffect, useRef } from "react";
import { TOOL_FEATURE_MAP, type NavRoute } from "./components/Sidebar.js";
import { WorkspaceHome } from "./components/WorkspaceHome.js";
const MustChangePasswordGate = lazy(() =>
  import("./components/MustChangePasswordGate.js").then((m) => ({
    default: m.MustChangePasswordGate,
  })),
);
import {
  sanitizeReturnPath,
  saveWorkspaceReturnPath,
} from "./lib/docs-navigation.js";
import {
  getAdminReturnPath,
  saveAdminReturnPath,
} from "./lib/admin-navigation.js";

const DocsView = lazy(() =>
  import("./components/DocsView.js").then((m) => ({ default: m.DocsView })),
);
const SettingsView = lazy(() =>
  import("./components/SettingsView.js").then((m) => ({
    default: m.SettingsView,
  })),
);
const EventsWorkspaceView = lazy(() =>
  import("./features/events/EventsWorkspaceView.js").then((m) => ({
    default: m.EventsWorkspaceView,
  })),
);
const PublicEventHubView = lazy(() =>
  import("./features/events/PublicEventHubView.js").then((m) => ({
    default: m.PublicEventHubView,
  })),
);
const InitialSetupWizard = lazy(() =>
  import("./components/InitialSetupWizard.js").then((m) => ({
    default: m.InitialSetupWizard,
  })),
);
import { DashboardLayout } from "./layouts/DashboardLayout.js";
import { StageLayout } from "./layouts/StageLayout.js";
import { AudienceLayout } from "./layouts/AudienceLayout.js";
import { RemoteLayout } from "./layouts/RemoteLayout.js";

// Module shells and views are code-split so each route only downloads the
// module it renders (participant/stage routes skip studio-only modules).
const presentations = () => import("@meetstack/module-live-presentations");
const raffle = () => import("@meetstack/module-live-raffle");
const interactions = () => import("@meetstack/module-live-interactions");
const racer = () => import("@meetstack/module-mascot-racer");

const PresentationShell = lazy(() =>
  presentations().then((m) => ({ default: m.PresentationShell })),
);
const StageView = lazy(() =>
  presentations().then((m) => ({ default: m.StageView })),
);
const RemoteControlView = lazy(() =>
  presentations().then((m) => ({ default: m.RemoteControlView })),
);
const AudienceView = lazy(() =>
  presentations().then((m) => ({ default: m.AudienceView })),
);
const RaffleShell = lazy(() =>
  raffle().then((m) => ({ default: m.RaffleShell })),
);
const ParticipantView = lazy(() =>
  raffle().then((m) => ({ default: m.ParticipantView })),
);
const StagePanel = lazy(() =>
  raffle().then((m) => ({ default: m.StagePanel })),
);
const QuizShell = lazy(() =>
  interactions().then((m) => ({ default: m.QuizShell })),
);
const WordCloudShell = lazy(() =>
  interactions().then((m) => ({ default: m.WordCloudShell })),
);
const InteractionRemoteView = lazy(() =>
  interactions().then((m) => ({ default: m.InteractionRemoteView })),
);
const QuizStageView = lazy(() =>
  interactions().then((m) => ({ default: m.QuizStageView })),
);
const QuizParticipantView = lazy(() =>
  interactions().then((m) => ({ default: m.QuizParticipantView })),
);
const WordCloudStageView = lazy(() =>
  interactions().then((m) => ({ default: m.WordCloudStageView })),
);
const WordCloudParticipantView = lazy(() =>
  interactions().then((m) => ({ default: m.WordCloudParticipantView })),
);
const CrmShell = lazy(() =>
  import("@meetstack/module-crm").then((m) => ({ default: m.CrmShell })),
);
const MascotRacerShell = lazy(() =>
  racer().then((m) => ({ default: m.MascotRacerShell })),
);
const MascotRacerStageView = lazy(() =>
  racer().then((m) => ({ default: m.MascotRacerStageView })),
);
const MascotRacerParticipantView = lazy(() =>
  racer().then((m) => ({ default: m.MascotRacerParticipantView })),
);
import { CapabilitiesProvider } from "./context/CapabilitiesContext.js";
import { useCapabilities } from "./context/CapabilitiesContext.js";
import {
  UserPreferencesProvider,
  useUserPreferences,
} from "./context/UserPreferencesContext.js";
import { WorkspaceSettingsProvider } from "./context/WorkspaceSettingsContext.js";
import { UserQuickSettingsProvider } from "./context/UserQuickSettingsContext.js";
import {
  AppErrorBoundary,
  ModuleErrorBoundary,
} from "./components/ErrorBoundary.js";
import { LocalAvailabilityBanner } from "./components/LocalAvailabilityBanner.js";
import { resolveRouteEntry } from "./navigation/route-registry.js";

import {
  RouteFeatureBoundary,
  ToolAccessBoundary,
} from "./components/FeatureGuard.js";

export function App() {
  return (
    <AppErrorBoundary scope="root">
      <WorkspaceSettingsProvider>
        <UserPreferencesProvider>
          <CapabilitiesProvider>
            <UserQuickSettingsProvider>
              <Suspense
                fallback={
                  <div className="min-h-screen flex items-center justify-center bg-background text-sm text-muted-foreground">
                    Loading...
                  </div>
                }
              >
                <ModuleErrorBoundary moduleId="app-content">
                  <AppAvailabilityBannerHost />
                  <AppContent />
                </ModuleErrorBoundary>
              </Suspense>
            </UserQuickSettingsProvider>
          </CapabilitiesProvider>
        </UserPreferencesProvider>
      </WorkspaceSettingsProvider>
    </AppErrorBoundary>
  );
}

import {
  resolveAuthSession,
  type AuthBootstrapStatus,
} from "./lib/auth-bootstrap.js";

function AppAvailabilityBannerHost() {
  const [browserOnline, setBrowserOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [localServerReachable, setLocalServerReachable] = useState(true);
  const [authStatus, setAuthStatus] =
    useState<AuthBootstrapStatus>("initializing");

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    let active = true;
    const syncAvailability = async () => {
      try {
        const result = await resolveAuthSession();
        if (!active) return;
        setAuthStatus(result.status);
        setLocalServerReachable(result.status !== "server_unavailable");
      } catch {
        // Ignore aborted bootstrap
      }
    };
    void syncAvailability();

    const onAuthChanged = () => void syncAvailability();
    window.addEventListener("meetstack:auth-changed", onAuthChanged);
    window.addEventListener("meetstack:auth-session-changed", onAuthChanged);
    window.addEventListener("online", onAuthChanged);

    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("meetstack:auth-changed", onAuthChanged);
      window.removeEventListener(
        "meetstack:auth-session-changed",
        onAuthChanged,
      );
      window.removeEventListener("online", onAuthChanged);
    };
  }, []);

  return (
    <LocalAvailabilityBanner
      browserOnline={browserOnline}
      localServerReachable={localServerReachable}
      authStatus={authStatus}
    />
  );
}

function AppContent() {
  const {
    preferences,
    loading: preferencesLoading,
    updatePreferences,
  } = useUserPreferences();
  const {
    loading: capabilitiesLoading,
    isAllowed,
    authUser,
  } = useCapabilities();
  const [bootstrapStatus, setBootstrapStatus] = useState<{
    checked: boolean;
    needsBootstrap: boolean;
    requiresToken: boolean;
  }>({ checked: false, needsBootstrap: false, requiresToken: false });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/bootstrap/status", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          needsBootstrap?: boolean;
          requiresToken?: boolean;
        };
        if (!cancelled) {
          setBootstrapStatus({
            checked: true,
            needsBootstrap: Boolean(data.needsBootstrap),
            requiresToken: Boolean(data.requiresToken),
          });
        }
      })
      .catch(() => {
        /* fail open when API/DB is unavailable */
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const appliedDefaultRoute = useRef(false);
  const [currentRoute, setCurrentRoute] = useState<NavRoute>(() => {
    if (typeof window !== "undefined") {
      const path = window.location.pathname;
      if (path === "/docs" || path.startsWith("/docs/")) return "docs";
      if (path.includes("live-presentations")) return "live-presentations";
      if (path.includes("word-cloud")) return "word-cloud";
      if (path.includes("live-quiz")) return "live-quiz";
      if (path.includes("live-interactions")) {
        const params = new URLSearchParams(window.location.search);
        return params.get("tool") === "wordcloud" ? "word-cloud" : "live-quiz";
      }
      if (path === "/events" || path.startsWith("/events/")) return "events";
      if (path.includes("mascot-racer")) return "mascot-racer";
      if (path.includes("/tools/crm")) return "crm";
      if (path === "/events" || path.startsWith("/events/")) return "events";
      if (path.includes("raffle") || path.includes("sorteio")) return "raffle";
      if (
        path.includes("settings") ||
        path.includes("configuracoes") ||
        path.startsWith("/admin")
      )
        return "settings";
      if (path.includes("workspace") || path.includes("overview"))
        return "catalog";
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
    }
    return "not_found"; // Default; API probe below will determine the actual mode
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

  const routeFromPath = (path: string, search: string): NavRoute => {
    if (path === "/docs" || path.startsWith("/docs/")) return "docs";
    if (path.includes("live-presentations")) return "live-presentations";
    if (path.includes("word-cloud")) return "word-cloud";
    if (path.includes("live-quiz")) return "live-quiz";
    if (path.includes("live-interactions")) {
      const params = new URLSearchParams(search);
      return params.get("tool") === "wordcloud" ? "word-cloud" : "live-quiz";
    }
    if (path.includes("mascot-racer")) return "mascot-racer";
    if (path.includes("/tools/crm") || path === "/crm") return "crm";
    if (path === "/events" || path.startsWith("/events/")) return "events";
    if (path.includes("raffle") || path.includes("sorteio")) return "raffle";
    if (
      path.includes("settings") ||
      path.includes("configuracoes") ||
      path.startsWith("/admin")
    )
      return "settings";
    return "catalog";
  };

  const handleNavigate = (route: NavRoute) => {
    if (
      route === "docs" &&
      typeof window !== "undefined" &&
      currentRoute !== "docs"
    ) {
      saveWorkspaceReturnPath(
        `${window.location.pathname}${window.location.search}${window.location.hash}`,
      );
    }
    if (
      route === "settings" &&
      typeof window !== "undefined" &&
      currentRoute !== "settings"
    ) {
      saveAdminReturnPath(
        `${window.location.pathname}${window.location.search}${window.location.hash}`,
      );
    }
    setCurrentRoute(route);
    setIsParticipantRoute(false);
    setIsStandaloneStage(false);
    setIsRemoteRoute(false);
    setSessionCode(null);
    if (typeof window !== "undefined") {
      const pathMap: Record<NavRoute, string> = {
        catalog: "/",
        events: "/events",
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

  const handleReturnToWorkspace = (targetPath?: string) => {
    const safePath = sanitizeReturnPath(targetPath);
    const parsed = new URL(
      safePath,
      typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost",
    );
    const nextRoute = routeFromPath(parsed.pathname, parsed.search);
    setCurrentRoute(nextRoute);
    setIsParticipantRoute(false);
    setIsStandaloneStage(false);
    setIsRemoteRoute(false);
    setSessionCode(null);
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", safePath);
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
      ...TOOL_FEATURE_MAP,
      raffle: TOOL_FEATURE_MAP["live-raffle"],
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
        setCurrentRoute(routeFromPath(path, window.location.search));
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
        <RouteFeatureBoundary featureKey="presentations">
          <RemoteControlView sessionCode={sessionCode} />
        </RouteFeatureBoundary>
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
        <RouteFeatureBoundary featureKey="quiz">
          <InteractionRemoteView
            code={iRemote[1].toUpperCase()}
            hostToken={tok}
          />
        </RouteFeatureBoundary>
      );
    }
    const iSession = p.match(
      /^\/(?:interactions\/session|quiz\/join|join)\/([A-Za-z0-9]{6})/i,
    );
    if (iSession?.[1]) {
      return <QuizParticipantView code={iSession[1].toUpperCase()} />;
    }
    const publicEventMatch = p.match(/^\/e\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/i);
    if (publicEventMatch?.[1]) {
      return (
        <AudienceLayout>
          <ModuleErrorBoundary moduleId="public-event-hub">
            <PublicEventHubView eventSlug={publicEventMatch[1].toLowerCase()} />
          </ModuleErrorBoundary>
        </AudienceLayout>
      );
    }
  }

  // 4. Standalone Documentation Portal Layout (/docs, /docs/:category, /docs/:category/:slug)
  if (currentRoute === "docs") {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-background text-sm text-muted-foreground">
            Loading documentation...
          </div>
        }
      >
        <DocsView
          onNavigate={handleNavigate}
          onReturnToWorkspace={handleReturnToWorkspace}
        />
      </Suspense>
    );
  }

  // 4.5. Mandatory Password Change Gate (authenticated users with mustChangePassword)
  if (authUser?.mustChangePassword) {
    return <MustChangePasswordGate />;
  }

  // 4.6. Standalone Admin Center 4.0 Layout (/settings, /settings/*, /admin/*)
  if (currentRoute === "settings") {
    return (
      <ModuleErrorBoundary moduleId="settings">
        <SettingsView
          onReturnToWorkspace={() =>
            handleReturnToWorkspace(getAdminReturnPath())
          }
        />
      </ModuleErrorBoundary>
    );
  }

  // 4.6. Initial Setup Wizard (when database is fresh and needs first admin)
  if (bootstrapStatus.needsBootstrap) {
    return (
      <InitialSetupWizard
        requiresToken={bootstrapStatus.requiresToken}
        onCompleted={() => {
          setBootstrapStatus({
            checked: true,
            needsBootstrap: false,
            requiresToken: false,
          });
          window.location.reload();
        }}
      />
    );
  }

  // 5. Main Dashboard Layout (Catalog, Live Presentations, Live Raffle, Settings)
  return (
    <DashboardLayout currentRoute={currentRoute} onNavigate={handleNavigate}>
      <div
        className="contents"
        data-route-domain={
          resolveRouteEntry(currentRoute)?.domain ?? "platform-core"
        }
        data-route-layout={
          resolveRouteEntry(currentRoute)?.layout ?? "dashboard"
        }
      >
        <Suspense
          fallback={
            <div className="min-h-[40vh] flex items-center justify-center text-xs text-muted-foreground">
              Loading...
            </div>
          }
        >
          {currentRoute === "catalog" && (
            <RouteFeatureBoundary
              featureKey="catalog"
              onNavigateHome={() => handleNavigate("catalog")}
            >
              <ModuleErrorBoundary moduleId="catalog">
                <WorkspaceHome onNavigate={handleNavigate} />
              </ModuleErrorBoundary>
            </RouteFeatureBoundary>
          )}

          {currentRoute === "live-presentations" && (
            <RouteFeatureBoundary
              featureKey={TOOL_FEATURE_MAP["live-presentations"]!}
              onNavigateHome={() => handleNavigate("catalog")}
            >
              <ToolAccessBoundary
                featureKey={TOOL_FEATURE_MAP["live-presentations"]!}
                permission="presentations.read"
                onBack={() => handleNavigate("catalog")}
              >
                <ModuleErrorBoundary moduleId="live-presentations">
                  <PresentationShell
                    betaImportModes={preferences.presentationBetaImportModes}
                    enabledFormats={preferences.presentationEnabledFormats}
                  />
                </ModuleErrorBoundary>
              </ToolAccessBoundary>
            </RouteFeatureBoundary>
          )}

          {currentRoute === "live-quiz" && (
            <RouteFeatureBoundary
              featureKey={TOOL_FEATURE_MAP["live-quiz"]!}
              onNavigateHome={() => handleNavigate("catalog")}
            >
              <ModuleErrorBoundary moduleId="live-quiz">
                <QuizShell />
              </ModuleErrorBoundary>
            </RouteFeatureBoundary>
          )}

          {currentRoute === "word-cloud" && (
            <RouteFeatureBoundary
              featureKey={TOOL_FEATURE_MAP["word-cloud"]!}
              onNavigateHome={() => handleNavigate("catalog")}
            >
              <ModuleErrorBoundary moduleId="word-cloud">
                <WordCloudShell />
              </ModuleErrorBoundary>
            </RouteFeatureBoundary>
          )}

          {currentRoute === "crm" && (
            <RouteFeatureBoundary
              featureKey="crm"
              onNavigateHome={() => handleNavigate("catalog")}
            >
              <ModuleErrorBoundary moduleId="crm">
                <CrmShell />
              </ModuleErrorBoundary>
            </RouteFeatureBoundary>
          )}

          {(currentRoute === "raffle" ||
            currentRoute === "sorteio" ||
            currentRoute === "live-raffle") && (
            <RouteFeatureBoundary
              featureKey={TOOL_FEATURE_MAP["live-raffle"]!}
              onNavigateHome={() => handleNavigate("catalog")}
            >
              <ToolAccessBoundary
                featureKey={TOOL_FEATURE_MAP["live-raffle"]!}
                permission="raffle.manage"
                onBack={() => handleNavigate("catalog")}
              >
                <ModuleErrorBoundary moduleId="live-raffle">
                  <RaffleShell />
                </ModuleErrorBoundary>
              </ToolAccessBoundary>
            </RouteFeatureBoundary>
          )}

          {currentRoute === "events" && (
            <ModuleErrorBoundary moduleId="events">
              <EventsWorkspaceView />
            </ModuleErrorBoundary>
          )}

          {currentRoute === "mascot-racer" && (
            <RouteFeatureBoundary
              featureKey={TOOL_FEATURE_MAP["mascot-racer"]!}
              onNavigateHome={() => handleNavigate("catalog")}
            >
              <ToolAccessBoundary
                featureKey={TOOL_FEATURE_MAP["mascot-racer"]!}
                permission="racer.manage"
                onBack={() => handleNavigate("catalog")}
              >
                <ModuleErrorBoundary moduleId="mascot-racer">
                  <MascotRacerShell />
                </ModuleErrorBoundary>
              </ToolAccessBoundary>
            </RouteFeatureBoundary>
          )}
        </Suspense>
      </div>
    </DashboardLayout>
  );
}

export default App;
