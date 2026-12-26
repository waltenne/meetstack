import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  Code2,
  ExternalLink,
  FileText,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Server,
  Shield,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { Button, MeetStackLogo } from "@meetstack/ui";
import { APP_VERSION } from "../../lib/app-version.js";
import type { DocCategory, DocEntry } from "../../docs/registry.js";
import { buildDocPath } from "../../lib/docs-navigation.js";

const STORAGE_KEY = "meetstack_docs_expanded_categories_v2";

const CATEGORY_ICONS: Record<DocCategory, typeof BookOpen> = {
  "getting-started": BookOpen,
  "live-engagement": Zap,
  administration: Shield,
  "event-management": Calendar,
  infrastructure: Server,
  developers: Code2,
  "whats-new": Sparkles,
};

interface DocsSidebarProps {
  lang: "pt-BR" | "en";
  categories: Array<{
    id: DocCategory;
    label: { "pt-BR": string; en: string };
  }>;
  docs: DocEntry[];
  activeSlug: string | null;
  returnPath?: string;
  appVersion?: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onCloseMobile?: () => void;
  onOpenSearch: () => void;
  onSelectDoc: (slug: string) => void;
  onSelectHome: () => void;
  onReturnToWorkspace?: (path: string) => void;
}

function isUnmodifiedLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

export function DocsSidebar({
  lang,
  categories,
  docs,
  activeSlug,
  returnPath = "/",
  appVersion = APP_VERSION,
  collapsed = false,
  onToggleCollapse,
  onCloseMobile,
  onOpenSearch,
  onSelectDoc,
  onSelectHome,
  onReturnToWorkspace,
}: DocsSidebarProps) {
  const { t } = useTranslation(["docs"]);
  const activeItemRef = useRef<HTMLAnchorElement | null>(null);

  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const defaults: Record<string, boolean> = {};
    for (const c of categories) defaults[c.id] = true;
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          return { ...defaults, ...JSON.parse(saved) };
        }
      } catch {
        // ignore storage errors
      }
    }
    return defaults;
  });

  // Auto-expand the category of the active article
  useEffect(() => {
    if (!activeSlug) return;
    const activeDoc = docs.find((d) => d.slug === activeSlug);
    if (activeDoc) {
      setExpanded((prev) =>
        prev[activeDoc.category] === true
          ? prev
          : { ...prev, [activeDoc.category]: true },
      );
    }
  }, [activeSlug, docs]);

  // Keep active article visible in sidebar scroll container
  useEffect(() => {
    if (collapsed || !activeSlug) return;
    const frame = requestAnimationFrame(() => {
      activeItemRef.current?.scrollIntoView({
        block: "nearest",
        behavior: "auto",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeSlug, collapsed]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(expanded));
    } catch {
      // ignore storage errors
    }
  }, [expanded]);

  const toggleCategory = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div
      data-testid="docs-sidebar"
      className="flex flex-col h-full min-h-0 text-sm select-none"
    >
      {/* 1. Sidebar Header (shrink-0, aligned h-14 with main header) */}
      <div
        className={`shrink-0 h-14 border-b border-border flex items-center ${
          collapsed ? "justify-center px-2" : "justify-between px-3.5 gap-2"
        }`}
      >
        {!collapsed && (
          <a
            href="/docs"
            onClick={(e) => {
              if (!isUnmodifiedLeftClick(e)) return;
              e.preventDefault();
              onSelectHome();
            }}
            data-testid="docs-sidebar-brand"
            className="flex items-center gap-2.5 min-w-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MeetStackLogo size="sm" variant="compact" />
            <div className="min-w-0 leading-tight">
              <div className="font-semibold tracking-tight text-sm text-foreground truncate">
                MeetStack
              </div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground truncate">
                {t("docs:portalBadge", "Documentação")}
              </div>
            </div>
          </a>
        )}

        {onCloseMobile ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCloseMobile}
            aria-label={t("docs:closeSidebar", "Fechar menu da documentação")}
            className="h-auto w-auto p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
          >
            <X className="w-4 h-4" />
          </Button>
        ) : (
          onToggleCollapse && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggleCollapse}
              data-testid="docs-sidebar-collapse-toggle"
              aria-label={
                collapsed
                  ? t("docs:expandSidebar", "Expandir menu lateral")
                  : t("docs:collapseSidebar", "Recolher menu lateral")
              }
              title={
                collapsed
                  ? t("docs:expandSidebar", "Expandir menu lateral")
                  : t("docs:collapseSidebar", "Recolher menu lateral")
              }
              className="h-auto w-auto p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </Button>
          )
        )}
      </div>

      {/* 2. Search Section (shrink-0) */}
      <div
        className={`shrink-0 border-b border-border/60 ${
          collapsed ? "p-2 flex justify-center" : "px-3 py-2.5"
        }`}
      >
        {collapsed ? (
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onOpenSearch}
            data-testid="docs-sidebar-search-trigger"
            aria-label={t(
              "docs:searchPlaceholder",
              "Buscar na documentação...",
            )}
            title={`${t("docs:searchPlaceholder", "Buscar na documentação...")} (${t("docs:searchShortcut", "Ctrl+K")})`}
            className="h-auto w-auto p-2 rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
          >
            <Search className="w-4 h-4 text-primary" />
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenSearch}
            data-testid="docs-sidebar-search-trigger"
            aria-label={t(
              "docs:searchPlaceholder",
              "Buscar na documentação...",
            )}
            className="h-auto w-full justify-between gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-normal text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="truncate">
                {t("docs:searchPlaceholder", "Buscar na documentação...")}
              </span>
            </span>
            <kbd className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-mono">
              {t("docs:searchShortcut", "Ctrl+K")}
            </kbd>
          </Button>
        )}
      </div>

      {/* 3. Navigation Section (flex-1, min-h-0, independent scroll) */}
      <nav
        aria-label={t("docs:article.browseDocs")}
        className={`flex-1 min-h-0 overflow-y-auto py-3 space-y-2 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border/60 hover:[&::-webkit-scrollbar-thumb]:bg-border ${
          collapsed ? "px-2" : "px-2.5"
        }`}
      >
        <a
          href="/docs"
          title={t("docs:overview", "Visão geral")}
          aria-current={activeSlug === null ? "page" : undefined}
          onClick={(e) => {
            if (!isUnmodifiedLeftClick(e)) return;
            e.preventDefault();
            onSelectHome();
          }}
          className={`flex items-center gap-2.5 rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            collapsed
              ? "justify-center p-2"
              : "w-full px-2.5 py-1.5 text-[13px]"
          } ${
            activeSlug === null
              ? "bg-selected text-selected-foreground font-semibold"
              : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
          }`}
        >
          <Home className="w-4 h-4 shrink-0" />
          {!collapsed && <span>{t("docs:overview", "Visão geral")}</span>}
        </a>

        <div className="space-y-1.5 pt-1">
          {categories.map((cat) => {
            const catDocs = docs
              .filter((d) => d.category === cat.id)
              .sort((a, b) => a.order - b.order);
            if (catDocs.length === 0) return null;

            const isOpen = expanded[cat.id] !== false;
            const CatIcon = CATEGORY_ICONS[cat.id] || FileText;
            const categoryTitle = t(
              `docs:categories.${cat.id}`,
              cat.label[lang],
            );

            if (collapsed) {
              const hasActiveDoc = catDocs.some((d) => d.slug === activeSlug);
              return (
                <button
                  key={cat.id}
                  type="button"
                  title={categoryTitle}
                  aria-label={categoryTitle}
                  onClick={() => {
                    setExpanded((prev) => ({ ...prev, [cat.id]: true }));
                    onToggleCollapse?.();
                  }}
                  className={`w-full flex items-center justify-center p-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    hasActiveDoc
                      ? "bg-selected text-selected-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
                  }`}
                >
                  <CatIcon className="w-4 h-4 shrink-0" />
                </button>
              );
            }

            return (
              <div key={cat.id} className="space-y-0.5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleCategory(cat.id)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex items-center gap-2 min-w-0 text-left">
                    <CatIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="leading-snug">{categoryTitle}</span>
                  </span>
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  )}
                </button>

                {isOpen && (
                  <div className="ml-3.5 pl-2.5 border-l border-border/70 space-y-0.5 py-0.5">
                    {catDocs.map((doc) => {
                      const isActive = doc.slug === activeSlug;
                      const href = buildDocPath(doc.category, doc.slug);
                      return (
                        <a
                          key={doc.slug}
                          ref={isActive ? activeItemRef : undefined}
                          href={href}
                          title={doc.title}
                          aria-current={isActive ? "page" : undefined}
                          onClick={(e) => {
                            if (!isUnmodifiedLeftClick(e)) return;
                            e.preventDefault();
                            onSelectDoc(doc.slug);
                          }}
                          className={`relative w-full text-left px-2.5 py-1.5 rounded-md text-[13px] leading-snug flex items-start justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            isActive
                              ? "bg-selected text-selected-foreground font-medium"
                              : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
                          }`}
                        >
                          <span className="line-clamp-2">{doc.title}</span>
                          {(doc.maturity === "beta" ||
                            doc.maturity === "experimental" ||
                            doc.maturity === "prerelease") && (
                            <span className="shrink-0 mt-0.5 rounded px-1 py-0.5 text-[9px] font-mono uppercase border border-border bg-muted/60 text-muted-foreground">
                              {t(`docs:maturity.${doc.maturity}`)}
                            </span>
                          )}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </nav>

      {/* 4. Sidebar Footer 2.0 (shrink-0, permanently anchored at bottom) */}
      <div
        data-testid="docs-sidebar-footer"
        className={`shrink-0 border-t border-border bg-sidebar/60 ${
          collapsed ? "p-2 flex flex-col items-center gap-2" : "p-3 space-y-2.5"
        }`}
      >
        {!collapsed && (
          <div className="px-1 flex items-center justify-between text-[11px] font-mono text-muted-foreground">
            <span>MeetStack v{appVersion}</span>
            <a
              href="https://github.com/waltenne/meetstack"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>{t("docs:githubRepo", "GitHub")}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        {onReturnToWorkspace && (
          <a
            href={returnPath}
            onClick={(e) => {
              if (!isUnmodifiedLeftClick(e)) return;
              e.preventDefault();
              onReturnToWorkspace(returnPath);
            }}
            data-testid="docs-return-to-workspace"
            title={t("docs:backToMeetStack", "Voltar ao MeetStack")}
            aria-label={t("docs:backToMeetStack", "Voltar ao MeetStack")}
            className={`group flex items-center rounded-xl border border-border bg-card hover:bg-accent/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              collapsed ? "justify-center p-2" : "w-full gap-2.5 px-3 py-2"
            }`}
          >
            <ArrowLeft className="w-4 h-4 shrink-0 text-primary transition-transform group-hover:-translate-x-0.5" />
            {!collapsed && (
              <span className="min-w-0 leading-tight">
                <span className="block text-xs font-semibold text-foreground truncate">
                  {t("docs:backToMeetStack", "Voltar ao MeetStack")}
                </span>
                <span className="block text-[11px] text-muted-foreground truncate">
                  {t("docs:backToMeetStackSubtitle", "Acessar ferramentas")}
                </span>
              </span>
            )}
          </a>
        )}
      </div>
    </div>
  );
}
