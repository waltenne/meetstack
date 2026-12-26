import {
  BookOpen,
  BriefcaseBusiness,
  ChevronDown,
  Cloud,
  Eye,
  EyeOff,
  Gift,
  House,
  Loader2,
  LogIn,
  Presentation,
  Settings,
  Sparkles,
  Trophy,
  UserRound,
  Wrench,
  Zap,
  X,
} from "lucide-react";
import { UserAccountMenu } from "./quick-settings/UserAccountMenu.js";
import { cn, Input, MeetStackLogo, setStudioCsrf } from "@meetstack/ui";
import { livePresentationsManifest } from "@meetstack/module-live-presentations/manifest";
import { liveRaffleManifest } from "@meetstack/module-live-raffle/manifest";
import {
  liveQuizManifest,
  wordCloudManifest,
} from "@meetstack/module-live-interactions/manifest";
import { mascotRacerManifest } from "@meetstack/module-mascot-racer/manifest";
import { crmManifest } from "@meetstack/module-crm/manifest";
import type { ToolManifest, PublicUser } from "@meetstack/contracts";
import { useUserPreferences } from "../context/UserPreferencesContext.js";
import { useCapabilities } from "../context/CapabilitiesContext.js";
import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";

export type NavRoute =
  | "catalog"
  | "crm"
  | "live-presentations"
  | "live-quiz"
  | "word-cloud"
  | "raffle"
  | "live-raffle"
  | "sorteio"
  | "mascot-racer"
  | "docs"
  | "settings";

/** Cookie-backed authentication adapter using the canonical auth API contract. */
export interface SidebarAuthAdapter {
  getSession: (signal?: AbortSignal) => Promise<SessionIdentity | null>;
  login: (credentials: {
    identifier: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
}

export type SessionIdentity = Pick<
  PublicUser,
  "name" | "email" | "avatarKey"
> & {
  username?: string | undefined;
  avatar?: string | undefined;
};

interface SidebarProps {
  currentRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  onCloseMobile?: () => void;
  /** Pass explicitly when the parent keeps the sidebar mounted on mobile. */
  mobileOpen?: boolean;
  initialToolsExpanded?: boolean;
  auth?: SidebarAuthAdapter;
}

const TOOL_FEATURE_MAP: Record<string, string> = {
  "live-presentations": "presentations",
  "live-quiz": "quiz",
  "word-cloud": "word_cloud",
  "live-raffle": "draws",
  "mascot-racer": "mascot_racer",
};
const TOOL_ICONS: Record<string, typeof Wrench> = {
  crm: BriefcaseBusiness,
  "live-presentations": Presentation,
  "live-raffle": Gift,
  "live-quiz": Sparkles,
  "word-cloud": Cloud,
  "mascot-racer": Trophy,
};
const TOOL_ROUTES: Readonly<Record<string, NavRoute>> = {
  crm: "crm",
  "live-presentations": "live-presentations",
  "live-raffle": "raffle",
  "live-quiz": "live-quiz",
  "word-cloud": "word-cloud",
  "mascot-racer": "mascot-racer",
};
const REGISTERED_TOOLS: ToolManifest[] = [
  crmManifest,
  livePresentationsManifest,
  liveRaffleManifest,
  liveQuizManifest,
  wordCloudManifest,
  mascotRacerManifest,
];
const TOOLS_KEY = "meetstack_sidebar_tools_expanded";
const SESSION_KEY = "meetstack_auth_session_changed";
const SESSION_EVENT = "meetstack:auth-session-changed";

function isToolActive(toolId: string, route: NavRoute) {
  return toolId === "live-raffle"
    ? route === "raffle" || route === "live-raffle" || route === "sorteio"
    : TOOL_ROUTES[toolId] === route;
}
function readExpanded(fallback: boolean) {
  try {
    const saved = window.localStorage.getItem(TOOLS_KEY);
    return saved === null ? fallback : saved === "true";
  } catch {
    return fallback;
  }
}
function notifySessionChanged() {
  window.dispatchEvent(new Event(SESSION_EVENT));
  try {
    window.localStorage.setItem(SESSION_KEY, `${Date.now()}-${Math.random()}`);
  } catch {
    /* optional cross-tab sync */
  }
}
function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
class AuthHttpError extends Error {
  constructor(readonly status: number) {
    super(`Authentication HTTP ${status}`);
  }
}

const DEFAULT_AUTH: SidebarAuthAdapter = {
  async getSession(signal) {
    const res = await fetch("/api/auth/me", {
      credentials: "include",
      cache: "no-store",
      signal: signal ?? null,
    });
    if (res.status === 401 || res.status === 403 || res.status === 204)
      return null;
    if (!res.ok) throw new AuthHttpError(res.status);
    const data = asRecord(await res.json());
    if (!data) throw new Error("Invalid session response");
    if (typeof data.csrfToken === "string") setStudioCsrf(data.csrfToken);
    const profile = asRecord(data.user);
    if (!profile) throw new Error("Missing authenticated user profile");
    if (typeof profile.name !== "string" || typeof profile.email !== "string") {
      throw new Error("Invalid authenticated user profile");
    }
    return {
      name: profile.name,
      username:
        typeof profile.username === "string" ? profile.username : undefined,
      email: profile.email,
      avatarKey:
        typeof profile.avatarKey === "string" ? profile.avatarKey : null,
    };
  },
  async login(credentials) {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials),
    });
    if (!res.ok) throw new AuthHttpError(res.status);
  },
  async logout() {
    const res = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (!res.ok && res.status !== 401) throw new AuthHttpError(res.status);
  },
};

type SessionState =
  | { status: "loading" | "guest" | "error"; user: null }
  | { status: "authenticated"; user: SessionIdentity };

export function Sidebar({
  currentRoute,
  onNavigate,
  onCloseMobile,
  mobileOpen,
  initialToolsExpanded = true,
  auth = DEFAULT_AUTH,
}: SidebarProps) {
  const { t, i18n } = useTranslation(["navigation", "common"]);
  const tr = (key: string, pt: string, en: string) =>
    t(`navigation:${key}`, {
      defaultValue: (i18n.resolvedLanguage ?? i18n.language ?? "en")
        .toLowerCase()
        .startsWith("pt")
        ? pt
        : en,
    });
  const { preferences, updatePreferences } = useUserPreferences();
  const {
    isAllowed,
    isVisibleInNav,
    refreshCapabilities,
    authUser,
    authRoles,
  } = useCapabilities();
  const [adaptiveCollapsed, setAdaptiveCollapsed] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 1279px)").matches,
  );
  const [isMobile, setIsMobile] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 767px)").matches,
  );
  useEffect(() => {
    const adaptive = window.matchMedia("(max-width: 1279px)");
    const mobile = window.matchMedia("(max-width: 767px)");
    const sync = () => {
      setAdaptiveCollapsed(adaptive.matches);
      setIsMobile(mobile.matches);
    };
    sync();
    adaptive.addEventListener("change", sync);
    mobile.addEventListener("change", sync);
    return () => {
      adaptive.removeEventListener("change", sync);
      mobile.removeEventListener("change", sync);
    };
  }, []);
  const collapsed =
    !isMobile &&
    (preferences.sidebarBehavior === "collapsed" ||
      (preferences.sidebarBehavior === "adaptive" && adaptiveCollapsed));
  useEffect(() => {
    const toggle = () => {
      if (isMobile) return;
      void updatePreferences({
        sidebarBehavior: collapsed ? "expanded" : "collapsed",
      });
    };
    window.addEventListener("meetstack:toggle-sidebar", toggle);
    return () => window.removeEventListener("meetstack:toggle-sidebar", toggle);
  }, [collapsed, isMobile, updatePreferences]);
  const drawerOpen = mobileOpen ?? Boolean(onCloseMobile);
  const visibleTools = REGISTERED_TOOLS.filter((tool) => {
    const feature = TOOL_FEATURE_MAP[tool.id] ?? tool.id;
    return (
      Boolean(TOOL_ROUTES[tool.id]) &&
      isAllowed(feature) &&
      isVisibleInNav(feature)
    );
  });
  const showLiveEngagement =
    isAllowed("live_engagement") &&
    isVisibleInNav("live_engagement") &&
    visibleTools.length > 0;
  const isCurrentRouteInTools = REGISTERED_TOOLS.some((tool) =>
    isToolActive(tool.id, currentRoute),
  );
  const [toolsExpanded, setToolsExpanded] = useState(
    () => isCurrentRouteInTools || readExpanded(initialToolsExpanded),
  );
  const previousRoute = useRef(currentRoute);
  useEffect(() => {
    if (previousRoute.current !== currentRoute && isCurrentRouteInTools)
      setToolsExpanded(true);
    previousRoute.current = currentRoute;
  }, [currentRoute, isCurrentRouteInTools]);
  function toggleTools() {
    const next = !toolsExpanded;
    setToolsExpanded(next);
    try {
      window.localStorage.setItem(TOOLS_KEY, String(next));
    } catch {
      /* optional preference */
    }
  }
  function handleSelect(route: NavRoute) {
    onNavigate(route);
    if (isMobile) onCloseMobile?.();
  }

  // Local bridge to the real cookie session; inject the shared auth service via auth.
  // No credentials or tokens are stored in browser storage.
  const [session, setSession] = useState<SessionState>({
    status: "loading",
    user: null,
  });
  const pendingRequest = useRef<AbortController | null>(null);
  const mutation = useRef(false);
  const refreshSession = useCallback(
    async (showLoading = false) => {
      pendingRequest.current?.abort();
      const controller = new AbortController();
      pendingRequest.current = controller;
      if (showLoading) setSession({ status: "loading", user: null });
      try {
        const user = await auth.getSession(controller.signal);
        if (controller.signal.aborted) return undefined;
        setSession(
          user
            ? { status: "authenticated", user }
            : { status: "guest", user: null },
        );
        return user;
      } catch {
        if (!controller.signal.aborted)
          setSession({ status: "error", user: null });
        return undefined;
      }
    },
    [auth],
  );
  useEffect(() => {
    void refreshSession(true);
    const sync = () => {
      if (!mutation.current) {
        void refreshSession();
        void refreshCapabilities();
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_KEY) sync();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") sync();
    };
    window.addEventListener(SESSION_EVENT, sync);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      pendingRequest.current?.abort();
      window.removeEventListener(SESSION_EVENT, sync);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refreshSession, refreshCapabilities]);

  const [loginOpen, setLoginOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const sessionUser = session.user;
  const user = sessionUser
    ? {
        name: authUser?.name ?? sessionUser.name,
        email: authUser?.email ?? sessionUser.email,
        avatarKey: authUser?.avatarKey ?? sessionUser.avatarKey,
        avatar: sessionUser.avatar,
      }
    : null;
  const effectiveRoleLabel =
    authRoles.length > 0
      ? authRoles.map((r) => r.displayName).join(", ")
      : (authUser?.role ?? tr("userLoggedIn", "Usuário", "User"));
  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatar]);
  useEffect(() => {
    if (session.status !== "authenticated") setMenuOpen(false);
  }, [session.status]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (loginOpen && !dialog.open) dialog.showModal();
    if (!loginOpen && dialog.open) dialog.close();
  }, [loginOpen]);
  useEffect(() => {
    if (!menuOpen) return;
    const outside = (event: PointerEvent) => {
      if (!profileRef.current?.contains(event.target as Node))
        setMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        profileButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menuOpen]);
  useEffect(() => {
    const openFromGate = () => openLogin();
    window.addEventListener("meetstack:open-login", openFromGate);
    return () =>
      window.removeEventListener("meetstack:open-login", openFromGate);
  }, []);
  function openLogin() {
    setAuthError("");
    setPassword("");
    setShowPassword(false);
    setLoginOpen(true);
  }
  function closeLogin() {
    if (mutation.current) return;
    setLoginOpen(false);
    setPassword("");
    setShowPassword(false);
    setAuthError("");
  }
  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.current || !email.trim() || !password) return;
    mutation.current = true;
    setBusy(true);
    setAuthError("");
    pendingRequest.current?.abort();
    try {
      await auth.login({ identifier: email.trim(), password });
      const confirmed = await refreshSession();
      if (!confirmed) throw new Error("Session not confirmed");
      setLoginOpen(false);
      setPassword("");
      setShowPassword(false);
      setEmail("");
      notifySessionChanged();
      await refreshCapabilities();
    } catch (error) {
      setPassword("");
      setAuthError(
        error instanceof AuthHttpError && [400, 401, 403].includes(error.status)
          ? tr(
              "invalidCredentials",
              "Usuário, e-mail ou senha inválidos.",
              "Invalid username, email or password.",
            )
          : tr(
              "loginFailed",
              "Não foi possível confirmar o acesso. Verifique a conexão e tente novamente.",
              "Could not confirm sign-in. Check your connection and try again.",
            ),
      );
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  async function handleLogout() {
    if (mutation.current) return;
    mutation.current = true;
    setBusy(true);
    setAuthError("");
    pendingRequest.current?.abort();
    try {
      await auth.logout();
      const confirmed = await refreshSession();
      if (confirmed !== null) throw new Error("Logout not confirmed");
      setMenuOpen(false);
      notifySessionChanged();
      await refreshCapabilities();
    } catch {
      setAuthError(
        tr(
          "logoutFailed",
          "Não foi possível confirmar a saída. Tente novamente.",
          "Could not confirm sign-out. Try again.",
        ),
      );
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }

  const toolLabel = (toolId: string) => {
    switch (toolId) {
      case "live-presentations":
        return tr(
          "livePresentations",
          "Apresentações ao vivo",
          "Live presentations",
        );
      case "live-raffle":
        return tr("liveRaffle", "Sorteios ao vivo", "Live draws");
      case "live-quiz":
        return tr("liveQuiz", "Quiz ao vivo", "Live quiz");
      case "word-cloud":
        return tr("wordCloud", "Nuvem de palavras", "Word cloud");
      case "mascot-racer":
        return tr("mascotRacer", "Mascot Racer", "Mascot Racer");
      case "crm":
        return tr("crm", "CRM", "CRM");
      default:
        return toolId;
    }
  };
  const itemClass = (active: boolean, child = false) =>
    cn(
      "flex w-full min-w-0 items-center rounded-md text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      collapsed
        ? "h-10 justify-center px-0"
        : child
          ? "min-h-9 gap-2.5 px-2.5 py-1.5"
          : "min-h-10 gap-3 px-3 py-2",
      active
        ? "bg-selected text-selected-foreground font-semibold shadow-[inset_2px_0_0_hsl(var(--primary))]"
        : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
    );
  function navItem(
    route: NavRoute,
    label: string,
    Icon: typeof Wrench,
    active = currentRoute === route,
    child = false,
    testId: string = route,
  ) {
    return (
      <button
        key={testId}
        type="button"
        data-testid={`sidebar-nav-${testId}`}
        onClick={() => handleSelect(route)}
        title={collapsed ? label : undefined}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        className={itemClass(active, child)}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="min-w-0 truncate">{label}</span>}
      </button>
    );
  }
  const groupLabel = (label: string) =>
    !collapsed && (
      <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
    );
  const initials = (
    (user?.name ?? "").trim().split(/\s+/).filter(Boolean) as string[]
  )
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toUpperCase();
  const displayName =
    user?.name?.trim() ||
    user?.email?.split("@")[0] ||
    tr("userLoggedIn", "Usuário", "User");
  const avatar = (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-sm font-semibold text-muted-foreground">
      {user?.avatarKey && !avatarFailed ? (
        <img
          src={user.avatarKey}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setAvatarFailed(true)}
        />
      ) : user && initials ? (
        initials
      ) : (
        <UserRound className="h-4 w-4" />
      )}
    </span>
  );
  useEffect(() => {
    const toggle = () => {
      if (isMobile) return;
      void updatePreferences({
        sidebarBehavior: collapsed ? "expanded" : "collapsed",
      });
    };
    window.addEventListener("meetstack:toggle-sidebar", toggle);
    return () => window.removeEventListener("meetstack:toggle-sidebar", toggle);
  }, [collapsed, isMobile, updatePreferences]);
  const closeMobileLabel = tr("closeMenu", "Fechar menu", "Close menu");
  const loginLabel = tr("signIn", "Entrar na conta", "Sign in");

  return (
    <>
      {isMobile && drawerOpen && (
        <button
          type="button"
          aria-label={closeMobileLabel}
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      )}
      <aside
        className={cn(
          "flex min-h-0 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
          "md:sticky md:top-0 md:z-40 md:h-dvh md:transition-[width] md:duration-200 motion-reduce:transition-none",
          isMobile
            ? "fixed inset-y-0 left-0 z-50 w-72 max-w-[90vw] shadow-xl"
            : collapsed
              ? "w-16"
              : "w-72",
          isMobile && !drawerOpen && "hidden",
        )}
        aria-label={tr("sidebar", "Barra lateral", "Sidebar")}
      >
        <header
          className={cn(
            "flex shrink-0 items-center border-b border-sidebar-border",
            collapsed
              ? "flex-col gap-2 px-2 py-3"
              : "justify-between gap-2 p-4",
          )}
        >
          <button
            type="button"
            onClick={() => handleSelect("catalog")}
            aria-label="MeetStack"
            className="min-w-0 overflow-hidden rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MeetStackLogo
              size="md"
              variant={collapsed ? "compact" : "full"}
              subtitle={tr(
                "brandSubtitle",
                "EVENT OPERATING SYSTEM",
                "EVENT OPERATING SYSTEM",
              )}
            />
          </button>
          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label={closeMobileLabel}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-accent"
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </header>

        {/* The only scrollable region: all navigation groups have natural height. */}
        <nav
          aria-label={tr(
            "mainNavigation",
            "Navegação principal",
            "Main navigation",
          )}
          data-density-surface
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain [scrollbar-width:thin] [scrollbar-color:var(--muted-foreground)_transparent]",
            collapsed ? "px-2 py-3" : "px-3 py-4",
          )}
        >
          <div className="flex min-h-full flex-col gap-5">
            <section className="space-y-1">
              {groupLabel(tr("workspace", "Workspace", "Workspace"))}
              {navItem(
                "catalog",
                tr("overview", "Visão geral", "Overview"),
                House,
              )}
            </section>
            {showLiveEngagement && (
              <section className="space-y-1">
                {groupLabel(tr("modules", "Módulos", "Modules"))}
                {!collapsed && (
                  <button
                    type="button"
                    onClick={toggleTools}
                    aria-expanded={toolsExpanded}
                    aria-controls={`${id}-tools`}
                    className={itemClass(isCurrentRouteInTools)}
                  >
                    <Zap className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">
                      {tr(
                        "liveEngagement",
                        "Engajamento ao vivo",
                        "Live engagement",
                      )}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 shrink-0 transition-transform motion-reduce:transition-none",
                        !toolsExpanded && "-rotate-90",
                      )}
                    />
                  </button>
                )}
                <div
                  id={`${id}-tools`}
                  hidden={!collapsed && !toolsExpanded}
                  className={cn(
                    "space-y-1",
                    !collapsed && "ml-4 border-l border-border/70 pl-2",
                  )}
                >
                  {visibleTools.map((tool) => {
                    const route = TOOL_ROUTES[tool.id];
                    return route
                      ? navItem(
                          route,
                          toolLabel(tool.id),
                          TOOL_ICONS[tool.id] ?? Wrench,
                          isToolActive(tool.id, currentRoute),
                          true,
                          tool.id,
                        )
                      : null;
                  })}
                </div>
              </section>
            )}
            <section className="space-y-1">
              {groupLabel(tr("system", "Sistema", "System"))}
              {navItem(
                "settings",
                tr("settings", "Configurações", "Settings"),
                Settings,
              )}
            </section>
            <section className="mt-auto space-y-1 border-t border-border/60 pt-4">
              <a
                href="/docs"
                data-testid="sidebar-nav-docs"
                onClick={(e) => {
                  if (
                    e.button !== 0 ||
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey
                  ) {
                    return;
                  }
                  e.preventDefault();
                  handleSelect("docs");
                }}
                title={
                  collapsed
                    ? tr("docs", "Documentação", "Documentation")
                    : undefined
                }
                aria-label={tr("docs", "Documentação", "Documentation")}
                aria-current={currentRoute === "docs" ? "page" : undefined}
                className={itemClass(currentRoute === "docs", false)}
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                {!collapsed && (
                  <span className="min-w-0 truncate">
                    {tr("docs", "Documentação", "Documentation")}
                  </span>
                )}
              </a>
            </section>
          </div>
        </nav>

        <footer className="shrink-0 border-t border-border">
          <div
            ref={profileRef}
            className={cn("relative", collapsed ? "p-2" : "p-3")}
          >
            {session.status === "loading" ? (
              <div
                role="status"
                aria-label={tr(
                  "loadingSession",
                  "Carregando sessão",
                  "Loading session",
                )}
                className="flex h-12 items-center justify-center gap-2"
              >
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground motion-reduce:animate-none" />
                {!collapsed && (
                  <span className="text-xs text-muted-foreground">
                    {tr(
                      "loadingSession",
                      "Carregando sessão",
                      "Loading session",
                    )}
                  </span>
                )}
              </div>
            ) : (
              <button
                ref={profileButtonRef}
                type="button"
                disabled={busy}
                onClick={() =>
                  user ? setMenuOpen((open) => !open) : openLogin()
                }
                aria-label={user ? displayName : loginLabel}
                aria-haspopup={user ? "menu" : undefined}
                aria-expanded={user ? menuOpen : undefined}
                aria-controls={user && menuOpen ? `${id}-profile` : undefined}
                data-testid="sidebar-user-trigger"
                title={
                  collapsed ? (user ? displayName : loginLabel) : undefined
                }
                className={cn(
                  "flex w-full items-center rounded-xl border border-border bg-card text-left transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                  collapsed ? "justify-center p-1.5" : "gap-3 p-3",
                )}
              >
                {avatar}
                {!collapsed && (
                  <>
                    <span className="min-w-0 flex-1">
                      <span
                        className="block truncate text-sm font-semibold text-foreground"
                        title={user ? displayName : undefined}
                      >
                        {user ? displayName : loginLabel}
                      </span>
                      <span
                        className="block truncate text-xs text-muted-foreground"
                        title={user?.email || undefined}
                      >
                        {user
                          ? user.email
                          : tr(
                              "signInDescription",
                              "Acesse seu perfil",
                              "Access your profile",
                            )}
                      </span>
                    </span>
                    {user ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <LogIn className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                  </>
                )}
              </button>
            )}
            {session.status === "error" && !collapsed && (
              <button
                type="button"
                onClick={() => void refreshSession(true)}
                className="mt-2 w-full text-left text-xs text-muted-foreground underline underline-offset-2"
              >
                {tr(
                  "sessionUnavailable",
                  "Sessão indisponível. Tentar novamente.",
                  "Session unavailable. Retry.",
                )}
              </button>
            )}
            {menuOpen && user && (
              <UserAccountMenu
                id={id}
                open={menuOpen}
                onOpenChange={setMenuOpen}
                collapsed={collapsed}
                user={{
                  name: displayName,
                  email: user.email,
                  avatarKey: user.avatarKey,
                  effectiveRoleLabel,
                }}
                busy={busy}
                onNavigateSettings={() => handleSelect("settings")}
                onLogout={() => void handleLogout()}
                triggerRef={profileButtonRef}
              />
            )}
            {!loginOpen && authError && (
              <p role="alert" className="mt-2 text-xs text-destructive">
                {authError}
              </p>
            )}
          </div>
        </footer>
      </aside>

      {/* Native modal provides focus containment, Escape and top-layer rendering. */}
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-login-title`}
        aria-describedby={`${id}-login-description`}
        onCancel={(event) => {
          event.preventDefault();
          closeLogin();
        }}
        onClose={() => {
          if (!mutation.current) closeLogin();
        }}
        className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-xl border border-border bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/60"
      >
        <form
          onSubmit={(event) => void submitLogin(event)}
          className="space-y-5 p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <MeetStackLogo
                size="md"
                variant="compact"
                subtitle={tr(
                  "brandSubtitle",
                  "EVENT OPERATING SYSTEM",
                  "EVENT OPERATING SYSTEM",
                )}
              />
              <h2
                id={`${id}-login-title`}
                className="text-xl font-semibold tracking-tight"
              >
                {tr(
                  "loginTitle",
                  "Entrar no MeetStack",
                  "Sign in to MeetStack",
                )}
              </h2>
              <p
                id={`${id}-login-description`}
                className="text-sm text-muted-foreground"
              >
                {tr(
                  "loginDescription",
                  "Utilize suas credenciais para acessar sua conta.",
                  "Use your credentials to access your account.",
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={closeLogin}
              disabled={busy}
              aria-label={tr("closeLogin", "Fechar login", "Close sign-in")}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-accent disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-2">
            <label htmlFor={`${id}-email`} className="text-sm font-medium">
              {tr("identifier", "Usuário ou e-mail", "Username or email")}
            </label>
            <Input
              id={`${id}-email`}
              name="identifier"
              type="text"
              autoComplete="username"
              required
              value={email}
              disabled={busy}
              onChange={(event) => setEmail(event.target.value)}
              className="disabled:opacity-60"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor={`${id}-password`} className="text-sm font-medium">
              {tr("password", "Senha", "Password")}
            </label>
            <div className="relative">
              <Input
                id={`${id}-password`}
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                disabled={busy}
                onChange={(event) => setPassword(event.target.value)}
                className="pr-11 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={
                  showPassword
                    ? tr("hidePassword", "Ocultar senha", "Hide password")
                    : tr("showPassword", "Mostrar senha", "Show password")
                }
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
          {authError && (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {authError}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || !email.trim() || !password}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            {busy && (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
            )}
            {busy
              ? tr("signingIn", "Entrando...", "Signing in...")
              : tr("loginSubmit", "Entrar", "Sign in")}
          </button>
        </form>
      </dialog>
    </>
  );
}

export { TOOL_FEATURE_MAP, TOOL_ICONS };
