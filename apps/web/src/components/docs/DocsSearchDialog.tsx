import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Search, X } from "lucide-react";
import { Input } from "@meetstack/ui";

type Result = {
  slug: string;
  title: string;
  description?: string;
  category?: string;
  headings?: { id: string; text: string }[];
  content?: string;
  keywords?: string;
};

export const normalizeSearchText = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase();

const fold = normalizeSearchText;

export function DocsSearchDialog({
  locale = "pt-BR",
  lang,
  open: controlledOpen,
  onOpenChange,
  onSelect,
  onSelectResult,
}: {
  locale?: string;
  lang?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSelect?: (slug: string, heading?: string) => void;
  onSelectResult?: (slug: string, heading?: string) => void;
}) {
  const { t } = useTranslation(["docs"]);
  const effectiveLocale = lang || locale;
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (value: boolean) => {
    setInternalOpen(value);
    onOpenChange?.(value);
  };
  const [query, setQuery] = useState("");
  const [docs, setDocs] = useState<Result[]>([]);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    import(
      `../../docs/generated/search-${effectiveLocale.startsWith("en") ? "en" : "pt-BR"}.json`
    ).then((m) => setDocs((m.default || m) as Result[]));
  }, [open, effectiveLocale]);

  const results = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return docs.slice(0, 20);
    return docs.filter((d) =>
      fold(
        `${d.title} ${d.description || ""} ${d.keywords || ""} ${d.content || ""}`,
      ).includes(q),
    );
  }, [docs, query]);

  const select = (slug: string, heading?: string) => {
    (onSelectResult || onSelect)?.(slug, heading);
    onOpenChange?.(false);
    setOpen(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-[15%] z-50 w-[min(38rem,calc(100vw-2rem))] -translate-x-1/2 rounded-2xl border border-border bg-card p-4 shadow-2xl text-foreground">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
            <Dialog.Title className="text-sm font-semibold flex items-center gap-2">
              <Search className="w-4 h-4 text-primary" />
              <span>
                {t("docs:searchDialogTitle", "Buscar na documentação")}
              </span>
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              className="rounded-lg p-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          <Input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((x) => Math.min(x + 1, results.length - 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((x) => Math.max(x - 1, 0));
              }
              if (e.key === "Enter" && results[active]) {
                e.preventDefault();
                select(results[active].slug);
              }
            }}
            placeholder={t(
              "docs:searchPlaceholder",
              "Buscar na documentação...",
            )}
            className="mt-3 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />

          {results.length ? (
            <ul className="mt-3 max-h-80 overflow-y-auto space-y-1">
              {results.map((r, i) => (
                <li key={r.slug}>
                  <button
                    type="button"
                    className={`w-full rounded-xl px-3 py-2.5 text-left transition-colors ${
                      i === active
                        ? "bg-primary/10 text-foreground border border-primary/30"
                        : "hover:bg-muted/60 border border-transparent"
                    }`}
                    onClick={() => select(r.slug)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-sm font-semibold">
                        {r.title}
                      </strong>
                      {r.category && (
                        <span className="shrink-0 rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                          {t(`docs:categories.${r.category}`, r.category)}
                        </span>
                      )}
                    </div>
                    {r.description && (
                      <small className="block text-xs text-muted-foreground line-clamp-1 mt-0.5">
                        {r.description}
                      </small>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-6 text-center text-sm text-muted-foreground">
              {t(
                "docs:searchDialogNoResults",
                "Nenhum resultado encontrado para",
              )}{" "}
              <strong className="text-foreground">“{query}”</strong>.
            </p>
          )}

          <div className="mt-3 pt-2 border-t border-border/60 text-[11px] text-muted-foreground">
            {t(
              "docs:searchDialogHint",
              "Use ↑ ↓ para navegar, Enter para abrir e Esc para fechar.",
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
