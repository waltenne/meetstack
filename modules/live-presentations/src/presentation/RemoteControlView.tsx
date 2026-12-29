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
  RefreshCw,
  BarChart2,
  MessageSquare,
  Link2,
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
import { Button, SlideMarkdownRenderer } from "@meetstack/ui";
import { RemoteLinksDialog } from "./remote-control/RemoteLinksDialog.js";
import { RemoteQaDialog } from "./remote-control/RemoteQaDialog.js";
import { RemoteHelpDialog } from "./remote-control/RemoteHelpDialog.js";
import { RemoteAuthDialog } from "./remote-control/RemoteAuthDialog.js";

interface RemoteControlViewProps {
  sessionCode: string;
  initialToken?: string;
}

import { formatElapsedTime } from "@meetstack/ui";
const pad = (n: number) => String(n).padStart(2, "0");
const fmtTime = (seconds: number) => formatElapsedTime(seconds);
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
        if (admin.deck) {
          setDeck(normalizePresentationDeck(admin.deck));
        } else {
          const stageDeck = await presentationApi.getPublicDeck(
            sessionCode,
            token,
          );
          if (stageDeck) setDeck(normalizePresentationDeck(stageDeck));
        }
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
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setShowHelpModal(true)}
              className="h-7 w-7 text-[#A1AAA2] hover:text-[#F1F3EE] hover:bg-[#1D2420]"
              title="Atalhos de teclado (?)"
              aria-label="Ajuda e atalhos"
            >
              <HelpCircle className="w-4 h-4" />
            </Button>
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
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handlePrev}
                  disabled={slideIndex === 0 && stepIndex === 0}
                  className="bg-[#28312B] hover:bg-[#334139] text-[#F1F3EE] text-xs font-semibold gap-1.5"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Voltar</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleNext}
                  disabled={slideIndex >= deck.slides.length - 1}
                  className="bg-[#A8C5AE] hover:bg-[#BAD3BE] text-[#111513] text-xs font-bold gap-1.5 shadow-sm"
                >
                  <span>Avançar</span>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Tools Rows */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const next = pointerMode === "laser" ? "spot" : "laser";
                  setPointerMode(next);
                  buzz(8);
                }}
                className={`text-xs font-semibold gap-1.5 ${
                  pointerMode === "laser"
                    ? "bg-red-500/10 border-red-500/40 text-red-400 hover:bg-red-500/20"
                    : "bg-[#5E9E8D]/15 border-[#5E9E8D]/40 text-[#A8C5AE] hover:bg-[#5E9E8D]/25"
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                <span>
                  {pointerMode === "laser"
                    ? t("presentations:laserMode", "Laser")
                    : t("presentations:spotMode", "Holofote")}
                </span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleBlackout}
                className={`text-xs font-semibold gap-1.5 ${
                  isBlackout
                    ? "bg-amber-500/20 border-amber-500 text-amber-300 hover:bg-amber-500/30"
                    : "bg-[#1D2420] border-[#334139] text-[#F1F3EE] hover:bg-[#28312B]"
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
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={togglePoll}
                className={`text-xs font-semibold gap-1.5 transition-all active:scale-95 ${
                  poll.open
                    ? "bg-emerald-500/20 border-emerald-500/60 text-emerald-300 shadow-sm ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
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
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowQaModal(true);
                  buzz(10);
                }}
                className={`min-h-[46px] py-2.5 px-3 rounded-xl text-xs font-semibold gap-2 transition-all active:scale-95 ${
                  qa.open
                    ? "bg-teal/20 border-teal text-teal shadow-sm ring-1 ring-teal/40 hover:bg-teal/30"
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
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowLinksModal(true);
                  buzz(10);
                }}
                className={`col-span-2 min-h-[44px] py-2 px-3 rounded-xl text-xs font-semibold gap-2 transition-all active:scale-95 ${
                  links.length > 0
                    ? "bg-[#1D2420] border-[#5E9E8D]/50 text-[#F1F3EE] hover:bg-[#28312B]"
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
              </Button>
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
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowAuthModal(true)}
                    className="h-6 px-2 text-[10px] font-mono font-semibold bg-amber-500/20 text-amber-300 border-amber-500/30 gap-1 hover:bg-amber-500/30"
                  >
                    <Key className="w-3 h-3" /> Orador
                  </Button>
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
        <Button
          type="button"
          variant="outline"
          onClick={handlePrev}
          disabled={slideIndex === 0 && stepIndex === 0}
          className="w-1/3 h-14 rounded-xl bg-[#1D2420] hover:bg-[#28312B] border-[#334139] text-[#F1F3EE] font-bold active:scale-95 transition-transform"
          aria-label={t("presentations:prevSlide", "Voltar")}
        >
          <ChevronLeft className="w-6 h-6" />
        </Button>

        <Button
          type="button"
          onClick={handleNext}
          disabled={slideIndex >= deck.slides.length - 1}
          className="w-2/3 h-14 rounded-xl bg-[#A8C5AE] hover:bg-[#BAD3BE] text-[#111513] font-black text-base gap-2 shadow-lg active:scale-95 transition-transform"
          aria-label={t("presentations:advanceSlide", "Avançar")}
        >
          <span>{t("presentations:nextSlide", "PRÓXIMO")}</span>
          <ChevronRight className="w-6 h-6" />
        </Button>
      </nav>

      <RemoteLinksDialog
        open={showLinksModal}
        onOpenChange={setShowLinksModal}
        links={links}
        linkTitleInput={linkTitleInput}
        onLinkTitleInputChange={setLinkTitleInput}
        linkUrlInput={linkUrlInput}
        onLinkUrlInputChange={setLinkUrlInput}
        editingLinkId={editingLinkId}
        onStartEdit={(link) => {
          setEditingLinkId(link.id);
          setLinkTitleInput(link.title);
          setLinkUrlInput(link.url);
        }}
        onCancelEdit={() => {
          setEditingLinkId(null);
          setLinkTitleInput("");
          setLinkUrlInput("");
        }}
        onDeleteLink={handleDeleteLink}
        onSubmit={handleReleaseLink}
        isAddingLink={isAddingLink}
      />

      <RemoteQaDialog
        open={showQaModal}
        onOpenChange={setShowQaModal}
        qa={qa}
        questions={questions}
        nowMs={nowMs}
        qaTab={qaTab}
        onQaTabChange={setQaTab}
        qaOpenConfig={qaOpenConfig}
        onQaOpenConfigChange={setQaOpenConfig}
        onOpenQa={() => handleOpenQa()}
        onCloseQaRound={handleCloseQaRound}
        onToggleStageVisibility={handleToggleStageVisibility}
        onToggleSubmissions={handleToggleSubmissions}
        onPublishQuestion={handlePublishQuestion}
        onHighlightQuestion={handleHighlightQuestion}
        onAnswerQuestion={handleAnswerQuestion}
        onDismissQuestion={handleDismissQuestion}
      />

      <RemoteHelpDialog open={showHelpModal} onOpenChange={setShowHelpModal} />

      <RemoteAuthDialog
        open={showAuthModal}
        onOpenChange={setShowAuthModal}
        manualTokenInput={manualTokenInput}
        onManualTokenInputChange={setManualTokenInput}
        pairExchangeError={pairExchangeError}
        isExchangingPair={isExchangingPair}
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
      />
    </div>
  );
}

export default RemoteControlView;
