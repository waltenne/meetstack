import {
  Badge,
  Button,
  SlideMarkdownRenderer,
  StudioPreviewFrame,
  type PreviewTarget,
} from "@meetstack/ui";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Link2,
} from "lucide-react";
import type {
  PresentationDeck,
  PresentationLink,
  SlideContent,
} from "@meetstack/contracts";
import { AudienceWelcomeScreen } from "../AudienceWelcomeScreen.js";
import { SlidevRenderer } from "../SlidevRenderer.js";
import { toSafeUrl } from "../safe-url.js";

interface DeckCanvasProps {
  deck: PresentationDeck;
  deckLinks: PresentationLink[];
  activeSlideIndex: number;
  currentSlide: SlideContent | undefined;
  nextSlide: SlideContent | undefined;
  previewTarget: PreviewTarget;
  onPreviewTargetChange: (target: PreviewTarget) => void;
  onSlideIndexChange: (index: number) => void;
  onOpenLinksTab: () => void;
  statusMessage: string | null;
  errorMessage: string | null;
  activeSessionCode: string | null;
}

export function DeckCanvas({
  deck,
  deckLinks,
  activeSlideIndex,
  currentSlide,
  nextSlide,
  previewTarget,
  onPreviewTargetChange,
  onSlideIndexChange,
  onOpenLinksTab,
  statusMessage,
  errorMessage,
  activeSessionCode,
}: DeckCanvasProps) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {statusMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="min-h-0 flex-1">
        <StudioPreviewFrame
          target={previewTarget}
          onTargetChange={onPreviewTargetChange}
          simulatedLabel={
            activeSessionCode
              ? `Sessão ao vivo #${activeSessionCode}`
              : `Slide ${activeSlideIndex + 1} de ${deck.slides.length}`
          }
          stageLabel="Telão"
          audienceLabel="Plateia"
          toolbar={
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                disabled={activeSlideIndex <= 0}
                onClick={() =>
                  onSlideIndexChange(Math.max(0, activeSlideIndex - 1))
                }
                aria-label="Slide anterior"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="px-1.5 font-mono text-xs text-muted-foreground">
                {activeSlideIndex + 1}/{deck.slides.length}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                disabled={activeSlideIndex >= deck.slides.length - 1}
                onClick={() =>
                  onSlideIndexChange(
                    Math.min(deck.slides.length - 1, activeSlideIndex + 1),
                  )
                }
                aria-label="Próximo slide"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          }
        >
          {previewTarget === "stage" ? (
            <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-zinc-950 text-white">
              {currentSlide?.id === "slide-0-qr" ||
              currentSlide?.showAudienceQr ? (
                <AudienceWelcomeScreen
                  title={deck.title}
                  author={deck.author}
                  status="preview"
                  compact
                  features={{ qa: true, reactions: true }}
                />
              ) : deck.source === "slidev" && currentSlide?.externalEmbedUrl ? (
                <SlidevRenderer
                  src={currentSlide.externalEmbedUrl}
                  title={currentSlide.title || deck.title}
                  currentSlide={
                    deck.slides[0]?.id === "slide-0-qr"
                      ? Math.max(1, activeSlideIndex)
                      : activeSlideIndex + 1
                  }
                  currentStep={0}
                  className="h-full w-full"
                />
              ) : currentSlide?.imageUrl ? (
                <img
                  src={currentSlide.imageUrl}
                  alt={currentSlide.title}
                  className="h-full w-full object-contain"
                />
              ) : currentSlide?.externalEmbedUrl ? (
                <iframe
                  src={toSafeUrl(currentSlide.externalEmbedUrl)}
                  title={currentSlide.title}
                  className="h-full w-full border-0"
                  sandbox="allow-scripts allow-popups allow-presentation"
                  referrerPolicy="no-referrer"
                  allowFullScreen
                />
              ) : currentSlide ? (
                <div className="flex h-full w-full flex-col justify-center p-8 sm:p-12">
                  <h2 className="mb-4 text-2xl sm:text-3xl font-bold tracking-tight">
                    {currentSlide.title}
                  </h2>
                  {currentSlide.content && (
                    <div className="prose prose-invert max-w-none text-sm sm:text-base">
                      <SlideMarkdownRenderer content={currentSlide.content} />
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-zinc-400">
                  Nenhum slide selecionado
                </p>
              )}
            </div>
          ) : (
            <div className="flex h-full flex-col justify-between gap-4 p-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Badge variant="secondary" className="text-[10px]">
                    Plateia · Slide {activeSlideIndex + 1}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">
                    {deck.author || "Apresentador"}
                  </span>
                </div>
                <h3 className="text-base font-bold text-foreground">
                  {currentSlide?.title || deck.title}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Acompanhe a apresentação, envie reações e acesse os links do
                  palestrante.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Links do Palestrante
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    {deckLinks.filter((l) => l.released).length} visível(is)
                  </span>
                </div>
                {deckLinks.filter((l) => l.released).length === 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onOpenLinksTab}
                    className="h-auto w-full rounded-xl border-dashed bg-muted/30 p-3 text-center text-[11px] text-muted-foreground hover:border-primary/50 hover:text-foreground"
                  >
                    + Configurar links (estilo Linktree) na aba Links do
                    Inspector
                  </Button>
                ) : (
                  <div className="space-y-1.5">
                    {deckLinks
                      .filter((l) => l.released)
                      .map((link) => (
                        <a
                          key={link.id}
                          href={toSafeUrl(link.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-accent"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Link2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                            <span className="truncate">{link.title}</span>
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
                        </a>
                      ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Reações rápidas
                </p>
                <div className="flex items-center justify-between gap-1 rounded-xl border border-border bg-muted/40 p-2 text-lg">
                  {["👏", "🔥", "❤️", "🤯", "💡"].map((emoji) => (
                    <span key={emoji} className="rounded-lg bg-card px-2 py-1">
                      {emoji}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-2.5 text-[11px] text-muted-foreground">
                Notas do orador nunca são exibidas na visão da plateia.
              </div>
            </div>
          )}
        </StudioPreviewFrame>
      </div>

      {nextSlide && (
        <div className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-xs">
          <span className="text-muted-foreground">
            Próximo slide ({activeSlideIndex + 2}):{" "}
            <strong className="text-foreground">{nextSlide.title}</strong>
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs"
            onClick={() => onSlideIndexChange(activeSlideIndex + 1)}
          >
            Avançar →
          </Button>
        </div>
      )}
    </div>
  );
}
