import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, Input } from "@meetstack/ui";
import type {
  SettingsCategoryId,
  SettingsRegistryItem,
} from "@meetstack/contracts";

interface AdminSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: SettingsRegistryItem[];
  allowedCategories: ReadonlySet<SettingsCategoryId>;
  onSelect: (category: SettingsCategoryId, settingKey?: string) => void;
}

export function AdminSearchDialog({
  open,
  onOpenChange,
  items,
  allowedCategories,
  onSelect,
}: AdminSearchDialogProps) {
  const { t } = useTranslation("settings");
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setQuery("");
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!open && wasOpenRef.current) {
      const target =
        previousFocusRef.current && previousFocusRef.current.isConnected
          ? previousFocusRef.current
          : document.querySelector<HTMLElement>(
              '[data-testid="admin-search-trigger"]',
            );
      previousFocusRef.current = null;
      requestAnimationFrame(() => target?.focus());
    }
    wasOpenRef.current = open;
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((item) => allowedCategories.has(item.category))
      .filter((item) => {
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.searchKeywords.some((kw) => kw.toLowerCase().includes(q))
        );
      })
      .slice(0, 10);
  }, [items, allowedCategories, query]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-[calc(100%-2rem)] max-w-[540px] p-0 gap-0 overflow-hidden"
        data-testid="admin-search-dialog"
      >
        <DialogTitle className="sr-only">
          {t("settings:searchPlaceholder", "Buscar configurações...")}
        </DialogTitle>
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              "settings:searchPlaceholder",
              "Buscar configurações...",
            )}
            data-testid="settings-search-input"
            className="border-0 shadow-none focus-visible:ring-0 h-8 px-0 text-sm"
          />
        </div>
        <div
          className="max-h-[340px] overflow-y-auto p-2 space-y-1"
          data-testid="settings-search-results"
        >
          {results.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              {t("settings:searchEmpty", "Nenhuma configuração encontrada.")}
            </div>
          ) : (
            results.map((item) => (
              <button
                key={item.key}
                type="button"
                data-testid={`search-result-${item.key}`}
                onClick={() => {
                  onSelect(item.category, item.key);
                  onOpenChange(false);
                }}
                className="w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    {item.title}
                  </span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground capitalize">
                    {item.category}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground line-clamp-1">
                  {item.description}
                </p>
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
