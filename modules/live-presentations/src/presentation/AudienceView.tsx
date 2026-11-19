import { useState, useEffect } from "react";
import { Wifi, WifiOff, Sparkles, ExternalLink, Share2 } from "lucide-react";
import type {
  PresentationPublicState,
  PresentationLink,
} from "@meetstack/contracts";
import { presentationApi, connectPresentationSocket } from "./client.js";

interface AudienceViewProps {
  sessionCode: string;
}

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

export function AudienceView({ sessionCode }: AudienceViewProps) {
  const [session, setSession] = useState<PresentationPublicState | null>(null);
  const [links, setLinks] = useState<PresentationLink[]>([]);
  const [isConnected, setIsConnected] = useState(true);
  const [recentReaction, setRecentReaction] = useState<string | null>(null);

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
      } catch (err) {
        console.warn("Sessão pública não carregada da API:", err);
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
        onLinksUpdated: (data) => {
          setLinks(data.activeLinks);
        },
        onState: (state) => {
          setSession(state);
          if (state.activeLinks) setLinks(state.activeLinks);
        },
      },
    );

    return () => {
      isMounted = false;
      disconnect();
    };
  }, [sessionCode]);

  const handleSendReaction = async (
    emoji: "🔥" | "👏" | "❤️" | "💡" | "🚀" | "🎉",
  ) => {
    setRecentReaction(emoji);
    setTimeout(() => setRecentReaction(null), 800);

    try {
      await presentationApi.sendReaction(sessionCode, { emoji });
    } catch {
      // offline silent
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 max-w-md mx-auto select-none">
      {/* Top Header */}
      <header className="flex items-center justify-between pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-blue-400" />
          <h2 className="font-bold text-xs uppercase tracking-wider text-slate-300">
            MeetStack Live
          </h2>
        </div>

        <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-[11px]">
          {isConnected ? (
            <>
              <Wifi className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-300">Conectado</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3 h-3 text-amber-400" />
              <span className="text-amber-300">Reconectando...</span>
            </>
          )}
        </div>
      </header>

      {/* Main Slide Card (STRICT ISOLATION: only current title and deck title, no notes) */}
      <main className="my-6 space-y-6">
        <div className="p-6 rounded-2xl bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 shadow-xl space-y-3 text-center">
          <span className="text-[10px] font-mono uppercase tracking-wider text-blue-400 font-bold block">
            Slide Atual #{(session?.currentSlideIndex ?? 0) + 1}
          </span>

          <h1 className="text-xl md:text-2xl font-black tracking-tight text-white leading-snug">
            {session?.currentSlide?.title ||
              "Acompanhe a Apresentação no Palco"}
          </h1>

          <p className="text-xs text-slate-400">
            {session?.title || "MeetStack Live Presentations"}
          </p>
        </div>

        {/* Reaction Buttons Matrix */}
        <div className="space-y-2">
          <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500 text-center">
            Reaja ao Vivo no Telão
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {REACTIONS.map((r) => {
              const isSelected = recentReaction === r.emoji;
              return (
                <button
                  key={r.emoji}
                  onClick={() => handleSendReaction(r.emoji)}
                  className={`py-3 px-2 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all active:scale-90 ${
                    isSelected
                      ? "bg-blue-600/30 border-blue-500 scale-95 shadow-md"
                      : "bg-slate-900 border-slate-800 hover:border-slate-700 active:bg-slate-800"
                  }`}
                >
                  <span className="text-2xl">{r.emoji}</span>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {r.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Presenter Released Links */}
        {links.length > 0 && (
          <div className="space-y-3 pt-4 border-t border-slate-800/80">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-400">
              <Share2 className="w-3.5 h-3.5" /> Links Compartilhados
            </div>

            <div className="space-y-2">
              {links.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-blue-500/50 flex items-center justify-between gap-3 text-left transition-colors group"
                >
                  <div className="min-w-0">
                    <h4 className="text-xs font-semibold text-slate-200 group-hover:text-blue-400 truncate">
                      {link.title}
                    </h4>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-blue-400 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="pt-4 border-t border-slate-800 text-center text-[10px] text-slate-500">
        MeetStack Event OS • Interação ao Vivo Sem Fricção
      </footer>
    </div>
  );
}
