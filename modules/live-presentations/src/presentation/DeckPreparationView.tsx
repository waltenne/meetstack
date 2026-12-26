import "./live-presentation.css";
import { useState, useEffect } from "react";
import { SlidevRenderer } from "./SlidevRenderer.js";
import { AudienceWelcomeScreen } from "./AudienceWelcomeScreen.js";
import { toSafeUrl } from "./safe-url.js";
import {
  Tv,
  Smartphone,
  QrCode,
  ExternalLink,
  Square,
  BarChart3,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  FileText,
  Sliders,
  Radio,
  MessageSquare,
  Smile,
  Link2,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
} from "lucide-react";
import type {
  PresentationDeck,
  PresentationLink,
  SlideContent,
} from "@meetstack/contracts";
import {
  presentationApi,
  type CreatePresentationSessionResult,
} from "./client.js";
import {
  AlertDialog,
  Badge,
  Button,
  Input,
  ShareSessionDialog,
  Sheet,
  SlideMarkdownRenderer,
  StudioHeader,
  StudioPreviewFrame,
  StudioShell,
  usePublicOrigin,
  type PreviewTarget,
} from "@meetstack/ui";

interface DeckPreparationViewProps {
  deck: PresentationDeck;
  onBackToLibrary: () => void;
  onDeckUpdated: (deck: PresentationDeck) => void;
  activeSession: CreatePresentationSessionResult | null;
  onSessionStarted: (session: CreatePresentationSessionResult) => void;
  onSessionEnded: () => void;
}

export function DeckPreparationView({
  deck,
  onBackToLibrary,
  onDeckUpdated,
  activeSession,
  onSessionStarted,
  onSessionEnded,
}: DeckPreparationViewProps) {
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isStarting, setIsStarting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget>("stage");
  const [inspectorTab, setInspectorTab] = useState<
    "slide" | "links" | "playback" | "live"
  >("slide");

  // Speaker custom links (Linktree-style)
  const [newLinkTitle, setNewLinkTitle] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [newLinkReleased, setNewLinkReleased] = useState(true);
  const [linkError, setLinkError] = useState<string | null>(null);

  const [showShareModal, setShowShareModal] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [showMetricsSheet, setShowMetricsSheet] = useState(false);
  const [sessionMetrics, setSessionMetrics] = useState<{
    totalReactions?: number;
    audienceCount?: number;
    elapsedSeconds?: number;
  } | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(false);

  const isExternal =
    (deck.source === "google_slides" || deck.source === "canva") &&
    (!deck.offlineReady ||
      deck.slides.some(
        (s) => s.visualType === "embed" || !!s.externalEmbedUrl,
      ));
  const currentSlide: SlideContent | undefined = deck.slides[activeSlideIndex];
  const nextSlide: SlideContent | undefined = deck.slides[activeSlideIndex + 1];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        setActiveSlideIndex((i) => Math.min(deck.slides.length - 1, i + 1));
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        setActiveSlideIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deck.slides.length]);

  const prepareOfflineCache = async (targetDeck: PresentationDeck) => {
    if (typeof window === "undefined" || !("caches" in window)) return;
    try {
      const cache = await caches.open("meetstack-slides-v1");
      const urls = targetDeck.slides
        .map((s) => s.imageUrl)
        .filter(Boolean) as string[];
      for (const u of urls) {
        await cache.add(u).catch(() => {});
      }
    } catch {
      /* ignore */
    }
  };

  const handleStartSession = async () => {
    setIsStarting(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const result = await presentationApi.createSession(deck);
      if (typeof window !== "undefined") {
        localStorage.setItem(
          "meetstack_active_session",
          JSON.stringify(result),
        );
        localStorage.setItem(
          `meetstack_stage_cache_${result.code}`,
          JSON.stringify(deck),
        );
        localStorage.setItem(
          `meetstack_host_token_${result.code}`,
          result.hostToken,
        );
      }
      await prepareOfflineCache(deck);
      onSessionStarted(result);
      setInspectorTab("live");
      setStatusMessage(
        `Sessão ${result.code} iniciada! Telão, Controle do Palestrante e QR da Plateia prontos.`,
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(`Erro ao iniciar sessão: ${msg}`);
    } finally {
      setIsStarting(false);
    }
  };

  const handleConfirmEndSession = async () => {
    if (!activeSession) return;
    setIsEnding(true);
    try {
      await presentationApi.finishSession(
        activeSession.code,
        activeSession.hostToken,
      );
    } catch {
      /* offline fallback cleanup */
    }
    if (typeof BroadcastChannel !== "undefined") {
      try {
        const ch = new BroadcastChannel(`meetstack_deck_${activeSession.code}`);
        ch.postMessage({ type: "ended", code: activeSession.code });
        ch.close();
      } catch {
        /* ignore */
      }
    }
    if (typeof window !== "undefined") {
      localStorage.removeItem("meetstack_active_session");
    }
    setIsEnding(false);
    setShowEndModal(false);
    onSessionEnded();
    setStatusMessage("Sessão finalizada com sucesso.");
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleOpenMetrics = async () => {
    if (!activeSession) return;
    setLoadingMetrics(true);
    setShowMetricsSheet(true);
    try {
      const data = await presentationApi.getMetrics(activeSession.code);
      setSessionMetrics(
        data as {
          totalReactions?: number;
          audienceCount?: number;
          elapsedSeconds?: number;
        },
      );
    } catch {
      /* ignore */
    } finally {
      setLoadingMetrics(false);
    }
  };

  const handleUpdateSlideField = (field: keyof SlideContent, val: unknown) => {
    if (!currentSlide) return;
    const updatedSlides = [...deck.slides];
    updatedSlides[activeSlideIndex] = {
      ...currentSlide,
      [field]: val,
    };
    onDeckUpdated({
      ...deck,
      slides: updatedSlides,
      updatedAt: new Date().toISOString(),
    });
  };

  const deckLinks: PresentationLink[] = deck.links ?? [];

  const updateDeckLinks = (nextLinks: PresentationLink[]) => {
    onDeckUpdated({
      ...deck,
      links: nextLinks,
      updatedAt: new Date().toISOString(),
    });
    if (activeSession) {
      void presentationApi
        .syncLinks(activeSession.code, activeSession.hostToken, nextLinks)
        .catch(() => {
          /* ignore offline sync error */
        });
      if (typeof BroadcastChannel !== "undefined") {
        try {
          const ch = new BroadcastChannel(
            `meetstack_deck_${activeSession.code}`,
          );
          ch.postMessage({
            type: "links",
            activeLinks: nextLinks.filter((l) => l.released),
          });
          ch.close();
        } catch {
          /* ignore */
        }
      }
    }
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    const title = newLinkTitle.trim();
    let url = newLinkUrl.trim();
    if (!title) {
      setLinkError("Informe um título para o link.");
      return;
    }
    if (!url) {
      setLinkError("Informe a URL de destino.");
      return;
    }
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        setLinkError("Apenas URLs http:// ou https:// são permitidas.");
        return;
      }
      if (parsed.username || parsed.password) {
        setLinkError("URLs com credenciais embutidas não são permitidas.");
        return;
      }
    } catch {
      setLinkError("URL inválida. Ex.: https://linkedin.com/in/seuperfil");
      return;
    }

    const created: PresentationLink = {
      id: `link_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      url,
      released: newLinkReleased,
      releasedAt: newLinkReleased ? new Date().toISOString() : undefined,
    };
    updateDeckLinks([...deckLinks, created]);
    setNewLinkTitle("");
    setNewLinkUrl("");
    setNewLinkReleased(true);
  };

  const handleToggleLinkReleased = (linkId: string) => {
    updateDeckLinks(
      deckLinks.map((l) =>
        l.id === linkId
          ? {
              ...l,
              released: !l.released,
              releasedAt: !l.released ? new Date().toISOString() : undefined,
            }
          : l,
      ),
    );
  };

  const handleMoveLink = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= deckLinks.length) return;
    const copy = [...deckLinks];
    const [moved] = copy.splice(index, 1);
    if (!moved) return;
    copy.splice(target, 0, moved);
    updateDeckLinks(copy);
  };

  const handleRemoveLink = (linkId: string) => {
    updateDeckLinks(deckLinks.filter((l) => l.id !== linkId));
  };

  const { origin: publicOrigin } = usePublicOrigin();
  const localOrigin =
    typeof window !== "undefined" ? window.location.origin : "";
  const joinUrl = activeSession
    ? `${publicOrigin || localOrigin}/session/${activeSession.code}`
    : "";
  const stageUrl = activeSession
    ? `${localOrigin}/stage/${activeSession.code}`
    : "";
  const remoteUrl = activeSession
    ? `${localOrigin}/remote/${activeSession.code}`
    : "";

  const sidebarContent = (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{deck.slides.length} slides</span>
        <span className="font-mono">
          {activeSlideIndex + 1}/{deck.slides.length}
        </span>
      </div>
      <div className="space-y-1.5">
        {deck.slides.map((slide, idx) => {
          const active = idx === activeSlideIndex;
          return (
            <button
              key={slide.id}
              type="button"
              onClick={() => setActiveSlideIndex(idx)}
              className={`w-full rounded-lg border p-2 text-left transition-colors ${
                active
                  ? "border-primary bg-primary/10"
                  : "border-border bg-background hover:border-primary/40"
              }`}
            >
              <div className="flex items-center gap-2">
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
            </button>
          );
        })}
      </div>
    </div>
  );

  const canvasContent = (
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
          onTargetChange={setPreviewTarget}
          simulatedLabel={
            activeSession
              ? `Sessão ao vivo #${activeSession.code}`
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
                onClick={() => setActiveSlideIndex((i) => Math.max(0, i - 1))}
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
                  setActiveSlideIndex((i) =>
                    Math.min(deck.slides.length - 1, i + 1),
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

              {/* Linktree-style Speaker Links Preview */}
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
                  <button
                    type="button"
                    onClick={() => setInspectorTab("links")}
                    className="w-full rounded-xl border border-dashed border-border bg-muted/30 p-3 text-center text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                  >
                    + Configurar links (estilo Linktree) na aba Links do
                    Inspector
                  </button>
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

      {/* Next Slide Strip */}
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
            onClick={() => setActiveSlideIndex((i) => i + 1)}
          >
            Avançar →
          </Button>
        </div>
      )}
    </div>
  );

  const inspectorContent = (
    <div className="space-y-4">
      <div className="grid grid-cols-4 rounded-lg border border-border bg-muted/40 p-0.5 text-[11px]">
        {[
          { id: "slide", label: "Slide", icon: FileText },
          {
            id: "links",
            label:
              deckLinks.length > 0 ? `Links (${deckLinks.length})` : "Links",
            icon: Link2,
          },
          { id: "playback", label: "Opções", icon: Sliders },
          { id: "live", label: "Ao vivo", icon: Radio },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = inspectorTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setInspectorTab(
                  tab.id as "slide" | "links" | "playback" | "live",
                )
              }
              className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 font-medium transition-colors ${
                active
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {inspectorTab === "slide" && currentSlide && (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              Título do slide
            </label>
            <Input
              value={currentSlide.title}
              onChange={(e) => handleUpdateSlideField("title", e.target.value)}
            />
          </div>

          {!currentSlide.imageUrl && !currentSlide.externalEmbedUrl && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Conteúdo (Markdown)
              </label>
              <textarea
                rows={5}
                value={currentSlide.content ?? ""}
                onChange={(e) =>
                  handleUpdateSlideField("content", e.target.value)
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              Notas do orador (privadas)
            </label>
            <textarea
              rows={5}
              value={currentSlide.notes ?? ""}
              onChange={(e) => handleUpdateSlideField("notes", e.target.value)}
              placeholder="Anotações visíveis apenas no Controle do Palestrante..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>
      )}

      {inspectorTab === "links" && (
        <div
          className="space-y-4 text-xs"
          data-testid="presentation-links-panel"
        >
          <div className="space-y-1">
            <h3 className="font-semibold text-foreground">
              Links do Palestrante (estilo Linktree)
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Adicione redes sociais, repositórios, formulários ou materiais
              para a plateia acessar pelo celular.
            </p>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "LinkedIn", url: "https://linkedin.com/in/" },
              { label: "GitHub", url: "https://github.com/" },
              { label: "Instagram", url: "https://instagram.com/" },
              { label: "Slides / Material", url: "https://" },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setNewLinkTitle(preset.label);
                  setNewLinkUrl(preset.url);
                }}
                className="rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
              >
                + {preset.label}
              </button>
            ))}
          </div>

          {/* Add Link Form */}
          <form
            onSubmit={handleAddLink}
            className="space-y-2.5 rounded-xl border border-border bg-muted/20 p-3"
          >
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-foreground">
                Título do botão
              </label>
              <Input
                value={newLinkTitle}
                onChange={(e) => setNewLinkTitle(e.target.value)}
                placeholder="Ex.: Meu LinkedIn, Repositório GitHub..."
                className="h-8 text-xs"
                data-testid="speaker-link-title-input"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-foreground">
                URL de destino
              </label>
              <Input
                value={newLinkUrl}
                onChange={(e) => setNewLinkUrl(e.target.value)}
                placeholder="https://..."
                className="h-8 text-xs"
                data-testid="speaker-link-url-input"
              />
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-2 pt-0.5 text-[11px] text-foreground">
              <span>Visível na plateia desde o início</span>
              <input
                type="checkbox"
                checked={newLinkReleased}
                onChange={(e) => setNewLinkReleased(e.target.checked)}
                className="accent-primary"
              />
            </label>
            {linkError && (
              <p className="text-[11px] text-destructive">{linkError}</p>
            )}
            <Button
              type="submit"
              size="sm"
              className="w-full gap-1.5"
              data-testid="speaker-link-add-btn"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar link
            </Button>
          </form>

          {/* Configured Links List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Links configurados ({deckLinks.length})</span>
              <button
                type="button"
                onClick={() => setPreviewTarget("audience")}
                className="text-primary hover:underline"
              >
                Ver na Plateia →
              </button>
            </div>

            {deckLinks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-4 text-center text-[11px] text-muted-foreground">
                Nenhum link configurado ainda.
              </div>
            ) : (
              <div className="space-y-1.5">
                {deckLinks.map((link, idx) => (
                  <div
                    key={link.id}
                    className="space-y-1.5 rounded-xl border border-border bg-background p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-foreground">
                          {link.title}
                        </p>
                        <p className="truncate font-mono text-[10px] text-muted-foreground">
                          {link.url}
                        </p>
                      </div>
                      <Badge
                        variant={link.released ? "default" : "secondary"}
                        className="shrink-0 text-[10px]"
                      >
                        {link.released ? "Visível" : "Sob demanda"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between border-t border-border/60 pt-1.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleLinkReleased(link.id)}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
                          title={
                            link.released
                              ? "Ocultar até liberação manual"
                              : "Tornar visível desde o início"
                          }
                        >
                          {link.released ? (
                            <Eye className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <EyeOff className="h-3 w-3" />
                          )}
                          <span>{link.released ? "Visível" : "Oculto"}</span>
                        </button>
                        <a
                          href={toSafeUrl(link.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                          title="Testar link"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveLink(idx, -1)}
                          className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                          title="Mover para cima"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === deckLinks.length - 1}
                          onClick={() => handleMoveLink(idx, 1)}
                          className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                          title="Mover para baixo"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveLink(link.id)}
                          className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          title="Remover link"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {inspectorTab === "playback" && (
        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-foreground">
              Título da apresentação
            </label>
            <Input
              value={deck.title}
              onChange={(e) =>
                onDeckUpdated({
                  ...deck,
                  title: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-foreground">
              Duração alvo (minutos)
            </label>
            <Input
              type="number"
              min={1}
              max={240}
              value={deck.targetDurationMinutes ?? 20}
              onChange={(e) =>
                onDeckUpdated({
                  ...deck,
                  targetDurationMinutes: Number(e.target.value) || 20,
                  updatedAt: new Date().toISOString(),
                })
              }
            />
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <Smile className="h-3.5 w-3.5 text-primary" />
                Reações da plateia
              </span>
              <Badge variant="secondary" className="text-[10px]">
                Ativo
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <MessageSquare className="h-3.5 w-3.5 text-primary" />
                Perguntas ao vivo
              </span>
              <Badge variant="secondary" className="text-[10px]">
                Ativo
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <Clock className="h-3.5 w-3.5 text-primary" />
                Modo Offline-First
              </span>
              <Badge variant="secondary" className="text-[10px]">
                {isExternal ? "Externo" : "Pronto"}
              </Badge>
            </div>
          </div>
        </div>
      )}

      {inspectorTab === "live" && (
        <div className="space-y-3 text-xs">
          {activeSession ? (
            <>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1">
                <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Sessão ao vivo ativa
                </p>
                <p className="font-mono text-lg font-bold text-foreground">
                  {activeSession.code}
                </p>
              </div>
              <Button
                size="sm"
                className="w-full gap-1.5"
                onClick={() =>
                  window.open(remoteUrl, "_blank", "noopener,noreferrer")
                }
              >
                <Smartphone className="h-3.5 w-3.5" />
                Abrir Controle do Palestrante
                <ExternalLink className="h-3 w-3 opacity-70" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="w-full gap-1.5"
                onClick={() =>
                  window.open(stageUrl, "_blank", "noopener,noreferrer")
                }
              >
                <Tv className="h-3.5 w-3.5" />
                Abrir Telão Fullscreen
                <ExternalLink className="h-3 w-3 opacity-70" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="w-full gap-1.5"
                onClick={() => setShowShareModal(true)}
              >
                <QrCode className="h-3.5 w-3.5" />
                QR Code da Plateia
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="w-full gap-1.5"
                onClick={() => void handleOpenMetrics()}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Indicadores da Sessão
              </Button>
              <Button
                size="sm"
                variant="destructive"
                className="w-full gap-1.5"
                onClick={() => setShowEndModal(true)}
              >
                <Square className="h-3 w-3 fill-current" />
                Encerrar Sessão
              </Button>
            </>
          ) : (
            <div className="rounded-xl border border-border bg-muted/30 p-4 text-center space-y-3">
              <p className="text-muted-foreground">
                Inicie uma sessão ao vivo para liberar o Telão, Controle do
                Palestrante e QR Code da plateia.
              </p>
              <Button
                size="sm"
                className="w-full"
                disabled={isStarting}
                onClick={() => void handleStartSession()}
              >
                {isStarting ? "Iniciando..." : "Iniciar Sessão ao Vivo"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <StudioShell
        sidebarTitle="Slides"
        inspectorTitle="Inspector"
        header={
          <StudioHeader
            title={deck.title}
            subtitle={`Presentation Studio · ${deck.slides.length} slides`}
            statusLabel={
              activeSession
                ? `Ao vivo #${activeSession.code}`
                : isExternal
                  ? "Externo"
                  : "Offline-Ready"
            }
            onBack={onBackToLibrary}
            backLabel="Biblioteca"
            onRunSession={
              activeSession
                ? () => window.open(remoteUrl, "_blank", "noopener,noreferrer")
                : () => void handleStartSession()
            }
            runSessionLabel={
              activeSession
                ? "Controle do Palestrante"
                : isStarting
                  ? "Iniciando..."
                  : "Iniciar sessão"
            }
            extraActions={
              activeSession ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowShareModal(true)}
                    className="gap-1.5"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">QR Code</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      window.open(stageUrl, "_blank", "noopener,noreferrer")
                    }
                    className="gap-1.5"
                  >
                    <Tv className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Telão</span>
                  </Button>
                </>
              ) : undefined
            }
          />
        }
        sidebar={sidebarContent}
        canvas={canvasContent}
        inspector={inspectorContent}
        footer={
          <>
            <span>
              Slide {activeSlideIndex + 1} de {deck.slides.length} · Alvo:{" "}
              {deck.targetDurationMinutes ?? 20} min
            </span>
            <span>
              {isExternal ? "Player externo" : "Cache offline pronto"}
            </span>
          </>
        }
      />

      {activeSession && (
        <ShareSessionDialog
          open={showShareModal}
          onOpenChange={setShowShareModal}
          title="Conectar Plateia"
          sessionCode={activeSession.code}
          joinUrl={joinUrl}
          stageUrl={stageUrl}
        />
      )}

      <AlertDialog
        open={showEndModal}
        onOpenChange={setShowEndModal}
        title="Encerrar apresentação ao vivo?"
        description="O telão e os dispositivos conectados deixarão de receber atualizações desta sessão."
        confirmLabel="Encerrar sessão"
        variant="danger"
        loading={isEnding}
        onConfirm={handleConfirmEndSession}
      />

      <Sheet
        open={showMetricsSheet}
        onOpenChange={setShowMetricsSheet}
        title="Indicadores da Audiência"
        description={
          activeSession ? `Sessão #${activeSession.code}` : undefined
        }
        size="sm"
      >
        {loadingMetrics ? (
          <p className="text-sm text-muted-foreground">
            Carregando métricas...
          </p>
        ) : sessionMetrics ? (
          <div className="space-y-3 text-sm">
            <div className="rounded-xl border border-border bg-background p-3">
              <p className="text-xs text-muted-foreground">Participantes</p>
              <p className="text-2xl font-bold tabular-nums">
                {sessionMetrics.audienceCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background p-3">
              <p className="text-xs text-muted-foreground">Total de reações</p>
              <p className="text-2xl font-bold tabular-nums">
                {sessionMetrics.totalReactions ?? 0}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhuma métrica disponível ainda.
          </p>
        )}
      </Sheet>
    </>
  );
}
