import { useState, useEffect, useCallback } from "react";
import {
  Maximize2,
  Minimize2,
  Wifi,
  WifiOff,
  QrCode,
  Clock,
  Sparkles,
} from "lucide-react";
import type {
  PresentationDeck,
  SlideContent,
  PresentationPublicState,
} from "@meetstack/contracts";
import { DEMO_PRESENTATION_DECK } from "./demo-deck.js";
import { presentationApi, connectPresentationSocket } from "./client.js";

interface StageViewProps {
  sessionCode: string;
}

interface ReactionBurst {
  id: string;
  type: string;
  emoji: string;
  x: number;
}

export function StageView({ sessionCode }: StageViewProps) {
  const [deck, setDeck] = useState<PresentationDeck>(() => {
    if (typeof window !== "undefined") {
      const cached = localStorage.getItem(
        `meetstack_stage_cache_${sessionCode}`,
      );
      if (cached) {
        try {
          return JSON.parse(cached);
        } catch {
          // ignore
        }
      }
      const savedDeck = localStorage.getItem("meetstack_saved_deck");
      if (savedDeck) {
        try {
          return JSON.parse(savedDeck);
        } catch {
          // ignore
        }
      }
    }
    return DEMO_PRESENTATION_DECK;
  });

  const [slideIndex, setSlideIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [isBlackout, setIsBlackout] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [reactions, setReactions] = useState<ReactionBurst[]>([]);

  // Pacing and timer
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Preloaded media & offline cache map
  const [resolvedImages, setResolvedImages] = useState<Record<string, string>>(
    () => {
      const initial: Record<string, string> = {};
      if (typeof window !== "undefined") {
        for (const s of deck.slides) {
          if (!s.imageUrl) continue;
          const cached = localStorage.getItem(
            `meetstack:media:${sessionCode}:${s.imageUrl}`,
          );
          if (cached) initial[s.imageUrl] = cached;
        }
      }
      return initial;
    },
  );

  // Eagerly preload slide media into offline cache
  useEffect(() => {
    if (typeof window === "undefined" || !deck) return;

    let isMounted = true;
    async function preloadMedia() {
      for (const s of deck.slides) {
        if (!s.imageUrl) continue;
        const cacheKey = `meetstack:media:${sessionCode}:${s.imageUrl}`;

        // If already cached locally, skip network fetch
        try {
          const cached = localStorage.getItem(cacheKey);
          if (cached) {
            if (isMounted) {
              setResolvedImages((prev) => ({
                ...prev,
                [s.imageUrl!]: cached,
              }));
            }
            continue;
          }
        } catch {
          // ignore localStorage error
        }

        // Fetch from S3/RustFS/Proxy and convert to base64 for persistent offline survival
        try {
          const res = await fetch(s.imageUrl);
          if (res.ok) {
            const blob = await res.blob();
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl = reader.result as string;
              try {
                localStorage.setItem(cacheKey, dataUrl);
              } catch {
                // Quota limit
              }
              if (isMounted) {
                setResolvedImages((prev) => ({
                  ...prev,
                  [s.imageUrl!]: dataUrl,
                }));
              }
            };
            reader.readAsDataURL(blob);
          }
        } catch {
          console.warn(
            "Telão offline: mídia não pôde ser pré-carregada:",
            s.imageUrl,
          );
        }
      }
    }

    preloadMedia();
    return () => {
      isMounted = false;
    };
  }, [deck, sessionCode]);

  // Save to offline cache
  useEffect(() => {
    if (typeof window !== "undefined" && deck) {
      localStorage.setItem(
        `meetstack_stage_cache_${sessionCode}`,
        JSON.stringify(deck),
      );
    }
  }, [sessionCode, deck]);

  // Load session from server
  useEffect(() => {
    let isMounted = true;

    async function loadInitial() {
      try {
        const publicState: PresentationPublicState =
          await presentationApi.getPublicSession(sessionCode);
        if (isMounted) {
          setSlideIndex(publicState.currentSlideIndex);
          setStepIndex(publicState.currentStepIndex);
          setIsBlackout(publicState.isBlackout);
          setIsConnected(true);
          if (publicState.currentSlide) {
            setDeck((prev) => {
              const updated = [...prev.slides];
              updated[publicState.currentSlideIndex] = {
                ...updated[publicState.currentSlideIndex],
                ...publicState.currentSlide,
              };
              return { ...prev, slides: updated };
            });
          }
        }

        try {
          const publicDeck = await presentationApi.getPublicDeck(sessionCode);
          if (isMounted && publicDeck && publicDeck.slides?.length > 0) {
            setDeck(publicDeck);
          }
        } catch {
          // preserve snapshot if getPublicDeck is unavailable
        }
      } catch (err) {
        console.warn(
          "Telão offline ou servidor inacessível. Usando cache local.",
          err,
        );
        setIsConnected(false);
      }

      // Fetch QR Code endpoint
      try {
        const epRes = await fetch(`/api/sessions/${sessionCode}/endpoint`);
        if (epRes.ok) {
          const epData = await epRes.json();
          if (epData.qrAvailable && epData.qrSvg && isMounted) {
            setQrSvg(epData.qrSvg);
          }
        }
      } catch {
        // offline fallback
      }
    }

    loadInitial();

    // Connect socket
    const disconnect = connectPresentationSocket(
      sessionCode,
      "stage",
      undefined,
      {
        onConnect: () => {
          setIsConnected(true);
        },
        onDisconnect: () => {
          setIsConnected(false);
        },
        onSlideChanged: (data) => {
          setSlideIndex(data.currentSlideIndex);
          setStepIndex(data.currentStepIndex);
          setIsBlackout(data.isBlackout);
        },
        onStepChanged: (data) => {
          setSlideIndex(data.currentSlideIndex);
          setStepIndex(data.currentStepIndex);
        },
        onBlackoutToggled: (data) => {
          setIsBlackout(data.isBlackout);
        },
        onReactionBurst: (data) => {
          if (data.burst && data.burst.length > 0) {
            const newBursts: ReactionBurst[] = data.burst.map((b) => ({
              id: b.id,
              type: "reaction",
              emoji: b.emoji,
              x: 10 + Math.random() * 80,
            }));
            setReactions((prev) => [...prev.slice(-30), ...newBursts]);
            setTimeout(() => {
              setReactions((prev) =>
                prev.filter((r) => !newBursts.some((nb) => nb.id === r.id)),
              );
            }, 3000);
          }
        },
        onState: (state) => {
          setSlideIndex(state.currentSlideIndex);
          setStepIndex(state.currentStepIndex);
          setIsBlackout(state.isBlackout);
        },
      },
    );

    return () => {
      isMounted = false;
      disconnect();
    };
  }, [sessionCode]);

  // Local presentation timer
  useEffect(() => {
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Local keyboard navigation (offline guaranteed!)
  const handleNext = useCallback(() => {
    const current = deck.slides[slideIndex];
    const maxSteps = current?.steps?.length || 0;

    if (maxSteps > 0 && stepIndex < maxSteps - 1) {
      setStepIndex((s) => s + 1);
    } else if (slideIndex < deck.slides.length - 1) {
      setSlideIndex((i) => i + 1);
      setStepIndex(0);
    }
  }, [deck.slides, slideIndex, stepIndex]);

  const handlePrev = useCallback(() => {
    if (stepIndex > 0) {
      setStepIndex((s) => s - 1);
    } else if (slideIndex > 0) {
      const prevSlide = deck.slides[slideIndex - 1];
      const prevSteps = prevSlide?.steps?.length || 0;
      setSlideIndex((i) => i - 1);
      setStepIndex(prevSteps > 0 ? prevSteps - 1 : 0);
    }
  }, [deck.slides, slideIndex, stepIndex]);

  const toggleBlackout = useCallback(() => {
    setIsBlackout((b) => !b);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName))
        return;

      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        handleNext();
      } else if (
        e.key === "ArrowLeft" ||
        e.key === "Backspace" ||
        e.key === "PageUp"
      ) {
        e.preventDefault();
        handlePrev();
      } else if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        toggleBlackout();
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFullscreen();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleNext, handlePrev, toggleBlackout]);

  const currentSlide: SlideContent = deck.slides[slideIndex] ||
    deck.slides[0] || {
      id: "empty",
      order: 0,
      title: "Sem slides",
      content: "Nenhum slide disponível.",
      visualType: "markdown",
      durationSeconds: 60,
      steps: [],
    };

  return (
    <div className="relative w-full min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 md:p-8 select-none overflow-hidden">
      {/* Blackout Mode Overlay */}
      {isBlackout && (
        <div className="fixed inset-0 z-50 bg-black flex items-center justify-center cursor-none">
          <div className="text-zinc-900 text-xs font-mono select-none">
            Blackout Ativo (Pressione B para restaurar)
          </div>
        </div>
      )}

      {/* Floating Reaction Bursts Container */}
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        {reactions.map((r) => (
          <div
            key={r.id}
            style={{ left: `${r.x}%` }}
            className="absolute bottom-10 text-4xl animate-bounce transition-all duration-1000 ease-out"
          >
            {r.emoji}
          </div>
        ))}
      </div>

      {/* Top Header Overlay */}
      <header className="absolute top-4 left-6 right-6 flex items-center justify-between text-xs text-slate-400 z-30">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-800 shadow-sm">
            {isConnected ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-300 font-medium text-[11px]">
                  Online (Sincronizado)
                </span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-300 font-medium text-[11px]">
                  Offline (Modo Palco Local)
                </span>
              </>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-800 font-mono text-[11px]">
            <Clock className="w-3 h-3 text-blue-400" />
            <span>
              {Math.floor(elapsedSeconds / 60)
                .toString()
                .padStart(2, "0")}
              :{(elapsedSeconds % 60).toString().padStart(2, "0")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-3 py-1 rounded-full bg-slate-900/80 border border-slate-800 text-slate-300 font-mono text-[11px]">
            Slide {slideIndex + 1} / {deck.slides.length}
          </div>

          <button
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-slate-300 border border-slate-800 transition-colors"
            title="Tela Cheia (F)"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main 16:9 Stage Canvas */}
      <main className="relative w-full max-w-6xl aspect-video bg-gradient-to-b from-slate-900/90 to-slate-950 rounded-2xl border border-slate-800 shadow-2xl p-8 md:p-14 flex flex-col justify-between overflow-hidden">
        {/* Slide Title */}
        <div className="space-y-2 border-b border-slate-800/80 pb-4">
          <div className="flex items-center gap-2 text-blue-400 text-xs font-semibold uppercase tracking-widest">
            <Sparkles className="w-4 h-4" />
            <span>{deck.title}</span>
          </div>
          <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight text-white">
            {currentSlide.title}
          </h1>
        </div>

        {/* Slide Main Content Area */}
        <div className="my-auto py-6">
          {/* Slide Media (RustFS / S3 Image with Offline Cache Support) */}
          {currentSlide.imageUrl && (
            <div className="flex justify-center items-center my-3 max-h-[46vh] overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60 shadow-lg">
              <img
                src={
                  resolvedImages[currentSlide.imageUrl] || currentSlide.imageUrl
                }
                alt={currentSlide.title}
                className="max-h-[44vh] max-w-full object-contain rounded-lg"
                loading="eager"
              />
            </div>
          )}

          {currentSlide.visualType === "quote" ? (
            <div className="border-l-4 border-blue-500 pl-6 py-2 italic text-xl md:text-2xl text-slate-200 leading-relaxed font-serif">
              {currentSlide.content}
            </div>
          ) : currentSlide.visualType === "code" ? (
            <div className="rounded-xl bg-slate-950 p-6 border border-slate-800 font-mono text-sm md:text-base text-emerald-300 overflow-x-auto shadow-inner">
              <pre>{currentSlide.content.replace(/```[a-z]*\n?/g, "")}</pre>
            </div>
          ) : (
            <div className="text-base md:text-xl text-slate-200 leading-relaxed whitespace-pre-line">
              {currentSlide.content}
            </div>
          )}

          {/* Progressive Fragment / Step Reveal */}
          {currentSlide.steps && currentSlide.steps.length > 0 && (
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {currentSlide.steps.map((st, i) => {
                const isRevealed = i <= stepIndex;
                return (
                  <div
                    key={st.id}
                    className={`p-3.5 rounded-xl border transition-all duration-300 ${
                      isRevealed
                        ? "bg-blue-950/40 border-blue-500/40 text-slate-200 opacity-100 shadow-sm"
                        : "bg-slate-900/20 border-slate-800/40 text-slate-600 opacity-30"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                        {i + 1}
                      </span>
                      <h4 className="font-semibold text-sm truncate">
                        {st.content}
                      </h4>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Stage Bottom Bar with QR Code Box */}
        <footer className="flex items-center justify-between pt-4 border-t border-slate-800/80">
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="font-medium text-slate-300">
              {deck.author || "MeetStack"}
            </span>
            <span>•</span>
            <span className="font-mono text-slate-500">
              Sessão: <strong className="text-blue-400">{sessionCode}</strong>
            </span>
          </div>

          {/* Audience Entry QR Box */}
          <div className="flex items-center gap-3 bg-slate-900/90 border border-slate-800 rounded-xl p-2 pl-3">
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold tracking-wider text-blue-400 block">
                Participe ao Vivo
              </span>
              <span className="font-mono text-xs text-slate-300">
                {sessionCode}
              </span>
            </div>

            {qrSvg ? (
              <div
                className="w-10 h-10 bg-white rounded p-0.5"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            ) : (
              <div className="w-10 h-10 bg-blue-600/20 border border-blue-500/30 rounded flex items-center justify-center text-blue-400">
                <QrCode className="w-6 h-6" />
              </div>
            )}
          </div>
        </footer>
      </main>

      {/* Helpful shortcut hint */}
      <div className="mt-3 text-[11px] text-slate-500 font-mono">
        Controles: [→ / Espaço] Avançar • [← / Backspace] Voltar • [B] Blackout
        • [F] Tela Cheia
      </div>
    </div>
  );
}
