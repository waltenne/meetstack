import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Maximize2, Minimize2, Wifi, WifiOff, Sparkles } from "lucide-react";
import type {
  PresentationDeck,
  SlideContent,
  PresentationPublicState,
  PresentationPointerData,
} from "@meetstack/contracts";
import { DEMO_PRESENTATION_DECK } from "./demo-deck.js";
import { presentationApi, connectPresentationSocket } from "./client.js";
import { SlideMarkdownRenderer } from "@meetstack/ui";

interface StageViewProps {
  sessionCode: string;
}

interface ReactionBurst {
  id: string;
  emoji: string;
  x: number;
}

type Pointer = {
  x: number;
  y: number;
  mode: "laser" | "spot";
  off: boolean;
  taps: number;
};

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
          /* ignore */
        }
      }
      const savedDeck = localStorage.getItem("meetstack_saved_deck");
      if (savedDeck) {
        try {
          return JSON.parse(savedDeck);
        } catch {
          /* ignore */
        }
      }
    }
    return DEMO_PRESENTATION_DECK;
  });

  const { t } = useTranslation(["presentations", "common"]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [isBlackout, setIsBlackout] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [overview, setOverview] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [poll, setPoll] = useState<{
    id: number;
    open: boolean;
    up: number;
    down: number;
  }>({ id: 0, open: false, up: 0, down: 0 });
  const [share, setShare] = useState<{ on: boolean; v: number }>({
    on: false,
    v: 0,
  });
  const [bot, setBot] = useState<{ on: boolean }>({ on: false });
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [reactions, setReactions] = useState<ReactionBurst[]>([]);
  const [pointer, setPointer] = useState<Pointer | null>(null);
  const pointerOffTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const [scale, setScale] = useState(1);
  const [idle, setIdle] = useState(false);
  const [totalSlides, setTotalSlides] = useState<number>(deck.slides.length);
  const stageRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<any>(null);

  useEffect(() => {
    if (deck?.slides?.length) {
      setTotalSlides(deck.slides.length);
    }
  }, [deck?.slides?.length]);

  // Refs for callbacks to prevent stale closures
  const slideIndexRef = useRef(slideIndex);
  slideIndexRef.current = slideIndex;
  const stepIndexRef = useRef(stepIndex);
  stepIndexRef.current = stepIndex;
  const deckRef = useRef(deck);
  deckRef.current = deck;

  // BroadcastChannel for instant local multi-window sync (talkinloop behavior)
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(`meetstack_deck_${sessionCode}`);
    channel.current = ch;
    ch.onmessage = (
      e: MessageEvent<{
        type?: string;
        index?: number;
        step?: number;
        on?: boolean;
        pointer?: PresentationPointerData;
      }>,
    ) => {
      if (e.data?.type === "go") {
        setSlideIndex(e.data.index ?? 0);
        setStepIndex(e.data.step ?? 0);
      } else if (e.data?.type === "black") {
        setIsBlackout(Boolean(e.data.on));
      } else if (e.data?.type === "pointer" && e.data.pointer) {
        handlePointerEvent(e.data.pointer);
      }
    };
    return () => ch.close();
  }, [sessionCode]);

  // Mathematical 1600x900 viewport scaling (exact talkinloop algorithm with margin)
  useEffect(() => {
    const fit = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setScale(Math.min((w - 32) / 1600, (h - 32) / 900));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // Idle cursor hide (talkinloop behavior)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 2500);
    };
    wake();
    window.addEventListener("mousemove", wake);
    return () => {
      window.removeEventListener("mousemove", wake);
      clearTimeout(t);
    };
  }, []);

  const handlePointerEvent = useCallback((pData: PresentationPointerData) => {
    clearTimeout(pointerOffTimer.current);
    if ("off" in pData && pData.off) {
      setPointer((prev) => (prev ? { ...prev, off: true } : null));
      pointerOffTimer.current = setTimeout(() => setPointer(null), 1000);
    } else if ("x" in pData) {
      setPointer((prev) => ({
        x: pData.x,
        y: pData.y,
        mode: pData.mode || "laser",
        off: false,
        taps: (prev?.taps ?? 0) + (pData.tap ? 1 : 0),
      }));
      // Auto fade pointer after 4s without update
      pointerOffTimer.current = setTimeout(() => {
        setPointer((prev) => (prev ? { ...prev, off: true } : null));
        setTimeout(() => setPointer(null), 1000);
      }, 4000);
    }
  }, []);

  // Save to offline cache
  useEffect(() => {
    if (typeof window !== "undefined" && deck) {
      localStorage.setItem(
        `meetstack_stage_cache_${sessionCode}`,
        JSON.stringify(deck),
      );
    }
  }, [sessionCode, deck]);

  // Load session from server & connect socket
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
          if (publicState.totalSlides) {
            setTotalSlides(publicState.totalSlides);
          }
          if (publicState.currentSlide) {
            setDeck((d) => {
              const updatedSlides = [...d.slides];
              const idx = publicState.currentSlideIndex ?? 0;
              if (updatedSlides[idx]) {
                updatedSlides[idx] = {
                  ...updatedSlides[idx],
                  ...publicState.currentSlide,
                };
              } else {
                updatedSlides[idx] = publicState.currentSlide!;
              }
              return { ...d, slides: updatedSlides };
            });
          }
          setIsConnected(true);
        }

        try {
          const publicDeck = await presentationApi.getPublicDeck(sessionCode);
          if (isMounted && publicDeck && publicDeck.slides?.length > 0) {
            setDeck(publicDeck);
          }
        } catch {
          /* ignore */
        }
      } catch {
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
        /* ignore */
      }
    }

    loadInitial();

    const disconnect = connectPresentationSocket(
      sessionCode,
      "stage",
      undefined,
      {
        onConnect: () => setIsConnected(true),
        onDisconnect: () => setIsConnected(false),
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
        onPollUpdated: (data) => {
          if (data.poll) setPoll(data.poll);
        },
        onShareUpdated: (data) => {
          if (data.share) setShare(data.share);
        },
        onBotToggled: (data) => {
          if (data.bot) setBot(data.bot);
        },
        onPointer: (pData) => {
          handlePointerEvent(pData);
        },
        onRemoteKey: (keyData) => {
          if (
            keyData.key === "ArrowRight" ||
            keyData.key === " " ||
            keyData.key === "ArrowDown" ||
            keyData.key === "PageDown"
          ) {
            handleNext();
          } else if (
            keyData.key === "ArrowLeft" ||
            keyData.key === "ArrowUp" ||
            keyData.key === "PageUp"
          ) {
            handlePrev();
          } else if (keyData.key === "b") {
            setIsBlackout((b) => !b);
          } else if (keyData.key === "f") {
            toggleFullscreen();
          } else if (keyData.key === "Home") {
            jumpToSlide(0);
          } else if (keyData.key === "End") {
            jumpToSlide(deckRef.current.slides.length - 1);
          }
        },
        onReactionBurst: (data) => {
          if (data.burst && data.burst.length > 0) {
            const newBursts: ReactionBurst[] = data.burst.map((b) => ({
              id: b.id + Math.random(),
              emoji: b.emoji,
              x: 8 + Math.random() * 84,
            }));
            setReactions((prev) => [...prev.slice(-30), ...newBursts]);
            setTimeout(() => {
              setReactions((prev) =>
                prev.filter((r) => !newBursts.some((nb) => nb.id === r.id)),
              );
            }, 4500);
          }
        },
        onState: (state) => {
          setSlideIndex(state.currentSlideIndex);
          setStepIndex(state.currentStepIndex);
          setIsBlackout(state.isBlackout);
          if (state.poll) setPoll(state.poll);
          if (state.share) setShare(state.share);
          if (state.bot) setBot(state.bot);
        },
      },
    );
    socketRef.current = disconnect;

    return () => {
      isMounted = false;
      disconnect();
    };
  }, [sessionCode, handlePointerEvent]);

  // Local keyboard navigation (offline guaranteed!)
  const handleNext = useCallback(() => {
    const curDeck = deckRef.current;
    const curSlide = slideIndexRef.current;
    const curStep = stepIndexRef.current;
    const current = curDeck.slides[curSlide];
    const maxSteps = current?.steps?.length || 0;
    let nextSlide = curSlide;
    let nextStep = curStep;

    if (maxSteps > 0 && curStep < maxSteps - 1) {
      nextStep = curStep + 1;
    } else if (curSlide < curDeck.slides.length - 1) {
      nextSlide = curSlide + 1;
      nextStep = 0;
    }

    setSlideIndex(nextSlide);
    setStepIndex(nextStep);
    channel.current?.postMessage({
      type: "go",
      index: nextSlide,
      step: nextStep,
    });
  }, []);

  const handlePrev = useCallback(() => {
    const curDeck = deckRef.current;
    const curSlide = slideIndexRef.current;
    const curStep = stepIndexRef.current;
    let nextSlide = curSlide;
    let nextStep = curStep;

    if (curStep > 0) {
      nextStep = curStep - 1;
    } else if (curSlide > 0) {
      nextSlide = curSlide - 1;
      const prevSlide = curDeck.slides[nextSlide];
      nextStep = (prevSlide?.steps?.length || 1) - 1;
    }

    setSlideIndex(nextSlide);
    setStepIndex(nextStep);
    channel.current?.postMessage({
      type: "go",
      index: nextSlide,
      step: nextStep,
    });
  }, []);

  const jumpToSlide = useCallback((index: number) => {
    const curDeck = deckRef.current;
    const target = Math.min(Math.max(0, index), curDeck.slides.length - 1);
    setSlideIndex(target);
    setStepIndex(0);
    channel.current?.postMessage({
      type: "go",
      index: target,
      step: 0,
    });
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

  // Word-by-word reveal effect (talkinloop splitWords parity)
  useEffect(() => {
    const root = stageRef.current;
    if (!root) return;
    const wordsSelector = "h1, h2, .big, .quote";
    root.querySelectorAll<HTMLElement>(wordsSelector).forEach((el) => {
      if (el.dataset.split) return;
      el.dataset.split = "1";
      let i = 0;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const texts: Text[] = [];
      while (walker.nextNode()) texts.push(walker.currentNode as Text);
      texts.forEach((t) => {
        const frag = document.createDocumentFragment();
        (t.textContent ?? "").split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.append(part);
            return;
          }
          const w = document.createElement("span");
          w.className = "inline-block transition-opacity duration-300";
          w.style.animation = `wordReveal 0.4s cubic-bezier(0.16, 1, 0.3, 1) ${i * 35}ms both`;
          i++;
          w.textContent = part;
          frag.append(w);
        });
        t.replaceWith(frag);
      });
    });
  }, [slideIndex, stepIndex]);

  // Screen share capture loop when share.on is active (talkinloop /tela.jpg parity)
  useEffect(() => {
    if (!share.on || isBlackout) return;
    const timer = setTimeout(async () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 1600;
        canvas.height = 900;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#111513";
          ctx.fillRect(0, 0, 1600, 900);
          const current = deckRef.current.slides[slideIndexRef.current];
          if (current) {
            ctx.fillStyle = "#A8C5AE";
            ctx.font = "bold 24px sans-serif";
            ctx.fillText(deckRef.current.title || "MeetStack Live", 80, 120);

            ctx.fillStyle = "#F1F3EE";
            ctx.font = "bold 56px sans-serif";
            ctx.fillText(current.title, 80, 220);

            ctx.fillStyle = "#A1AAA2";
            ctx.font = "28px sans-serif";
            const lines = (current.content || "").split("\n").slice(0, 8);
            lines.forEach((l, idx) => {
              ctx.fillText(l.replace(/^[#*-\s]+/, ""), 80, 320 + idx * 45);
            });
          }
          const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
          fetch(`/api/presentations/${sessionCode}/shot`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ data: dataUrl }),
          }).catch(() => {});
        }
      } catch {
        /* ignore */
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [share.on, slideIndex, stepIndex, isBlackout, sessionCode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName))
        return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      switch (e.key) {
        case "ArrowRight":
        case "ArrowDown":
        case " ":
        case "PageDown":
        case "Enter":
          e.preventDefault();
          handleNext();
          break;
        case "ArrowLeft":
        case "ArrowUp":
        case "PageUp":
        case "Backspace":
          e.preventDefault();
          handlePrev();
          break;
        case "Home":
          e.preventDefault();
          jumpToSlide(0);
          break;
        case "End":
          e.preventDefault();
          jumpToSlide(deckRef.current.slides.length - 1);
          break;
        case "n":
        case "N":
          e.preventDefault();
          setShowNotes((v) => !v);
          break;
        case "o":
        case "O":
          e.preventDefault();
          setOverview((v) => !v);
          break;
        case "Escape":
          e.preventDefault();
          setOverview(false);
          setIsBlackout(false);
          break;
        case "b":
        case "B":
        case ".":
          e.preventDefault();
          setIsBlackout((b) => {
            const next = !b;
            channel.current?.postMessage({ type: "black", on: next });
            return next;
          });
          break;
        case "f":
        case "F":
          e.preventDefault();
          toggleFullscreen();
          break;
        case "t":
        case "T": {
          e.preventDefault();
          const doc = document.documentElement;
          doc.dataset.theme = doc.dataset.theme === "light" ? "" : "light";
          break;
        }
        case "p":
        case "P": {
          e.preventDefault();
          socketRef.current?.sendPollToggle?.(!poll.open);
          break;
        }
        case "l":
        case "L": {
          e.preventDefault();
          socketRef.current?.sendBotToggle?.(!bot.on);
          break;
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleNext, handlePrev, jumpToSlide, poll.open, bot.on]);

  const currentSlide: SlideContent = deck.slides[slideIndex] ||
    deck.slides[0] || {
      id: "empty",
      order: 0,
      title: "Apresentação MeetStack",
      content: "Nenhum slide disponível.",
      visualType: "markdown",
      steps: [],
    };

  const publicAudienceUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/session/${sessionCode}`;

  return (
    <div
      className={`absolute inset-0 overflow-hidden bg-[#111513] text-[#F1F3EE] select-none ${
        idle ? "cursor-none" : ""
      }`}
      style={{
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Blackout Mode Overlay (talkinloop style) */}
      {isBlackout && (
        <div className="fixed inset-0 z-50 bg-black flex items-center justify-center cursor-none">
          <div className="text-zinc-500 text-sm font-mono tracking-widest uppercase select-none">
            {t("presentations:blackoutNotice", "Pausa / Blackout Ativo (Pressione B para restaurar)")}
          </div>
        </div>
      )}

      {/* Floating Reaction Bursts Container (talkinloop style animation) */}
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        {reactions.map((r) => (
          <div
            key={r.id}
            style={{
              left: `${r.x}%`,
              bottom: "70px",
              animation: "floatUp 4s cubic-bezier(0.2, 0.7, 0.3, 1) forwards",
              filter: "drop-shadow(0 4px 12px rgba(0,0,0,0.5))",
            }}
            className="absolute text-5xl"
          >
            {r.emoji}
          </div>
        ))}
      </div>

      {/* Discrete Top Chrome Status */}
      <header className="absolute top-4 left-6 right-6 flex items-center justify-between text-xs text-zinc-500 z-30 pointer-events-auto">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-900/80 border border-zinc-800">
            {isConnected ? (
              <>
                <Wifi className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-400 font-medium text-[11px]">
                  Online
                </span>
              </>
            ) : (
              <>
                <WifiOff className="w-3 h-3 text-amber-400" />
                <span className="text-amber-400 font-medium text-[11px]">
                  Palco Local
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block text-[11px] text-zinc-400 font-mono">
            {t(
              "presentations:controlsHelp",
              "Controles: [→ / Espaço] Avançar · [←] Voltar · [B] Blackout · [F] Tela Cheia",
            )}
          </div>
          <div className="px-3 py-1 rounded-full bg-zinc-900/80 border border-zinc-800 text-zinc-400 font-mono text-[11px]">
            {t("presentations:slideCounter", {
              current: slideIndex + 1,
              total: totalSlides,
            })}
          </div>
          <button
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 border border-zinc-800"
            title="Tela Cheia (F)"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* Main 1600x900 Math Scaled Viewport Container (exact talkinloop algorithm) */}
      <main
        ref={stageRef}
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: "1600px",
          height: "900px",
          marginLeft: "-800px",
          marginTop: "-450px",
          transform: `scale(${scale})`,
          transformOrigin: "center",
          overflow: "hidden",
        }}
        className="flex flex-col justify-between p-16 bg-[#111513] relative select-none"
      >
        {/* Live Poll Overlay Bar (talkinloop style) */}
        {poll.open && (
          <div className="absolute top-8 left-1/2 -translate-x-1/2 z-40 bg-[#1D2420]/95 backdrop-blur-md px-6 py-2.5 rounded-full border border-[#334139] shadow-2xl flex items-center gap-4 text-sm font-medium">
            <span className="text-xl">👍</span>
            <span className="font-bold text-[#A8C5AE]">{poll.up}</span>
            <div className="w-48 h-2.5 bg-[#111513] rounded-full overflow-hidden border border-[#334139]/50">
              <div
                className="h-full bg-[#A8C5AE] transition-all duration-300"
                style={{
                  width: `${
                    poll.up + poll.down
                      ? Math.round((poll.up / (poll.up + poll.down)) * 100)
                      : 50
                  }%`,
                }}
              />
            </div>
            <span className="font-bold text-[#D4A18A]">{poll.down}</span>
            <span className="text-xl">👎</span>
          </div>
        )}
        {/* Laser Pointer / Spotlight Layer inside 1600x900 canvas (talkinloop style) */}
        {pointer && !pointer.off && (
          <div
            className={`pointer-events-none absolute inset-0 z-40 ${
              pointer.off ? "opacity-0 transition-opacity duration-500" : ""
            }`}
          >
            {pointer.mode === "laser" ? (
              <div
                style={{
                  position: "absolute",
                  left: `${pointer.x * 100}%`,
                  top: `${pointer.y * 100}%`,
                  width: "32px",
                  height: "32px",
                  margin: "-16px 0 0 -16px",
                  borderRadius: "50%",
                  background:
                    "radial-gradient(circle, #fff 0 16%, #ff3b2f 30%, rgba(255,59,47,0.55) 50%, rgba(255,59,47,0) 72%)",
                  boxShadow: "0 0 28px 10px rgba(255, 59, 47, 0.6)",
                  transition: "left 70ms linear, top 70ms linear",
                }}
              />
            ) : (
              <div
                style={{
                  position: "absolute",
                  inset: "-2000px",
                  background: `radial-gradient(circle 220px at calc(${pointer.x * 100}% + 2000px) calc(${pointer.y * 100}% + 2000px), transparent 0 160px, rgba(0,0,0,0.75) 100%)`,
                }}
              />
            )}
            {pointer.taps > 0 && (
              <div
                key={pointer.taps}
                style={{
                  position: "absolute",
                  left: `${pointer.x * 100}%`,
                  top: `${pointer.y * 100}%`,
                  width: "160px",
                  height: "160px",
                  margin: "-80px 0 0 -80px",
                  borderRadius: "50%",
                  border: "4px solid #3b82f6",
                  animation: "ping 0.8s cubic-bezier(0, 0, 0.2, 1) forwards",
                }}
              />
            )}
          </div>
        )}
        {slideIndex === 0 ? (
          /* HERO LIVE SESSION ENTRANCE SLIDE (Slide 0) - Title + Giant QR Code side-by-side */
          <div className="my-auto grid grid-cols-12 gap-12 items-center py-6">
            {/* Left side: Presentation title and info */}
            <div className="col-span-7 space-y-6 text-left">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 font-mono text-sm tracking-wider uppercase font-semibold">
                <Sparkles className="w-4 h-4" />
                <span>{deck.title || "MeetStack Live Presentation"}</span>
              </div>

              <h1 className="text-5xl lg:text-6xl font-black tracking-tight text-white leading-tight">
                {currentSlide.title || "Participe da Sessão ao Vivo"}
              </h1>

              {currentSlide.imageUrl && (
                <div className="my-2 rounded-2xl overflow-hidden border border-zinc-800 shadow-xl max-w-md">
                  <img
                    src={currentSlide.imageUrl}
                    alt={currentSlide.title}
                    className="w-full aspect-video object-cover"
                  />
                </div>
              )}

              {currentSlide.content && (
                <div className="text-xl text-zinc-300 leading-relaxed max-w-xl">
                  <SlideMarkdownRenderer
                    content={currentSlide.content}
                    size="stage"
                    accentColor="blue"
                  />
                </div>
              )}

              <div className="pt-2 flex items-center gap-3 text-sm font-mono text-zinc-400">
                <span>{deck.author || "MeetStack Team"}</span>
                <span>·</span>
                <span>Sessão <b className="text-blue-400">{sessionCode}</b></span>
              </div>
            </div>

            {/* Right side: Giant QR Code + Session Code + Onboarding */}
            <div className="col-span-5 flex flex-col items-center text-center space-y-4">
              <div className="p-6 bg-white rounded-3xl shadow-[0_0_60px_rgba(59,130,246,0.3)] border-4 border-blue-500/40 flex flex-col items-center">
                {qrSvg ? (
                  <div
                    className="w-64 h-64 overflow-hidden flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                ) : (
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(
                      publicAudienceUrl,
                    )}`}
                    alt="QR Code Sessão"
                    className="w-64 h-64 object-contain"
                  />
                )}
                <div className="mt-3 pt-3 border-t border-zinc-200 w-full text-center">
                  <span className="text-[11px] font-mono uppercase tracking-widest text-zinc-500 font-bold block">
                    Código da Sessão
                  </span>
                  <span className="text-3xl font-mono font-black text-blue-600 tracking-wider">
                    {sessionCode}
                  </span>
                </div>
              </div>

              <div className="text-xs font-mono text-zinc-400 text-center">
                Aponte a câmera do celular para interagir ao vivo
              </div>
            </div>
          </div>
        ) : (
          /* Normal Slide Content */
          <>
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-blue-400 font-mono text-xl tracking-wider uppercase font-semibold">
                <Sparkles className="w-6 h-6" />
                <span>{deck.title}</span>
              </div>

              <h1 className="text-6xl font-extrabold tracking-tight text-white leading-tight">
                {currentSlide.title}
              </h1>
            </div>

            {currentSlide.imageUrl && (
              <div className="my-2 rounded-2xl overflow-hidden border border-zinc-800 shadow-xl max-w-xl">
                <img
                  src={currentSlide.imageUrl}
                  alt={currentSlide.title}
                  className="w-full aspect-video object-cover"
                />
              </div>
            )}

            <div className="my-auto py-6 grid grid-cols-1 gap-8">
              {currentSlide.content && (
                <SlideMarkdownRenderer
                  content={currentSlide.content}
                  size="stage"
                  accentColor="blue"
                  className="max-w-5xl"
                />
              )}

              {/* Progressive Fragment Steps (talkinloop style [data-frag]) */}
              {currentSlide.steps && currentSlide.steps.length > 0 && (
                <div className="space-y-4 pt-4 max-w-4xl">
                  {currentSlide.steps.map((st, idx) => {
                    const isVisible = idx <= stepIndex;
                    return (
                      <div
                        key={st.id || idx}
                        className={`flex items-start gap-4 p-5 rounded-2xl border transition-all duration-500 ${
                          isVisible
                            ? "bg-zinc-900/90 border-blue-500/40 opacity-100 translate-y-0 scale-100 shadow-lg"
                            : "opacity-20 border-zinc-800 translate-y-2 scale-98"
                        }`}
                      >
                        <span className="w-8 h-8 rounded-full bg-blue-500/20 text-blue-400 font-mono font-bold flex items-center justify-center text-lg shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-2xl font-medium text-zinc-200">
                          {st.content}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Floating Brand and QR Chrome on content slides (talkinloop style: always visible, never pushed down) */}
            <div className="absolute left-16 bottom-6 z-20 text-[#A1AAA2] text-sm font-mono flex items-center gap-2">
              <span>{deck.author || "MeetStack Live"}</span>
              <span>·</span>
              <span>Sessão <b className="text-[#A8C5AE]">{sessionCode}</b></span>
            </div>

            <div className="absolute right-12 bottom-8 z-20 flex items-center gap-3 bg-[#1D2420]/95 backdrop-blur-md p-2.5 rounded-2xl border border-[#334139] shadow-2xl">
              {qrSvg ? (
                <div
                  className="w-14 h-14 shrink-0 bg-white p-1 rounded-xl overflow-hidden flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              ) : (
                <div className="bg-white p-1 rounded-xl flex items-center justify-center w-14 h-14 shrink-0 overflow-hidden">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
                      publicAudienceUrl,
                    )}`}
                    alt="QR Code"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
              <div className="text-left space-y-0.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#A8C5AE] font-bold">
                  Participe ao Vivo
                </div>
                <div className="text-xs font-semibold text-[#F1F3EE]">
                  {publicAudienceUrl.replace(/^https?:\/\//, "")}
                </div>
                <div className="text-[10px] text-[#A1AAA2]">
                  Slide {String(slideIndex + 1).padStart(2, "0")} / {String(totalSlides).padStart(2, "0")}
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Slide Overview Grid Modal (talkinloop 'O' shortcut parity) */}
      {overview && (
        <div className="fixed inset-0 z-50 bg-[#111513]/95 backdrop-blur-md p-10 overflow-y-auto">
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#334139]">
              <div>
                <h2 className="text-2xl font-bold text-[#F1F3EE]">
                  {t("presentations:overviewTitle", "Visão Geral da Apresentação")}
                </h2>
                <p className="text-xs text-[#A1AAA2]">
                  {t(
                    "presentations:overviewHelp",
                    "Pressione [ESC] ou clique em um slide para navegar diretamente",
                  )}
                </p>
              </div>
              <button
                onClick={() => setOverview(false)}
                className="px-4 py-1.5 rounded-lg border border-[#334139] text-[#A1AAA2] hover:text-[#F1F3EE] hover:bg-[#1D2420] text-xs font-mono"
              >
                {t("presentations:closeOverview", "Fechar [ESC]")}
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {deck.slides.map((s, idx) => (
                <button
                  key={s.id || idx}
                  onClick={() => {
                    jumpToSlide(idx);
                    setOverview(false);
                  }}
                  className={`p-5 rounded-2xl border text-left transition-all ${
                    idx === slideIndex
                      ? "border-[#A8C5AE] bg-[#1D2420] shadow-xl ring-1 ring-[#A8C5AE]/40"
                      : "border-[#334139]/60 bg-[#161B18] hover:border-[#A8C5AE]/40 hover:bg-[#1D2420]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono text-[#A1AAA2] mb-2">
                    <span className="font-bold text-[#A8C5AE]">
                      {String(idx + 1).padStart(2, "0")} / {String(totalSlides).padStart(2, "0")}
                    </span>
                    <span>
                      {s.block || "Slide"} · {s.minute || "0:00"}
                    </span>
                  </div>
                  <div className="font-bold text-base text-[#F1F3EE] line-clamp-1 mb-1">
                    {s.title}
                  </div>
                  <div className="text-xs text-[#A1AAA2] line-clamp-2">
                    {s.content?.replace(/^[#*-\s]+/, "").slice(0, 100)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Speaker Notes Overlay Drawer (talkinloop 'N' shortcut parity) */}
      {showNotes && (
        <div className="fixed right-6 bottom-6 w-96 max-h-[70vh] z-40 bg-[#1D2420]/95 backdrop-blur-md p-6 rounded-2xl border border-[#334139] shadow-2xl overflow-y-auto">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#334139]">
            <span className="text-xs font-mono uppercase tracking-wider text-[#A8C5AE] font-bold">
              Notas do Orador [N]
            </span>
            <button
              onClick={() => setShowNotes(false)}
              className="text-[#A1AAA2] hover:text-[#F1F3EE] text-xs font-mono"
            >
              ✕
            </button>
          </div>
          <p className="text-sm text-[#F1F3EE] leading-relaxed whitespace-pre-wrap">
            {currentSlide.notes || "Nenhuma nota inserida para este slide."}
          </p>
        </div>
      )}

      <style>{`
        @keyframes wordReveal {
          from {
            opacity: 0;
            transform: translateY(6px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes floatUp {
          0% {
            transform: translateY(0) scale(0.6);
            opacity: 0;
          }
          15% {
            opacity: 1;
            transform: translateY(-40px) scale(1);
          }
          100% {
            transform: translateY(-65vh) scale(1.3) rotate(8deg);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
}

export default StageView;
