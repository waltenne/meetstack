import { useTranslation } from "react-i18next";
import { Button } from "@meetstack/ui";
import {
  ArrowRight,
  BookOpen,
  Cloud,
  Database,
  ExternalLink,
  Flag,
  HelpCircle,
  Layers,
  Presentation,
  Rocket,
  Search,
  Server,
  Shield,
  Sparkles,
  Ticket,
  Trophy,
  Video,
  Wrench,
} from "lucide-react";
import type { NavRoute } from "../Sidebar.js";
import { getLatestReleaseDoc, getReleaseDocs } from "../../docs/registry.js";

interface DocsHomeProps {
  lang: "pt-BR" | "en";
  appVersion?: string;
  onSelectDoc: (slug: string) => void;
  onOpenSearch: () => void;
  onNavigate?: (route: NavRoute) => void;
}

export function DocsHome({
  lang,
  onSelectDoc,
  onOpenSearch,
  onNavigate,
}: DocsHomeProps) {
  const { t } = useTranslation(["docs"]);
  const releaseDocs = getReleaseDocs(lang);
  const latestRelease = getLatestReleaseDoc(lang);

  const quickStartCards = [
    {
      id: "startNow",
      slug: "overview",
      icon: BookOpen,
      title: t("docs:home.quickStart.startNow.title"),
      description: t("docs:home.quickStart.startNow.description"),
    },
    {
      id: "selfHosted",
      slug: "quickstart-installation",
      icon: Server,
      title: t("docs:home.quickStart.selfHosted.title"),
      description: t("docs:home.quickStart.selfHosted.description"),
    },
    {
      id: "firstEvent",
      slug: "first-event-and-roles",
      icon: Rocket,
      title: t("docs:home.quickStart.firstEvent.title"),
      description: t("docs:home.quickStart.firstEvent.description"),
    },
    {
      id: "localFirst",
      slug: "deployment-docker-network",
      icon: Layers,
      title: t("docs:home.quickStart.localFirst.title"),
      description: t("docs:home.quickStart.localFirst.description"),
    },
    {
      id: "admin",
      slug: "workspace-iam-rbac",
      icon: Shield,
      title: t("docs:home.quickStart.admin.title"),
      description: t("docs:home.quickStart.admin.description"),
    },
  ];

  const liveTools: Array<{
    id: string;
    slug: string;
    route: NavRoute;
    icon: typeof Presentation;
    name: string;
    description: string;
    maturity: "stable" | "beta";
  }> = [
    {
      id: "live-presentations",
      slug: "live-presentations",
      route: "live-presentations",
      icon: Presentation,
      name: lang === "en" ? "Live Presentations" : "Apresentações ao vivo",
      description:
        lang === "en"
          ? "Native, Slidev, PDF/PPTX, external embeds, mobile remote, Q&A, polls, and offline stage cache."
          : "Nativo, Slidev, PDF/PPTX, embeds externos, controle remoto no celular, Q&A, enquetes e cache offline no telão.",
      maturity: "stable",
    },
    {
      id: "live-raffle",
      slug: "live-raffle",
      route: "raffle",
      icon: Ticket,
      name: lang === "en" ? "Live Raffle" : "Sorteios ao vivo",
      description:
        lang === "en"
          ? "Real-time audience entry via QR Code with cryptographic Fisher-Yates draws and 5s reveal."
          : "Inscrição da plateia via QR Code com sorteios criptográficos Fisher-Yates e reveal de 5s.",
      maturity: "stable",
    },
    {
      id: "live-quiz",
      slug: "live-quiz",
      route: "live-quiz",
      icon: Trophy,
      name: "Live Quiz",
      description:
        lang === "en"
          ? "Authoritative countdown timer, real-time leaderboard, and 3D cinematic podium."
          : "Cronômetro autoritativo, ranking em tempo real e pódio 3D cinematográfico.",
      maturity: "stable",
    },
    {
      id: "word-cloud",
      slug: "word-cloud",
      route: "word-cloud",
      icon: Cloud,
      name: lang === "en" ? "Word Cloud" : "Nuvem de palavras",
      description:
        lang === "en"
          ? "Live audience word submissions, configurable limits, moderation, and 4 visual modes."
          : "Envio de palavras ao vivo, limites configuráveis, moderação e 4 modos de visualização.",
      maturity: "stable",
    },
    {
      id: "mascot-racer",
      slug: "mascot-racer",
      route: "mascot-racer",
      icon: Flag,
      name: "Mascot Racer",
      description:
        lang === "en"
          ? "Interactive Three.js mascot races with 6 themes, custom mascots, and official podium."
          : "Corridas interativas em Three.js com 6 temas, mascotes customizados e pódio oficial.",
      maturity: "stable",
    },
  ];

  const resources = [
    {
      id: "architecture",
      title: t("docs:home.resources.architecture.title"),
      description: t("docs:home.resources.architecture.description"),
      icon: Layers,
      onClick: () => onSelectDoc("architecture-overview"),
    },
    {
      id: "backup",
      title: t("docs:home.resources.backup.title"),
      description: t("docs:home.resources.backup.description"),
      icon: Database,
      onClick: () => onSelectDoc("persistence-backup-recovery"),
    },
    {
      id: "troubleshooting",
      title: t("docs:home.resources.troubleshooting.title"),
      description: t("docs:home.resources.troubleshooting.description"),
      icon: Wrench,
      onClick: () => onSelectDoc("upgrade-rollback-troubleshooting"),
    },
    {
      id: "releaseNotes",
      title: t("docs:home.resources.releaseNotes.title"),
      description: latestRelease?.release?.version
        ? `${latestRelease.release.version} · ${latestRelease.description || latestRelease.title}`
        : t("docs:home.resources.releaseNotes.description"),
      icon: Sparkles,
      onClick: () => {
        if (latestRelease) onSelectDoc(latestRelease.slug);
      },
    },
    {
      id: "repository",
      title: t("docs:home.resources.repository.title"),
      description: t("docs:home.resources.repository.description"),
      icon: HelpCircle,
      href: "https://github.com/waltenne/meetstack",
    },
    {
      id: "videos",
      title: t("docs:home.resources.videos.title"),
      description: t("docs:home.resources.videos.description"),
      icon: Video,
      href:
        lang === "en"
          ? "https://www.youtube.com/watch?v=PtEsJKUSke8"
          : "https://www.youtube.com/watch?v=OcRcmEVMpMM",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 py-2">
      {/* Hero */}
      <section className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-5">
        <div className="max-w-2xl space-y-2.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t("docs:title")}
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
            {t("docs:subtitle")}
          </p>
        </div>

        <div className="max-w-md">
          <Button
            type="button"
            variant="outline"
            size="default"
            onClick={onOpenSearch}
            className="h-auto w-full justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-normal text-muted-foreground hover:bg-transparent hover:border-primary/50 hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Search className="w-4 h-4 shrink-0 text-primary" />
              <span className="truncate">{t("docs:searchPlaceholder")}</span>
            </span>
            <kbd className="hidden sm:inline-flex items-center rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] font-mono text-muted-foreground">
              {t("docs:searchShortcut")}
            </kbd>
          </Button>
        </div>
      </section>

      {/* Quick Start */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {t("docs:home.quickStartTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("docs:home.quickStartSubtitle")}
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickStartCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectDoc(card.slug)}
                className="group text-left rounded-xl border border-border bg-card p-4 hover:border-primary/50 hover:bg-accent/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="inline-flex rounded-lg bg-primary/10 p-2 text-primary">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors">
                    {card.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    {card.description}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                  <span>{t("docs:home.openDocs")}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Explore the tools */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {t("docs:home.toolsTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("docs:home.toolsSubtitle")}
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {liveTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <div
                key={tool.id}
                className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex rounded-lg bg-primary/10 p-2 text-primary">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
                      {t(`docs:maturity.${tool.maturity}`)}
                    </span>
                  </div>
                  <h3 className="font-semibold text-foreground">{tool.name}</h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    {tool.description}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/60">
                  <button
                    type="button"
                    onClick={() => onSelectDoc(tool.slug)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                  >
                    <span>{t("docs:home.openDocs")}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate(tool.route)}
                      className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                    >
                      <span>{t("docs:home.openTool")}</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Release history */}
      {releaseDocs.length > 0 && (
        <section className="space-y-4" data-testid="docs-release-index">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              {t("docs:home.releasesTitle")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("docs:home.releasesSubtitle")}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {releaseDocs.map((release) => {
              const meta = release.release;
              if (!meta) return null;
              return (
                <button
                  key={release.slug}
                  type="button"
                  data-testid={`docs-release-card-${release.slug}`}
                  onClick={() => onSelectDoc(release.slug)}
                  className="group text-left rounded-xl border border-border bg-card p-4 hover:border-primary/50 hover:bg-accent/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-muted-foreground">
                    <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-foreground">
                      v{meta.version}
                    </span>
                    {meta.isPrerelease && (
                      <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                        {t("docs:release.prerelease")}
                      </span>
                    )}
                    <span>
                      {t(`docs:release.statuses.${meta.status}`, meta.status)}
                    </span>
                    {meta.date && <span>· {meta.date}</span>}
                  </div>
                  <div className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors">
                    {release.title}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                    {release.description}
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                    <span>{t("docs:home.openRelease")}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Additional resources */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {t("docs:home.resourcesTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("docs:home.resourcesSubtitle")}
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {resources.map((res) => {
            const Icon = res.icon;
            if (res.href) {
              return (
                <a
                  key={res.id}
                  href={res.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group rounded-xl border border-border bg-card p-4 hover:border-primary/50 hover:bg-accent/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring flex items-start gap-3"
                >
                  <div className="rounded-lg bg-muted p-2 text-muted-foreground group-hover:text-primary transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-sm text-foreground">
                      <span>{res.title}</span>
                      <ExternalLink className="w-3 h-3 text-muted-foreground" />
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {res.description}
                    </p>
                  </div>
                </a>
              );
            }
            return (
              <button
                key={res.id}
                type="button"
                onClick={res.onClick}
                className="group text-left rounded-xl border border-border bg-card p-4 hover:border-primary/50 hover:bg-accent/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring flex items-start gap-3"
              >
                <div className="rounded-lg bg-muted p-2 text-muted-foreground group-hover:text-primary transition-colors">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors">
                    {res.title}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {res.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
