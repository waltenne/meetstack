import "./live-presentation.css";
import { useState, useEffect, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  ExternalLink,
  EyeOff,
  Tv,
  MessageSquare,
  Send,
  Clock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Maximize2,
  Minimize2,
  Link2,
  Copy,
  Check,
} from "lucide-react";
import type {
  PresentationPublicState,
  PresentationLink,
  PresentationPointerData,
  PresentationDeck,
  SlideContent,
  PresentationQaRound,
  PresentationPublicQuestion,
  SupportedLanguage,
} from "@meetstack/contracts";
import {
  normalizePresentationDeck,
  SUPPORTED_LANGUAGE_VALUES,
} from "@meetstack/contracts";
import { presentationApi, connectPresentationSocket } from "./client.js";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SlideMarkdownRenderer,
  Textarea,
} from "@meetstack/ui";

interface AudienceViewProps {
  sessionCode: string;
}

type Pointer = {
  x: number;
  y: number;
  mode: "laser" | "spot";
  off: boolean;
  taps: number;
};

const REACTIONS: Array<{
  emoji: "🔥" | "👏" | "❤️" | "💡" | "🚀" | "🎉";
  label: string;
}> = [
  { emoji: "🔥", label: "Fogo" },
  { emoji: "👏", label: "Palmas" },
  { emoji: "❤️", label: "Amei" },
  { emoji: "🚀", label: "Foguete" },
  { emoji: "💡", label: "Genial" },
  { emoji: "🎉", label: "Festa" },
];

const LANGUAGE_BADGES: Record<SupportedLanguage, string> = {
  "pt-BR": "🇧🇷 PT",
  en: "🇺🇸 EN",
  es: "🇪🇸 ES",
};

const resolveAudienceLanguage = (language?: string): SupportedLanguage =>
  SUPPORTED_LANGUAGE_VALUES.find((code) =>
    language?.startsWith(code.slice(0, 2)),
  ) ?? "pt-BR";

const buzz = (ms = 10) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* ignore */
  }
};

interface FlyingReaction {
  id: number;
  emoji: string;
  x: number;
}

export function AudienceView({ sessionCode }: AudienceViewProps) {
  const { t, i18n } = useTranslation(["presentations", "common"]);
  const [session, setSession] = useState<PresentationPublicState | null>(null);
  const [deck, setDeck] = useState<PresentationDeck | null>(null);
  const [links, setLinks] = useState<PresentationLink[]>([]);
  const [isConnected, setIsConnected] = useState(true);
  const [sessionEndedReason, setSessionEndedReason] = useState<
    "ended" | "not_found" | null
  >(null);
  const isEnded = sessionEndedReason !== null;
  const [flyingReactions, setFlyingReactions] = useState<FlyingReaction[]>([]);
  const [slideReactionCounts, setSlideReactionCounts] = useState<
    Record<string, number>
  >({});
  const [isSlideFullscreen, setIsSlideFullscreen] = useState(false);
  const [qaFilter, setQaFilter] = useState<
    "all" | "highlighted" | "approved" | "pending" | "answered"
  >("all");
  const [myQuestionsPage, setMyQuestionsPage] = useState(1);
  const [publicQuestionsPage, setPublicQuestionsPage] = useState(1);
  const [pointer, setPointer] = useState<Pointer | null>(null);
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
  const [userVote, setUserVote] = useState<"up" | "down" | null>(null);
  const [showSlideMirror, setShowSlideMirror] = useState(false);

  // Live Q&A & Links Tab State
  const [activeTab, setActiveTab] = useState<"slides" | "links" | "qa">(
    "slides",
  );
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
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
  const [myQuestions, setMyQuestions] = useState<
    Array<{
      id: string;
      content: string;
      authorName?: string;
      createdAt: number;
      status: string;
    }>
  >(() => {
    if (typeof window === "undefined") return [];
    try {
      const stored = localStorage.getItem(
        `meetstack_my_questions_${sessionCode}`,
      );
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [questionInput, setQuestionInput] = useState("");
  const [authorNameInput, setAuthorNameInput] = useState(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("meetstack_audience_name") || "";
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const lastQaReactionTime = useRef(0);

  // Poll votes only count with a server-issued voter id, kept per session.
  const voterKey = `meetstack_poll_voter_${sessionCode}`;
  const pollVoter = useCallback(async () => {
    const stored = localStorage.getItem(voterKey);
    if (stored) return stored;
    const { voterId } = await presentationApi.issuePollVoter(sessionCode);
    localStorage.setItem(voterKey, voterId);
    return voterId;
  }, [sessionCode, voterKey]);
  // Fetch it on arrival, so a room behind one NAT does not hit the per-IP
  // issuance budget all at once when the poll opens.
  useEffect(() => {
    pollVoter().catch(() => undefined);
  }, [pollVoter]);

  const pointerOffTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const reactionSeq = useRef(0);
  const lastReactionTime = useRef(0);
  const socketRef = useRef<any>(null);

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
      pointerOffTimer.current = setTimeout(() => {
        setPointer((prev) => (prev ? { ...prev, off: true } : null));
        setTimeout(() => setPointer(null), 1000);
      }, 4000);
    }
  }, []);

  // BroadcastChannel for instant local multi-tab sync
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(`meetstack_deck_${sessionCode}`);
    channel.current = ch;
    ch.onmessage = (e) => {
      if (e.data?.type === "go") {
        setSession((prev) =>
          prev
            ? {
                ...prev,
                currentSlideIndex: e.data.index ?? prev.currentSlideIndex,
                currentStepIndex: e.data.step ?? prev.currentStepIndex,
              }
            : null,
        );
      } else if (e.data?.type === "black") {
        setSession((prev) =>
          prev ? { ...prev, isBlackout: Boolean(e.data.on) } : null,
        );
      } else if (e.data?.type === "pointer" && e.data.pointer) {
        handlePointerEvent(e.data.pointer);
      } else if (e.data?.type === "ended") {
        setSessionEndedReason("ended");
        setDeck(null);
        setLinks([]);
        setIsConnected(false);
        socketRef.current?.();
      } else if (
        e.data?.type === "links" &&
        Array.isArray(e.data.activeLinks)
      ) {
        setLinks(e.data.activeLinks);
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
  }, [sessionCode, handlePointerEvent]);

  // Load public session and connect socket
  useEffect(() => {
    let isMounted = true;

    async function loadPublicState() {
      try {
        const state = await presentationApi.getPublicSession(sessionCode);
        if (!isMounted) return;
        if (state.isPresenting === false) {
          setSession(state);
          setSessionEndedReason("ended");
          setDeck(null);
          setLinks([]);
          setIsConnected(false);
          socketRef.current?.();
          return;
        }
        setSession(state);
        if (state.activeLinks) {
          setLinks(state.activeLinks);
        }
        if (state.qa) {
          setQa(state.qa);
        }
        if (state.publicQuestions) {
          setPublicQuestions(state.publicQuestions);
        }
        setIsConnected(true);
      } catch (err) {
        if (!isMounted) return;
        const status = (err as Error & { status?: number })?.status;
        if (status === 404 || status === 410) {
          setSessionEndedReason("not_found");
          setDeck(null);
          setLinks([]);
          setIsConnected(false);
          socketRef.current?.();
          return;
        }
        setIsConnected(false);
        return;
      }

      try {
        const pubDeck = await presentationApi.getPublicDeck(sessionCode);
        if (isMounted && pubDeck) {
          const normalized = normalizePresentationDeck(pubDeck);
          setDeck(normalized);
          if (normalized.links && normalized.links.length > 0) {
            setLinks((prev) =>
              prev.length > 0
                ? prev
                : normalized.links.filter((l) => l.released),
            );
          }
        }
      } catch {
        /* ignore */
      }
    }

    loadPublicState();

    const disconnect = connectPresentationSocket(
      sessionCode,
      "audience",
      undefined,
      {
        onConnect: () => {
          setIsConnected(true);
          loadPublicState();
        },
        onDisconnect: () => {
          setIsConnected(false);
        },
        onSlideChanged: (data) => {
          setSession((prev) =>
            prev
              ? {
                  ...prev,
                  currentSlideIndex: data.currentSlideIndex,
                  currentStepIndex: data.currentStepIndex,
                  currentSlide: data.currentSlide,
                  isBlackout: data.isBlackout,
                }
              : null,
          );
        },
        onStepChanged: (data) => {
          setSession((prev) =>
            prev ? { ...prev, currentStepIndex: data.currentStepIndex } : null,
          );
        },
        onBlackoutToggled: (data) => {
          setSession((prev) =>
            prev ? { ...prev, isBlackout: data.isBlackout } : null,
          );
        },
        onPollUpdated: (data) => {
          if (data.poll) setPoll(data.poll);
        },
        onShareUpdated: (data) => {
          if (data.share) setShare(data.share);
        },
        onLinksUpdated: (data) => {
          setLinks(data.activeLinks);
        },
        onPointer: (pData) => {
          handlePointerEvent(pData);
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
        },
        onSessionEnded: () => {
          if (!isMounted) return;
          setSessionEndedReason("ended");
          setDeck(null);
          setLinks([]);
          setIsConnected(false);
          socketRef.current?.();
        },
        onState: (state) => {
          const pubState = state as PresentationPublicState;
          if (pubState.isPresenting === false) {
            setSession(pubState);
            setSessionEndedReason("ended");
            setDeck(null);
            setLinks([]);
            setIsConnected(false);
            socketRef.current?.();
            return;
          }
          setSession(pubState);
          if (pubState.activeLinks) setLinks(pubState.activeLinks);
          if (pubState.poll) setPoll(pubState.poll);
          if (pubState.share) setShare(pubState.share);
          if (pubState.qa) setQa(pubState.qa);
          if (pubState.publicQuestions) {
            setPublicQuestions(pubState.publicQuestions);
          }
        },
      },
    );

    socketRef.current = disconnect;

    return () => {
      isMounted = false;
      disconnect();
    };
  }, [sessionCode, handlePointerEvent]);

  const handleVote = useCallback(
    async (choice: "up" | "down") => {
      buzz(12);
      setUserVote(choice);
      try {
        localStorage.setItem(`meetstack_poll_vote_${poll.id}`, choice);
      } catch {
        /* ignore */
      }
      try {
        const cid = await pollVoter();
        if (socketRef.current?.sendPollVote) {
          socketRef.current.sendPollVote(choice, cid);
        }
        await presentationApi.votePoll(sessionCode, choice, cid);
      } catch {
        /* ignore */
      }
    },
    [sessionCode, poll.id, pollVoter],
  );

  const handleSendReaction = useCallback(
    async (emoji: "🔥" | "👏" | "❤️" | "💡" | "🚀" | "🎉") => {
      buzz(10);
      const now = Date.now();

      // Trigger visual particle flying up on mobile screen
      const newParticle: FlyingReaction = {
        id: reactionSeq.current++,
        emoji,
        x: 15 + Math.random() * 70,
      };
      setFlyingReactions((prev) => [...prev.slice(-15), newParticle]);
      setSlideReactionCounts((prev) => ({
        ...prev,
        [emoji]: (prev[emoji] || 0) + 1,
      }));
      setTimeout(() => {
        setFlyingReactions((prev) =>
          prev.filter((p) => p.id !== newParticle.id),
        );
      }, 1800);

      // Throttling network calls
      if (now - lastReactionTime.current < 300) return;
      lastReactionTime.current = now;

      try {
        await presentationApi.sendReaction(sessionCode, { emoji });
      } catch {
        /* ignore */
      }
    },
    [sessionCode],
  );

  // Return to Slides tab if all shared links are hidden while viewing Links tab
  useEffect(() => {
    if (activeTab === "links" && links.length === 0) {
      setActiveTab("slides");
    }
  }, [activeTab, links.length]);

  const formatLinkHost = (rawUrl: string): string => {
    try {
      const parsed = new URL(rawUrl);
      return parsed.hostname.replace(/^www\./, "");
    } catch {
      return rawUrl;
    }
  };

  const handleCopySharedLink = async (link: PresentationLink) => {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopiedLinkId(link.id);
      buzz(8);
      setTimeout(() => {
        setCopiedLinkId((prev) => (prev === link.id ? null : prev));
      }, 2000);
    } catch {
      /* ignore clipboard error */
    }
  };

  // Sync myQuestions status when publicQuestions change
  useEffect(() => {
    if (publicQuestions.length > 0 && myQuestions.length > 0) {
      setMyQuestions((prev) => {
        let changed = false;
        const next = prev.map((mq) => {
          const match = publicQuestions.find((pq) => pq.id === mq.id);
          if (match && match.status !== mq.status) {
            changed = true;
            return { ...mq, status: match.status };
          }
          return mq;
        });
        if (changed) {
          try {
            localStorage.setItem(
              `meetstack_my_questions_${sessionCode}`,
              JSON.stringify(next),
            );
          } catch {
            /* ignore */
          }
          return next;
        }
        return prev;
      });
    }
  }, [publicQuestions, sessionCode, myQuestions.length]);

  // Live Q&A Reaction (4 emojis: 👏 ❤️ 💡 🙌 with 500ms rate limit per participant)
  const handleSendQaReaction = useCallback(
    async (emoji: "👏" | "❤️" | "💡" | "🙌") => {
      buzz(10);
      const highlightedId = qa.highlightedQuestionId;
      if (!highlightedId) return;

      const now = Date.now();
      if (now - lastQaReactionTime.current < 500) return;
      lastQaReactionTime.current = now;

      const newParticle: FlyingReaction = {
        id: reactionSeq.current++,
        emoji,
        x: 20 + Math.random() * 60,
      };
      setFlyingReactions((prev) => [...prev.slice(-15), newParticle]);
      setSlideReactionCounts((prev) => ({
        ...prev,
        [emoji]: (prev[emoji] || 0) + 1,
      }));
      setTimeout(() => {
        setFlyingReactions((prev) =>
          prev.filter((p) => p.id !== newParticle.id),
        );
      }, 1800);

      try {
        await presentationApi.reactQa(sessionCode, {
          questionId: highlightedId,
          emoji,
        });
      } catch {
        /* ignore */
      }
    },
    [sessionCode, qa.highlightedQuestionId],
  );

  // Submit question with duplicate prevention and error preservation
  const handleSubmitQuestion = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const content = questionInput.trim();
      if (!content || isSubmitting) return;

      if (content.length > 300) {
        setSubmitError("A pergunta deve ter no máximo 300 caracteres.");
        return;
      }

      setIsSubmitting(true);
      setSubmitError(null);

      const clientQuestionId =
        "q_" +
        Date.now().toString(36) +
        "_" +
        Math.random().toString(36).slice(2, 7);
      const authorName = authorNameInput.trim() || undefined;

      if (authorName) {
        try {
          localStorage.setItem("meetstack_audience_name", authorName);
        } catch {
          /* ignore */
        }
      }

      try {
        const res = await presentationApi.submitQuestion(sessionCode, {
          text: content,
          authorName,
          cid: clientQuestionId,
        });

        if (res.qa) setQa(res.qa);
        if (res.publicQuestions) setPublicQuestions(res.publicQuestions);

        const newMyQ = {
          id: clientQuestionId,
          content,
          authorName,
          createdAt: Date.now(),
          status: qa.moderation === "auto" ? "published" : "submitted",
        };

        setMyQuestions((prev) => {
          const next = [newMyQ, ...prev];
          try {
            localStorage.setItem(
              `meetstack_my_questions_${sessionCode}`,
              JSON.stringify(next),
            );
          } catch {
            /* ignore */
          }
          return next;
        });

        channel.current?.postMessage({
          type: "qa",
          qa: res.qa,
          publicQuestions: res.publicQuestions,
        });

        setQuestionInput("");
        setSubmitSuccess(true);
        setTimeout(() => setSubmitSuccess(false), 3500);
      } catch (err: any) {
        setSubmitError(
          err.message ||
            "Falha ao enviar pergunta. Sua mensagem foi preservada, tente novamente.",
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [sessionCode, questionInput, authorNameInput, isSubmitting, qa.moderation],
  );

  const currentSlideIndex = session?.currentSlideIndex ?? 0;
  const currentSlide: SlideContent | undefined =
    deck?.slides?.[currentSlideIndex] || session?.currentSlide;
  const isEmbedSlide =
    (deck?.source === "google_slides" || deck?.source === "canva") &&
    (currentSlide?.visualType === "embed" || !!currentSlide?.externalEmbedUrl);

  // State calculation: "Aguardando o início", "Ao vivo", "Reconectando", "Sessão encerrada"
  const sessionStatus: "waiting" | "live" | "reconnecting" | "ended" = (() => {
    if (isEnded || session?.isPresenting === false) return "ended";
    if (!isConnected) return "reconnecting";
    if (!session) {
      return "waiting";
    }
    return "live";
  })();

  const renderStatusBadge = () => {
    switch (sessionStatus) {
      case "ended":
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700 text-[11px] font-mono">
            <span className="w-2 h-2 rounded-full bg-zinc-500" />
            <span>Sessão encerrada</span>
          </span>
        );
      case "reconnecting":
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[11px] font-mono">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span>Reconectando</span>
          </span>
        );
      case "waiting":
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[11px] font-mono">
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
            <span>Aguardando o início</span>
          </span>
        );
      case "live":
      default:
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[11px] font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Ao vivo</span>
          </span>
        );
    }
  };

  if (isEnded) {
    return (
      <div
        data-testid="audience-session-ended"
        className="min-h-screen bg-[#111513] text-[#F1F3EE] flex flex-col items-center justify-center p-6 text-center"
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
              MeetStack Live · #{sessionCode}
            </div>
            <h1 className="text-lg font-bold text-white">
              {sessionEndedReason === "not_found"
                ? t("sessionNotFoundTitle", "Sessão não encontrada")
                : t("sessionEndedTitle", "Sessão encerrada")}
            </h1>
            <p className="text-xs text-[#A1AAA2] leading-relaxed">
              {sessionEndedReason === "not_found"
                ? t(
                    "sessionNotFoundDescription",
                    "Esta apresentação foi excluída ou o código informado não está mais disponível.",
                  )
                : t(
                    "sessionEndedDescription",
                    "O apresentador encerrou esta sessão ao vivo. O acesso aos slides e interações foi desativado.",
                  )}
            </p>
          </div>
          <div className="pt-2 border-t border-[#334139]/70 text-[11px] font-mono text-zinc-500">
            {t(
              "sessionEndedFooter",
              "Obrigado por participar! Você já pode fechar esta página.",
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-[#111513] text-[#F1F3EE] flex flex-col justify-between selection:bg-[#A8C5AE]/30 touch-manipulation relative pb-20"
      style={{
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Laser Pointer / Spotlight Layer */}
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
                width: "28px",
                height: "28px",
                margin: "-14px 0 0 -14px",
                borderRadius: "50%",
                background:
                  "radial-gradient(circle, #fff 0 16%, #ff3b2f 30%, rgba(255,59,47,0.55) 50%, rgba(255,59,47,0) 72%)",
                boxShadow: "0 0 24px 8px rgba(255, 59, 47, 0.6)",
                transition: "left 70ms linear, top 70ms linear",
              }}
            />
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background: `radial-gradient(circle 140px at ${pointer.x * 100}% ${pointer.y * 100}%, transparent 0px, transparent 80px, rgba(0, 0, 0, 0.45) 110px, rgba(5, 8, 7, 0.88) 140px)`,
                transition: "background 70ms linear",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: `${pointer.x * 100}%`,
                  top: `${pointer.y * 100}%`,
                  width: "220px",
                  height: "220px",
                  marginLeft: "-110px",
                  marginTop: "-110px",
                  borderRadius: "50%",
                  border: "1.5px solid rgba(255, 255, 255, 0.22)",
                  boxShadow:
                    "0 0 20px 4px rgba(255, 255, 255, 0.12), inset 0 0 15px rgba(255, 255, 255, 0.08)",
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
                width: "90px",
                height: "90px",
                margin: "-45px 0 0 -45px",
                borderRadius: "50%",
                border: "4px solid #5E9E8D",
                animation:
                  "pointerPing 0.9s cubic-bezier(0, 0, 0.2, 1) forwards",
              }}
            />
          )}
        </div>
      )}

      {/* Flying Particle Animations on Mobile */}
      <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
        {flyingReactions.map((p) => (
          <div
            key={p.id}
            style={{
              left: `${p.x}%`,
              bottom: "90px",
              animation: "flyUp 1.6s ease-out forwards",
            }}
            className="absolute text-5xl select-none"
          >
            {p.emoji}
          </div>
        ))}
      </div>

      {/* Top Header: Title, Room, Status */}
      <header className="p-4 border-b border-[#334139] bg-[#1D2420]/80 backdrop-blur sticky top-0 z-30">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-mono text-xs uppercase tracking-wider text-[#A8C5AE] font-bold">
              MeetStack Live
            </h1>
            {session?.title && session.title !== "MeetStack Live" && (
              <div className="text-[10px] text-[#A1AAA2] truncate max-w-[200px]">
                {session.title}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                const index = SUPPORTED_LANGUAGE_VALUES.indexOf(
                  resolveAudienceLanguage(i18n.language),
                );
                const next =
                  SUPPORTED_LANGUAGE_VALUES[
                    (index + 1) % SUPPORTED_LANGUAGE_VALUES.length
                  ] ?? "pt-BR";
                void i18n.changeLanguage(next);
                try {
                  localStorage.setItem("meetstack_language", next);
                  document.documentElement.lang = next;
                } catch {
                  /* ignore */
                }
              }}
              aria-label={t("common:language", "Idioma")}
              className="px-2 py-1 rounded-lg bg-[#111513] hover:bg-[#28312B] border border-[#334139] text-[10px] font-mono font-bold text-[#A8C5AE] transition-colors h-auto"
            >
              {LANGUAGE_BADGES[resolveAudienceLanguage(i18n.language)]}
            </Button>
            <span className="font-mono text-[11px] font-bold text-[#A1AAA2]">
              #{sessionCode}
            </span>
            {renderStatusBadge()}
          </div>
        </div>

        {/* Navigation Tabs: Slides / Links / Perguntas */}
        {(links.length > 0 ||
          qa.open ||
          publicQuestions.length > 0 ||
          myQuestions.length > 0) && (
          <div className="mt-3 flex rounded-xl bg-[#111513] p-1 border border-[#334139] gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setActiveTab("slides")}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all h-auto ${
                activeTab === "slides"
                  ? "bg-[#28312B] text-[#F1F3EE] shadow-sm font-bold hover:bg-[#28312B] hover:text-[#F1F3EE]"
                  : "bg-transparent hover:bg-transparent text-[#A1AAA2] hover:text-[#F1F3EE]"
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Slides</span>
            </Button>
            {links.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveTab("links")}
                data-testid="audience-tab-links"
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all relative h-auto ${
                  activeTab === "links"
                    ? "bg-[#5E9E8D]/25 text-[#A8C5AE] border border-[#5E9E8D]/50 shadow-sm font-bold hover:bg-[#5E9E8D]/25 hover:text-[#A8C5AE]"
                    : "bg-transparent hover:bg-transparent text-[#A1AAA2] hover:text-[#F1F3EE]"
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{t("linksTab", "Links")}</span>
                <span className="px-1.5 py-0.5 rounded-full bg-[#28312B] text-[10px] text-[#A8C5AE] font-mono font-bold">
                  {links.length}
                </span>
              </Button>
            )}
            {(qa.open ||
              publicQuestions.length > 0 ||
              myQuestions.length > 0) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveTab("qa")}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all relative h-auto ${
                  activeTab === "qa"
                    ? "bg-emerald-600/25 text-emerald-300 border border-emerald-500/40 shadow-sm font-bold hover:bg-emerald-600/25 hover:text-emerald-300"
                    : "bg-transparent hover:bg-transparent text-[#A1AAA2] hover:text-[#F1F3EE]"
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Perguntas</span>
                {qa.open && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
                {publicQuestions.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-zinc-800 text-[10px] text-zinc-300 font-mono">
                    {publicQuestions.length}
                  </span>
                )}
              </Button>
            )}
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-4 max-w-xl mx-auto w-full space-y-4">
        {activeTab === "links" ? (
          /* Linktree-style Shared Links View */
          <div
            data-testid="audience-links-panel"
            className="space-y-4 animate-in fade-in duration-200"
          >
            <div className="p-4 rounded-2xl bg-gradient-to-b from-[#1D2420] to-[#141A16] border border-[#334139] text-center space-y-1.5">
              <div className="w-10 h-10 mx-auto rounded-xl bg-[#5E9E8D]/15 border border-[#5E9E8D]/40 text-[#A8C5AE] flex items-center justify-center">
                <Link2 className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-[#F1F3EE]">
                {t("speakerSharedLinks", "Links & Materiais")}
              </h2>
              <p className="text-xs text-[#A1AAA2]">
                {session?.author
                  ? `${session.author} · ${session.title}`
                  : session?.title || "Links compartilhados nesta sessão"}
              </p>
            </div>

            <div className="space-y-2.5">
              {links.map((link) => (
                <div
                  key={link.id}
                  className="rounded-xl bg-[#1D2420] hover:bg-[#242D28] border border-[#334139] hover:border-[#5E9E8D]/60 transition-all flex items-stretch overflow-hidden"
                >
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-0 p-3.5 flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#F1F3EE] group-hover:text-white truncate">
                        {link.title}
                      </div>
                      <div className="text-[11px] font-mono text-[#A1AAA2] truncate mt-0.5">
                        {formatLinkHost(link.url)}
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-[#A8C5AE] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
                  </a>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCopySharedLink(link)}
                    aria-label={t("copyLink", "Copiar link")}
                    title={t("copyLink", "Copiar link")}
                    className="px-3 border-l border-[#334139] text-[#A1AAA2] hover:text-[#F1F3EE] hover:bg-[#28312B] transition-colors flex items-center justify-center shrink-0 h-auto rounded-none"
                  >
                    {copiedLinkId === link.id ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ) : activeTab === "qa" ? (
          /* Live Q&A View */
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Highlighted Question in Discussion on Stage */}
            {(qa.highlightedQuestionId || qa.highlightedQuestion) &&
              (() => {
                const highlightedQ =
                  publicQuestions.find(
                    (q) => q.id === qa.highlightedQuestionId,
                  ) || qa.highlightedQuestion;
                const isAnswered = highlightedQ?.status === "answered";
                const questionText =
                  highlightedQ?.text || qa.highlightedQuestion?.text;
                const author =
                  highlightedQ?.authorName ||
                  qa.highlightedQuestion?.authorName;

                return (
                  <div className="p-4 rounded-2xl bg-gradient-to-b from-[#1D2420] to-[#141A16] border-2 border-emerald-500/60 shadow-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-mono font-bold">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                        <span>Em Destaque no Telão</span>
                      </span>
                      {isAnswered ? (
                        <span className="text-[11px] font-mono font-bold text-zinc-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          Pergunta respondida ✓
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono text-emerald-400 animate-pulse">
                          Respondendo ao vivo...
                        </span>
                      )}
                    </div>

                    <p className="text-base sm:text-lg font-bold text-white leading-snug break-words">
                      {questionText || "Pergunta em discussão no telão"}
                    </p>

                    <div className="flex items-center justify-between text-xs text-zinc-400 pt-1 border-t border-zinc-800">
                      <span className="font-medium text-zinc-300">
                        {author ? `Por ${author}` : "Participante da plateia"}
                      </span>
                    </div>

                    {/* 4 Accessible Live Reaction Buttons while being answered */}
                    {!isAnswered ? (
                      <div className="pt-2">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 mb-2">
                          Reaja a esta resposta:
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                          {[
                            { emoji: "👏" as const, label: "Palmas" },
                            { emoji: "❤️" as const, label: "Amei" },
                            { emoji: "💡" as const, label: "Ideia" },
                            { emoji: "🙌" as const, label: "Celebração" },
                          ].map((r) => (
                            <button
                              key={r.emoji}
                              type="button"
                              onClick={() => handleSendQaReaction(r.emoji)}
                              aria-label={`Reagir com ${r.label}`}
                              className="h-12 rounded-xl bg-[#161B18] hover:bg-[#28312B] active:scale-95 border border-[#334139] flex flex-col items-center justify-center gap-0.5 transition-transform"
                            >
                              <span className="text-xl">{r.emoji}</span>
                              <span className="text-[9px] font-mono text-zinc-400">
                                {highlightedQ?.reactions?.[r.emoji] || 0}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-zinc-400 italic font-mono pt-1">
                        Reações encerradas para esta pergunta.
                      </div>
                    )}
                  </div>
                );
              })()}

            {/* Submission Status: Open Form OR Closed Banner */}
            {!qa.acceptingSubmissions ? (
              <div className="p-4 rounded-2xl bg-[#1D2420] border border-amber-500/30 text-amber-200/90 flex items-start gap-3 shadow-md">
                <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-amber-300">
                    Envio de perguntas encerrado
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Novas perguntas não estão sendo aceitas no momento. Você
                    ainda pode acompanhar as perguntas publicadas e reagir às
                    respostas ao vivo!
                  </p>
                </div>
              </div>
            ) : (
              /* Question Submission Form */
              <form
                onSubmit={handleSubmitQuestion}
                className="p-4 rounded-2xl bg-[#1D2420] border border-[#334139] shadow-md space-y-3"
              >
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="qa-question-input"
                    className="text-xs font-mono uppercase tracking-wider text-[#A8C5AE] font-bold flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Faça sua pergunta</span>
                  </label>
                  <span
                    className={`text-xs font-mono ${
                      questionInput.length > 280
                        ? "text-red-400 font-bold"
                        : "text-[#A1AAA2]"
                    }`}
                  >
                    {questionInput.length} / 300
                  </span>
                </div>

                <Textarea
                  id="qa-question-input"
                  value={questionInput}
                  onChange={(e) =>
                    setQuestionInput(e.target.value.slice(0, 300))
                  }
                  placeholder="Qual é a sua dúvida ou ponto para o apresentador responder?"
                  rows={3}
                  className="min-h-0 px-3 py-2.5 rounded-xl bg-[#111513] border-[#334139] text-[#F1F3EE] placeholder-zinc-500 text-sm focus-visible:border-emerald-500 transition-colors resize-none"
                />

                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    type="text"
                    value={authorNameInput}
                    onChange={(e) => setAuthorNameInput(e.target.value)}
                    placeholder="Seu nome (opcional)"
                    maxLength={50}
                    className="flex-1 px-3 py-2 rounded-xl bg-[#111513] border border-[#334139] text-[#F1F3EE] placeholder-zinc-500 text-xs focus:outline-none focus:border-emerald-500"
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isSubmitting || !questionInput.trim()}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95 h-auto"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {isSubmitting ? "Enviando..." : "Enviar pergunta"}
                    </span>
                  </Button>
                </div>

                {submitError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                {submitSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      {qa.moderation === "auto"
                        ? "Pergunta publicada com sucesso!"
                        : "Pergunta enviada! Aguardando aprovação do apresentador."}
                    </span>
                  </div>
                )}
              </form>
            )}

            {/* Status Filter Dropdown for Questions */}
            {(myQuestions.length > 0 || publicQuestions.length > 0) && (
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="qa-status-filter"
                  className="text-[11px] font-mono uppercase tracking-wider text-[#A1AAA2]"
                >
                  Filtrar por status:
                </label>
                <Select
                  id="qa-status-filter"
                  value={qaFilter}
                  onChange={(e) => {
                    setQaFilter(
                      e.target.value as
                        | "all"
                        | "highlighted"
                        | "approved"
                        | "pending"
                        | "answered",
                    );
                    setMyQuestionsPage(1);
                    setPublicQuestionsPage(1);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#161B18] border border-[#334139] text-xs font-mono text-[#F1F3EE] focus:outline-none focus:border-emerald-500 transition-colors"
                >
                  <option value="all">Todas</option>
                  <option value="highlighted">No Telão</option>
                  <option value="approved">Aprovadas</option>
                  <option value="pending">Aguardando</option>
                  <option value="answered">Respondidas</option>
                </Select>
              </div>
            )}

            {/* Minhas Perguntas (showing Aguardando aprovação when in moderation) */}
            {myQuestions.length > 0 &&
              (() => {
                const filteredMyQuestions = myQuestions.filter((mq) => {
                  const pubMatch = publicQuestions.find(
                    (pq) => pq.id === mq.id,
                  );
                  const isPublished = Boolean(pubMatch);
                  const isHighlighted = qa.highlightedQuestionId === mq.id;
                  const isAnswered = pubMatch?.status === "answered";

                  if (qaFilter === "highlighted") return isHighlighted;
                  if (qaFilter === "pending") return !isPublished;
                  if (qaFilter === "approved")
                    return isPublished && !isAnswered;
                  if (qaFilter === "answered") return isAnswered;
                  return true;
                });

                const pageSize = 4;
                const totalPages = Math.max(
                  1,
                  Math.ceil(filteredMyQuestions.length / pageSize),
                );
                const safePage = Math.min(myQuestionsPage, totalPages);
                const pagedMyQuestions = filteredMyQuestions.slice(
                  (safePage - 1) * pageSize,
                  safePage * pageSize,
                );

                if (filteredMyQuestions.length === 0) return null;

                return (
                  <div className="space-y-2 pt-1">
                    <h3 className="text-xs font-mono font-bold text-[#A1AAA2] uppercase tracking-wider flex items-center gap-1.5">
                      <span>Minhas Perguntas</span>
                      <span className="px-1.5 py-0.2 rounded-full bg-zinc-800 text-[10px] text-zinc-300">
                        {filteredMyQuestions.length}
                      </span>
                    </h3>

                    <div className="space-y-2">
                      {pagedMyQuestions.map((mq) => {
                        const isPublished = publicQuestions.some(
                          (pq) => pq.id === mq.id,
                        );
                        const isHighlighted =
                          qa.highlightedQuestionId === mq.id;

                        return (
                          <div
                            key={mq.id}
                            className={`p-3.5 rounded-xl border text-sm transition-all ${
                              isHighlighted
                                ? "bg-[#1D2420] border-emerald-500 shadow-md ring-1 ring-emerald-500/40"
                                : "bg-[#161B18] border-[#334139]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              {isHighlighted ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-emerald-400">
                                  <Sparkles className="w-3 h-3" />
                                  No Telão Agora
                                </span>
                              ) : !isPublished ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-mono font-medium">
                                  <Clock className="w-3 h-3 text-amber-400 animate-pulse" />
                                  Aguardando aprovação
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                  Aprovada
                                </span>
                              )}

                              <span className="text-[10px] font-mono text-zinc-500">
                                {new Date(mq.createdAt).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>

                            <p className="text-zinc-200 leading-snug break-words">
                              {mq.content}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {totalPages > 1 && (
                      <div className="flex items-center justify-between pt-1 text-xs font-mono text-zinc-400">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={safePage <= 1}
                          onClick={() =>
                            setMyQuestionsPage((p) => Math.max(1, p - 1))
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#1D2420] border border-[#334139] disabled:opacity-40 hover:bg-[#28312B] transition-colors h-auto text-inherit"
                        >
                          Anterior
                        </Button>
                        <span>
                          {safePage} / {totalPages}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={safePage >= totalPages}
                          onClick={() =>
                            setMyQuestionsPage((p) =>
                              Math.min(totalPages, p + 1),
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#1D2420] border border-[#334139] disabled:opacity-40 hover:bg-[#28312B] transition-colors h-auto text-inherit"
                        >
                          Próxima
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })()}

            {/* Perguntas da Plateia (Public List) */}
            {(() => {
              const filteredPublicQuestions = publicQuestions.filter((q) => {
                const isHighlighted = qa.highlightedQuestionId === q.id;
                const isAnswered = q.status === "answered";

                if (qaFilter === "highlighted") return isHighlighted;
                if (qaFilter === "pending") return false;
                if (qaFilter === "approved") return !isAnswered;
                if (qaFilter === "answered") return isAnswered;
                return true;
              });

              const pageSize = 5;
              const totalPages = Math.max(
                1,
                Math.ceil(filteredPublicQuestions.length / pageSize),
              );
              const safePage = Math.min(publicQuestionsPage, totalPages);
              const pagedPublicQuestions = filteredPublicQuestions.slice(
                (safePage - 1) * pageSize,
                safePage * pageSize,
              );

              return (
                <div className="space-y-2 pt-1">
                  <h3 className="text-xs font-mono font-bold text-[#A1AAA2] uppercase tracking-wider flex items-center justify-between">
                    <span>Perguntas da Plateia</span>
                    <span className="text-[10px] font-mono text-zinc-500">
                      {filteredPublicQuestions.length}{" "}
                      {filteredPublicQuestions.length === 1
                        ? "pergunta"
                        : "perguntas"}
                    </span>
                  </h3>

                  {filteredPublicQuestions.length === 0 ? (
                    <div className="p-8 text-center rounded-2xl bg-[#161B18] border border-dashed border-[#334139] text-zinc-500 text-xs space-y-1">
                      <MessageSquare className="w-8 h-8 mx-auto text-zinc-600 mb-2" />
                      <p className="font-semibold text-zinc-400">
                        {publicQuestions.length === 0
                          ? "Nenhuma pergunta pública no momento"
                          : "Nenhuma pergunta encontrada neste filtro"}
                      </p>
                      <p className="text-[11px]">
                        {publicQuestions.length === 0
                          ? "Envie a sua pergunta acima para entrar na fila da apresentação!"
                          : "Tente selecionar outro filtro de status acima."}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {pagedPublicQuestions.map((q) => {
                        const isHighlighted = qa.highlightedQuestionId === q.id;
                        const isAnswered = q.status === "answered";

                        return (
                          <div
                            key={q.id}
                            className={`p-4 rounded-xl border text-sm transition-all ${
                              isHighlighted
                                ? "bg-[#1D2420] border-emerald-500 shadow-lg ring-1 ring-emerald-500/50"
                                : isAnswered
                                  ? "bg-[#141816]/70 border-[#2b3530] opacity-85"
                                  : "bg-[#161B18] border-[#334139]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                              <span className="font-semibold text-zinc-300">
                                {q.authorName || "Anônimo"}
                              </span>

                              <div className="flex items-center gap-1.5">
                                {isHighlighted && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-mono font-bold flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                    No Telão
                                  </span>
                                )}
                                {isAnswered && (
                                  <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700 text-[10px] font-mono">
                                    Respondida ✓
                                  </span>
                                )}
                              </div>
                            </div>

                            <p className="text-[#F1F3EE] leading-snug break-words">
                              {q.text}
                            </p>

                            {/* Reactions summary on card */}
                            {q.reactions &&
                              Object.keys(q.reactions).length > 0 && (
                                <div className="flex items-center gap-2 pt-2.5 mt-2 border-t border-zinc-800/80 text-[11px] font-mono text-zinc-400">
                                  {Object.entries(q.reactions).map(
                                    ([emoji, count]) => (
                                      <span
                                        key={emoji}
                                        className="px-2 py-0.5 rounded-md bg-[#111513] border border-zinc-800"
                                      >
                                        {emoji} {count}
                                      </span>
                                    ),
                                  )}
                                </div>
                              )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between pt-2 text-xs font-mono text-zinc-400">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={safePage <= 1}
                        onClick={() =>
                          setPublicQuestionsPage((p) => Math.max(1, p - 1))
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#1D2420] border border-[#334139] disabled:opacity-40 hover:bg-[#28312B] transition-colors h-auto text-inherit"
                      >
                        Anterior
                      </Button>
                      <span>
                        {safePage} / {totalPages}
                      </span>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={safePage >= totalPages}
                        onClick={() =>
                          setPublicQuestionsPage((p) =>
                            Math.min(totalPages, p + 1),
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#1D2420] border border-[#334139] disabled:opacity-40 hover:bg-[#28312B] transition-colors h-auto text-inherit"
                      >
                        Próxima
                      </Button>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        ) : (
          /* Slides View */
          <>
            {/* Quick Access Banner when Speaker Shared Links are available */}
            {links.length > 0 && (
              <div
                data-testid="audience-links-banner"
                className="p-3 rounded-xl bg-[#1D2420] border border-[#5E9E8D]/45 flex items-center justify-between gap-3 text-xs shadow-sm"
              >
                <div className="flex items-center gap-2 min-w-0 text-[#F1F3EE]">
                  <Link2 className="w-4 h-4 text-[#A8C5AE] shrink-0" />
                  <span className="truncate font-medium">
                    {links.length === 1
                      ? t(
                          "speakerSharedLinkBannerOne",
                          "1 link compartilhado pelo palestrante",
                        )
                      : t(
                          "speakerSharedLinkBannerMany",
                          "{{count}} links compartilhados pelo palestrante",
                          { count: links.length },
                        )}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveTab("links")}
                  className="px-3 py-1.5 rounded-lg bg-[#5E9E8D]/25 hover:bg-[#5E9E8D]/35 border border-[#5E9E8D]/50 text-[#A8C5AE] font-bold text-xs shrink-0 transition-colors h-auto"
                >
                  {t("viewLinks", "Ver links")}
                </Button>
              </div>
            )}

            {/* Screen Share Callout if Presenter is broadcasting slide */}
            {share.on && (
              <div className="p-3 rounded-xl bg-[#1D2420] border border-blue-500/40 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-[#F1F3EE]">
                  <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
                  <span>
                    {t(
                      "highResAvailable",
                      "Transmissão em alta resolução disponível",
                    )}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowSlideMirror(true)}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs h-auto"
                >
                  {t("viewHdSlide", "Ver Slide HD")}
                </Button>
              </div>
            )}

            {/* 16:9 Live Stage Screen - Mirror of the Projector Screen */}
            <div className="w-full aspect-video rounded-2xl bg-[#1D2420] border border-[#334139] relative overflow-hidden p-2.5 sm:p-4 flex flex-col justify-between shadow-2xl transition-all select-none">
              {/* Blackout State on Stage Screen */}
              {session?.isBlackout && (
                <div className="absolute inset-0 z-30 bg-black flex flex-col items-center justify-center space-y-2">
                  <EyeOff className="w-8 h-8 text-amber-400 animate-pulse" />
                  <span className="text-xs font-mono uppercase tracking-widest text-zinc-400 font-bold">
                    {t("blackoutAudience", "Palco em Pausa (Blackout)")}
                  </span>
                </div>
              )}

              {/* External Provider Companion Card for Embeds */}
              {isEmbedSlide ? (
                <div className="my-auto text-center space-y-3 p-4">
                  <div className="w-12 h-12 mx-auto rounded-full bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
                    <Tv className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-white">
                      Apresentação em Exibição no Telão
                    </h3>
                    <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
                      Os slides desta apresentação externa estão sendo
                      projetados no palco. Acompanhe a fala e envie suas reações
                      abaixo!
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Header inside 16:9 Screen */}
                  <div className="flex items-center justify-between text-xs font-mono text-[#A8C5AE] shrink-0 pb-1.5">
                    <span className="truncate max-w-[65%]">
                      {deck?.title || "MeetStack Live"}
                    </span>
                    <div className="flex items-center gap-2">
                      {pointer && !pointer.off && (
                        <span className="text-red-400 animate-pulse font-semibold text-[10px]">
                          ●
                        </span>
                      )}
                      <span>
                        {String(currentSlideIndex + 1).padStart(2, "0")} /{" "}
                        {String(deck?.slides?.length || 5).padStart(2, "0")}
                      </span>
                      <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        onClick={() => setIsSlideFullscreen(true)}
                        aria-label="Tela cheia"
                        title="Tela cheia"
                        className="p-1 rounded-md bg-[#111513]/80 hover:bg-[#28312B] border border-[#334139] text-[#A8C5AE] hover:text-white transition-colors h-auto w-auto"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Slide Visual Content */}
                  {currentSlideIndex === 0 ? (
                    <div className="my-auto space-y-2 text-center py-4">
                      <div className="w-10 h-10 mx-auto rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center">
                        <Tv className="w-5 h-5" />
                      </div>
                      <h2 className="text-base sm:text-lg font-bold text-white">
                        Conectado à Apresentação
                      </h2>
                      <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                        Aguarde o início dos slides pelo telão e envie reações
                        abaixo!
                      </p>
                    </div>
                  ) : currentSlide?.imageUrl ? (
                    <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden rounded-xl border border-zinc-800/80 bg-black/40">
                      <img
                        src={currentSlide.imageUrl}
                        alt={currentSlide.title}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="my-auto space-y-2 text-left px-2">
                      <h2 className="text-xl sm:text-2xl font-black text-white leading-tight line-clamp-2">
                        {currentSlide?.title || "MeetStack"}
                      </h2>
                      {currentSlide?.content && (
                        <div className="text-xs text-zinc-300 line-clamp-3 leading-relaxed">
                          {currentSlide.content.replace(/[#*`>-]/g, " ").trim()}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Live Binary Poll Card */}
            {poll.open && (
              <div className="p-4 rounded-2xl bg-[#1D2420] border border-[#334139] shadow-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#A8C5AE] font-bold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    {t("pollTitle", "Enquete ao Vivo")}
                  </span>
                  <span className="text-xs text-[#A1AAA2] font-mono">
                    {poll.up + poll.down}{" "}
                    {poll.up + poll.down === 1
                      ? t("voteSingular", "voto")
                      : t("votePlural", "votos")}
                  </span>
                </div>

                <p className="text-sm font-semibold text-[#F1F3EE]">
                  {t(
                    "pollAudienceQuestion",
                    "Você concorda com o que está sendo apresentado?",
                  )}
                </p>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    onClick={() => handleVote("up")}
                    className={`py-3 px-4 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-all active:scale-95 ${
                      userVote === "up"
                        ? "bg-emerald-500/25 border-emerald-500 text-emerald-300 shadow-md ring-1 ring-emerald-500/50"
                        : "bg-[#161B18] hover:bg-[#28312B] border-[#334139] text-[#F1F3EE]"
                    }`}
                  >
                    <span className="text-xl">👍</span>
                    <span>
                      {t("voteYes", "Sim")} ({poll.up})
                    </span>
                  </button>

                  <button
                    onClick={() => handleVote("down")}
                    className={`py-3 px-4 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-all active:scale-95 ${
                      userVote === "down"
                        ? "bg-red-500/25 border-red-500 text-red-300 shadow-md ring-1 ring-red-500/50"
                        : "bg-[#161B18] hover:bg-[#28312B] border-[#334139] text-[#F1F3EE]"
                    }`}
                  >
                    <span className="text-xl">👎</span>
                    <span>
                      {t("voteNo", "Não")} ({poll.down})
                    </span>
                  </button>
                </div>

                {/* Live Progress Bar */}
                <div className="pt-1">
                  <div className="h-2.5 w-full bg-[#111513] rounded-full overflow-hidden border border-[#334139]">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-300"
                      style={{
                        width: `${
                          poll.up + poll.down
                            ? Math.round(
                                (poll.up / (poll.up + poll.down)) * 100,
                              )
                            : 50
                        }%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Slide Content Full Markdown Card (Public only - strictly NO speaker notes) */}
            {!isEmbedSlide && currentSlide?.content && !session?.isBlackout && (
              <div className="p-4 rounded-2xl bg-[#1D2420] border border-[#334139] shadow-sm">
                <SlideMarkdownRenderer
                  content={currentSlide.content}
                  size="audience"
                  accentColor="blue"
                />
              </div>
            )}

            {/* Released Links from Presenter */}
            {links.length > 0 && (
              <div
                data-testid="audience-shared-links"
                className="space-y-2.5 pt-2"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-mono font-bold text-[#A1AAA2] uppercase tracking-wider flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-[#A8C5AE]" />
                    <span>{t("speakerSharedLinks", "Links & Materiais")}</span>
                  </h3>
                  <span className="text-[10px] font-mono text-[#A8C5AE] px-1.5 py-0.5 rounded-full bg-[#1D2420] border border-[#334139]">
                    {links.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {links.map((link) => (
                    <div
                      key={link.id}
                      className="rounded-xl bg-[#1D2420]/90 hover:bg-[#28312B] border border-[#334139] hover:border-[#5E9E8D]/60 flex items-stretch overflow-hidden transition-all"
                    >
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-w-0 p-3 flex items-center justify-between gap-3 group"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#F1F3EE] group-hover:text-white truncate">
                            {link.title}
                          </div>
                          <div className="text-[11px] font-mono text-[#A1AAA2] truncate">
                            {formatLinkHost(link.url)}
                          </div>
                        </div>
                        <ExternalLink className="w-4 h-4 text-[#A8C5AE] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
                      </a>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCopySharedLink(link)}
                        aria-label={t("copyLink", "Copiar link")}
                        title={t("copyLink", "Copiar link")}
                        className="px-3 border-l border-[#334139] text-[#A1AAA2] hover:text-[#F1F3EE] hover:bg-[#28312B] transition-colors flex items-center justify-center shrink-0 h-auto rounded-none"
                      >
                        {copiedLinkId === link.id ? (
                          <Check className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Sticky Bottom Reaction Bar (Slides tab only - Q&A has its own inline reaction bar) */}
      {activeTab === "slides" && (
        <footer className="fixed bottom-0 left-0 right-0 p-3 bg-[#111513]/95 border-t border-[#334139] backdrop-blur z-30">
          <div className="grid grid-cols-6 gap-2 max-w-lg mx-auto">
            {REACTIONS.map((r) => {
              const count = slideReactionCounts[r.emoji] || 0;
              return (
                <button
                  key={r.emoji}
                  type="button"
                  onClick={() => handleSendReaction(r.emoji)}
                  aria-label={r.label}
                  className="h-12 rounded-xl bg-[#1D2420] hover:bg-[#28312B] active:scale-90 border border-[#334139] flex flex-col items-center justify-center shadow-sm transition-transform select-none relative"
                >
                  <span className="text-xl leading-none">{r.emoji}</span>
                  {count > 0 && (
                    <span className="text-[9px] font-mono text-[#A8C5AE] font-bold leading-none mt-0.5">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </footer>
      )}

      {/* Fullscreen Slide Viewer Modal */}
      <Dialog open={isSlideFullscreen} onOpenChange={setIsSlideFullscreen}>
        <DialogContent className="w-screen max-w-none h-screen max-h-screen rounded-none border-0 bg-black flex flex-col p-3 sm:p-5 justify-between select-none text-white">
          <DialogHeader className="pb-2 border-b border-zinc-800">
            <div className="flex justify-between items-center text-white">
              <DialogTitle className="text-xs font-mono text-[#A8C5AE] font-bold truncate max-w-[70%]">
                {deck?.title || "MeetStack Live"} —{" "}
                {String(currentSlideIndex + 1).padStart(2, "0")} /{" "}
                {String(deck?.slides?.length || 5).padStart(2, "0")}
              </DialogTitle>
              <DialogDescription className="sr-only">
                Visualizador de slide em tela cheia
              </DialogDescription>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsSlideFullscreen(false)}
                className="bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white gap-1.5"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>{t("close", "Fechar")}</span>
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 min-h-0 flex items-center justify-center p-2">
            {currentSlide?.imageUrl ? (
              <img
                src={currentSlide.imageUrl}
                alt={currentSlide.title}
                className="max-w-full max-h-full object-contain rounded-lg"
              />
            ) : (
              <div className="max-w-2xl w-full p-6 rounded-2xl bg-[#1D2420] border border-[#334139] space-y-4">
                <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                  {currentSlide?.title || "MeetStack"}
                </h2>
                {currentSlide?.content && (
                  <SlideMarkdownRenderer
                    content={currentSlide.content}
                    size="audience"
                    accentColor="blue"
                  />
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* High-Resolution Slide Screenshot Viewer Modal */}
      <Dialog open={showSlideMirror} onOpenChange={setShowSlideMirror}>
        <DialogContent className="w-screen max-w-none h-screen max-h-screen rounded-none border-0 bg-black/95 flex flex-col p-4 justify-between select-none text-white">
          <DialogHeader className="pb-2 border-b border-zinc-800">
            <div className="flex justify-between items-center text-white">
              <DialogTitle className="text-xs font-mono text-[#A8C5AE] font-bold">
                {t("hdSlideModalTitle", "Slide Espelhado em Alta Resolução")}
              </DialogTitle>
              <DialogDescription className="sr-only">
                Transmissão ao vivo do slide em alta resolução
              </DialogDescription>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowSlideMirror(false)}
                className="bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white"
              >
                {t("close", "Fechar ✕")}
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 flex items-center justify-center overflow-auto p-2">
            <img
              src={`/api/presentations/${sessionCode}/tela.jpg?v=${share.v || Date.now()}`}
              alt="Slide ao Vivo"
              className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
            />
          </div>
          <p className="text-[11px] text-center text-zinc-400 pt-2 font-mono">
            {t("hdSlideSub", "Transmissão ao vivo do slide pelo orador")}
          </p>
        </DialogContent>
      </Dialog>

      <style>{`
        @keyframes pointerPing {
          from {
            transform: scale(0.25);
            opacity: 1;
          }
          to {
            transform: scale(1.6);
            opacity: 0;
          }
        }
        @keyframes flyUp {
          0% {
            transform: translateY(0) scale(0.8);
            opacity: 1;
          }
          100% {
            transform: translateY(-55vh) scale(1.4);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
}

export default AudienceView;
