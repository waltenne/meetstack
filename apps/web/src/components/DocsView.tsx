import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ExternalLink, FileText, Globe } from "lucide-react";
import { SlideMarkdownRenderer } from "@meetstack/ui";
import {
  DOC_CATEGORIES,
  PUBLISHED_DOCS,
  getDocContent,
  type DocEntry,
} from "../docs/registry.js";

export function DocsView() {
  const { i18n } = useTranslation(["docs", "common"]);
  const lang: "pt-BR" | "en" = i18n.language?.startsWith("en") ? "en" : "pt-BR";

  const [selectedDocId, setSelectedDocId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const docParam = params.get("doc");
      if (docParam && PUBLISHED_DOCS.some((d: DocEntry) => d.id === docParam)) {
        return docParam;
      }
    }
    return PUBLISHED_DOCS[0]!.id;
  });

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("doc", selectedDocId);
      window.history.replaceState({}, "", url.toString());
    }
  }, [selectedDocId]);

  const activeDoc =
    PUBLISHED_DOCS.find((d: DocEntry) => d.id === selectedDocId) ||
    PUBLISHED_DOCS[0]!;
  const overviewDoc = PUBLISHED_DOCS.find(
    (d: DocEntry) => d.category === "overview",
  );
  const { content, actualLang, isFallback } = getDocContent(activeDoc.id, lang);

  const handleSelectDoc = (id: string) => {
    setSelectedDocId(id);
    setMobileNavOpen(false);
  };

  const renderNavItem = (doc: DocEntry) => {
    const isActive = doc.id === activeDoc.id;
    return (
      <button
        key={doc.id}
        type="button"
        aria-current={isActive ? "page" : undefined}
        onClick={() => handleSelectDoc(doc.id)}
        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-sm flex items-start gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          isActive
            ? "bg-primary/15 text-primary font-semibold border border-primary/30"
            : "text-muted-foreground hover:text-foreground hover:bg-muted/50 border border-transparent"
        }`}
      >
        <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span className="leading-snug">{doc.title[lang]}</span>
      </button>
    );
  };

  return (
    <div className="w-full px-4 py-4 sm:px-6 sm:py-5 lg:px-8 space-y-4">
      {/* Compact Header */}
      <div className="pb-3 border-b border-border/70">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {lang === "en" ? "Documentation & Guides" : "Documentação & Guias"}
        </h1>
      </div>

      {/* Mobile / Tablet Collapsible Index Trigger */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setMobileNavOpen((prev) => !prev)}
          aria-expanded={mobileNavOpen}
          className="w-full px-3.5 py-2.5 rounded-xl bg-card border border-border flex items-center justify-between gap-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground shrink-0">
              {lang === "en"
                ? "Browse documentation:"
                : "Navegar na documentação:"}
            </span>
            <span className="font-semibold truncate">
              {activeDoc.title[lang]}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${
              mobileNavOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {mobileNavOpen && (
          <nav
            aria-label={
              lang === "en" ? "Documentation index" : "Índice da documentação"
            }
            className="mt-2 p-3 rounded-xl bg-card border border-border space-y-3"
          >
            {DOC_CATEGORIES.map((cat: (typeof DOC_CATEGORIES)[number]) => {
              const docsInCat = PUBLISHED_DOCS.filter(
                (d: DocEntry) => d.category === cat.id,
              );
              if (docsInCat.length === 0) return null;
              return (
                <div key={cat.id} className="space-y-1">
                  <div className="px-2 text-[11px] font-mono uppercase tracking-wider text-muted-foreground font-semibold">
                    {cat.label[lang]}
                  </div>
                  <div className="space-y-0.5">
                    {docsInCat.map((doc: DocEntry) => renderNavItem(doc))}
                  </div>
                </div>
              );
            })}
          </nav>
        )}
      </div>

      {/* Two-Column Desktop Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-6 items-start">
        {/* Desktop Sidebar Index */}
        <aside className="hidden lg:block space-y-4 sticky top-20">
          {overviewDoc && (
            <div className="pb-2 border-b border-border/60">
              {renderNavItem(overviewDoc)}
            </div>
          )}
          {DOC_CATEGORIES.map((cat: (typeof DOC_CATEGORIES)[number]) => {
            const docsInCat = PUBLISHED_DOCS.filter(
              (d: DocEntry) => d.category === cat.id,
            );
            if (docsInCat.length === 0) return null;
            return (
              <div key={cat.id} className="space-y-1">
                <div className="px-2 text-[11px] font-mono uppercase tracking-wider text-muted-foreground font-semibold">
                  {cat.label[lang]}
                </div>
                <div className="space-y-0.5">
                  {docsInCat.map((doc: DocEntry) => renderNavItem(doc))}
                </div>
              </div>
            );
          })}
        </aside>

        {/* Main Markdown Reading Column */}
        <main className="min-w-0 rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {isFallback ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-xs font-mono">
                <Globe className="w-3.5 h-3.5" />
                <span>
                  {lang === "en"
                    ? "Translation unavailable — showing pt-BR"
                    : "Tradução indisponível — exibindo em en"}
                </span>
              </div>
            ) : (
              <span />
            )}

            <a
              href={activeDoc.repoPath[actualLang]}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
            >
              <span>
                {lang === "en" ? "View in repository" : "Ver no repositório"}
              </span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="prose prose-invert max-w-none overflow-x-auto [&_p]:max-w-[80ch] [&_li]:max-w-[80ch]">
            <SlideMarkdownRenderer
              content={content}
              size="audience"
              accentColor="blue"
            />
          </div>
        </main>
      </div>
    </div>
  );
}

export default DocsView;
