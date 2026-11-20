import { useState, useEffect, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Eye,
  Maximize2,
  Key,
  Flame,
  Radio,
} from "lucide-react";
import type {
  PresentationDeck,
  SlideContent,
  PresentationPointerData,
} from "@meetstack/contracts";
import { DEMO_PRESENTATION_DECK } from "./demo-deck.js";
import {
  presentationApi,
  connectPresentationSocket,
  type PresentationSocketController,
} from "./client.js";
import { SlideMarkdownRenderer } from "@meetstack/ui";

interface RemoteControlViewProps {
  sessionCode: string;
  initialToken?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const fmtTime = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${pad(m)}:${pad(s)}`;
};
const buzz = (ms = 12) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* ignore */
  }
};

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

export function RemoteControlView({
  sessionCode,
  initialToken,
}: RemoteControlViewProps) {
  const { t } = useTranslation(["presentations", "common"]);
  const [token, setToken] = useState<string>(() => {
    if (initialToken) return initialToken;
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const urlToken = urlParams.get("token");
      if (urlToken) {
        localStorage.setItem(`meetstack_host_token_${sessionCode}`, urlToken);
        return urlToken;
      }
      const savedToken = localStorage.getItem(
        `meetstack_host_token_${sessionCode}`,
      );
      if (savedToken) return savedToken;

      const savedSession = localStorage.getItem("meetstack_active_session");
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession);
          if (parsed.code === sessionCode && parsed.hostToken) {
            return parsed.hostToken;
          }
        } catch {
          /* ignore */
        }
      }
    }
    return "";
  });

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

  const [slideIndex, setSlideIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [isBlackout, setIsBlackout] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [speakerNotes, setSpeakerNotes] = useState<string>("");
  const [pointerMode, setPointerMode] = useState<"laser" | "spot">("laser");
  const [fingerPos, setFingerPos] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [manualTokenInput, setManualTokenInput] = useState("");
  const [reactionCount, setReactionCount] = useState(0);
  const [connectedAudience, setConnectedAudience] = useState(0);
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

  const previewBoxRef = useRef<HTMLDivElement>(null);
  const isPressingPointer = useRef(false);
  const socketRef = useRef<PresentationSocketController | null>(null);

  // BroadcastChannel for instant local sync (talkinloop style)
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(`meetstack_deck_${sessionCode}`);
    channel.current = ch;
    ch.onmessage = (e) => {
      if (e.data?.type === "go") {
        setSlideIndex(e.data.index ?? 0);
        setStepIndex(e.data.step ?? 0);
      } else if (e.data?.type === "black") {
        setIsBlackout(Boolean(e.data.on));
      }
    };
    return () => ch.close();
  }, [sessionCode]);

  // Elapsed timer tick
  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Screen WakeLock to keep screen on while presenting
  useEffect(() => {
    let wakeLock: WakeLockSentinelLike | null = null;
    const requestLock = async () => {
      try {
        if ("wakeLock" in navigator) {
          const nav = navigator as unknown as {
            wakeLock: {
              request: (type: string) => Promise<WakeLockSentinelLike>;
            };
          };
          wakeLock = await nav.wakeLock.request("screen");
        }
      } catch {
        /* ignore */
      }
    };
    requestLock();
    const handleVis = () => {
      if (document.visibilityState === "visible") requestLock();
    };
    document.addEventListener("visibilitychange", handleVis);
    return () => {
      document.removeEventListener("visibilitychange", handleVis);
      wakeLock?.release?.().catch(() => {});
    };
  }, []);

  // Connect socket and load session state
  useEffect(() => {
    let isMounted = true;

    async function loadInitial() {
      if (token) {
        try {
          const admin = await presentationApi.getAdminSession(
            sessionCode,
            token,
          );
          if (isMounted) {
            setSlideIndex(admin.currentSlideIndex);
            setStepIndex(admin.currentStepIndex);
            setIsBlackout(admin.isBlackout);
            if (admin.speakerNotes) setSpeakerNotes(admin.speakerNotes);
            if (admin.deck) setDeck(admin.deck);
          }
        } catch {
          /* ignore */
        }
      } else {
        try {
          const pub = await presentationApi.getPublicSession(sessionCode);
          if (isMounted) {
            setSlideIndex(pub.currentSlideIndex);
            setStepIndex(pub.currentStepIndex);
            setIsBlackout(pub.isBlackout);
          }
          const pubDeck = await presentationApi.getPublicDeck(sessionCode);
          if (isMounted && pubDeck) setDeck(pubDeck);
        } catch {
          /* ignore */
        }
      }
    }

    loadInitial();

    const disconnect = connectPresentationSocket(
      sessionCode,
      token ? "host" : "audience",
      token || undefined,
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
        onAudienceCount: (data) => {
          setConnectedAudience(data.connectedAudience);
        },
        onReactionBurst: (data) => {
          const total = Object.values(data.reactions || {}).reduce(
            (a, b) => a + b,
            0,
          );
          setReactionCount(total);
        },
        onState: (state) => {
          setSlideIndex(state.currentSlideIndex);
          setStepIndex(state.currentStepIndex);
          setIsBlackout(state.isBlackout);
          if (state.poll) setPoll(state.poll);
          if (state.share) setShare(state.share);
          if (state.bot) setBot(state.bot);
          if (state.connectedAudience !== undefined) {
            setConnectedAudience(state.connectedAudience);
          }
          if ("speakerNotes" in state && state.speakerNotes) {
            setSpeakerNotes(state.speakerNotes);
          }
        },
      },
    );

    socketRef.current = disconnect;

    return () => {
      isMounted = false;
      disconnect();
    };
  }, [sessionCode, token]);

  // Actions with local broadcast + socket + API sync
  const triggerNavigate = useCallback(
    async (nextSlide: number, nextStep: number) => {
      setSlideIndex(nextSlide);
      setStepIndex(nextStep);
      buzz(12);

      // 1. Broadcast locally (< 1ms instant sync)
      channel.current?.postMessage({
        type: "go",
        index: nextSlide,
        step: nextStep,
      });

      // 2. Direct Socket Navigate Event
      if (socketRef.current?.sendNavigate) {
        socketRef.current.sendNavigate({
          slideIndex: nextSlide,
          stepIndex: nextStep,
        });
      }

      // 3. Socket Remote Key / Nav
      if (socketRef.current?.sendRemoteKey) {
        socketRef.current.sendRemoteKey({
          key: nextSlide > slideIndex ? "ArrowRight" : "ArrowLeft",
        });
      }

      // 4. API persist
      if (token) {
        presentationApi
          .navigate(sessionCode, token, {
            slideIndex: nextSlide,
            stepIndex: nextStep,
          })
          .catch(() => {});
      }
    },
    [sessionCode, token, slideIndex],
  );

  const handleNext = () => {
    const current = deck.slides[slideIndex];
    const maxSteps = current?.steps?.length || 0;
    if (maxSteps > 0 && stepIndex < maxSteps - 1) {
      triggerNavigate(slideIndex, stepIndex + 1);
    } else if (slideIndex < deck.slides.length - 1) {
      triggerNavigate(slideIndex + 1, 0);
    }
  };

  const handlePrev = () => {
    if (stepIndex > 0) {
      triggerNavigate(slideIndex, stepIndex - 1);
    } else if (slideIndex > 0) {
      const prevSlide = deck.slides[slideIndex - 1];
      const prevSteps = prevSlide?.steps?.length || 0;
      triggerNavigate(slideIndex - 1, prevSteps > 0 ? prevSteps - 1 : 0);
    }
  };

  const toggleBlackout = () => {
    const next = !isBlackout;
    setIsBlackout(next);
    buzz(16);
    channel.current?.postMessage({ type: "black", on: next });
    if (socketRef.current?.sendBlackout) {
      socketRef.current.sendBlackout({ isBlackout: next });
    }
    if (socketRef.current?.sendRemoteKey) {
      socketRef.current.sendRemoteKey({ key: "b" });
    }
    if (token) {
      presentationApi
        .blackout(sessionCode, token, { isBlackout: next })
        .catch(() => {});
    }
  };

  const triggerFullscreen = () => {
    buzz(16);
    channel.current?.postMessage({ type: "fullscreen" });
    if (socketRef.current?.sendRemoteKey) {
      socketRef.current.sendRemoteKey({ key: "f" });
    }
  };

  const togglePoll = () => {
    const next = !poll.open;
    setPoll((prev) => ({ ...prev, open: next }));
    buzz(16);
    if (socketRef.current?.sendPollToggle) {
      socketRef.current.sendPollToggle(next);
    }
    if (token) {
      presentationApi.togglePoll(sessionCode, next, token).catch(() => {});
    }
  };

  const toggleShare = () => {
    const next = !share.on;
    setShare((prev) => ({ ...prev, on: next }));
    buzz(16);
    if (socketRef.current?.sendShareToggle) {
      socketRef.current.sendShareToggle(next);
    }
    if (token) {
      presentationApi.toggleShare(sessionCode, next, token).catch(() => {});
    }
  };

  const toggleBot = () => {
    const next = !bot.on;
    setBot({ on: next });
    buzz(16);
    if (socketRef.current?.sendBotToggle) {
      socketRef.current.sendBotToggle(next);
    }
    if (token) {
      presentationApi.toggleBot(sessionCode, next, token).catch(() => {});
    }
  };

  // Touchpad laser pointer handlers (talkinloop style)
  const sendPointer = useCallback((pData: PresentationPointerData) => {
    channel.current?.postMessage({ type: "pointer", pointer: pData });
    if (socketRef.current?.sendPointer) {
      socketRef.current.sendPointer(pData);
    }
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!previewBoxRef.current) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    isPressingPointer.current = true;
    const rect = previewBoxRef.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setFingerPos({ x, y });
    buzz(8);
    sendPointer({ x, y, mode: pointerMode, tap: true });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPressingPointer.current || !previewBoxRef.current) return;
    const rect = previewBoxRef.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setFingerPos({ x, y });
    sendPointer({ x, y, mode: pointerMode, tap: false });
  };

  const handlePointerUp = () => {
    if (!isPressingPointer.current) return;
    isPressingPointer.current = false;
    setFingerPos(null);
    sendPointer({ off: true });
  };

  const currentSlide: SlideContent = deck.slides[slideIndex] || {
    id: "empty",
    order: 0,
    title: "Sem título",
    content: "",
    visualType: "markdown",
    steps: [],
  };

  const nextSlide: SlideContent | undefined = deck.slides[slideIndex + 1];
  const activeNotes = speakerNotes || currentSlide.notes || "";

  const minuteToSeconds = (m?: string) => {
    if (!m) return 0;
    const [mins, secs] = m.split(":").map(Number);
    return (mins || 0) * 60 + (secs || 0);
  };
  const targetSeconds = minuteToSeconds(currentSlide.minute);
  const drift = targetSeconds > 0 ? elapsedSeconds - targetSeconds : 0;

  return (
    <div
      className="fixed inset-0 bg-[#111513] text-[#F1F3EE] flex justify-center select-none touch-manipulation overflow-hidden"
      style={{
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      <div className="w-full h-full max-w-md md:max-w-xl mx-auto flex flex-col p-3 gap-2 overflow-hidden">
        {/* 1. Header (talkinloop style: Pos, Status, Clock, Reactions) */}
        <header className="grid grid-cols-2 items-center gap-2 pb-2 border-b border-[#334139] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-sm font-bold text-[#A8C5AE]">
              {pad(slideIndex + 1)}/{pad(deck.slides.length)}
            </span>
            <span className="text-xs text-[#A1AAA2] truncate">
              {currentSlide.block || deck.title}
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 font-mono text-xs text-[#A1AAA2]">
            <div className="flex items-center gap-1.5 font-bold text-sm text-[#F1F3EE]">
              <span className="sr-only">
                {t("presentations:slideTime", "Tempo no Slide")}
              </span>
              <span>{fmtTime(elapsedSeconds)}</span>
              {currentSlide.minute && (
                <span className="text-[10px] text-[#A1AAA2] font-normal">
                  / {currentSlide.minute}
                </span>
              )}
              {targetSeconds > 0 && Math.abs(drift) > 30 && (
                <span
                  className={`text-[10px] font-bold px-1 rounded ${
                    drift > 0
                      ? "bg-red-500/20 text-red-400"
                      : "bg-emerald-500/20 text-emerald-400"
                  }`}
                >
                  {drift > 0 ? "+" : "−"}
                  {fmtTime(Math.abs(drift))}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  isConnected ? "bg-emerald-400 animate-pulse" : "bg-red-400"
                }`}
              />
              <span className="text-[10px] uppercase">
                {connectedAudience > 0
                  ? `${connectedAudience}p`
                  : isConnected
                    ? "Sinc"
                    : "Offline"}
              </span>
            </div>
          </div>
        </header>

        {/* 2. Script & Teleprompter Area (talkinloop style: expands flex-1 min-h-0 to fill available height and scrolls) */}
        <section className="flex-1 min-h-0 overflow-y-auto overscroll-contain rounded-xl bg-[#1D2420] p-3 border border-[#334139] space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#F1F3EE] leading-snug">
            {currentSlide.title}
          </h2>
          {!token && (
            <button
              onClick={() => setShowAuthModal(true)}
              className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1"
            >
              <Key className="w-3 h-3" /> Orador
            </button>
          )}
        </div>

        <div className="text-[10px] uppercase font-mono text-[#A1AAA2] font-bold">
          {t("presentations:speakerNotes", "Notas do Orador")}
        </div>

        {/* Speaker notes */}
        <div className="text-xs leading-relaxed text-[#F1F3EE] font-normal">
          {activeNotes ? (
            <SlideMarkdownRenderer
              content={activeNotes}
              size="remote"
              accentColor="blue"
            />
          ) : (
            <div className="space-y-1">
              <p className="text-xs text-[#A1AAA2] italic">
                {t("presentations:slideScript", "Roteiro do Slide:")}
              </p>
              {currentSlide.content && (
                <SlideMarkdownRenderer
                  content={currentSlide.content}
                  size="remote"
                  accentColor="blue"
                />
              )}
            </div>
          )}
        </div>

        {/* Next slide preview callout */}
        {nextSlide && (
          <div className="pt-2 border-t border-[#334139] text-xs text-[#A1AAA2] flex items-center gap-1.5">
            <span className="text-[#A8C5AE] font-semibold font-mono uppercase text-[10px]">
              {t("presentations:nextSlideCallout", "Próximo:")}
            </span>
            <span className="text-[#F1F3EE] truncate font-medium text-xs">
              {nextSlide.title}
            </span>
          </div>
        )}
      </section>

      {/* 3. Interactive Touchpad Slide Preview (16:9 aspect ratio shrink-0) */}
      <div className="w-full aspect-video rounded-xl border border-[#334139] bg-[#111513] shrink-0 p-3 flex flex-col justify-between overflow-hidden relative cursor-crosshair select-none shadow-inner transition-colors">
        <div
          ref={previewBoxRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`absolute inset-0 p-3 flex flex-col justify-between overflow-hidden cursor-crosshair select-none ${
            isBlackout ? "bg-black" : ""
          }`}
          style={{
            backgroundImage: "radial-gradient(#334139 1px, transparent 1px)",
            backgroundSize: "16px 16px",
          }}
        >
          {/* Subtle Corner Reticles */}
          <div className="absolute top-1 left-1 w-2 h-2 border-t border-l border-[#A1AAA2]/40 pointer-events-none" />
          <div className="absolute top-1 right-1 w-2 h-2 border-t border-r border-[#A1AAA2]/40 pointer-events-none" />
          <div className="absolute bottom-1 left-1 w-2 h-2 border-b border-l border-[#A1AAA2]/40 pointer-events-none" />
          <div className="absolute bottom-1 right-1 w-2 h-2 border-b border-r border-[#A1AAA2]/40 pointer-events-none" />

          <div className="flex items-center justify-between z-10">
            <div className="text-[11px] font-bold text-[#F1F3EE] truncate max-w-[80%]">
              {currentSlide.title}
            </div>
            <div className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#1D2420] border border-[#334139] text-[#A8C5AE]">
              {pointerMode === "laser"
                ? t("presentations:laserMode", "Laser")
                : t("presentations:spotMode", "Holofote")}
            </div>
          </div>

          {/* Slide snippet thumbnail */}
          <div className="my-auto pointer-events-none opacity-40 overflow-hidden line-clamp-2 text-xs">
            {currentSlide.content}
          </div>

          <div className="text-[9px] font-mono text-[#A1AAA2] flex justify-between items-center z-10">
            <span>{t("presentations:touchToPoint", "Toque & Arraste para Apontar")}</span>
            {reactionCount > 0 && (
              <span className="flex items-center gap-1 text-amber-400 font-bold">
                <Flame className="w-3 h-3" /> {reactionCount}
              </span>
            )}
          </div>

          {/* Blackout indicator overlay on preview */}
          {isBlackout && (
            <div className="absolute inset-0 bg-black/85 flex items-center justify-center font-mono text-xs uppercase tracking-widest text-[#A1AAA2] font-bold pointer-events-none">
              {t("presentations:stageBlackoutOverlay", "Palco em Blackout")}
            </div>
          )}

          {/* Finger Indicator */}
          {fingerPos && (
            <div
              style={{
                left: `${fingerPos.x * 100}%`,
                top: `${fingerPos.y * 100}%`,
              }}
              className="absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full bg-red-500/90 shadow-[0_0_12px_rgba(239,68,68,0.8)] pointer-events-none animate-pulse border border-white/50"
            />
          )}
        </div>
      </div>

      {/* Live Poll Tally Bar on Remote (talkinloop parity) */}
      {poll.open && (
        <div className="bg-[#1D2420] p-2.5 rounded-xl border border-[#334139] flex items-center justify-between text-xs font-mono shrink-0">
          <span className="text-emerald-400 font-bold flex items-center gap-1">
            👍 {poll.up}
          </span>
          <div className="flex-1 mx-3 h-2.5 bg-[#111513] rounded-full overflow-hidden border border-[#334139]">
            <div
              className="h-full bg-emerald-400 transition-all duration-300"
              style={{
                width: `${
                  poll.up + poll.down
                    ? Math.round((poll.up / (poll.up + poll.down)) * 100)
                    : 50
                }%`,
              }}
            />
          </div>
          <span className="text-red-400 font-bold flex items-center gap-1">
            {poll.down} 👎
          </span>
        </div>
      )}

      {/* 4. Tools Rows (Laser/Spotlight, Blackout, Poll, Share, Bot, Fullscreen) */}
      <div className="grid grid-cols-3 gap-2 shrink-0">
        <button
          onClick={() => {
            const next = pointerMode === "laser" ? "spot" : "laser";
            setPointerMode(next);
            buzz(8);
          }}
          className={`py-2 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            pointerMode === "laser"
              ? "bg-red-500/10 border-red-500/40 text-red-400"
              : "bg-[#5E9E8D]/15 border-[#5E9E8D]/40 text-[#A8C5AE]"
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          <span>
            {pointerMode === "laser"
              ? t("presentations:laserMode", "Laser")
              : t("presentations:spotMode", "Holofote")}
          </span>
        </button>

        <button
          onClick={toggleBlackout}
          className={`py-2 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            isBlackout
              ? "bg-amber-500/20 border-amber-500 text-amber-300"
              : "bg-[#1D2420] border-[#334139] text-[#F1F3EE]"
          }`}
        >
          {isBlackout ? (
            <Eye className="w-3.5 h-3.5" />
          ) : (
            <EyeOff className="w-3.5 h-3.5" />
          )}
          <span>
            {isBlackout
              ? t("presentations:visibleToggle", "Visível")
              : t("presentations:blackoutToggle", "Blackout")}
          </span>
        </button>

        <button
          onClick={togglePoll}
          className={`py-2 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            poll.open
              ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-400"
              : "bg-[#1D2420] border-[#334139] text-[#F1F3EE]"
          }`}
        >
          <span>
            {poll.open
              ? t("presentations:pollClose", "Fechar Enquete")
              : t("presentations:pollToggle", "Enquete 👍")}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 shrink-0">
        <button
          onClick={toggleShare}
          className={`py-2 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            share.on
              ? "bg-blue-500/20 border-blue-500/50 text-blue-400"
              : "bg-[#1D2420] border-[#334139] text-[#F1F3EE]"
          }`}
        >
          <span>
            {share.on
              ? t("presentations:sharingScreen", "Transmitindo")
              : t("presentations:shareScreen", "Transmitir Tela")}
          </span>
        </button>

        <button
          onClick={toggleBot}
          className={`py-2 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            bot.on
              ? "bg-purple-500/20 border-purple-500/50 text-purple-400"
              : "bg-[#1D2420] border-[#334139] text-[#F1F3EE]"
          }`}
        >
          <span>
            🤖 {bot.on ? t("presentations:botActive", "Bot Ativo") : t("presentations:botToggle", "Bot")}
          </span>
        </button>

        <button
          onClick={triggerFullscreen}
          className="py-2 px-2.5 rounded-lg bg-[#1D2420] hover:bg-[#28312B] border border-[#334139] text-[#F1F3EE] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>{t("presentations:stageFullscreen", "Telão (F)")}</span>
        </button>
      </div>

      {/* 5. Giant Ergonomic Bottom Navigation Bar (Prev and Next) */}
      <nav className="grid grid-cols-4 gap-2 shrink-0 pt-0.5">
        <button
          onClick={handlePrev}
          disabled={slideIndex === 0 && stepIndex === 0}
          className="col-span-1 h-14 rounded-xl bg-[#1D2420] hover:bg-[#28312B] disabled:opacity-30 border border-[#334139] text-[#F1F3EE] font-bold flex items-center justify-center active:scale-95 transition-transform"
          aria-label={t("presentations:prevSlide", "Voltar")}
          title={t("presentations:prevSlide", "Voltar")}
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <button
          onClick={handleNext}
          disabled={slideIndex >= deck.slides.length - 1}
          className="col-span-3 h-14 rounded-xl bg-[#A8C5AE] hover:bg-[#BAD3BE] disabled:opacity-30 text-[#111513] font-black text-base flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-transform"
          aria-label={t("presentations:advanceSlide", "Avançar")}
          title={t("presentations:advanceSlide", "Avançar")}
        >
          <span>{t("presentations:nextSlide", "PRÓXIMO")}</span>
          <ChevronRight className="w-6 h-6" />
        </button>
      </nav>

      {/* Manual Token Authorization Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Key className="w-4 h-4 text-blue-400" /> Token de Acesso do
              Orador
            </h3>
            <p className="text-xs text-zinc-400">
              Insira o token recebido ao iniciar a sessão no Deck Manager para
              habilitar controle restrito:
            </p>
            <input
              type="text"
              value={manualTokenInput}
              onChange={(e) => setManualTokenInput(e.target.value.trim())}
              placeholder="Ex: 5def81aed23cca..."
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-xs font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowAuthModal(false)}
                className="px-3 py-1.5 text-xs text-zinc-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  if (manualTokenInput) {
                    setToken(manualTokenInput);
                    localStorage.setItem(
                      `meetstack_host_token_${sessionCode}`,
                      manualTokenInput,
                    );
                    setShowAuthModal(false);
                    buzz(20);
                  }
                }}
                className="px-4 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg"
              >
                Salvar Token
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

export default RemoteControlView;
