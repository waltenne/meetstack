import "./live-presentation.css";
import { useState, useEffect, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Eye,
  Key,
  Flame,
  Radio,
  HelpCircle,
  X,
  RefreshCw,
  BarChart2,
  MessageSquare,
  CheckCircle2,
  Trash2,
  StopCircle,
  Play,
  RotateCcw,
  Clock,
  Link2,
  ExternalLink,
} from "lucide-react";
import type {
  PresentationDeck,
  SlideContent,
  PresentationPointerData,
  PresentationQuestion,
  PresentationQaRound,
  PresentationLink,
} from "@meetstack/contracts";
import { normalizePresentationDeck } from "@meetstack/contracts";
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
      const urlPair = urlParams.get("pair");
      // Always strip sensitive credentials from the URL bar immediately
      if (urlToken || urlPair) {
        urlParams.delete("token");
        urlParams.delete("pair");
        const nextQuery = urlParams.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}${window.location.hash}`;
        try {
          window.history.replaceState(null, "", nextUrl);
        } catch {
          /* ignore */
        }
      }
      // Capture short-lived pairing code before URL sanitization strips it.
      if (urlPair) {
        try {
          sessionStorage.setItem(
            `meetstack_pending_pair_${sessionCode}`,
            urlPair,
          );
        } catch {
          /* ignore */
        }
      }
      // Do NOT persist unverified URL tokens to localStorage (Wave 1A / TD-02).
      // Hold in memory until the server verifies it.
      if (urlToken) {
        return urlToken;
      }
      const savedToken =
        sessionStorage.getItem(`meetstack_remote_token_${sessionCode}`) ||
        sessionStorage.getItem(`meetstack_host_token_${sessionCode}`) ||
        localStorage.getItem(`meetstack_host_token_${sessionCode}`);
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

  const [slideIndex, setSlideIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [sessionEndedReason, setSessionEndedReason] = useState<
    "ended" | "not_found" | null
  >(null);
  const [isBlackout, setIsBlackout] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [speakerNotes, setSpeakerNotes] = useState<string>("");
  const [pointerMode, setPointerMode] = useState<"laser" | "spot">("laser");
  const [fingerPos, setFingerPos] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [showAuthModal, setShowAuthModal] = useState(false);
  const authModalRef = useRef<HTMLDivElement | null>(null);
  const authModalTriggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (showAuthModal) {
      authModalTriggerRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    } else if (authModalTriggerRef.current) {
      const target = authModalTriggerRef.current;
      authModalTriggerRef.current = null;
      if (document.contains(target)) {
        target.focus();
      }
    }
  }, [showAuthModal]);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [manualTokenInput, setManualTokenInput] = useState("");
  const [pairExchangeError, setPairExchangeError] = useState<string | null>(
    null,
  );
  const [isExchangingPair, setIsExchangingPair] = useState(false);

  const exchangePairingCode = useCallback(
    async (pairingCode: string) => {
      const normalized = pairingCode.trim().toUpperCase().replace(/\s+/g, "");
      if (!normalized) return false;
      setIsExchangingPair(true);
      setPairExchangeError(null);
      try {
        const res = await fetch(
          `/api/presentations/${encodeURIComponent(sessionCode)}/pair/exchange`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pairingCode: normalized }),
          },
        );
        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          setPairExchangeError(
            (payload as { message?: string }).message ??
              "Código de pareamento inválido, expirado ou já utilizado",
          );
          setShowAuthModal(true);
          return false;
        }
        const data = (await res.json()) as { remoteToken?: string };
        if (!data.remoteToken) {
          setPairExchangeError("Resposta inválida do servidor de pareamento");
          setShowAuthModal(true);
          return false;
        }
        try {
          sessionStorage.setItem(
            `meetstack_remote_token_${sessionCode}`,
            data.remoteToken,
          );
        } catch {
          /* ignore */
        }
        setToken(data.remoteToken);
        setShowAuthModal(false);
        return true;
      } catch {
        setPairExchangeError("Falha ao conectar ao serviço de pareamento");
        setShowAuthModal(true);
        return false;
      } finally {
        setIsExchangingPair(false);
      }
    },
    [sessionCode],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    let pendingPair: string | null = null;
    try {
      pendingPair = sessionStorage.getItem(
        `meetstack_pending_pair_${sessionCode}`,
      );
      if (pendingPair) {
        sessionStorage.removeItem(`meetstack_pending_pair_${sessionCode}`);
      }
    } catch {
      /* ignore */
    }
    if (pendingPair) {
      void exchangePairingCode(pendingPair);
    }
  }, [sessionCode, exchangePairingCode]);
  const [reactionCount, setReactionCount] = useState(0);
  const [connectedAudience, setConnectedAudience] = useState(0);
  const [poll, setPoll] = useState<{
    id: number;
    open: boolean;
    up: number;
    down: number;
  }>({ id: 0, open: false, up: 0, down: 0 });

  // Live Q&A (Perguntas ao Vivo) State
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
  const [questions, setQuestions] = useState<PresentationQuestion[]>([]);
  const [showQaModal, setShowQaModal] = useState(false);
  const [links, setLinks] = useState<PresentationLink[]>([]);
  const [showLinksModal, setShowLinksModal] = useState(false);
  const [linkTitleInput, setLinkTitleInput] = useState("");
  const [linkUrlInput, setLinkUrlInput] = useState("");
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [isAddingLink, setIsAddingLink] = useState(false);
  const [qaTab, setQaTab] = useState<
    "pending" | "approved" | "answered" | "all"
  >("pending");
  const [qaOpenConfig, setQaOpenConfig] = useState<{
    targetAnswers: number | null;
    durationMinutes: number | null;
    moderation: "manual" | "auto";
  }>({
    targetAnswers: 5,
    durationMinutes: 5,
    moderation: "manual",
  });
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const previewBoxRef = useRef<HTMLDivElement>(null);
  const isPressingPointer = useRef(false);
  const socketRef = useRef<PresentationSocketController | null>(null);

  // BroadcastChannel for instant local sync
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(`meetstack_deck_${sessionCode}`);
    channel.current = ch;
    ch.onmessage = (e) => {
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
      } else if (e.data?.type === "poll" && e.data.poll) {
        setPoll(e.data.poll);
      } else if (e.data?.type === "qa") {
        if (e.data.qa) setQa(e.data.qa);
        if (e.data.questions) setQuestions(e.data.questions);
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

  const playbackRevisionRef = useRef(0);
  const confirmedPlaybackRef = useRef(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  // Sync recovery helper
  const syncServerPosition = useCallback(async () => {
    if (token) {
      try {
        const admin = await presentationApi.getAdminSession(sessionCode, token);
        if (admin.isPresenting === false) {
          setSessionEndedReason("ended");
          try {
            localStorage.removeItem(`meetstack_stage_cache_${sessionCode}`);
          } catch {
            /* ignore */
          }
          socketRef.current?.();
          return;
        }
        setSlideIndex(admin.currentSlideIndex);
        setStepIndex(admin.currentStepIndex);
        setIsBlackout(admin.isBlackout);
        if (admin.playback) {
          confirmedPlaybackRef.current = true;
          playbackRevisionRef.current = admin.playback.revision;
        }
        if (admin.speakerNotes) setSpeakerNotes(admin.speakerNotes);
        if (admin.deck) setDeck(normalizePresentationDeck(admin.deck));
        if (admin.qa) setQa(admin.qa);
        if (admin.questions) setQuestions(admin.questions);
      } catch (err) {
        const status = (err as Error & { status?: number })?.status;
        if (status === 404 || status === 410) {
          setSessionEndedReason("not_found");
          try {
            localStorage.removeItem(`meetstack_stage_cache_${sessionCode}`);
          } catch {
            /* ignore */
          }
          socketRef.current?.();
        }
      }
    } else {
      try {
        const pub = await presentationApi.getPublicSession(sessionCode);
        if (pub.isPresenting === false) {
          setSessionEndedReason("ended");
          try {
            localStorage.removeItem(`meetstack_stage_cache_${sessionCode}`);
          } catch {
            /* ignore */
          }
          socketRef.current?.();
          return;
        }
        setSlideIndex(pub.currentSlideIndex);
        setStepIndex(pub.currentStepIndex);
        setIsBlackout(pub.isBlackout);
        if (pub.playback) {
          confirmedPlaybackRef.current = true;
          playbackRevisionRef.current = pub.playback.revision;
        }
        const pubDeck = await presentationApi.getPublicDeck(sessionCode, token);
        if (pubDeck) setDeck(normalizePresentationDeck(pubDeck));
      } catch (err) {
        const status = (err as Error & { status?: number })?.status;
        if (status === 404 || status === 410) {
          setSessionEndedReason("not_found");
          try {
            localStorage.removeItem(`meetstack_stage_cache_${sessionCode}`);
          } catch {
            /* ignore */
          }
          socketRef.current?.();
        }
      }
    }
  }, [sessionCode, token]);

  // Connect socket and load session state
  useEffect(() => {
    syncServerPosition();

    const disconnect = connectPresentationSocket(
      sessionCode,
      token ? "host" : "audience",
      token || undefined,
      {
        onConnect: () => {
          setIsConnected(true);
          setIsReconnecting(false);
          // On reconnection, recover confirmed server position to prevent jump anomalies
          syncServerPosition();
        },
        onDisconnect: () => {
          setIsConnected(false);
          setIsReconnecting(true);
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
        onQaUpdated: (data) => {
          if (data.qa) setQa(data.qa);
          if (data.questions) setQuestions(data.questions);
          postQaBroadcast(data.qa, data.questions || []);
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
        onQaReaction: (data) => {
          setQuestions((prev) =>
            prev.map((q) =>
              q.id === data.questionId
                ? { ...q, reactions: data.reactions }
                : q,
            ),
          );
        },
        onLinksUpdated: (data) => {
          setLinks(data.activeLinks || []);
        },
        onSessionEnded: () => {
          setSessionEndedReason("ended");
          setIsConnected(false);
          setIsReconnecting(false);
          try {
            localStorage.removeItem(`meetstack_stage_cache_${sessionCode}`);
          } catch {
            /* ignore */
          }
          socketRef.current?.();
        },
        onState: (state) => {
          if (state.isPresenting === false) {
            setSessionEndedReason("ended");
            setIsConnected(false);
            setIsReconnecting(false);
            try {
              localStorage.removeItem(`meetstack_stage_cache_${sessionCode}`);
            } catch {
              /* ignore */
            }
            socketRef.current?.();
            return;
          }
          setSlideIndex(state.currentSlideIndex);
          setStepIndex(state.currentStepIndex);
          setIsBlackout(state.isBlackout);
          if (state.playback) {
            confirmedPlaybackRef.current = true;
            playbackRevisionRef.current = state.playback.revision;
          }
          if (state.poll) setPoll(state.poll);
          if (state.qa) setQa(state.qa);
          if ("questions" in state && state.questions) {
            setQuestions(state.questions);
          }
          if (state.activeLinks) {
            setLinks(state.activeLinks);
          }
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
      disconnect();
    };
  }, [sessionCode, token, syncServerPosition]);

  // Actions with local broadcast + socket + API sync
  const triggerNavigate = useCallback(
    async (nextSlide: number, nextStep: number) => {
      // Slidev positions are confirmed by the stage runtime; optimistic local
      // moves would desync the remote from the server and the audience.
      if (deck.source === "slidev" || confirmedPlaybackRef.current) {
        buzz(12);
        if (!token) return;
        const type =
          nextSlide === slideIndex + 1
            ? "NEXT_STEP"
            : nextSlide === slideIndex - 1
              ? "PREVIOUS_STEP"
              : "GO_TO_SLIDE";
        const hasVirtualQr = deck.slides[0]?.id === "slide-0-qr";
        const runtimeSlide = hasVirtualQr
          ? Math.max(1, nextSlide)
          : nextSlide + 1;
        const runPlayback = async (expectedRevision: number) => {
          const state = await presentationApi.playback(sessionCode, token, {
            commandId: crypto.randomUUID(),
            expectedRevision,
            type,
            payload: type === "GO_TO_SLIDE" ? { slide: runtimeSlide } : {},
          });
          if (state.playback) {
            confirmedPlaybackRef.current = true;
            playbackRevisionRef.current = state.playback.revision;
          }
          setPlaybackError(null);
        };
        try {
          await runPlayback(playbackRevisionRef.current);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Falha ao navegar";
          if (/revision|conflict|409/i.test(message)) {
            try {
              const latest =
                await presentationApi.getPublicSession(sessionCode);
              if (latest.playback) {
                playbackRevisionRef.current = latest.playback.revision;
                await runPlayback(latest.playback.revision);
                return;
              }
            } catch {
              // Fall through to report error
            }
          }
          setPlaybackError(message);
        }
        return;
      }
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

      // 3. Socket Remote Key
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
    [sessionCode, token, slideIndex, deck.source],
  );

  const handleNext = useCallback(() => {
    if (deck.source === "slidev" || confirmedPlaybackRef.current) {
      void triggerNavigate(slideIndex + 1, 0);
      return;
    }
    const current = deck.slides[slideIndex];
    const maxSteps = current?.steps?.length || 0;
    if (maxSteps > 0 && stepIndex < maxSteps - 1) {
      triggerNavigate(slideIndex, stepIndex + 1);
    } else if (slideIndex < deck.slides.length - 1) {
      triggerNavigate(slideIndex + 1, 0);
    }
  }, [deck.source, deck.slides, slideIndex, stepIndex, triggerNavigate]);

  const handlePrev = useCallback(() => {
    if (slideIndex <= 0 && stepIndex <= 0) return;
    if (deck.source === "slidev" || confirmedPlaybackRef.current) {
      void triggerNavigate(slideIndex - 1, 0);
      return;
    }
    if (stepIndex > 0) {
      triggerNavigate(slideIndex, stepIndex - 1);
    } else if (slideIndex > 0) {
      const prevSlide = deck.slides[slideIndex - 1];
      const prevSteps = prevSlide?.steps?.length || 0;
      triggerNavigate(slideIndex - 1, prevSteps > 0 ? prevSteps - 1 : 0);
    }
  }, [deck.source, deck.slides, slideIndex, stepIndex, triggerNavigate]);

  const toggleBlackout = useCallback(() => {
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
  }, [isBlackout, sessionCode, token]);

  const triggerFullscreen = useCallback(() => {
    buzz(16);
    channel.current?.postMessage({ type: "fullscreen" });
    if (socketRef.current?.sendRemoteKey) {
      socketRef.current.sendRemoteKey({ key: "f" });
    }
  }, []);

  const togglePoll = () => {
    const next = !poll.open;
    const nextPoll = { ...poll, open: next };
    setPoll(nextPoll);
    buzz(16);
    channel.current?.postMessage({
      type: "poll",
      poll: nextPoll,
    });
    if (socketRef.current?.sendPollToggle) {
      socketRef.current.sendPollToggle(next);
    }
    presentationApi.togglePoll(sessionCode, next, token).catch(() => {});
  };

  // --- Live Q&A (Perguntas ao Vivo) Handlers ---
  const postQaBroadcast = (
    qaState: PresentationQaRound,
    qList: PresentationQuestion[],
  ) => {
    const publicList = (qList || [])
      .filter((q) => ["approved", "highlighted", "answered"].includes(q.status))
      .map(({ senderCid: _cid, ...rest }) => rest);
    channel.current?.postMessage({
      type: "qa",
      qa: qaState,
      questions: qList,
      publicQuestions: publicList,
    });
  };

  const handleReleaseLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setShowAuthModal(true);
      return;
    }
    const title = linkTitleInput.trim();
    let url = linkUrlInput.trim();
    if (!title || !url || isAddingLink) return;
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }

    setIsAddingLink(true);
    try {
      const state = editingLinkId
        ? await presentationApi.updateLink(sessionCode, token, editingLinkId, {
            title,
            url,
          })
        : await presentationApi.addLink(sessionCode, token, {
            title,
            url,
          });
      if (state.activeLinks) {
        setLinks(state.activeLinks);
        if (typeof BroadcastChannel !== "undefined") {
          try {
            const ch = new BroadcastChannel(`meetstack_deck_${sessionCode}`);
            ch.postMessage({ type: "links", activeLinks: state.activeLinks });
            ch.close();
          } catch {
            /* ignore */
          }
        }
      }
      setLinkTitleInput("");
      setLinkUrlInput("");
      setEditingLinkId(null);
      buzz(12);
    } catch (err: any) {
      alert(err.message || "Erro ao salvar link");
    } finally {
      setIsAddingLink(false);
    }
  };

  const handleDeleteLink = async (linkId: string) => {
    if (!token) {
      setShowAuthModal(true);
      return;
    }
    try {
      const state = await presentationApi.deleteLink(
        sessionCode,
        token,
        linkId,
      );
      if (state.activeLinks) {
        setLinks(state.activeLinks);
        if (typeof BroadcastChannel !== "undefined") {
          try {
            const ch = new BroadcastChannel(`meetstack_deck_${sessionCode}`);
            ch.postMessage({ type: "links", activeLinks: state.activeLinks });
            ch.close();
          } catch {
            /* ignore */
          }
        }
      }
      if (editingLinkId === linkId) {
        setEditingLinkId(null);
        setLinkTitleInput("");
        setLinkUrlInput("");
      }
      buzz(10);
    } catch (err: any) {
      alert(err.message || "Erro ao excluir link");
    }
  };

  const handleOpenQa = async (overrideConfig?: {
    targetAnswers: number | null;
    durationMinutes: number | null;
    moderation: "manual" | "auto";
  }) => {
    if (!token) {
      setShowAuthModal(true);
      return;
    }
    try {
      const configToUse = overrideConfig || qaOpenConfig;
      const state = await presentationApi.openQa(
        sessionCode,
        token,
        configToUse,
      );
      setQa(state.qa);
      if (state.questions) setQuestions(state.questions);
      socketRef.current?.sendQaOpen?.(configToUse);
      postQaBroadcast(state.qa, state.questions || []);
      buzz(16);
    } catch (err: any) {
      alert(err.message || "Erro ao abrir perguntas");
    }
  };

  const handleToggleSubmissions = async (accepting: boolean) => {
    if (!token) return;
    try {
      const state = await presentationApi.toggleQaSubmissions(
        sessionCode,
        token,
        {
          accept: accepting,
          targetAnswers: qaOpenConfig.targetAnswers,
          durationMinutes: qaOpenConfig.durationMinutes,
        },
      );
      setQa(state.qa);
      if (state.questions) setQuestions(state.questions);
      socketRef.current?.sendQaSubmissions?.({
        accept: accepting,
        targetAnswers: qaOpenConfig.targetAnswers,
        durationMinutes: qaOpenConfig.durationMinutes,
      });
      postQaBroadcast(state.qa, state.questions || []);
      buzz(10);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handlePublishQuestion = async (qId: string) => {
    if (!token) return;
    try {
      const state = await presentationApi.publishQuestion(
        sessionCode,
        qId,
        token,
      );
      setQa(state.qa);
      if (state.questions) setQuestions(state.questions);
      socketRef.current?.sendQaAction?.("publish", qId);
      postQaBroadcast(state.qa, state.questions || []);
      buzz(10);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleHighlightQuestion = async (qId: string) => {
    if (!token) return;
    try {
      const state = await presentationApi.highlightQuestion(
        sessionCode,
        qId,
        token,
      );
      setQa(state.qa);
      if (state.questions) setQuestions(state.questions);
      socketRef.current?.sendQaAction?.("highlight", qId);
      postQaBroadcast(state.qa, state.questions || []);
      buzz(15);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleAnswerQuestion = async (qId: string) => {
    if (!token) return;
    try {
      const state = await presentationApi.answerQuestion(
        sessionCode,
        qId,
        token,
      );
      setQa(state.qa);
      if (state.questions) setQuestions(state.questions);
      socketRef.current?.sendQaAction?.("answer", qId);
      postQaBroadcast(state.qa, state.questions || []);
      buzz(20);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDismissQuestion = async (qId: string) => {
    if (!token) return;
    try {
      const state = await presentationApi.dismissQuestion(
        sessionCode,
        qId,
        token,
      );
      setQa(state.qa);
      if (state.questions) setQuestions(state.questions);
      socketRef.current?.sendQaAction?.("dismiss", qId);
      postQaBroadcast(state.qa, state.questions || []);
      buzz(10);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleToggleStageVisibility = async (show: boolean) => {
    if (!token) return;
    try {
      const state = await presentationApi.setQaVisibility(sessionCode, token, {
        showOnStage: show,
      });
      setQa(state.qa);
      if (state.questions) setQuestions(state.questions);
      socketRef.current?.sendQaVisibility?.(show);
      postQaBroadcast(state.qa, state.questions || []);
      buzz(10);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCloseQaRound = async () => {
    if (!token) return;
    try {
      const state = await presentationApi.closeQa(sessionCode, token);
      setQa(state.qa);
      if (state.questions) setQuestions(state.questions);
      postQaBroadcast(state.qa, state.questions || []);
      buzz(20);
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Keyboard shortcut listener (ignores when typing in input/textarea)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement?.tagName || "").toLowerCase();
      if (activeTag === "input" || activeTag === "textarea") return;

      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        handleNext();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        handlePrev();
      } else if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        toggleBlackout();
      } else if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        togglePoll();
      } else if (e.key === "q" || e.key === "Q") {
        e.preventDefault();
        setShowQaModal((prev) => !prev);
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        triggerFullscreen();
      } else if (e.key === "?") {
        e.preventDefault();
        setShowHelpModal((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    handleNext,
    handlePrev,
    toggleBlackout,
    triggerFullscreen,
    poll,
    sessionCode,
    token,
  ]);

  // Touchpad laser pointer handlers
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
  const isExternalDeck =
    deck.source === "google_slides" || deck.source === "canva";

  const minuteToSeconds = (m?: string) => {
    if (!m) return 0;
    const [mins, secs] = m.split(":").map(Number);
    return (mins || 0) * 60 + (secs || 0);
  };
  const targetSeconds = minuteToSeconds(currentSlide.minute);
  const drift = targetSeconds > 0 ? elapsedSeconds - targetSeconds : 0;

  if (sessionEndedReason) {
    return (
      <div
        data-testid="remote-session-ended"
        className="fixed inset-0 bg-[#111513] text-[#F1F3EE] flex flex-col items-center justify-center p-6 text-center"
        style={{
          fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        }}
      >
        <div className="max-w-sm w-full p-6 rounded-2xl bg-[#1D2420] border border-[#334139] shadow-2xl space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-zinc-800/90 border border-zinc-700 text-zinc-300 flex items-center justify-center">
            <EyeOff className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#A8C5AE] font-bold">
              MeetStack Remote · #{sessionCode}
            </div>
            <h1 className="text-lg font-bold text-white">
              {sessionEndedReason === "not_found"
                ? "Sessão não encontrada"
                : "Sessão encerrada"}
            </h1>
            <p className="text-xs text-[#A1AAA2] leading-relaxed">
              {sessionEndedReason === "not_found"
                ? "Esta apresentação foi excluída ou o código informado não está mais disponível."
                : "Esta apresentação foi encerrada. O controle remoto foi desativado."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 bg-[#111513] text-[#F1F3EE] select-none touch-manipulation overflow-y-auto pb-28 md:pb-6"
      style={{
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      <div className="w-full max-w-5xl mx-auto flex flex-col p-3 md:p-6 gap-4">
        {playbackError && (
          <div
            role="alert"
            className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-mono"
          >
            {playbackError}
          </div>
        )}
        {/* Reconnecting banner if socket disconnects */}
        {isReconnecting && (
          <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center justify-center gap-2 animate-pulse">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>
              Reconectando ao servidor... Recuperando posição sincronizada.
            </span>
          </div>
        )}

        {/* 1. Header (Pos, Status, Clock, Audience, Help) */}
        <header className="flex items-center justify-between gap-3 pb-3 border-b border-[#334139] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-sm font-bold text-[#A8C5AE]">
              {pad(slideIndex + 1)}/{pad(deck.slides.length)}
            </span>
            <span className="text-xs text-[#A1AAA2] truncate font-medium">
              {currentSlide.block || deck.title}
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono text-xs text-[#A1AAA2]">
            {/* Slide Timer */}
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

            {/* Connection Status Pill */}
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

            {/* Help / Shortcuts Button */}
            <button
              onClick={() => setShowHelpModal(true)}
              className="p-1 rounded-md text-[#A1AAA2] hover:text-[#F1F3EE] hover:bg-[#1D2420] transition-colors"
              title="Atalhos de teclado (?)"
              aria-label="Ajuda e atalhos"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* 2. Responsive Main Grid: Desktop side-by-side / Mobile stacked */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* Column A: Interactive Slide Preview & Ergonomic Controls (md:col-span-7) */}
          <div className="md:col-span-7 space-y-3">
            {/* Interactive Touchpad Slide Preview (16:9 aspect ratio) */}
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
                  backgroundImage:
                    "radial-gradient(#334139 1px, transparent 1px)",
                  backgroundSize: "16px 16px",
                }}
              >
                {/* Corner Reticles */}
                <div className="absolute top-1 left-1 w-2 h-2 border-t border-l border-[#A1AAA2]/40 pointer-events-none" />
                <div className="absolute top-1 right-1 w-2 h-2 border-t border-r border-[#A1AAA2]/40 pointer-events-none" />
                <div className="absolute bottom-1 left-1 w-2 h-2 border-b border-l border-[#A1AAA2]/40 pointer-events-none" />
                <div className="absolute bottom-1 right-1 w-2 h-2 border-b border-r border-[#A1AAA2]/40 pointer-events-none" />

                <div className="flex items-center justify-between z-10">
                  <div className="text-[11px] font-bold text-[#F1F3EE] truncate max-w-[75%]">
                    {currentSlide.title}
                  </div>
                  <div className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#1D2420] border border-[#334139] text-[#A8C5AE]">
                    {pointerMode === "laser"
                      ? t("presentations:laserMode", "Laser")
                      : t("presentations:spotMode", "Holofote")}
                  </div>
                </div>

                {/* Slide visual thumbnail / embed disclaimer */}
                {currentSlide.imageUrl ? (
                  <img
                    src={currentSlide.thumbnailUrl || currentSlide.imageUrl}
                    alt={currentSlide.title}
                    className="absolute inset-0 w-full h-full object-contain opacity-40 pointer-events-none select-none"
                  />
                ) : currentSlide.externalEmbedUrl ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center pointer-events-none select-none bg-black/40">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 mb-1">
                      {currentSlide.sourceType === "canva"
                        ? "Canva Embed"
                        : deck.source === "slidev" ||
                            currentSlide.sourceType === "slidev"
                          ? "Slidev"
                          : "Google Slides Embed"}
                    </span>
                    <span className="text-[10px] text-[#A1AAA2]">
                      {t(
                        "presentations:externalRemoteHint",
                        "Use o palco/teclado para navegar · Toque para Laser",
                      )}
                    </span>
                  </div>
                ) : (
                  <div className="my-auto pointer-events-none opacity-40 overflow-hidden line-clamp-2 text-xs">
                    {currentSlide.content}
                  </div>
                )}

                <div className="text-[9px] font-mono text-[#A1AAA2] flex justify-between items-center z-10">
                  <span>
                    {t(
                      "presentations:touchToPoint",
                      "Toque & Arraste para Apontar",
                    )}
                  </span>
                  {reactionCount > 0 && (
                    <span className="flex items-center gap-1 text-amber-400 font-bold">
                      <Flame className="w-3 h-3" /> {reactionCount}
                    </span>
                  )}
                </div>

                {/* Blackout overlay */}
                {isBlackout && (
                  <div className="absolute inset-0 bg-black/85 flex items-center justify-center font-mono text-xs uppercase tracking-widest text-[#A1AAA2] font-bold pointer-events-none">
                    {t(
                      "presentations:stageBlackoutOverlay",
                      "Palco em Blackout",
                    )}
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

            {/* Desktop Position Indicator and Navigation Buttons close to preview */}
            <div className="hidden md:flex items-center justify-between gap-3 p-3 rounded-xl bg-[#1D2420] border border-[#334139]">
              <div className="text-xs font-mono text-[#A1AAA2]">
                Slide{" "}
                <strong className="text-[#F1F3EE]">{slideIndex + 1}</strong> de{" "}
                {deck.slides.length}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrev}
                  disabled={slideIndex === 0 && stepIndex === 0}
                  className="px-4 py-2 rounded-lg bg-[#28312B] hover:bg-[#334139] disabled:opacity-30 text-[#F1F3EE] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Voltar</span>
                </button>

                <button
                  onClick={handleNext}
                  disabled={slideIndex >= deck.slides.length - 1}
                  className="px-5 py-2 rounded-lg bg-[#A8C5AE] hover:bg-[#BAD3BE] disabled:opacity-30 text-[#111513] text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <span>Avançar</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Tools Rows */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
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
                className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
                  poll.open
                    ? "bg-emerald-500/20 border-emerald-500/60 text-emerald-300 shadow-sm ring-1 ring-emerald-500/40"
                    : "bg-[#1D2420] hover:bg-[#28312B] border-[#334139] text-[#F1F3EE]"
                }`}
                title={
                  poll.open
                    ? `Encerrar Enquete [P] (👍 ${poll.up} · 👎 ${poll.down})`
                    : "Abrir Enquete Interativa [P]"
                }
              >
                <BarChart2
                  className={`w-3.5 h-3.5 ${
                    poll.open
                      ? "text-emerald-400 animate-pulse"
                      : "text-[#A1AAA2]"
                  }`}
                />
                <span>
                  {poll.open ? (
                    <span className="flex items-center gap-1.5">
                      <span>{t("presentations:pollClose", "Fechar")}</span>
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/30 text-emerald-200 font-mono text-[10px] font-bold">
                        {poll.up + poll.down}
                      </span>
                    </span>
                  ) : (
                    <span>{t("presentations:pollToggle", "Enquete 👍")}</span>
                  )}
                </span>
              </button>

              <button
                onClick={() => {
                  setShowQaModal(true);
                  buzz(10);
                }}
                className={`min-h-[46px] py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95 ${
                  qa.open
                    ? "bg-teal/20 border-teal text-teal shadow-sm ring-1 ring-teal/40"
                    : "bg-[#1D2420] hover:bg-[#28312B] border-[#334139] text-[#F1F3EE]"
                }`}
                title={
                  qa.open
                    ? `Perguntas Ativas (${questions.filter((q) => q.status === "pending").length} pendentes)`
                    : "Abrir Perguntas da Plateia (Q&A) [Q]"
                }
              >
                <MessageSquare
                  className={`w-3.5 h-3.5 ${
                    qa.open ? "text-teal animate-pulse" : "text-[#A1AAA2]"
                  }`}
                />
                <span>
                  {qa.open ? (
                    <span className="flex items-center gap-1.5">
                      <span>Perguntas</span>
                      <span className="px-1.5 py-0.5 rounded-full bg-teal/30 text-teal font-mono text-[10px] font-bold">
                        {questions.filter((q) => q.status === "pending")
                          .length > 0
                          ? `${questions.filter((q) => q.status === "pending").length}p`
                          : `${qa.answeredCount}${qa.targetAnswers ? `/${qa.targetAnswers}` : ""}`}
                      </span>
                    </span>
                  ) : (
                    <span>Perguntas 💬</span>
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowLinksModal(true);
                  buzz(10);
                }}
                className={`col-span-2 min-h-[44px] py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95 ${
                  links.length > 0
                    ? "bg-[#1D2420] border-[#5E9E8D]/50 text-[#F1F3EE]"
                    : "bg-[#1D2420] hover:bg-[#28312B] border-[#334139] text-[#F1F3EE]"
                }`}
              >
                <Link2 className="w-3.5 h-3.5 text-[#A8C5AE]" />
                <span>Links & Materiais</span>
                {links.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#5E9E8D]/25 text-[#A8C5AE] font-mono text-[10px] font-bold">
                    {links.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Column B: Speaker Notes & Next Slide Preview (md:col-span-5) */}
          <div className="md:col-span-5 space-y-3">
            {/* Private Speaker Notes Section */}
            <div className="rounded-xl bg-[#1D2420] p-4 border border-[#334139] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-mono text-[#A1AAA2] font-bold tracking-wider">
                  {t(
                    "presentations:speakerNotes",
                    "Notas do Orador (Privadas)",
                  )}
                </span>
                {!token && (
                  <button
                    onClick={() => setShowAuthModal(true)}
                    className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1"
                  >
                    <Key className="w-3 h-3" /> Orador
                  </button>
                )}
              </div>

              {isExternalDeck ? (
                <div className="p-3 rounded-lg bg-black/30 border border-[#334139] text-xs text-[#A1AAA2] space-y-1">
                  <p className="font-semibold text-cyan-400">
                    Apresentação Externa
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    O avanço de slides é controlado diretamente pelo player do
                    Google/Canva no telão. Use as ferramentas de Laser,
                    Holofote, Cronômetro e Enquetes neste controle.
                  </p>
                </div>
              ) : activeNotes ? (
                <div className="text-xs leading-relaxed text-[#F1F3EE] font-normal max-h-56 overflow-y-auto pr-1">
                  <SlideMarkdownRenderer
                    content={activeNotes}
                    size="remote"
                    accentColor="blue"
                  />
                </div>
              ) : currentSlide.content ? (
                <div className="space-y-1">
                  <p className="text-[11px] text-[#A1AAA2] italic">
                    {t("presentations:slideScript", "Roteiro do Slide:")}
                  </p>
                  <div className="max-h-40 overflow-y-auto text-xs text-[#F1F3EE]">
                    <SlideMarkdownRenderer
                      content={currentSlide.content}
                      size="remote"
                      accentColor="blue"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[#A1AAA2]/70 italic">
                  Sem notas para este slide.
                </p>
              )}
            </div>

            {/* Next Slide Preview Box */}
            {nextSlide && (
              <div className="rounded-xl bg-[#1D2420] p-3.5 border border-[#334139] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#A8C5AE] font-semibold font-mono uppercase text-[10px] tracking-wider">
                    {t("presentations:nextSlideCallout", "Próximo Slide:")}
                  </span>
                  <span className="font-mono text-[11px] text-[#A1AAA2]">
                    #{slideIndex + 2}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  {nextSlide.imageUrl ? (
                    <img
                      src={nextSlide.thumbnailUrl || nextSlide.imageUrl}
                      alt={nextSlide.title}
                      className="w-16 h-10 object-cover rounded border border-[#334139] bg-black shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-10 rounded border border-[#334139] bg-black flex items-center justify-center text-[10px] text-[#A1AAA2] shrink-0 font-mono">
                      #{slideIndex + 2}
                    </div>
                  )}
                  <p className="text-xs font-semibold text-[#F1F3EE] truncate flex-1">
                    {nextSlide.title}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Mobile Thumb-Friendly Fixed Bottom Navigation Bar (hidden on md) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#111513]/95 backdrop-blur-md border-t border-[#334139] p-3 flex gap-2">
        <button
          onClick={handlePrev}
          disabled={slideIndex === 0 && stepIndex === 0}
          className="w-1/3 h-14 rounded-xl bg-[#1D2420] hover:bg-[#28312B] disabled:opacity-30 border border-[#334139] text-[#F1F3EE] font-bold flex items-center justify-center active:scale-95 transition-transform"
          aria-label={t("presentations:prevSlide", "Voltar")}
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <button
          onClick={handleNext}
          disabled={slideIndex >= deck.slides.length - 1}
          className="w-2/3 h-14 rounded-xl bg-[#A8C5AE] hover:bg-[#BAD3BE] disabled:opacity-30 text-[#111513] font-black text-base flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-transform"
          aria-label={t("presentations:advanceSlide", "Avançar")}
        >
          <span>{t("presentations:nextSlide", "PRÓXIMO")}</span>
          <ChevronRight className="w-6 h-6" />
        </button>
      </nav>

      {/* Links & Materiais Modal (Linktree for Presentation) */}
      {showLinksModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in"
        >
          <div className="bg-[#181F1A] border border-[#334139] rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 max-w-md w-full max-h-[90vh] flex flex-col space-y-4 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-[#334139] shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-[#5E9E8D]/20 text-[#A8C5AE] border border-[#5E9E8D]/30">
                  <Link2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Links & Materiais
                  </h3>
                  <p className="text-[11px] text-[#A1AAA2]">
                    Compartilhe links com a plateia em tempo real.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLinksModal(false)}
                className="p-1 rounded-lg text-[#A1AAA2] hover:text-white hover:bg-[#28312B] transition-colors"
                aria-label="Fechar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleReleaseLink} className="space-y-2.5 shrink-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[10px] font-mono uppercase tracking-wider text-[#A1AAA2]">
                    Título
                  </label>
                  <input
                    type="text"
                    value={linkTitleInput}
                    onChange={(e) => setLinkTitleInput(e.target.value)}
                    placeholder="Ex: Repositório GitHub"
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[#111513] border border-[#334139] text-xs text-white placeholder-[#687369] focus:outline-none focus:border-[#5E9E8D]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-mono uppercase tracking-wider text-[#A1AAA2]">
                    URL
                  </label>
                  <input
                    type="text"
                    value={linkUrlInput}
                    onChange={(e) => setLinkUrlInput(e.target.value)}
                    placeholder="https://..."
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[#111513] border border-[#334139] text-xs text-white placeholder-[#687369] focus:outline-none focus:border-[#5E9E8D]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={
                    isAddingLink ||
                    !linkTitleInput.trim() ||
                    !linkUrlInput.trim()
                  }
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#5E9E8D] hover:bg-[#4e8a7a] disabled:opacity-50 text-[#0B0F0C] font-bold text-xs transition-colors"
                >
                  {isAddingLink
                    ? "Salvando..."
                    : editingLinkId
                      ? "Salvar Alterações"
                      : "Adicionar Link à Apresentação"}
                </button>
                {editingLinkId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingLinkId(null);
                      setLinkTitleInput("");
                      setLinkUrlInput("");
                    }}
                    className="py-2.5 px-3 rounded-xl bg-[#28312B] hover:bg-[#334139] text-xs font-semibold text-zinc-300 transition-colors"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </form>

            <div className="flex-1 overflow-y-auto space-y-2 pt-2 border-t border-[#334139]/60">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#A1AAA2] font-bold">
                Links publicados ({links.length})
              </div>
              {links.length === 0 ? (
                <p className="text-xs text-zinc-500 italic py-4 text-center">
                  Nenhum link adicionado ainda.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {links.map((link) => (
                    <div
                      key={link.id}
                      className={`p-2.5 rounded-xl bg-[#111513] border flex items-center justify-between gap-2 text-xs transition-colors ${
                        editingLinkId === link.id
                          ? "border-[#5E9E8D]"
                          : "border-[#334139]"
                      }`}
                    >
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 flex-1 group"
                      >
                        <div className="font-semibold text-white truncate group-hover:text-[#A8C5AE] flex items-center gap-1">
                          <span className="truncate">{link.title}</span>
                          <ExternalLink className="w-3 h-3 text-[#A1AAA2] shrink-0" />
                        </div>
                        <div className="text-[10px] font-mono text-[#A8C5AE]/80 truncate">
                          {link.url}
                        </div>
                      </a>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLinkId(link.id);
                            setLinkTitleInput(link.title);
                            setLinkUrlInput(link.url);
                          }}
                          className="px-2 py-1 rounded-lg bg-[#1D2420] hover:bg-[#28312B] border border-[#334139] text-[10px] font-semibold text-zinc-200 transition-colors"
                          title="Editar link"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLink(link.id)}
                          className="p-1.5 rounded-lg bg-[#1D2420] hover:bg-red-500/20 border border-[#334139] hover:border-red-500/40 text-zinc-400 hover:text-red-400 transition-colors"
                          title="Excluir link"
                          aria-label="Excluir link"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Live Q&A Drawer / Modal */}
      {showQaModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in"
        >
          <div className="bg-[#181F1A] border border-[#334139] rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 max-w-xl w-full max-h-[92vh] flex flex-col space-y-4 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#334139] shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-teal/20 text-teal border border-teal/30">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Perguntas ao Vivo</span>
                    {qa.open && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        {qa.acceptingSubmissions
                          ? "Envios Abertos"
                          : "Envios Fechados"}
                      </span>
                    )}
                  </h3>
                  <p className="text-[11px] text-[#A1AAA2]">
                    Modere perguntas e destaque respostas no telão.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowQaModal(false)}
                className="p-1 rounded-lg text-[#A1AAA2] hover:text-white hover:bg-[#28312B] transition-colors"
                aria-label="Fechar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto min-h-0 space-y-4 pr-1">
              {!qa.open ? (
                /* Configuration Form for Opening a New Q&A Round */
                <div className="space-y-4 py-2">
                  <div className="p-3.5 rounded-xl bg-[#111513] border border-[#334139] space-y-3">
                    <h4 className="text-xs font-bold text-[#A8C5AE] uppercase tracking-wider">
                      Configuração da Rodada
                    </h4>

                    {/* Meta de Respostas */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <label className="font-medium text-[#F1F3EE]">
                          Meta de respostas:
                        </label>
                        <span className="text-[11px] text-[#A1AAA2]">
                          {qaOpenConfig.targetAnswers
                            ? `${qaOpenConfig.targetAnswers} perguntas`
                            : "Livre"}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[
                          { label: "Livre", val: null },
                          { label: "3", val: 3 },
                          { label: "5", val: 5 },
                          { label: "10", val: 10 },
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() =>
                              setQaOpenConfig((prev) => ({
                                ...prev,
                                targetAnswers: opt.val,
                              }))
                            }
                            className={`py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                              qaOpenConfig.targetAnswers === opt.val
                                ? "bg-teal text-white border-teal shadow-xs"
                                : "bg-[#1D2420] text-[#A1AAA2] border-[#334139] hover:text-white hover:bg-[#28312B]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Duração do Envio */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <label className="font-medium text-[#F1F3EE]">
                          Duração do envio:
                        </label>
                        <span className="text-[11px] text-[#A1AAA2]">
                          {qaOpenConfig.durationMinutes
                            ? `${qaOpenConfig.durationMinutes} min`
                            : "Sem limite"}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[
                          { label: "Sem limite", val: null },
                          { label: "2 min", val: 2 },
                          { label: "5 min", val: 5 },
                          { label: "10 min", val: 10 },
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() =>
                              setQaOpenConfig((prev) => ({
                                ...prev,
                                durationMinutes: opt.val,
                              }))
                            }
                            className={`py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                              qaOpenConfig.durationMinutes === opt.val
                                ? "bg-teal text-white border-teal shadow-xs"
                                : "bg-[#1D2420] text-[#A1AAA2] border-[#334139] hover:text-white hover:bg-[#28312B]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Modo de Publicação */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[#F1F3EE]">
                        Publicação:
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setQaOpenConfig((prev) => ({
                              ...prev,
                              moderation: "manual",
                            }))
                          }
                          className={`p-2.5 rounded-xl text-left border transition-all ${
                            qaOpenConfig.moderation === "manual"
                              ? "bg-teal/15 border-teal text-white ring-1 ring-teal/50"
                              : "bg-[#1D2420] border-[#334139] text-[#A1AAA2] hover:text-white"
                          }`}
                        >
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            <span>Com moderação</span>
                            <span className="px-1.5 py-0.2 rounded text-[9px] bg-teal/20 text-teal font-mono">
                              Padrão
                            </span>
                          </div>
                          <p className="text-[10px] text-[#A1AAA2] mt-0.5">
                            Perguntas entram na fila privada para aprovação
                            prévia.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setQaOpenConfig((prev) => ({
                              ...prev,
                              moderation: "auto",
                            }))
                          }
                          className={`p-2.5 rounded-xl text-left border transition-all ${
                            qaOpenConfig.moderation === "auto"
                              ? "bg-teal/15 border-teal text-white ring-1 ring-teal/50"
                              : "bg-[#1D2420] border-[#334139] text-[#A1AAA2] hover:text-white"
                          }`}
                        >
                          <div className="text-xs font-bold text-white">
                            Automática
                          </div>
                          <p className="text-[10px] text-[#A1AAA2] mt-0.5">
                            Perguntas chegam à plateia e ao telão assim que
                            enviadas.
                          </p>
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => handleOpenQa()}
                    className="w-full py-3 rounded-xl bg-teal hover:opacity-95 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-transform active:scale-98"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Abrir perguntas</span>
                  </button>
                </div>
              ) : (
                /* Active Q&A Round Controls & Queue */
                <div className="space-y-3">
                  {/* Round Metrics & Progress Dashboard */}
                  <div className="p-3.5 rounded-xl bg-[#111513] border border-[#334139] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      {/* Timer */}
                      <div className="flex items-center gap-1.5 font-mono">
                        <Clock className="w-3.5 h-3.5 text-teal" />
                        <span className="font-bold text-white">
                          {qa.closesAt && qa.open
                            ? `${Math.max(0, Math.ceil((qa.closesAt - nowMs) / 1000))}s restantes`
                            : "Sem limite de tempo"}
                        </span>
                      </div>

                      {/* Response Progress */}
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#A8C5AE]">
                          {qa.targetAnswers
                            ? `${qa.answeredCount} de ${qa.targetAnswers} respondidas`
                            : `${qa.answeredCount} respondidas`}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#1D2420] text-[#A1AAA2] font-mono text-[10px] border border-[#334139]">
                          {
                            questions.filter((q) => q.status === "pending")
                              .length
                          }{" "}
                          pendentes
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar if Target Answers */}
                    {qa.targetAnswers && (
                      <div className="w-full bg-[#1D2420] h-2 rounded-full overflow-hidden border border-[#334139]/40">
                        <div
                          className="bg-teal h-full transition-all duration-300 rounded-full"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (qa.answeredCount / qa.targetAnswers) * 100,
                              ),
                            )}%`,
                          }}
                        />
                      </div>
                    )}

                    {/* Stage Presentation Toggle Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#334139]/60">
                      <div className="flex items-center gap-1.5">
                        {qa.highlightedQuestionId &&
                          (qa.showOnStage ? (
                            <button
                              type="button"
                              onClick={() => handleToggleStageVisibility(false)}
                              className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium flex items-center gap-1 border border-zinc-700 transition-colors"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Voltar aos slides</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleStageVisibility(true)}
                              className="px-2.5 py-1 rounded-lg bg-teal hover:opacity-90 text-white text-xs font-semibold flex items-center gap-1 shadow-xs transition-colors"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Mostrar pergunta novamente</span>
                            </button>
                          ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {qa.acceptingSubmissions ? (
                          <button
                            type="button"
                            onClick={() => handleToggleSubmissions(false)}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/20 text-xs font-medium transition-colors"
                          >
                            Fechar envios
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleSubmissions(true)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/20 text-xs font-medium transition-colors"
                          >
                            Reabrir envios
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleCloseQaRound}
                          className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs font-medium flex items-center gap-1 transition-colors"
                        >
                          <StopCircle className="w-3 h-3" />
                          <span>Encerrar rodada</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Question Queue Tabs */}
                  <div className="flex border-b border-[#334139] text-xs font-medium">
                    {[
                      {
                        key: "pending",
                        label: "Pendentes",
                        count: questions.filter((q) => q.status === "pending")
                          .length,
                      },
                      {
                        key: "approved",
                        label: "Publicadas",
                        count: questions.filter(
                          (q) =>
                            q.status === "approved" ||
                            q.status === "highlighted",
                        ).length,
                      },
                      {
                        key: "answered",
                        label: "Respondidas",
                        count: questions.filter((q) => q.status === "answered")
                          .length,
                      },
                      { key: "all", label: "Todas", count: questions.length },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        onClick={() => setQaTab(tab.key as any)}
                        className={`pb-2 px-3 border-b-2 flex items-center gap-1.5 transition-colors ${
                          qaTab === tab.key
                            ? "border-teal text-white font-bold"
                            : "border-transparent text-[#A1AAA2] hover:text-white"
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-[#1D2420] text-[10px] font-mono">
                          {tab.count}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Filtered Questions List */}
                  <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
                    {questions
                      .filter((q) => {
                        if (qaTab === "pending") return q.status === "pending";
                        if (qaTab === "approved")
                          return (
                            q.status === "approved" ||
                            q.status === "highlighted"
                          );
                        if (qaTab === "answered")
                          return q.status === "answered";
                        return true;
                      })
                      .map((q) => {
                        const isHighlighted = qa.highlightedQuestionId === q.id;
                        const isAnswered = q.status === "answered";
                        return (
                          <div
                            key={q.id}
                            className={`p-3 rounded-xl border transition-all ${
                              isHighlighted
                                ? "bg-teal/15 border-teal ring-1 ring-teal/50 shadow-sm"
                                : isAnswered
                                  ? "bg-[#111513]/60 border-[#28312B] opacity-80"
                                  : "bg-[#1D2420] border-[#334139]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="text-xs font-bold text-white">
                                    {q.authorName || "Anônimo"}
                                  </span>
                                  {isHighlighted && (
                                    <span className="px-2 py-0.5 rounded-full bg-teal text-white text-[10px] font-bold animate-pulse">
                                      NO TELÃO
                                    </span>
                                  )}
                                  {isAnswered && (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-medium flex items-center gap-1">
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>Respondida</span>
                                    </span>
                                  )}
                                  {q.status === "pending" && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-medium">
                                      Moderação
                                    </span>
                                  )}
                                </div>
                                <p className="text-sm text-[#F1F3EE] leading-snug">
                                  {q.text}
                                </p>
                              </div>

                              <button
                                onClick={() => handleDismissQuestion(q.id)}
                                className="p-1 rounded text-[#A1AAA2] hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0"
                                title="Descartar pergunta"
                                aria-label="Descartar"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Live Reaction Counter if reactions present */}
                            {Object.keys(q.reactions || {}).length > 0 && (
                              <div className="flex items-center gap-2 mt-2 pt-2 border-t border-[#334139]/50 text-xs">
                                {Object.entries(q.reactions).map(
                                  ([emoji, count]) => (
                                    <span
                                      key={emoji}
                                      className="px-2 py-0.5 rounded-md bg-[#111513] border border-[#334139] font-mono text-[11px] text-[#A1AAA2]"
                                    >
                                      {emoji} {count}
                                    </span>
                                  ),
                                )}
                              </div>
                            )}

                            {/* Action Buttons */}
                            <div className="flex flex-wrap items-center gap-1.5 mt-2.5 pt-2 border-t border-[#334139]/40">
                              {q.status === "pending" && (
                                <button
                                  onClick={() => handlePublishQuestion(q.id)}
                                  className="px-2.5 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/20 text-xs font-semibold transition-colors"
                                >
                                  Publicar
                                </button>
                              )}

                              {!isHighlighted && (
                                <button
                                  onClick={() => handleHighlightQuestion(q.id)}
                                  className="px-2.5 py-1 rounded-lg bg-teal hover:opacity-90 text-white text-xs font-bold flex items-center gap-1 shadow-xs transition-colors"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Mostrar no telão</span>
                                </button>
                              )}

                              {!isAnswered && (
                                <button
                                  onClick={() => handleAnswerQuestion(q.id)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1 transition-colors"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Marcar como respondida</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}

                    {questions.filter((q) => {
                      if (qaTab === "pending") return q.status === "pending";
                      if (qaTab === "approved")
                        return (
                          q.status === "approved" || q.status === "highlighted"
                        );
                      if (qaTab === "answered") return q.status === "answered";
                      return true;
                    }).length === 0 && (
                      <div className="p-8 text-center text-xs text-[#A1AAA2] border border-dashed border-[#334139] rounded-xl">
                        Nenhuma pergunta nesta categoria.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Help Modal */}
      {showHelpModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
        >
          <div className="bg-[#1D2420] border border-[#334139] rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-[#334139]">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#A8C5AE]" />
                <span>Atalhos de Teclado</span>
              </h3>
              <button
                onClick={() => setShowHelpModal(false)}
                className="text-[#A1AAA2] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-[#F1F3EE]">
              <div className="flex justify-between items-center py-1">
                <span>Avançar slide</span>
                <kbd className="px-2 py-0.5 rounded bg-black/40 border border-[#334139] font-mono text-[11px]">
                  → ou Espaço
                </kbd>
              </div>
              <div className="flex justify-between items-center py-1">
                <span>Voltar slide</span>
                <kbd className="px-2 py-0.5 rounded bg-black/40 border border-[#334139] font-mono text-[11px]">
                  ←
                </kbd>
              </div>
              <div className="flex justify-between items-center py-1">
                <span>Pausar / Blackout</span>
                <kbd className="px-2 py-0.5 rounded bg-black/40 border border-[#334139] font-mono text-[11px]">
                  B
                </kbd>
              </div>
              <div className="flex justify-between items-center py-1">
                <span>Abrir / Fechar Enquete</span>
                <kbd className="px-2 py-0.5 rounded bg-black/40 border border-[#334139] font-mono text-[11px]">
                  P
                </kbd>
              </div>
              <div className="flex justify-between items-center py-1">
                <span>Tela Cheia (Telão)</span>
                <kbd className="px-2 py-0.5 rounded bg-black/40 border border-[#334139] font-mono text-[11px]">
                  F
                </kbd>
              </div>
            </div>

            <div className="pt-2 text-right">
              <button
                onClick={() => setShowHelpModal(false)}
                className="px-3.5 py-1.5 bg-[#28312B] hover:bg-[#334139] text-xs font-semibold rounded-lg text-white"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Token Authorization Modal */}
      {showAuthModal && (
        <div
          ref={authModalRef}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remote-pairing-modal-title"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              setShowAuthModal(false);
              return;
            }
            if (e.key === "Tab" && authModalRef.current) {
              const focusable = Array.from(
                authModalRef.current.querySelectorAll<HTMLElement>(
                  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
                ),
              );
              if (focusable.length === 0) return;
              const first = focusable[0]!;
              const last = focusable[focusable.length - 1]!;
              const active = document.activeElement;
              if (e.shiftKey) {
                if (
                  active === first ||
                  !authModalRef.current.contains(active)
                ) {
                  e.preventDefault();
                  last.focus();
                }
              } else if (
                active === last ||
                !authModalRef.current.contains(active)
              ) {
                e.preventDefault();
                first.focus();
              }
            }
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const raw = manualTokenInput.trim();
              if (!raw || isExchangingPair) return;
              if (/^[A-Fa-f0-9]{8,32}$/.test(raw)) {
                const ok = await exchangePairingCode(raw);
                if (ok) buzz(20);
              } else {
                setToken(raw);
                try {
                  sessionStorage.setItem(
                    `meetstack_remote_token_${sessionCode}`,
                    raw,
                  );
                } catch {
                  /* ignore */
                }
                setShowAuthModal(false);
                buzz(20);
              }
            }}
            className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-2xl"
          >
            <h3
              id="remote-pairing-modal-title"
              className="text-sm font-bold text-white flex items-center gap-2"
            >
              <Key className="w-4 h-4 text-blue-400" aria-hidden="true" /> Token
              de Acesso do Orador
            </h3>
            <p className="text-xs text-zinc-400">
              Insira o token recebido ao iniciar a sessão no Deck Manager para
              habilitar controle restrito:
            </p>
            <input
              type="text"
              autoFocus
              value={manualTokenInput}
              onChange={(e) => setManualTokenInput(e.target.value.trim())}
              placeholder="Código de pareamento (ex: A1B2C3D4E5F6)"
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-xs font-mono text-white placeholder-zinc-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus:border-blue-500"
              aria-label="Código de pareamento ou credencial remota"
              aria-invalid={Boolean(pairExchangeError)}
              aria-describedby={
                pairExchangeError ? "remote-pairing-error" : undefined
              }
            />
            {pairExchangeError && (
              <p
                id="remote-pairing-error"
                role="alert"
                className="text-xs text-rose-400"
              >
                {pairExchangeError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="px-3 py-1.5 text-xs text-zinc-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isExchangingPair || !manualTokenInput}
                className="px-4 py-1.5 bg-blue-600 disabled:opacity-50 text-white text-xs font-bold rounded-lg"
              >
                {isExchangingPair ? "Pareando..." : "Conectar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default RemoteControlView;
