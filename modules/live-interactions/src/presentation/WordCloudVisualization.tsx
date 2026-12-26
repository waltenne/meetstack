import type {
  WordCloudScaleMode,
  WordCloudSettings,
  WordCloudTerm,
  WordCloudVisualizationMode,
} from "@meetstack/contracts";
import { Button, EmptyState } from "@meetstack/ui";
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

interface WordCloudVisualizationProps {
  terms: WordCloudTerm[];
  mode: WordCloudVisualizationMode;
  settings?: Partial<WordCloudSettings>;
  onSelectTerm?: (term: WordCloudTerm) => void;
  exportFilename?: string;
  showExportButtons?: boolean;
}

const PALETTES: Record<string, string[]> = {
  meetstack: ["#A8C5AE", "#5E9E8D", "#D4A18A", "#7EB8A4", "#E6C7B5", "#8FA89B"],
  ocean: ["#38BDF8", "#818CF8", "#2DD4BF", "#60A5FA", "#A78BFA", "#34D399"],
  sunset: ["#FB7185", "#FBBF24", "#F97316", "#F472B6", "#FB923C", "#FACC15"],
  monochrome: [
    "#F1F3EE",
    "#D4DBD6",
    "#A1AAA2",
    "#7C877E",
    "#E2E8E4",
    "#B8C2BA",
  ],
};

function hashTerm(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function scaleFontSize(
  freq: number,
  minF: number,
  maxF: number,
  scale: WordCloudScaleMode,
  minPx: number,
  maxPx: number,
): number {
  if (maxF <= minF) return Math.round((minPx + maxPx) / 2);
  let t: number;
  if (scale === "linear") {
    t = (freq - minF) / (maxF - minF);
  } else if (scale === "log") {
    t =
      (Math.log(freq + 1) - Math.log(minF + 1)) /
      (Math.log(maxF + 1) - Math.log(minF + 1));
  } else {
    t =
      (Math.sqrt(freq) - Math.sqrt(minF)) / (Math.sqrt(maxF) - Math.sqrt(minF));
  }
  t = Math.max(0, Math.min(1, t));
  return Math.round(minPx + t * (maxPx - minPx));
}

interface PlacedWord {
  term: WordCloudTerm;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  rotate: number;
}

function layoutWordCloud(
  terms: WordCloudTerm[],
  width: number,
  height: number,
  scaleMode: WordCloudScaleMode,
  minFont: number,
  maxFont: number,
  paletteName: string,
  orientation: "horizontal" | "mixed",
): { placed: PlacedWord[]; omitted: number } {
  if (terms.length === 0) return { placed: [], omitted: 0 };

  const sorted = [...terms].sort((a, b) => b.frequency - a.frequency);
  const maxF = sorted[0]!.frequency;
  const minF = sorted[sorted.length - 1]!.frequency;
  const colors = PALETTES[paletteName] ?? PALETTES.meetstack!;
  const cx = width / 2;
  const cy = height / 2;

  const boxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const placed: PlacedWord[] = [];
  let omitted = 0;

  for (let i = 0; i < sorted.length; i++) {
    const term = sorted[i]!;
    const fontSize = scaleFontSize(
      term.frequency,
      minF,
      maxF,
      scaleMode,
      minFont,
      maxFont,
    );
    const h = hashTerm(term.normalizedText);
    const rotate = orientation === "mixed" && i > 2 && h % 4 === 0 ? -90 : 0;

    const approxW =
      Math.max(24, term.displayText.length * fontSize * 0.62) + 12;
    const approxH = fontSize * 1.25 + 8;
    const boxW = rotate === 0 ? approxW : approxH;
    const boxH = rotate === 0 ? approxH : approxW;

    let found: { x: number; y: number } | null = null;
    const startAngle = (h % 360) * (Math.PI / 180);

    for (let step = 0; step < 320; step++) {
      const angle = startAngle + step * 0.35;
      const radius = step * 1.45;
      const x = cx + Math.cos(angle) * radius * 1.35;
      const y = cy + Math.sin(angle) * radius * 0.85;

      const x1 = x - boxW / 2;
      const x2 = x + boxW / 2;
      const y1 = y - boxH / 2;
      const y2 = y + boxH / 2;

      if (x1 < 12 || x2 > width - 12 || y1 < 12 || y2 > height - 12) {
        continue;
      }

      let collides = false;
      for (const b of boxes) {
        if (!(x2 < b.x1 || x1 > b.x2 || y2 < b.y1 || y1 > b.y2)) {
          collides = true;
          break;
        }
      }
      if (!collides) {
        boxes.push({ x1, y1, x2, y2 });
        found = { x, y };
        break;
      }
    }

    if (found) {
      placed.push({
        term,
        x: found.x,
        y: found.y,
        fontSize,
        color: colors[h % colors.length]!,
        rotate,
      });
    } else {
      omitted += 1;
    }
  }

  return { placed, omitted };
}

export function WordCloudVisualization({
  terms,
  mode,
  settings,
  onSelectTerm,
  exportFilename = "wordcloud",
  showExportButtons = false,
}: WordCloudVisualizationProps) {
  const { t } = useTranslation(["wordCloud", "common"]);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const maxVisible = settings?.maxVisibleTerms ?? 80;
  const visibleTerms = useMemo(
    () => terms.slice(0, maxVisible),
    [terms, maxVisible],
  );

  const width = 900;
  const height = 460;
  const palette = settings?.palette ?? "meetstack";
  const colors = PALETTES[palette] ?? PALETTES.meetstack!;
  const showCounts = settings?.showCounts ?? true;
  const showPercentages = settings?.showPercentages ?? false;

  const { placed, omitted } = useMemo(
    () =>
      layoutWordCloud(
        visibleTerms,
        width,
        height,
        settings?.scaleMode ?? "sqrt",
        settings?.minFontSize ?? 14,
        settings?.maxFontSize ?? 56,
        palette,
        settings?.orientation ?? "horizontal",
      ),
    [
      visibleTerms,
      settings?.scaleMode,
      settings?.minFontSize,
      settings?.maxFontSize,
      palette,
      settings?.orientation,
    ],
  );

  const exportSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${exportFilename}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPng = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const img = new Image();
    const svgBlob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width * 2;
      canvas.height = height * 2;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#111513";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = `${exportFilename}.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  if (terms.length === 0) {
    return (
      <EmptyState
        className="h-full min-h-[280px] border-0 bg-transparent p-8"
        title="Aguardando as primeiras palavras..."
        description="A nuvem crescerá em tempo real conforme a audiência enviar respostas."
      />
    );
  }

  return (
    <div className="w-full flex flex-col space-y-2">
      {showExportButtons && mode === "classic" && (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            type="button"
            onClick={exportSvg}
            className="h-auto px-2.5 py-1 rounded-md bg-card text-xs font-medium hover:bg-muted"
          >
            Exportar SVG
          </Button>
          <Button
            variant="outline"
            type="button"
            onClick={exportPng}
            className="h-auto px-2.5 py-1 rounded-md bg-card text-xs font-medium hover:bg-muted"
          >
            Exportar PNG
          </Button>
        </div>
      )}

      {mode === "classic" && (
        <div className="w-full relative">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto max-h-[460px] select-none"
            role="img"
            aria-label={t("wordCloud:title", "Nuvem de Palavras")}
          >
            {placed.map((item) => (
              <g
                key={item.term.normalizedText}
                transform={`translate(${item.x}, ${item.y}) rotate(${item.rotate})`}
                onClick={() => onSelectTerm?.(item.term)}
                className={onSelectTerm ? "cursor-pointer" : undefined}
                style={{
                  transition: "transform 280ms cubic-bezier(0.16, 1, 0.3, 1)",
                }}
              >
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={item.color}
                  fontSize={item.fontSize}
                  fontWeight={item.fontSize > 32 ? 700 : 600}
                  fontFamily="Inter, system-ui, sans-serif"
                  style={{
                    transition: "font-size 280ms ease-out, opacity 200ms ease",
                  }}
                >
                  {item.term.displayText}
                  {showCounts ? ` (${item.term.frequency})` : ""}
                </text>
              </g>
            ))}
          </svg>
          {(omitted > 0 || terms.length > maxVisible) && (
            <p className="text-[11px] text-muted-foreground text-center">
              Exibindo {placed.length} de {terms.length} termos únicos.
            </p>
          )}
        </div>
      )}

      {mode === "bubbles" && (
        <div className="flex flex-wrap items-center justify-center gap-3 p-4">
          {visibleTerms.map((term) => {
            const maxF = visibleTerms[0]?.frequency || 1;
            const ratio = Math.sqrt(term.frequency / maxF);
            const size = Math.round(72 + ratio * 84);
            const color =
              colors[hashTerm(term.normalizedText) % colors.length]!;
            return (
              <Button
                variant="ghost"
                key={term.normalizedText}
                type="button"
                onClick={() => onSelectTerm?.(term)}
                style={{
                  width: `${size}px`,
                  height: `${size}px`,
                  borderColor: color,
                  backgroundColor: `${color}1A`,
                }}
                className="h-auto rounded-full border-2 flex flex-col items-center justify-center p-2 text-center transition-transform duration-300 hover:scale-105"
              >
                <span className="text-xs sm:text-sm font-bold text-foreground leading-tight line-clamp-2">
                  {term.displayText}
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                  {term.frequency}
                  {showPercentages ? ` · ${term.percentage}%` : ""}
                </span>
              </Button>
            );
          })}
        </div>
      )}

      {mode === "ranking" && (
        <div className="space-y-2 p-2 max-h-[420px] overflow-y-auto">
          {visibleTerms.map((term, idx) => (
            <div
              key={term.normalizedText}
              className="px-3.5 py-2.5 rounded-xl bg-background border border-border flex items-center justify-between text-sm"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-6 h-6 rounded-md bg-muted text-xs font-bold flex items-center justify-center tabular-nums shrink-0">
                  #{idx + 1}
                </span>
                <span className="font-semibold text-foreground truncate">
                  {term.displayText}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0 tabular-nums text-xs text-muted-foreground">
                <span className="font-bold text-foreground text-sm">
                  {term.frequency}
                </span>
                <span>{term.percentage}%</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {mode === "bars" && (
        <div className="space-y-2.5 p-2 max-h-[420px] overflow-y-auto">
          {visibleTerms.map((term) => {
            const maxF = visibleTerms[0]?.frequency || 1;
            const pct = Math.round((term.frequency / maxF) * 100);
            return (
              <div key={term.normalizedText} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground truncate">
                    {term.displayText}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {term.frequency} ({term.percentage}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {mode === "tag_wall" && (
        <div className="flex flex-wrap items-center justify-center gap-2 p-4 max-h-[420px] overflow-y-auto">
          {visibleTerms.map((term) => {
            const maxF = visibleTerms[0]?.frequency || 1;
            const ratio = term.frequency / maxF;
            const color =
              colors[hashTerm(term.normalizedText) % colors.length]!;
            return (
              <Button
                variant="ghost"
                key={term.normalizedText}
                type="button"
                onClick={() => onSelectTerm?.(term)}
                style={{
                  borderColor: `${color}66`,
                  backgroundColor: `${color}1A`,
                }}
                className="h-auto items-center gap-2 rounded-full border px-3.5 py-1.5 transition-transform hover:scale-105"
              >
                <span
                  className="font-semibold text-foreground"
                  style={{ fontSize: `${Math.round(12 + ratio * 8)}px` }}
                >
                  {term.displayText}
                </span>
                {showCounts && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-foreground/90"
                    style={{ backgroundColor: `${color}33` }}
                  >
                    {term.frequency}
                    {showPercentages ? ` · ${term.percentage}%` : ""}
                  </span>
                )}
              </Button>
            );
          })}
        </div>
      )}

      {mode === "treemap" && (
        <div className="grid grid-cols-12 auto-rows-[68px] gap-2 p-3 max-h-[440px] overflow-y-auto">
          {visibleTerms.slice(0, 18).map((term, idx) => {
            const maxF = visibleTerms[0]?.frequency || 1;
            const ratio = term.frequency / maxF;
            const colSpan =
              idx === 0 || ratio > 0.78
                ? "col-span-6 sm:col-span-6 row-span-2"
                : ratio > 0.45
                  ? "col-span-6 sm:col-span-4 row-span-2"
                  : ratio > 0.25
                    ? "col-span-4 sm:col-span-3 row-span-1"
                    : "col-span-4 sm:col-span-2 row-span-1";
            const color =
              colors[hashTerm(term.normalizedText) % colors.length]!;
            return (
              <Button
                variant="ghost"
                key={term.normalizedText}
                type="button"
                onClick={() => onSelectTerm?.(term)}
                style={{
                  backgroundColor: `${color}24`,
                  borderColor: `${color}66`,
                }}
                className={`h-auto ${colSpan} flex flex-col items-start justify-between rounded-xl border p-3 text-left transition-all hover:brightness-110 overflow-hidden`}
              >
                <span className="line-clamp-2 text-xs sm:text-sm font-bold text-foreground">
                  {term.displayText}
                </span>
                <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                  {term.frequency}
                  {showPercentages ? ` (${term.percentage}%)` : ""}
                </span>
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}
