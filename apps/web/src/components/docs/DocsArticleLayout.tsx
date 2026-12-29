import { Select } from "@meetstack/ui";
import { type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, ExternalLink, Globe } from "lucide-react";
import {
  getReleaseDocs,
  type DocCategory,
  type DocEntry,
} from "../../docs/registry.js";
import { buildDocPath } from "../../lib/docs-navigation.js";
import { DocMarkdownRenderer } from "./DocMarkdownRenderer.js";
import { DocsToc, type TocHeading } from "./DocsToc.js";

function isUnmodifiedLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

interface DocsArticleLayoutProps {
  lang: "pt-BR" | "en";
  appVersion: string;
  categories?: Array<{
    id: DocCategory;
    label: { "pt-BR": string; en: string };
  }>;
  docs?: DocEntry[];
  activeDoc: DocEntry;
  content: string;
  actualLang: "pt-BR" | "en";
  isFallback: boolean;
  headings: TocHeading[];
  activeHash?: string;
  prevDoc: DocEntry | null;
  nextDoc: DocEntry | null;
  relatedDocs: DocEntry[];
  onSelectDoc: (slug: string, hash?: string) => void;
  onSelectHome?: () => void;
  returnPath?: string;
  onReturnToWorkspace?: (path: string) => void;
}

export function DocsArticleLayout({
  lang,
  activeDoc,
  content,
  actualLang,
  isFallback,
  headings,
  activeHash,
  prevDoc,
  nextDoc,
  relatedDocs,
  onSelectDoc,
}: DocsArticleLayoutProps) {
  const { t } = useTranslation(["docs"]);
  const releaseDocs = activeDoc.release ? getReleaseDocs(lang) : [];
  const releaseMeta = activeDoc.release;

  const handleSelect = (slug: string, hash?: string) => {
    onSelectDoc(slug, hash);
  };

  return (
    <div className="w-full space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_220px] gap-8 xl:gap-12 items-start">
        {/* Center Article Canvas */}
        <article className="min-w-0 w-full max-w-[800px] space-y-6">
          {isFallback && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-mono">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>{t("docs:article.fallbackNotice")}</span>
            </div>
          )}

          <header className="space-y-3 pb-5 border-b border-border/70">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-muted-foreground">
              <span className="rounded-full border border-border bg-muted/60 px-2.5 py-0.5">
                {t(`docs:maturity.${activeDoc.maturity}`, activeDoc.maturity)}
              </span>
              {activeDoc.lastUpdated && (
                <span>
                  · {t("docs:article.lastUpdated")}: {activeDoc.lastUpdated}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              {activeDoc.title}
            </h1>
            {activeDoc.description && (
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                {activeDoc.description}
              </p>
            )}
          </header>

          {releaseMeta && (
            <section
              data-testid="docs-release-metadata"
              className="rounded-xl border border-border bg-card p-4 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-foreground">
                  v{releaseMeta.version}
                </span>
                {releaseMeta.isPrerelease && (
                  <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                    {t("docs:release.prerelease")}
                  </span>
                )}
                <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-muted-foreground">
                  {t(
                    `docs:release.statuses.${releaseMeta.status}`,
                    releaseMeta.status,
                  )}
                </span>
                {releaseMeta.date && (
                  <span className="text-muted-foreground">
                    {t("docs:release.date")}: {releaseMeta.date}
                  </span>
                )}
                {releaseMeta.translationPending > 0 && (
                  <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                    {t("docs:release.translationPending", {
                      count: releaseMeta.translationPending,
                    })}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {releaseDocs.length > 1 && (
                  <label className="inline-flex items-center gap-2 text-muted-foreground">
                    <span>{t("docs:release.selector")}</span>
                    <Select
                      value={activeDoc.slug}
                      onChange={(event) => handleSelect(event.target.value)}
                      aria-label={t("docs:release.selector")}
                      className="rounded-lg border border-border bg-background px-2 py-1 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {releaseDocs.map((release) => (
                        <option key={release.slug} value={release.slug}>
                          v{release.release?.version} — {release.title}
                        </option>
                      ))}
                    </Select>
                  </label>
                )}
                {releaseMeta.compareUrl && (
                  <a
                    href={releaseMeta.compareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    {t("docs:release.compare")}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {releaseMeta.githubReleaseUrl && (
                  <a
                    href={releaseMeta.githubReleaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    {t("docs:release.githubRelease")}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              {releaseMeta.knownLimitations.length > 0 && (
                <div
                  data-testid="docs-release-limitations"
                  className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-1"
                >
                  <div className="font-semibold text-foreground">
                    {t("docs:release.knownLimitations")}
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-muted-foreground">
                    {releaseMeta.knownLimitations.map((limitation, index) => (
                      <li key={index}>{limitation}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* Mobile Collapsible TOC (only < xl) */}
          <DocsToc
            variant="mobile"
            headings={headings}
            activeHash={activeHash}
          />

          {/* Markdown Content */}
          <div className="min-w-0" data-testid="docs-article-content">
            <DocMarkdownRenderer
              content={content}
              hideFirstH1
              onNavigateDoc={(slug, hash) => handleSelect(slug, hash)}
            />
          </div>

          {/* Footer: Repo Link, Related Guides, Prev/Next */}
          <footer className="pt-8 border-t border-border space-y-6">
            <div className="flex items-center justify-between gap-4">
              <a
                href={`https://github.com/waltenne/meetstack/blob/main/${activeDoc.sourcePath || `docs/published/${actualLang}/${activeDoc.slug}.md`}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
              >
                <span>{t("docs:article.viewInRepo")}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {relatedDocs.length > 0 && (
              <div className="space-y-2.5">
                <h2 className="text-sm font-semibold text-foreground">
                  {t("docs:article.relatedGuides")}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {relatedDocs.map((rel) => (
                    <a
                      key={rel.slug}
                      href={buildDocPath(rel.category, rel.slug)}
                      onClick={(e) => {
                        if (!isUnmodifiedLeftClick(e)) return;
                        e.preventDefault();
                        handleSelect(rel.slug);
                      }}
                      className="block text-left rounded-xl border border-border bg-card p-3 hover:border-primary/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="text-sm font-medium text-foreground">
                        {rel.title}
                      </div>
                      <div className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                        {rel.description}
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {prevDoc ? (
                <a
                  href={buildDocPath(prevDoc.category, prevDoc.slug)}
                  onClick={(e) => {
                    if (!isUnmodifiedLeftClick(e)) return;
                    e.preventDefault();
                    handleSelect(prevDoc.slug);
                  }}
                  className="block text-left rounded-xl border border-border bg-card p-3.5 hover:border-primary/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{t("docs:article.previous")}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-foreground">
                    {prevDoc.title}
                  </div>
                </a>
              ) : (
                <div />
              )}

              {nextDoc && (
                <a
                  href={buildDocPath(nextDoc.category, nextDoc.slug)}
                  onClick={(e) => {
                    if (!isUnmodifiedLeftClick(e)) return;
                    e.preventDefault();
                    handleSelect(nextDoc.slug);
                  }}
                  className="block text-right rounded-xl border border-border bg-card p-3.5 hover:border-primary/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                    <span>{t("docs:article.next")}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                  <div className="mt-1 text-sm font-semibold text-foreground">
                    {nextDoc.title}
                  </div>
                </a>
              )}
            </div>
          </footer>
        </article>

        {/* Right Sidebar TOC (Desktop only >= xl) */}
        <DocsToc
          variant="desktop"
          headings={headings}
          activeHash={activeHash}
        />
      </div>
    </div>
  );
}
