import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Cloud,
  Gift,
  House,
  LayoutDashboard,
  Presentation,
  Sparkles,
  Trophy,
  Activity,
  Layers3,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ToolManifest } from "@meetstack/contracts";
import { livePresentationsManifest } from "@meetstack/module-live-presentations/manifest";
import { liveRaffleManifest } from "@meetstack/module-live-raffle/manifest";
import {
  liveQuizManifest,
  wordCloudManifest,
} from "@meetstack/module-live-interactions/manifest";
import { mascotRacerManifest } from "@meetstack/module-mascot-racer/manifest";
import { Button } from "@meetstack/ui";
import type { NavRoute } from "./Sidebar.js";
import { TOOL_FEATURE_MAP } from "./Sidebar.js";
import { useCapabilities } from "../context/CapabilitiesContext.js";
import { requestGlobalLogin } from "./AuthenticationGate.js";
import { resolveAuthSession } from "../lib/auth-bootstrap.js";

type WorkspaceUser = { name?: string; email?: string };

const TOOLS: Array<{
  manifest: ToolManifest;
  route: NavRoute;
  icon: typeof House;
  tone: string;
}> = [
  {
    manifest: livePresentationsManifest,
    route: "live-presentations",
    icon: Presentation,
    tone: "text-sky-500 bg-sky-500/10",
  },
  {
    manifest: liveRaffleManifest,
    route: "raffle",
    icon: Gift,
    tone: "text-amber-500 bg-amber-500/10",
  },
  {
    manifest: liveQuizManifest,
    route: "live-quiz",
    icon: Sparkles,
    tone: "text-violet-500 bg-violet-500/10",
  },
  {
    manifest: wordCloudManifest,
    route: "word-cloud",
    icon: Cloud,
    tone: "text-teal-500 bg-teal-500/10",
  },
  {
    manifest: mascotRacerManifest,
    route: "mascot-racer",
    icon: Trophy,
    tone: "text-orange-500 bg-orange-500/10",
  },
];

export function WorkspaceHome({
  onNavigate,
}: {
  onNavigate: (route: NavRoute) => void;
}) {
  const { t } = useTranslation("common");
  const { isAllowed, loading: capabilitiesLoading } = useCapabilities();
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionError, setSessionError] = useState(false);

  const loadSession = useCallback(async () => {
    setSessionLoading(true);
    try {
      const result = await resolveAuthSession();
      if (
        result.status === "unauthenticated" ||
        result.status === "session_expired"
      ) {
        setUser(null);
        setSessionError(false);
        return;
      }
      if (result.status === "server_unavailable") {
        setSessionError(true);
        return;
      }
      setUser((result.user as WorkspaceUser | null) ?? null);
      setSessionError(false);
    } catch {
      setSessionError(true);
    } finally {
      setSessionLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
    const refresh = () => void loadSession();
    window.addEventListener("meetstack:auth-session-changed", refresh);
    return () =>
      window.removeEventListener("meetstack:auth-session-changed", refresh);
  }, [loadSession]);

  const tools = useMemo(
    () =>
      TOOLS.filter(({ manifest }) =>
        isAllowed(TOOL_FEATURE_MAP[manifest.id] ?? manifest.id, true),
      ),
    [isAllowed],
  );

  if (sessionLoading) {
    return (
      <div
        className="mx-auto w-full max-w-6xl space-y-6 animate-pulse"
        aria-busy="true"
        data-testid="workspace-loading"
      >
        <div className="h-28 rounded-xl bg-muted/50" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="h-36 rounded-xl bg-muted/40" />
          ))}
        </div>
      </div>
    );
  }
  if (sessionError) {
    return (
      <div
        className="mx-auto flex min-h-[45vh] max-w-md flex-col items-center justify-center gap-3 text-center"
        data-testid="workspace-error"
      >
        <Activity className="h-8 w-8 text-muted-foreground" />
        <h1 className="text-lg font-semibold">
          {t("workspace.errorTitle", "Não foi possível carregar o workspace")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t(
            "workspace.errorDescription",
            "Verifique a conexão e tente novamente.",
          )}
        </p>
        <Button variant="outline" onClick={() => void loadSession()}>
          {t("retry", "Tentar novamente")}
        </Button>
      </div>
    );
  }

  return user ? (
    <AuthenticatedWorkspace
      user={user}
      tools={tools}
      onNavigate={onNavigate}
      capabilitiesLoading={capabilitiesLoading}
      t={t}
    />
  ) : (
    <DiscoveryWorkspace tools={tools} onNavigate={onNavigate} t={t} />
  );
}

function DiscoveryWorkspace({
  tools,
  onNavigate,
  t,
}: {
  tools: typeof TOOLS;
  onNavigate: (route: NavRoute) => void;
  t: (key: string, fallback: string) => string;
}) {
  return (
    <div
      className="mx-auto w-full max-w-6xl space-y-5"
      data-testid="workspace-discovery"
    >
      <section className="max-w-2xl" data-enter="true">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-foreground/80">
          {t("workspace.eyebrow", "Event Operating System")}
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
          {t("workspace.welcome", "Bem-vindo ao MeetStack.")}
        </h1>
        <p className="mt-0.5 text-base text-muted-foreground sm:text-lg">
          {t("workspace.nextEvent", "Seu próximo evento começa aqui.")}
        </p>
        <p className="mt-2 max-w-xl text-sm leading-5 text-muted-foreground">
          {t(
            "workspace.intro",
            "Crie experiências interativas, conecte pessoas e transforme seus eventos.",
          )}
        </p>
      </section>
      <section className="rounded-xl border border-border bg-card p-4 sm:flex sm:items-center sm:justify-between sm:gap-6">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
            <LayoutDashboard className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-semibold">
              {t("workspace.yourWorkspace", "Seu espaço de trabalho")}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {t(
                "workspace.signInDescription",
                "Entre para criar e gerenciar suas atividades.",
              )}
            </p>
          </div>
        </div>
        <Button
          className="mt-4 w-full gap-2 sm:mt-0 sm:w-auto"
          onClick={() => requestGlobalLogin(window.location.pathname)}
        >
          {t("workspace.signIn", "Acessar minha conta")}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </section>
      <section>
        <div className="mb-3">
          <h2 className="text-base font-semibold">
            {t("workspace.explore", "Explore as ferramentas")}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t(
              "workspace.exploreDescription",
              "Descubra o que você pode fazer com o MeetStack.",
            )}
          </p>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map(({ manifest, route, icon: Icon, tone }) => (
            <button
              key={manifest.id}
              type="button"
              onClick={() => onNavigate(route)}
              className="group rounded-xl border border-border bg-card p-3.5 text-left transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-start justify-between">
                <span className={`rounded-lg p-2 ${tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </div>
              <h3 className="mt-3 font-semibold">
                {t(`workspace.tools.${manifest.id}.title`, manifest.name)}
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {t(
                  `workspace.tools.${manifest.id}.description`,
                  manifest.description,
                )}
              </p>
            </button>
          ))}
        </div>
      </section>
      <p className="border-t border-border pt-3 text-center text-xs text-muted-foreground">
        Open Source · Self-hosted · Local-First
      </p>
    </div>
  );
}

function AuthenticatedWorkspace({
  user,
  tools,
  onNavigate,
  capabilitiesLoading,
  t,
}: {
  user: WorkspaceUser;
  tools: typeof TOOLS;
  onNavigate: (route: NavRoute) => void;
  capabilitiesLoading: boolean;
  t: (key: string, fallback: string) => string;
}) {
  const name = user.name?.trim() || user.email?.split("@")[0];
  return (
    <div
      className="mx-auto w-full max-w-6xl space-y-8"
      data-testid="workspace-authenticated"
    >
      <section>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-foreground/80">
          {t("workspace.overview", "Visão geral")}
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          {name
            ? `${t("workspace.hello", "Olá")}, ${name}!`
            : t("workspace.welcomeNeutral", "Bem-vindo ao seu workspace.")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(
            "workspace.greeting",
            "Vamos preparar sua próxima experiência ao vivo?",
          )}
        </p>
      </section>
      <section className="grid gap-3 sm:grid-cols-2">
        <OverviewStat
          icon={Layers3}
          label={t("workspace.availableTools", "Ferramentas disponíveis")}
          value={capabilitiesLoading ? "…" : String(tools.length)}
        />
        <OverviewStat
          icon={Activity}
          label={t("workspace.recentActivity", "Atividades recentes")}
          value="—"
          note={t(
            "workspace.activityUnavailable",
            "Fonte consolidada ainda não disponível",
          )}
        />
      </section>
      <section>
        <h2 className="mb-4 text-lg font-semibold">
          {t("workspace.quickActions", "O que vamos fazer hoje?")}
        </h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map(({ manifest, route, icon: Icon, tone }) => (
            <button
              key={manifest.id}
              type="button"
              onClick={() => onNavigate(route)}
              className="group flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-left transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className={`rounded-md p-2 ${tone}`}>
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {t(`workspace.quick.${manifest.id}`, manifest.name)}
              </span>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </button>
          ))}
        </div>
      </section>
      <section className="border-t border-border pt-6">
        <h2 className="text-lg font-semibold">
          {t("workspace.recentTitle", "Atividades recentes")}
        </h2>
        <div className="mt-3 rounded-lg border border-dashed border-border px-4 py-6 text-center">
          <Activity className="mx-auto h-5 w-5 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium">
            {t("workspace.noActivity", "Nenhuma atividade recente")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(
              "workspace.noActivityDescription",
              "Suas próximas atividades aparecerão aqui.",
            )}
          </p>
        </div>
      </section>
    </div>
  );
}

function OverviewStat({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof House;
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="h-4 w-4" />
        {label}
      </div>
      <p className="mt-3 text-2xl font-semibold">{value}</p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
