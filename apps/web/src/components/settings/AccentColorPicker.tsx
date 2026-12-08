import { Check, RotateCcw } from "lucide-react";
import { Button, cn } from "@meetstack/ui";
import { ACCENT_COLOR_VALUES, type AccentColor } from "@meetstack/contracts";

const ACCENT_LABELS: Record<AccentColor, { pt: string; en: string }> = {
  "#356c58": { pt: "Sálvia", en: "Sage" },
  "#10b981": { pt: "Esmeralda", en: "Emerald" },
  "#2563eb": { pt: "Azul", en: "Blue" },
  "#0891b2": { pt: "Ciano", en: "Cyan" },
  "#4f46e5": { pt: "Índigo", en: "Indigo" },
  "#7c3aed": { pt: "Violeta", en: "Violet" },
  "#d97706": { pt: "Âmbar", en: "Amber" },
  "#db2777": { pt: "Rosa", en: "Pink" },
  "#52525b": { pt: "Neutro", en: "Neutral" },
};

export function AccentColorPicker({
  value,
  language,
  onChange,
}: {
  value: string;
  language: "pt-BR" | "en";
  onChange: (color: AccentColor) => void;
}) {
  const normalizedValue = value.toLowerCase();

  return (
    <div className="space-y-3" data-testid="accent-color-picker">
      <div
        role="radiogroup"
        aria-label={language === "pt-BR" ? "Cor de destaque" : "Accent color"}
        className="grid grid-cols-3 sm:grid-cols-5 gap-2"
      >
        {ACCENT_COLOR_VALUES.map((color) => {
          const selected = normalizedValue === color;
          const label =
            language === "pt-BR"
              ? ACCENT_LABELS[color].pt
              : ACCENT_LABELS[color].en;
          return (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={label}
              title={label}
              data-testid={`accent-color-${color.slice(1)}`}
              onClick={() => onChange(color)}
              className={cn(
                "group flex flex-col items-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected
                  ? "border-primary bg-primary/10 text-primary font-semibold"
                  : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <span
                className="relative flex h-7 w-7 items-center justify-center rounded-full ring-1 ring-black/10"
                style={{ backgroundColor: color }}
              >
                {selected && (
                  <Check className="h-3.5 w-3.5 text-white drop-shadow" />
                )}
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/25 p-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-foreground">
            {language === "pt-BR" ? "Pré-visualização" : "Preview"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {language === "pt-BR"
              ? "Seleções, foco e ações primárias usam esta cor."
              : "Selections, focus, and primary actions use this color."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="h-3 w-8 rounded-full bg-primary" />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange("#356c58")}
            className="h-7 gap-1 px-2 text-[11px]"
          >
            <RotateCcw className="h-3 w-3" />
            {language === "pt-BR" ? "Padrão" : "Default"}
          </Button>
        </div>
      </div>
    </div>
  );
}
