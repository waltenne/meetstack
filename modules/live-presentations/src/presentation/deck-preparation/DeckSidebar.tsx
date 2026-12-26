import { Button } from "@meetstack/ui";
import type { SlideContent } from "@meetstack/contracts";

interface DeckSidebarProps {
  slides: SlideContent[];
  activeSlideIndex: number;
  onSelectSlide: (index: number) => void;
}

export function DeckSidebar({
  slides,
  activeSlideIndex,
  onSelectSlide,
}: DeckSidebarProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{slides.length} slides</span>
        <span className="font-mono">
          {activeSlideIndex + 1}/{slides.length}
        </span>
      </div>
      <div className="space-y-1.5">
        {slides.map((slide, idx) => {
          const active = idx === activeSlideIndex;
          return (
            <Button
              key={slide.id}
              type="button"
              variant="ghost"
              onClick={() => onSelectSlide(idx)}
              className={`h-auto w-full justify-start rounded-lg border p-2 text-left transition-colors ${
                active
                  ? "border-primary bg-primary/10"
                  : "border-border bg-background hover:border-primary/40"
              }`}
            >
              <div className="flex w-full items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-muted font-mono text-[10px] font-bold text-foreground">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-foreground">
                    {slide.title || `Slide ${idx + 1}`}
                  </p>
                  {slide.notes && (
                    <p className="truncate text-[10px] text-muted-foreground">
                      Com notas do orador
                    </p>
                  )}
                </div>
              </div>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
