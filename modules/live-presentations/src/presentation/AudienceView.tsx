import { useState, useEffect, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink, EyeOff } from "lucide-react";
import type {
  PresentationPublicState,
  PresentationLink,
  PresentationPointerData,
  PresentationDeck,
  SlideContent,
} from "@meetstack/contracts";
import { presentationApi, connectPresentationSocket } from "./client.js";
import { SlideMarkdownRenderer } from "@meetstack/ui";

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
  const { t } = useTranslation(["presentations", "common"]);
  const [session, setSession] = useState<PresentationPublicState | null>(null);
  const [deck, setDeck] = useState<PresentationDeck | null>(null);
  const [links, setLinks] = useState<PresentationLink[]>([]);
  const [isConnected, setIsConnected] = useState(true);
  const [flyingReactions, setFlyingReactions] = useState<FlyingReaction[]>([]);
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

  const [cid] = useState<string>(() => {
    if (typeof window === "undefined") return "anon";
    let stored = localStorage.getItem("meetstack_audience_cid");
    if (!stored) {
      stored = "aud_" + Math.random().toString(36).slice(2, 12);
      localStorage.setItem("meetstack_audience_cid", stored);
    }
    return stored;
  });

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

  // BroadcastChannel for instant local updates when testing on same machine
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
      }
    };
    return () => ch.close();
  }, [sessionCode, handlePointerEvent]);

  // Load public session, deck and connect socket
  useEffect(() => {
    let isMounted = true;

    async function loadPublicState() {
      try {
        const state = await presentationApi.getPublicSession(sessionCode);
        if (isMounted) {
          setSession(state);
          if (state.activeLinks) {
            setLinks(state.activeLinks);
          }
          setIsConnected(true);
        }
      } catch {
        setIsConnected(false);
      }

      try {
        const pubDeck = await presentationApi.getPublicDeck(sessionCode);
        if (isMounted && pubDeck) {
          setDeck(pubDeck);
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
        onConnect: () => setIsConnected(true),
        onDisconnect: () => setIsConnected(false),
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
        onState: (state) => {
          setSession(state);
          if (state.activeLinks) setLinks(state.activeLinks);
          if (state.poll) setPoll(state.poll);
          if (state.share) setShare(state.share);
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
      if (socketRef.current?.sendPollVote) {
        socketRef.current.sendPollVote(choice, cid);
      }
      try {
        await presentationApi.votePoll(sessionCode, choice, cid);
      } catch {
        /* ignore */
      }
    },
    [sessionCode, poll.id, cid],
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
      setTimeout(() => {
        setFlyingReactions((prev) =>
          prev.filter((p) => p.id !== newParticle.id),
        );
      }, 1800);

      // Throttling network calls to 300ms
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

  const currentSlideIndex = session?.currentSlideIndex ?? 0;
  const currentSlide: SlideContent | undefined =
    deck?.slides?.[currentSlideIndex] || session?.currentSlide;

  return (
    <div
      className="min-h-screen bg-[#111513] text-[#F1F3EE] flex flex-col justify-between selection:bg-[#A8C5AE]/30 touch-manipulation relative"
      style={{
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Laser Pointer / Spotlight Layer (mirrored from presenter inside audience view) */}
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
              style={{
                position: "absolute",
                inset: "-2000px",
                background: `radial-gradient(circle 180px at calc(${pointer.x * 100}% + 2000px) calc(${pointer.y * 100}% + 2000px), transparent 0 130px, rgba(0,0,0,0.85) 100%)`,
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

      {/* Flying Particle Animations on Mobile (talkinloop style) */}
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

      {/* Top Header (talkinloop style: event, title, status) */}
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

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#111513] border border-[#334139] text-[11px] font-mono">
            {isConnected ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-emerald-400">{t("live", "Ao Vivo")}</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                <span className="text-amber-400">{t("reconnecting", "Reconectando")}</span>
              </>
            )}
          </div>
        </div>

        {/* Now On Screen Callout (talkinloop style) */}
        <div className="mt-3 p-3 rounded-xl bg-[#111513] border-l-4 border-l-[#5E9E8D] border border-[#334139] space-y-1">
          <div className="text-[10px] font-mono text-[#A1AAA2] uppercase tracking-wider">
            {t("nowOnScreen", "No Telão Agora:")}
          </div>
          <div className="text-sm font-bold text-[#F1F3EE]">
            {session?.isBlackout ? (
              <span className="text-[#A1AAA2] italic">
                {t("blackoutAudience", "Palco em pausa (Blackout)")}
              </span>
            ) : (
              currentSlide?.title || t("waitingStart", "Aguardando início...")
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-4 max-w-xl mx-auto w-full space-y-4">
        {/* Screen Share Callout if Presenter is broadcasting slide */}
        {share.on && (
          <div className="p-3 rounded-xl bg-[#1D2420] border border-blue-500/40 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#F1F3EE]">
              <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
              <span>{t("highResAvailable", "Transmissão em alta resolução disponível")}</span>
            </div>
            <button
              onClick={() => setShowSlideMirror(true)}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs"
            >
              {t("viewHdSlide", "Ver Slide HD")}
            </button>
          </div>
        )}

        {/* 16:9 Live Stage Screen - Mirror of the Projector Screen (talkinloop style) */}
        <div className="w-full aspect-video rounded-2xl bg-[#1D2420] border border-[#334139] relative overflow-hidden p-5 flex flex-col justify-between shadow-2xl transition-all select-none">
          {/* Blackout State on Stage Screen */}
          {session?.isBlackout && (
            <div className="absolute inset-0 z-30 bg-black flex flex-col items-center justify-center space-y-2">
              <EyeOff className="w-8 h-8 text-amber-400 animate-pulse" />
              <span className="text-xs font-mono uppercase tracking-widest text-zinc-400 font-bold">
                {t("blackoutAudience", "Palco em Pausa (Blackout)")}
              </span>
            </div>
          )}

          {/* Laser Pointer & Spotlight Overlay on Stage Screen */}
          {pointer && !pointer.off && (
            <div
              className={`pointer-events-none absolute inset-0 z-20 overflow-hidden ${
                pointer.off ? "opacity-0 transition-opacity duration-500" : ""
              }`}
            >
              {pointer.mode === "laser" ? (
                <div
                  style={{
                    position: "absolute",
                    left: `${pointer.x * 100}%`,
                    top: `${pointer.y * 100}%`,
                    width: "24px",
                    height: "24px",
                    margin: "-12px 0 0 -12px",
                    borderRadius: "50%",
                    background:
                      "radial-gradient(circle, #fff 0 16%, #ff3b2f 30%, rgba(255,59,47,0.55) 50%, rgba(255,59,47,0) 72%)",
                    boxShadow: "0 0 24px 8px rgba(255, 59, 47, 0.6)",
                    transition: "left 70ms linear, top 70ms linear",
                  }}
                />
              ) : (
                <div
                  style={{
                    position: "absolute",
                    inset: "-2000px",
                    background: `radial-gradient(circle 140px at calc(${pointer.x * 100}% + 2000px) calc(${pointer.y * 100}% + 2000px), transparent 0 100px, rgba(0,0,0,0.8) 100%)`,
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
                    width: "80px",
                    height: "80px",
                    margin: "-40px 0 0 -40px",
                    borderRadius: "50%",
                    border: "3px solid #5E9E8D",
                    animation:
                      "pointerPing 0.9s cubic-bezier(0, 0, 0.2, 1) forwards",
                  }}
                />
              )}
            </div>
          )}

          {/* Slide Visual Content inside 16:9 Screen */}
          <div className="flex items-center justify-between text-xs font-mono text-[#A8C5AE] shrink-0">
            <span className="truncate max-w-[70%]">{deck?.title || "MeetStack Live"}</span>
            <span>
              {String(currentSlideIndex + 1).padStart(2, "0")} /{" "}
              {String(deck?.slides?.length || 5).padStart(2, "0")}
            </span>
          </div>

          {currentSlide?.imageUrl ? (
            <div className="my-auto flex items-center justify-center max-h-[65%] overflow-hidden rounded-xl border border-zinc-800">
              <img
                src={currentSlide.imageUrl}
                alt={currentSlide.title}
                className="max-h-full object-contain"
              />
            </div>
          ) : (
            <div className="my-auto space-y-2 text-left">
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

          <div className="flex items-center justify-between text-[10px] font-mono text-[#A1AAA2] shrink-0">
            <span>{t("syncedWithStage", "Sincronizado com o Telão")}</span>
            {pointer && !pointer.off && (
              <span className="text-red-400 animate-pulse font-semibold">
                {t("activePointer", "● Apontador Ativo")}
              </span>
            )}
          </div>
        </div>

        {/* Live Binary Poll Card (talkinloop enquetes parity) */}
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
              {t("pollAudienceQuestion", "Você concorda com o que está sendo apresentado?")}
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
                <span>{t("voteYes", "Sim")} ({poll.up})</span>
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
                <span>{t("voteNo", "Não")} ({poll.down})</span>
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
                        ? Math.round((poll.up / (poll.up + poll.down)) * 100)
                        : 50
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Slide Content Full Markdown Card */}
        {currentSlide?.content && !session?.isBlackout && (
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
          <div className="space-y-2 pt-2">
            <h3 className="text-xs font-mono font-bold text-[#A1AAA2] uppercase tracking-wider">
              {t("speakerSharedLinks", "Links Compartilhados pelo Orador")}
            </h3>
            <div className="space-y-2">
              {links.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 rounded-xl bg-[#1D2420] hover:bg-[#28312B] border border-[#334139] flex items-center justify-between gap-3 text-sm font-semibold text-[#F1F3EE] transition-colors"
                >
                  <span className="truncate">{link.title}</span>
                  <ExternalLink className="w-4 h-4 text-[#A8C5AE] shrink-0" />
                </a>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Sticky Bottom Reaction Bar (talkinloop style: 6 emoji buttons) */}
      <footer className="sticky bottom-0 p-3 bg-[#111513]/95 border-t border-[#334139] backdrop-blur z-30">
        <div className="grid grid-cols-6 gap-2 max-w-lg mx-auto">
          {REACTIONS.map((r) => (
            <button
              key={r.emoji}
              onClick={() => handleSendReaction(r.emoji)}
              aria-label={r.label}
              className="h-12 rounded-xl bg-[#1D2420] hover:bg-[#28312B] active:scale-90 border border-[#334139] text-xl flex items-center justify-center shadow-sm transition-transform select-none"
            >
              {r.emoji}
            </button>
          ))}
        </div>
      </footer>

      {/* High-Resolution Slide Screenshot Viewer Modal (talkinloop /tela.jpg parity) */}
      {showSlideMirror && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col p-4 justify-between select-none">
          <div className="flex justify-between items-center text-white pb-2 border-b border-zinc-800">
            <span className="text-xs font-mono text-[#A8C5AE] font-bold">
              {t("hdSlideModalTitle", "Slide Espelhado em Alta Resolução")}
            </span>
            <button
              onClick={() => setShowSlideMirror(false)}
              className="px-3 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white"
            >
              {t("close", "Fechar ✕")}
            </button>
          </div>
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
        </div>
      )}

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
