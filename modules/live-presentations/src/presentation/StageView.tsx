import "./live-presentation.css";
import { useState, useEffect, useCallback, useRef } from "react";
import { SlidevRenderer, type SlidevRendererHandle } from "./SlidevRenderer.js";
import { AudienceWelcomeScreen } from "./AudienceWelcomeScreen.js";
import { toSafeUrl } from "./safe-url.js";
import { useTranslation } from "react-i18next";
import {
  Maximize2,
  WifiOff,
  Sparkles,
  LayoutGrid,
  Moon,
  FileText,
  HelpCircle,
  BarChart2,
  MessageSquare,
  CheckCircle2,
  EyeOff,
} from "lucide-react";
import QRCode from "qrcode";
import type {
  PresentationDeck,
  SlideContent,
  PresentationPublicState,
  PresentationPointerData,
  PresentationQaRound,
  PresentationPublicQuestion,
  PresentationPlaybackCommand,
} from "@meetstack/contracts";
import {
  normalizePresentationDeck,
  SlidevBridgeEnvelopeSchema,
  SlidevRuntimeStateSchema,
} from "@meetstack/contracts";
import { DEMO_PRESENTATION_DECK } from "./demo-deck.js";
import { presentationApi, connectPresentationSocket } from "./client.js";
import {
  Button,
  SlideMarkdownRenderer,
  formatElapsedTime,
  usePublicOrigin,
} from "@meetstack/ui";
const fmtTime = (seconds: number) => formatElapsedTime(seconds);
const minuteToMs = (m?: string) => {
  if (!m) return 0;
  const [a, b] = m.split(":").map(Number);
  return ((a || 0) * 60 + (b || 0)) * 1000;
};

function randomHexToken(bytes: number): string {
  const buf = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

function initialChannelId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `ms-${globalThis.crypto.randomUUID()}`;
  }
  return `ms-${randomHexToken(16)}`;
}

function initialNonce(): string {
  return randomHexToken(16);
}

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
  const { origin: publicOrigin } = usePublicOrigin();
  const channelIdRef = useRef(initialChannelId());
  const nonceRef = useRef(initialNonce());

  const channelId = channelIdRef.current;
  const nonce = nonceRef.current;

  const [deck, setDeck] = useState<PresentationDeck>(() => {
    if (typeof window !== "undefined") {
      const cached = localStorage.getItem(
        `meetstack_stage_cache_${sessionCode}`,
      );
      if (cached) {
        try {
          return normalizePresentationDeck(JSON.parse(cached));
        } catch {
          /* ignore */
        }
      }
    }
    return normalizePresentationDeck({
      ...DEMO_PRESENTATION_DECK,
      id: `loading-${sessionCode}`,
      title: "",
      slides: [],
    });
  });

  const rendererRef = useRef<SlidevRendererHandle | null>(null);
  // The stage owns the Slidev iframe, so it must act as the confirmed playback
  // runtime (host role) whenever this browser holds the session host token.
  const [hostToken] = useState<string | undefined>(() => {
    try {
      return (
        localStorage.getItem(`meetstack_host_token_${sessionCode}`) || undefined
      );
    } catch {
      return undefined;
    }
  });
  const [bridgeReady, setBridgeReady] = useState(false);
  const [registered, setRegistered] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const playbackRevisionRef = useRef(0);
  const socketRole: "host" | "stage" =
    deck.source === "slidev" && hostToken ? "host" : "stage";

  const { t } = useTranslation(["presentations", "common"]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [isBlackout, setIsBlackout] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [sessionEndedReason, setSessionEndedReason] = useState<
    "ended" | "not_found" | null
  >(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsArmed, setFsArmed] = useState(false);
  const [overview, setOverview] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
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
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [reactions, setReactions] = useState<ReactionBurst[]>([]);
  const [pointer, setPointer] = useState<Pointer | null>(null);
  const pointerOffTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const [scale, setScale] = useState(1);
  const [idle, setIdle] = useState(false);
  const [connectedAudience, setConnectedAudience] = useState(0);
  const [totalSlides, setTotalSlides] = useState<number>(deck.slides.length);
  const stageRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<any>(null);

  // Live Q&A State
  const [qa, setQa] = useState<PresentationQaRound>({
    open: false,
    acceptingSubmissions: false,
    targetAnswers: null,
    answeredCount: 0,
    durationMinutes: null,
    startedAt: null,
    closesAt: null,
    moderation: "manual",
    highlightedQuestionId: null,
    highlightedQuestion: null,
    showOnStage: false,
  });
  const [publicQuestions, setPublicQuestions] = useState<
    PresentationPublicQuestion[]
  >([]);
  const [qaBursts, setQaBursts] = useState<ReactionBurst[]>([]);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia) {
      const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      setPrefersReducedMotion(mediaQuery.matches);
      const handler = (e: MediaQueryListEvent) =>
        setPrefersReducedMotion(e.matches);
      mediaQuery.addEventListener?.("change", handler);
      return () => {
        mediaQuery.removeEventListener?.("change", handler);
      };
    }
    return undefined;
  }, [channelId, nonce]);

  useEffect(() => {
    if (deck?.slides?.length) {
      setTotalSlides(deck.slides.length);
    }
  }, [deck?.slides?.length]);

  // Generate offline QR Code data URL (prefers active Cloudflare Tunnel URL)
  useEffect(() => {
    if (sessionCode && typeof window !== "undefined") {
      const base = (publicOrigin || window.location.origin).replace(/\/+$/, "");
      const audienceUrl = `${base}/session/${sessionCode}`;
      QRCode.toDataURL(audienceUrl, {
        width: 320,
        margin: 1,
        color: { dark: "#000000", light: "#ffffff" },
      })
        .then(setQrDataUrl)
        .catch(() => {});
    }
  }, [sessionCode, publicOrigin]);

  // Refs for callbacks to prevent stale closures
  const slideIndexRef = useRef(slideIndex);
  slideIndexRef.current = slideIndex;
  const stepIndexRef = useRef(stepIndex);
  stepIndexRef.current = stepIndex;
  const deckRef = useRef(deck);
  deckRef.current = deck;
  const handlePointerEventRef = useRef<
    ((pData: PresentationPointerData) => void) | undefined
  >(undefined);

  // BroadcastChannel for instant local multi-window sync (talkinloop behavior)
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(`meetstack_deck_${sessionCode}`);
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<any>) => {
      if (e.data?.type === "ended") {
        setSessionEndedReason("ended");
        if (typeof window !== "undefined") {
          try {
            localStorage.removeItem(`meetstack_stage_cache_${sessionCode}`);
          } catch {
            /* ignore */
          }
        }
        socketRef.current?.();
      } else if (e.data?.type === "go") {
        setSlideIndex(e.data.index ?? 0);
        setStepIndex(e.data.step ?? 0);
      } else if (e.data?.type === "black") {
        setIsBlackout(Boolean(e.data.on));
      } else if (e.data?.type === "pointer" && e.data.pointer) {
        handlePointerEventRef.current?.(e.data.pointer);
      } else if (e.data?.type === "poll" && e.data.poll) {
        setPoll(e.data.poll);
      } else if (e.data?.type === "qa") {
        if (e.data.qa) setQa(e.data.qa);
        if (e.data.publicQuestions) {
          setPublicQuestions(e.data.publicQuestions);
        } else if (e.data.questions) {
          setPublicQuestions(
            e.data.questions.filter((q: any) =>
              ["approved", "highlighted", "answered"].includes(q.status),
            ),
          );
        }
      }
    };
    return () => ch.close();
  }, [sessionCode]);

  // Sync step index with Slidev runtime via postMessage bridge
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (
        event.source !== rendererRef.current?.contentWindow() ||
        event.origin !== "null"
      )
        return;
      const envelope = SlidevBridgeEnvelopeSchema.safeParse(event.data);
      if (!envelope.success) return;
      const data = envelope.data;
      if (
        data.kind !== "event" ||
        data.type !== "STATE_CHANGED" ||
        data.channelId !== channelId ||
        data.nonce !== nonce
      )
        return;
      const state = SlidevRuntimeStateSchema.safeParse(data.payload.state);
      if (!state.success) return;
      setStepIndex(state.data.currentStep);
      setSlideIndex(state.data.currentSlide - 1);
    };

    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [channelId, nonce]);

  // Fullscreen state listener
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFsChange);
  }, [channelId, nonce]);

  // Mathematical 1600x900 viewport scaling (exact talkinloop algorithm with margin and notes width adjustment)
  useEffect(() => {
    const fit = () => {
      const isNarrow = typeof window !== "undefined" && window.innerWidth < 768;
      const leftSidebarWidth = isFullscreen || isNarrow ? 0 : 64;
      const w = (window.innerWidth - leftSidebarWidth) * (showNotes ? 0.62 : 1);
      const h = window.innerHeight;
      setScale(
        Math.min(
          (w - (isFullscreen ? 0 : 32)) / 1600,
          (h - (isFullscreen ? 0 : 32)) / 900,
        ),
      );
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [showNotes, isFullscreen]);

  // Notes clock ticker
  useEffect(() => {
    if (!showNotes) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [showNotes]);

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
  }, [channelId, nonce]);

  const handlePointerEvent = useCallback(
    (pData: PresentationPointerData) => {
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
    },
    [channelId, nonce],
  );
  handlePointerEventRef.current = handlePointerEvent;

  // Save to offline cache (only while session is active)
  useEffect(() => {
    if (typeof window !== "undefined" && deck && !sessionEndedReason) {
      localStorage.setItem(
        `meetstack_stage_cache_${sessionCode}`,
        JSON.stringify(deck),
      );
    }
  }, [sessionCode, deck, sessionEndedReason]);

  // Load session from server & connect socket
  useEffect(() => {
    let isMounted = true;

    async function loadInitial() {
      try {
        const publicState: PresentationPublicState =
          await presentationApi.getPublicSession(sessionCode);
        if (!isMounted) return;
        if (publicState.isPresenting === false) {
          setSessionEndedReason("ended");
          setIsConnected(false);
          try {
            localStorage.removeItem(`meetstack_stage_cache_${sessionCode}`);
          } catch {
            /* ignore */
          }
          socketRef.current?.();
          return;
        }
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
        if (publicState.qa) {
          setQa(publicState.qa);
        }
        if (publicState.publicQuestions) {
          setPublicQuestions(publicState.publicQuestions);
        }
        setIsConnected(true);

        try {
          let stageToken: string | undefined;
          try {
            stageToken =
              localStorage.getItem(`meetstack_host_token_${sessionCode}`) ||
              undefined;
          } catch {
            /* ignore */
          }
          const publicDeck = await presentationApi.getPublicDeck(
            sessionCode,
            stageToken,
          );
          if (isMounted && publicDeck && publicDeck.slides?.length > 0) {
            setDeck(normalizePresentationDeck(publicDeck));
          }
        } catch {
          /* ignore */
        }
      } catch (err) {
        if (!isMounted) return;
        const status = (err as Error & { status?: number })?.status;
        if (status === 404 || status === 410) {
          setSessionEndedReason("not_found");
          setIsConnected(false);
          try {
            localStorage.removeItem(`meetstack_stage_cache_${sessionCode}`);
          } catch {
            /* ignore */
          }
          socketRef.current?.();
          return;
        }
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
      socketRole,
      socketRole === "host" ? hostToken : undefined,
      {
        onConnect: () => setIsConnected(true),
        onDisconnect: () => {
          setIsConnected(false);
          setRegistered(false);
        },
        onRuntimeCommand: async (command) => {
          try {
            const state = await rendererRef.current?.executeCommand(
              command.type,
              command.payload,
            );
            if (!state) return { error: "Slidev runtime unavailable" };
            return {
              result: "applied",
              state: { ...state, totalSteps: state.totalSteps ?? 0 },
            };
          } catch (error) {
            // The server releases the lease; re-register to recover.
            setRegistered(false);
            return {
              error: error instanceof Error ? error.message : "Playback failed",
            };
          }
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
        onPollUpdated: (data) => {
          if (data.poll) {
            setPoll(data.poll);
            channel.current?.postMessage({
              type: "poll",
              poll: data.poll,
            });
          }
        },
        onAudienceCount: (data) => {
          setConnectedAudience(data.connectedAudience);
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
        onQaUpdated: (data) => {
          if (data.qa) setQa(data.qa);
          if (data.publicQuestions) {
            setPublicQuestions(data.publicQuestions);
          } else if (data.questions) {
            setPublicQuestions(
              data.questions.filter((q: any) =>
                ["approved", "highlighted", "answered"].includes(q.status),
              ),
            );
          }
        },
        onQaReaction: (data) => {
          setPublicQuestions((prev) =>
            prev.map((q) =>
              q.id === data.questionId
                ? { ...q, reactions: data.reactions }
                : q,
            ),
          );
          setQa((prev) =>
            prev.highlightedQuestion?.id === data.questionId
              ? {
                  ...prev,
                  highlightedQuestion: {
                    ...prev.highlightedQuestion,
                    reactions: data.reactions,
                  },
                }
              : prev,
          );
          if (!prefersReducedMotion) {
            const burstItem: ReactionBurst = {
              id: "qa_" + Date.now() + "_" + Math.random(),
              emoji: data.emoji,
              x: 10 + Math.random() * 80,
            };
            setQaBursts((prev) => [...prev.slice(-25), burstItem]);
            setTimeout(() => {
              setQaBursts((prev) => prev.filter((b) => b.id !== burstItem.id));
            }, 2500);
          }
        },
        onSessionEnded: () => {
          if (!isMounted) return;
          setSessionEndedReason("ended");
          setIsConnected(false);
          try {
            localStorage.removeItem(`meetstack_stage_cache_${sessionCode}`);
          } catch {
            /* ignore */
          }
          socketRef.current?.();
        },
        onState: (state) => {
          const s = state as any;
          if (s.playback) playbackRevisionRef.current = s.playback.revision;
          if (s.isPresenting === false) {
            setSessionEndedReason("ended");
            setIsConnected(false);
            try {
              localStorage.removeItem(`meetstack_stage_cache_${sessionCode}`);
            } catch {
              /* ignore */
            }
            socketRef.current?.();
            return;
          }
          setSlideIndex(s.currentSlideIndex);
          setStepIndex(s.currentStepIndex);
          setIsBlackout(s.isBlackout);
          if (s.poll) setPoll(s.poll);
          if (s.share) setShare(s.share);
          if (s.bot) setBot(s.bot);
          if (s.qa) setQa(s.qa);
          if (s.publicQuestions) {
            setPublicQuestions(s.publicQuestions);
          }
          if (s.connectedAudience !== undefined) {
            setConnectedAudience(s.connectedAudience);
          }
        },
      },
    );
    socketRef.current = disconnect;

    return () => {
      isMounted = false;
      disconnect();
    };
  }, [sessionCode, handlePointerEvent, socketRole, hostToken]);

  // Claim the confirmed playback runtime once the Slidev bridge is ready.
  // Retries cover lease conflicts left by a previous stage socket (30s lease).
  useEffect(() => {
    if (
      socketRole !== "host" ||
      !hostToken ||
      !bridgeReady ||
      !isConnected ||
      registered
    )
      return;
    let cancelled = false;
    let lastError = "runtime register failed";
    const register = async () => {
      for (let attempt = 0; attempt < 8 && !cancelled; attempt += 1) {
        const reply = await socketRef.current?.sendRuntimeRegister?.();
        if (cancelled) return;
        if (reply && !reply.error) {
          if (reply.state?.playback)
            playbackRevisionRef.current = reply.state.playback.revision;
          setRegistered(true);
          setPlaybackError(null);
          return;
        }
        lastError = reply?.error ?? lastError;
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      if (!cancelled) setPlaybackError(`Slidev: ${lastError}`);
    };
    void register();
    return () => {
      cancelled = true;
    };
  }, [socketRole, hostToken, bridgeReady, isConnected, registered]);

  // Confirmed Slidev navigation: the server executes the command on this
  // stage's runtime and broadcasts the confirmed position to every client.
  const sendPlayback = useCallback(
    async (
      type: PresentationPlaybackCommand["type"],
      payload: { slide?: number; step?: number } = {},
    ) => {
      if (!hostToken) {
        setPlaybackError("Slidev: sem token de apresentador neste telão");
        return;
      }
      try {
        const state = await presentationApi.playback(sessionCode, hostToken, {
          commandId: crypto.randomUUID(),
          expectedRevision: playbackRevisionRef.current,
          type,
          payload,
        });
        if (state.playback)
          playbackRevisionRef.current = state.playback.revision;
        setPlaybackError(null);
      } catch (error) {
        setPlaybackError(
          error instanceof Error ? error.message : "Falha ao navegar",
        );
      }
    },
    [sessionCode, hostToken],
  );

  // Local keyboard navigation (offline guaranteed!)
  const handleNext = useCallback(() => {
    const curDeck = deckRef.current;
    if (curDeck.source === "slidev") {
      void sendPlayback("NEXT_STEP");
      return;
    }
    const curSlide = slideIndexRef.current;
    const curStep = stepIndexRef.current;
    const current = curDeck.slides[curSlide];
    const maxSteps = current?.steps?.length || 0;
    let nextSlide = curSlide;
    let nextStep = curStep;

    if (maxSteps > 0 && curStep < maxSteps) {
      nextStep = curStep + 1;
    } else if (curSlide < curDeck.slides.length - 1) {
      nextSlide = curSlide + 1;
      nextStep = 0;
    }

    setSlideIndex(nextSlide);
    setStepIndex(nextStep);
    setStartedAt((t) => t ?? Date.now());
    channel.current?.postMessage({
      type: "go",
      index: nextSlide,
      step: nextStep,
    });
  }, [sendPlayback]);

  const handlePrev = useCallback(() => {
    const curDeck = deckRef.current;
    if (slideIndexRef.current <= 0 && stepIndexRef.current <= 0) return;
    if (curDeck.source === "slidev") {
      void sendPlayback("PREVIOUS_STEP");
      return;
    }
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
    setStartedAt((t) => t ?? Date.now());
    channel.current?.postMessage({
      type: "go",
      index: nextSlide,
      step: nextStep,
    });
  }, [sendPlayback]);

  const jumpToSlide = useCallback(
    (index: number) => {
      const curDeck = deckRef.current;
      const target = Math.min(Math.max(0, index), curDeck.slides.length - 1);
      if (curDeck.source === "slidev") {
        const hasVirtualQr = curDeck.slides[0]?.id === "slide-0-qr";
        const runtimeSlide = hasVirtualQr ? Math.max(1, target) : target + 1;
        void sendPlayback("GO_TO_SLIDE", { slide: runtimeSlide });
        return;
      }
      setSlideIndex(target);
      setStepIndex(0);
      setStartedAt((t) => t ?? Date.now());
      channel.current?.postMessage({
        type: "go",
        index: target,
        step: 0,
      });
    },
    [sendPlayback],
  );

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

  const togglePoll = useCallback(() => {
    let stageToken: string | undefined;
    try {
      stageToken =
        localStorage.getItem(`meetstack_host_token_${sessionCode}`) ||
        undefined;
    } catch {
      /* ignore */
    }
    if (!stageToken) {
      // Only an authorized host/stage with valid hostToken can toggle polls
      return;
    }
    const next = !poll.open;
    const nextPoll = { ...poll, open: next };
    setPoll(nextPoll);
    channel.current?.postMessage({
      type: "poll",
      poll: nextPoll,
    });
    presentationApi.togglePoll(sessionCode, next, stageToken).catch(() => {
      setPoll(poll);
    });
  }, [poll, sessionCode]);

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

  // Screen share capture loop when share.on is active (talkinloop /tela.jpg parity with html-to-image)
  useEffect(() => {
    if (!share.on || isBlackout) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const stageEl = stageRef.current;
        if (!stageEl) return;
        const { toCanvas } = await import("html-to-image");
        const fullCanvas = await toCanvas(stageEl, {
          pixelRatio: Math.min(1.5, 1600 / (1600 * scale)),
          backgroundColor: "#111513",
          filter: (n) =>
            !(
              n instanceof Element &&
              ["reactions", "poll", "pointer-layer"].some((c) =>
                n.classList.contains(c),
              )
            ),
        });
        const dataUrl = fullCanvas.toDataURL("image/jpeg", 0.82);
        if (!cancelled) {
          fetch(`/api/presentations/${sessionCode}/shot`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ data: dataUrl }),
          }).catch(() => {});
        }
      } catch {
        // Fallback canvas drawing if toCanvas fails on embed/svg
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
          if (!cancelled) {
            fetch(`/api/presentations/${sessionCode}/shot`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ data: dataUrl }),
            }).catch(() => {});
          }
        }
      }
    }, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [share.on, slideIndex, stepIndex, isBlackout, scale, sessionCode]);

  const handleKeyDownRef = useRef<(e: KeyboardEvent) => void>(() => {});
  handleKeyDownRef.current = (e: KeyboardEvent) => {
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
        if (hostToken) {
          setShowNotes((v) => !v);
        }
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
        togglePoll();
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

  useEffect(() => {
    const listener = (e: KeyboardEvent) => handleKeyDownRef.current(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const currentSlide: SlideContent = deck.slides[slideIndex] ||
    deck.slides[0] || {
      id: "empty",
      order: 0,
      title: "Apresentação MeetStack",
      content: "Nenhum slide disponível.",
      visualType: "markdown",
      steps: [],
    };

  const publicAudienceUrl = `${(publicOrigin || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/+$/, "")}/session/${sessionCode}`;
  const elapsedSeconds = startedAt ? Math.floor((now - startedAt) / 1000) : 0;
  const targetMs = minuteToMs(currentSlide.minute || "0:00");
  const drift = elapsedSeconds * 1000 - targetMs;

  if (sessionEndedReason) {
    return (
      <div
        data-testid="stage-session-ended"
        className="min-h-screen bg-[#111513] text-[#F1F3EE] flex flex-col items-center justify-center p-6 text-center"
        style={{
          fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        }}
      >
        <div className="max-w-md w-full p-8 rounded-2xl bg-[#1D2420] border border-[#334139] shadow-2xl space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-zinc-800/90 border border-zinc-700 text-zinc-300 flex items-center justify-center">
            <EyeOff className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-mono uppercase tracking-wider text-[#A8C5AE] font-bold">
              MeetStack Stage · #{sessionCode}
            </div>
            <h1 className="text-xl font-bold text-white">
              {sessionEndedReason === "not_found"
                ? t("sessionNotFoundTitle", "Sessão não encontrada")
                : t("sessionEndedTitle", "Sessão encerrada")}
            </h1>
            <p className="text-sm text-[#A1AAA2] leading-relaxed">
              {sessionEndedReason === "not_found"
                ? t(
                    "sessionNotFoundDescription",
                    "Esta apresentação foi excluída ou o código informado não está mais disponível.",
                  )
                : t(
                    "sessionEndedStageDescription",
                    "Esta apresentação foi encerrada e o telão foi desativado.",
                  )}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => {
        if (fsArmed) {
          setFsArmed(false);
          toggleFullscreen();
        }
      }}
      className={`stage ${showNotes ? "with-notes" : ""} ${idle ? "idle" : ""}`}
      style={{
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Blackout Mode Overlay (talkinloop style) */}
      {isBlackout && (
        <div className="fixed inset-0 z-50 bg-black flex items-center justify-center cursor-none">
          <div className="text-zinc-500 text-sm font-mono tracking-widest uppercase select-none">
            {t(
              "presentations:blackoutNotice",
              "Pausa / Blackout Ativo (Pressione B para restaurar)",
            )}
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

      {playbackError && (
        <div
          role="alert"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-50 max-w-[80vw] px-3 py-1.5 rounded-xl bg-red-950/90 border border-red-800 text-red-200 text-xs font-mono shadow-xl"
        >
          {playbackError}
        </div>
      )}

      {/* Minimalist Left Sidebar (Normal mode only - removed in Fullscreen) */}
      {!isFullscreen && (
        <aside
          aria-label="Controles da Apresentação"
          className="fixed left-3 sm:left-4 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-2.5 p-2 rounded-2xl bg-zinc-950/85 backdrop-blur-md border border-zinc-800/80 shadow-2xl text-zinc-400 select-none animate-in fade-in slide-in-from-left-4 duration-200 pointer-events-auto"
        >
          {/* Connection status indicator */}
          <div
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-zinc-900/80 border border-zinc-800/80 transition-colors"
            title={
              isConnected
                ? t("presentations:onlineStatus", "Online")
                : t("presentations:offlineStatus", "Palco Local")
            }
          >
            {isConnected ? (
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            )}
          </div>

          <div className="w-5 h-px bg-zinc-800/80" />

          {/* Slide counter */}
          <div
            className="flex flex-col items-center px-1.5 py-2 rounded-xl bg-zinc-900/60 border border-zinc-800/60 font-mono text-[11px] leading-tight"
            title={t("presentations:slideCounter", {
              current: slideIndex + 1,
              total: totalSlides,
            })}
          >
            <span className="font-bold text-zinc-100">
              {String(slideIndex + 1).padStart(2, "0")}
            </span>
            <span className="text-[9px] text-zinc-500 my-0.5">/</span>
            <span className="text-zinc-400 text-[10px]">
              {String(totalSlides).padStart(2, "0")}
            </span>
          </div>

          <div className="w-5 h-px bg-zinc-800/80" />

          {/* Action buttons: Overview [O], Blackout [B], Notes [N] */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setOverview(true)}
            className="h-8 w-8 rounded-xl text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100"
            title="Visão Geral [O]"
          >
            <LayoutGrid className="w-4 h-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => {
              setIsBlackout((b) => {
                const next = !b;
                channel.current?.postMessage({ type: "black", on: next });
                return next;
              });
            }}
            className={`h-8 w-8 rounded-xl ${
              isBlackout
                ? "bg-amber-500/20 text-amber-400 border border-amber-500/30 hover:bg-amber-500/30"
                : "text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100"
            }`}
            title="Blackout [B]"
          >
            <Moon className="w-4 h-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setShowNotes((v) => !v)}
            className={`h-8 w-8 rounded-xl ${
              showNotes
                ? "bg-blue-500/20 text-blue-400 border border-blue-500/30 hover:bg-blue-500/30"
                : "text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100"
            }`}
            title="Notas do Orador [N]"
          >
            <FileText className="w-4 h-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={togglePoll}
            className={`h-8 w-8 rounded-xl relative ${
              poll.open
                ? "bg-emerald-500/25 text-emerald-300 border border-emerald-500/50 shadow-[0_0_15px_rgba(16,185,129,0.3)] ring-1 ring-emerald-500/40 hover:bg-emerald-500/35"
                : "text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100"
            }`}
            title={
              poll.open
                ? `Fechar Enquete [P] (👍 ${poll.up} · 👎 ${poll.down})`
                : "Abrir Enquete Interativa [P]"
            }
          >
            <BarChart2
              className={`w-4 h-4 ${poll.open ? "text-emerald-400 animate-pulse" : ""}`}
            />
            {poll.open && (
              <span className="absolute -top-1 -right-1 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
            )}
          </Button>

          <div className="w-5 h-px bg-zinc-800/80" />

          {/* Fullscreen Button */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleFullscreen}
            className="h-8 w-8 rounded-xl text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100"
            title="Tela Cheia [F]"
          >
            <Maximize2 className="w-4 h-4" />
          </Button>

          {/* Keyboard Shortcuts tooltip */}
          <div className="relative group">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-xl cursor-help text-zinc-500 hover:bg-zinc-800/80 hover:text-zinc-300"
              title="Atalhos do teclado"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </Button>

            <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-full ml-3 top-1/2 -translate-y-1/2 w-60 p-3 rounded-xl bg-zinc-900 border border-zinc-800 shadow-xl text-[11px] font-mono text-zinc-300 space-y-1.5 z-50">
              <div className="text-[10px] uppercase font-bold tracking-wider text-zinc-500 pb-1 border-b border-zinc-800">
                Atalhos do Teclado
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Avançar</span>
                <span className="text-zinc-200 font-semibold">
                  [→] [Espaço]
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Voltar</span>
                <span className="text-zinc-200 font-semibold">[←]</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Tela Cheia</span>
                <span className="text-zinc-200 font-semibold">[F]</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Visão Geral</span>
                <span className="text-zinc-200 font-semibold">[O]</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Blackout</span>
                <span className="text-zinc-200 font-semibold">[B]</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Notas</span>
                <span className="text-zinc-200 font-semibold">[N]</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Enquete</span>
                <span className="text-zinc-200 font-semibold">[P]</span>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Main 1600x900 Math Scaled Viewport Container (exact talkinloop algorithm) */}
      <main
        ref={stageRef}
        style={{
          position: "absolute",
          left:
            isFullscreen ||
            (typeof window !== "undefined" && window.innerWidth < 768)
              ? "50%"
              : "calc(50% + 28px)",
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
          <div className="absolute top-8 left-1/2 -translate-x-1/2 z-40 bg-[#1D2420]/95 backdrop-blur-md px-6 py-2.5 rounded-full border border-[#334139] shadow-2xl flex items-center gap-4 text-sm font-medium animate-in fade-in slide-in-from-top-4 duration-300">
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={togglePoll}
              className="ml-1 h-7 text-[11px] font-mono px-2.5 rounded-full bg-zinc-800/80 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 border-zinc-700/80"
              title="Encerrar Enquete [P]"
            >
              Fechar [P]
            </Button>
          </div>
        )}
        {/* Discrete floating badge when Q&A is open but not currently highlighted on stage */}
        {qa.open && !qa.showOnStage && (
          <div className="absolute top-8 left-8 z-40 bg-[#1D2420]/95 backdrop-blur-md px-5 py-2.5 rounded-full border border-emerald-500/40 shadow-2xl flex items-center gap-3 text-xs font-mono text-emerald-300 animate-in fade-in duration-300 select-none">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <MessageSquare className="w-4 h-4 text-emerald-400" />
            <span className="font-bold">Perguntas abertas</span>
            <span className="text-[#A1AAA2]">· Envie pelo celular</span>
          </div>
        )}

        {/* Laser Pointer / Spotlight Layer inside 1600x900 canvas (talkinloop style) */}
        {pointer && !pointer.off && (
          <div
            className={`pointer-events-none absolute inset-0 z-40 overflow-hidden ${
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
                className="absolute inset-0"
                style={{
                  background: `radial-gradient(circle 260px at ${pointer.x * 100}% ${pointer.y * 100}%, transparent 0px, transparent 160px, rgba(0, 0, 0, 0.45) 210px, rgba(5, 8, 7, 0.88) 260px)`,
                  transition: "background 70ms linear",
                }}
              >
                {/* Flashlight beam soft glowing halo ring */}
                <div
                  style={{
                    position: "absolute",
                    left: `${pointer.x * 100}%`,
                    top: `${pointer.y * 100}%`,
                    width: "420px",
                    height: "420px",
                    marginLeft: "-210px",
                    marginTop: "-210px",
                    borderRadius: "50%",
                    border: "1.5px solid rgba(255, 255, 255, 0.22)",
                    boxShadow:
                      "0 0 35px 8px rgba(255, 255, 255, 0.12), inset 0 0 25px rgba(255, 255, 255, 0.08)",
                    transition: "left 70ms linear, top 70ms linear",
                  }}
                />
              </div>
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
        {deck.source === "slidev" &&
          (() => {
            const slidevUrl =
              currentSlide.externalEmbedUrl ||
              deck.slides.find((s) => s.externalEmbedUrl)?.externalEmbedUrl ||
              "";
            if (!slidevUrl) return null;
            const hasVirtualQr = deck.slides[0]?.id === "slide-0-qr";
            const showSlidev =
              (!hasVirtualQr || slideIndex > 0) &&
              !(
                qa.open &&
                qa.showOnStage &&
                (qa.highlightedQuestionId || qa.highlightedQuestion)
              );
            return (
              <div
                className={`absolute inset-0 w-full h-full bg-black rounded-2xl overflow-hidden shadow-2xl flex items-center justify-center ${
                  showSlidev ? "" : "invisible pointer-events-none"
                }`}
              >
                <SlidevRenderer
                  src={slidevUrl}
                  title={currentSlide.title || deck.title}
                  currentSlide={
                    hasVirtualQr ? Math.max(1, slideIndex) : slideIndex + 1
                  }
                  currentStep={stepIndex}
                  interactive={true}
                  syncPropsToRuntime={false}
                  className="w-full h-full rounded-2xl"
                  ref={rendererRef}
                  channelIdProp={channelId}
                  nonceProp={nonce}
                  onBridgeReady={(state) => {
                    setBridgeReady(true);
                    if (state && (!hasVirtualQr || slideIndex > 0)) {
                      setSlideIndex(
                        hasVirtualQr
                          ? state.currentSlide
                          : state.currentSlide - 1,
                      );
                      setStepIndex(state.currentStep);
                    }
                  }}
                  onStateChange={(state) => {
                    if (state && (!hasVirtualQr || slideIndexRef.current > 0)) {
                      setStepIndex(state.currentStep);
                      setSlideIndex(
                        hasVirtualQr
                          ? state.currentSlide
                          : state.currentSlide - 1,
                      );
                    }
                  }}
                />
              </div>
            );
          })()}
        {qa.open &&
        qa.showOnStage &&
        (qa.highlightedQuestionId || qa.highlightedQuestion) ? (
          (() => {
            const highlightedQ =
              publicQuestions.find((q) => q.id === qa.highlightedQuestionId) ||
              qa.highlightedQuestion;
            const isAnswered = highlightedQ?.status === "answered";
            const questionText =
              highlightedQ?.text || qa.highlightedQuestion?.text;
            const author =
              highlightedQ?.authorName || qa.highlightedQuestion?.authorName;

            return (
              <div className="my-auto flex flex-col justify-between h-full py-8 px-6 w-full max-w-5xl mx-auto space-y-6 relative animate-in fade-in duration-300">
                {/* Header: Mode Badge + Progress / State */}
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-sm tracking-wider uppercase font-bold">
                    <Sparkles className="w-4 h-4 text-emerald-400 animate-pulse" />
                    <span>Pergunta da Plateia</span>
                  </div>

                  {isAnswered ? (
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700 font-mono text-xs font-semibold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>Pergunta respondida ✓</span>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-mono text-xs">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Em discussão ao vivo</span>
                    </div>
                  )}
                </div>

                {/* Question Body: High contrast, large typography, natural wrap */}
                <div className="flex-1 flex flex-col justify-center my-auto space-y-6">
                  <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-white leading-tight tracking-tight break-words select-text">
                    "{questionText || "Pergunta em destaque"}"
                  </h1>

                  <div className="flex items-center gap-3 text-lg font-mono text-[#A1AAA2]">
                    <span className="text-[#A8C5AE] font-semibold">
                      {author
                        ? `Pergunta enviada por ${author}`
                        : "Pergunta de participante anônimo"}
                    </span>
                  </div>
                </div>

                {/* Reserved Area for Reactions (bottom reserved area - never covers text!) */}
                <div className="w-full pt-6 border-t border-[#334139]/60 flex flex-wrap items-center justify-center sm:justify-between gap-4 relative select-none">
                  {/* Static reaction pills */}
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {[
                      { emoji: "👏", label: "Palmas" },
                      { emoji: "❤️", label: "Amei" },
                      { emoji: "💡", label: "Ideia" },
                      { emoji: "🙌", label: "Celebração" },
                    ].map((r) => {
                      const count = highlightedQ?.reactions?.[r.emoji] || 0;
                      return (
                        <div
                          key={r.emoji}
                          className={`flex items-center gap-2.5 px-4 py-2 rounded-2xl border text-base font-mono transition-all duration-300 ${
                            count > 0
                              ? "bg-[#1D2420] border-emerald-500/40 text-emerald-200 shadow-md scale-105"
                              : "bg-[#161B18]/70 border-zinc-800/80 text-zinc-500"
                          }`}
                        >
                          <span className="text-2xl leading-none">
                            {r.emoji}
                          </span>
                          <span className="font-bold tabular-nums">
                            {count}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Reserved Floating Emoji Animation Container (Only within reserved dock, never over text) */}
                  {!prefersReducedMotion && qaBursts.length > 0 && (
                    <div className="absolute right-4 sm:right-10 bottom-16 w-56 h-36 pointer-events-none overflow-visible">
                      {qaBursts.map((b) => (
                        <div
                          key={b.id}
                          style={{
                            left: `${b.x}%`,
                            bottom: "0px",
                            animation:
                              "floatUpQa 1.8s cubic-bezier(0.22, 1, 0.36, 1) forwards",
                          }}
                          className="absolute text-5xl select-none drop-shadow-lg"
                        >
                          {b.emoji}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()
        ) : slideIndex === 0 ? (
          /* Audience Welcome Screen 2.0 (Universal Virtual QR Entry Page) */
          <AudienceWelcomeScreen
            title={deck.title || "MeetStack Live"}
            author={deck.author}
            sessionCode={sessionCode}
            qrSvg={qrSvg}
            qrDataUrl={qrDataUrl}
            connectedAudience={connectedAudience}
            status={
              sessionEndedReason
                ? "ended"
                : !isConnected
                  ? "reconnecting"
                  : connectedAudience > 0
                    ? "live"
                    : "waiting"
            }
            features={{
              qa: true,
              reactions: true,
              polls: Boolean(poll?.open),
            }}
            prefersReducedMotion={prefersReducedMotion}
          />
        ) : currentSlide.externalEmbedUrl ||
          currentSlide.visualType === "embed" ? (
          /* Slidev (rendered persistently below) or External Embed Slide (Google Slides / Canva) */
          deck.source === "slidev" ||
          currentSlide.sourceType === "slidev" ? null : (
            <div className="absolute inset-0 w-full h-full bg-black rounded-2xl overflow-hidden shadow-2xl flex items-center justify-center">
              <iframe
                src={toSafeUrl(currentSlide.externalEmbedUrl)}
                title={currentSlide.title || deck.title}
                className="w-full h-full border-0 rounded-2xl"
                allow="fullscreen; autoplay; clipboard-write; encrypted-media"
                allowFullScreen
                referrerPolicy="no-referrer"
                sandbox={(() => {
                  if (!currentSlide.externalEmbedUrl) {
                    return "allow-scripts allow-popups allow-presentation";
                  }
                  try {
                    const currentOrigin =
                      typeof window !== "undefined"
                        ? window.location.origin
                        : "";
                    const targetUrl = new URL(
                      currentSlide.externalEmbedUrl,
                      currentOrigin || "http://localhost",
                    );
                    const isStrictlyCrossOrigin =
                      (targetUrl.protocol === "https:" ||
                        targetUrl.protocol === "http:") &&
                      Boolean(currentOrigin) &&
                      targetUrl.origin.toLowerCase() !==
                        currentOrigin.toLowerCase();
                    return isStrictlyCrossOrigin
                      ? "allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
                      : "allow-scripts allow-popups allow-presentation";
                  } catch {
                    return "allow-scripts allow-popups allow-presentation";
                  }
                })()}
              />
            </div>
          )
        ) : currentSlide.visualType === "image" ||
          (currentSlide.imageUrl && !currentSlide.content) ? (
          /* High-Resolution Raster Slide (PDF / PPTX) */
          <div className="absolute inset-0 w-full h-full bg-black rounded-2xl overflow-hidden shadow-2xl flex items-center justify-center">
            <img
              src={toSafeUrl(currentSlide.imageUrl)}
              alt={currentSlide.title}
              className="w-full h-full object-contain select-none"
            />
          </div>
        ) : (
          /* Normal Native Markdown Slide Content */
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
              <span>
                Sessão <b className="text-[#A8C5AE]">{sessionCode}</b>
              </span>
            </div>

            <div className="absolute right-12 bottom-8 z-20 flex items-center gap-3 bg-[#1D2420]/95 backdrop-blur-md p-2.5 rounded-2xl border border-[#334139] shadow-2xl">
              {qrSvg ? (
                <div
                  className="w-14 h-14 shrink-0 bg-white p-1 rounded-xl overflow-hidden flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              ) : qrDataUrl ? (
                <div className="bg-white p-1 rounded-xl flex items-center justify-center w-14 h-14 shrink-0 overflow-hidden">
                  <img
                    src={qrDataUrl}
                    alt="QR Code"
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="bg-white p-1 rounded-xl flex items-center justify-center w-14 h-14 shrink-0 overflow-hidden text-[10px] font-mono text-zinc-700">
                  {sessionCode}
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
                  Slide {String(slideIndex + 1).padStart(2, "0")} /{" "}
                  {String(totalSlides).padStart(2, "0")}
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
                  {t(
                    "presentations:overviewTitle",
                    "Visão Geral da Apresentação",
                  )}
                </h2>
                <p className="text-xs text-[#A1AAA2]">
                  {t(
                    "presentations:overviewHelp",
                    "Pressione [ESC] ou clique em um slide para navegar diretamente",
                  )}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOverview(false)}
                className="border-[#334139] text-[#A1AAA2] hover:text-[#F1F3EE] hover:bg-[#1D2420] text-xs font-mono"
              >
                {t("presentations:closeOverview", "Fechar [ESC]")}
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {deck.slides.map((s, idx) => (
                <Button
                  key={s.id || idx}
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    jumpToSlide(idx);
                    setOverview(false);
                  }}
                  className={`h-auto p-5 rounded-2xl border flex-col items-stretch text-left whitespace-normal ${
                    idx === slideIndex
                      ? "border-[#A8C5AE] bg-[#1D2420] shadow-xl ring-1 ring-[#A8C5AE]/40"
                      : "border-[#334139]/60 bg-[#161B18] hover:border-[#A8C5AE]/40 hover:bg-[#1D2420]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono text-[#A1AAA2] mb-2">
                    <span className="font-bold text-[#A8C5AE]">
                      {String(idx + 1).padStart(2, "0")} /{" "}
                      {String(totalSlides).padStart(2, "0")}
                    </span>
                    <span>
                      {s.block || "Slide"} · {s.minute || "0:00"}
                    </span>
                  </div>
                  <div className="font-bold text-base text-[#F1F3EE] line-clamp-1 mb-1">
                    {s.title}
                  </div>
                  <div className="text-xs text-[#A1AAA2] line-clamp-2 font-normal">
                    {s.content?.replace(/^[#*-\s]+/, "").slice(0, 100)}
                  </div>
                </Button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Arming Hint (talkinloop parity) */}
      {fsArmed && (
        <div
          className="fs-hint cursor-pointer"
          onClick={() => {
            setFsArmed(false);
            toggleFullscreen();
          }}
        >
          {t(
            "presentations:clickForFullscreen",
            "Clique em qualquer lugar para tela cheia [F]",
          )}
        </div>
      )}

      {/* Speaker Notes Overlay Drawer (talkinloop 'N' shortcut parity) */}
      {showNotes && (
        <aside
          className="notes"
          role="complementary"
          aria-label="Notas do orador"
        >
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#334139]">
            <h4 className="m-0 font-mono text-xs uppercase tracking-wider text-[#A8C5AE] font-bold">
              {t("presentations:speakerNotes", "Notas do Orador [N]")}
            </h4>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setShowNotes(false)}
              className="h-6 w-6 text-[#A1AAA2] hover:text-[#F1F3EE] text-xs font-mono"
            >
              ✕
            </Button>
          </div>
          <div className="clock">
            <b>{fmtTime(elapsedSeconds)}</b>
            <span
              className={
                drift > 30000 ? "late font-bold" : "early font-semibold"
              }
            >
              {drift >= 0
                ? `+${Math.floor(drift / 1000)}s`
                : `${Math.floor(drift / 1000)}s`}
            </span>
          </div>
          <div className="notes-body">
            <p className="whitespace-pre-wrap text-sm text-[#F1F3EE] leading-relaxed">
              {currentSlide.notes || "Nenhuma nota inserida para este slide."}
            </p>
          </div>
          <div className="next text-sm text-[#A1AAA2] pt-3 mt-3 border-t border-[#334139]">
            {t("presentations:nextSlideLabel", "Próximo:")}{" "}
            <b className="text-[#F1F3EE]">
              {deck.slides[slideIndex + 1]?.title || "—"}
            </b>
          </div>
          <div className="keys text-xs font-mono text-[#A1AAA2]/70 pt-2">
            {t(
              "presentations:shortcutsGuide",
              "[→ / Espaço] Avançar · [←] Voltar · [B] Blackout · [O] Visão Geral · [F] Tela Cheia",
            )}
          </div>
        </aside>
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
        @keyframes floatUpQa {
          0% {
            transform: translateY(0) scale(0.7);
            opacity: 0;
          }
          20% {
            opacity: 1;
            transform: translateY(-20px) scale(1);
          }
          100% {
            transform: translateY(-100px) scale(1.2);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
}

export default StageView;
