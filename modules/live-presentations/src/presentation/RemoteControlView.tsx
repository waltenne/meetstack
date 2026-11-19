import { useState, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Eye,
  Share2,
  FileText,
  AlertTriangle,
  Send,
} from "lucide-react";
import type { PresentationDeck, SlideContent } from "@meetstack/contracts";
import { DEMO_PRESENTATION_DECK } from "./demo-deck.js";
import { presentationApi, connectPresentationSocket } from "./client.js";

interface RemoteControlViewProps {
  sessionCode: string;
  initialToken?: string;
}

export function RemoteControlView({
  sessionCode,
  initialToken,
}: RemoteControlViewProps) {
  const [token, setToken] = useState<string>(() => {
    if (initialToken) return initialToken;
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("meetstack_active_session");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed.code === sessionCode && parsed.hostToken)
            return parsed.hostToken;
        } catch {
          // ignore
        }
      }
      // Fallback for direct runner navigation
      const urlParams = new URLSearchParams(window.location.search);
      const urlToken = urlParams.get("token");
      if (urlToken) return urlToken;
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
          // ignore
        }
      }
    }
    return DEMO_PRESENTATION_DECK;
  });

  const [slideIndex, setSlideIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [isBlackout, setIsBlackout] = useState(false);
  const [speakerNotes, setSpeakerNotes] = useState<string>("");

  // Pacing timer state
  const [slideElapsedSeconds, setSlideElapsedSeconds] = useState(0);
  const [totalElapsedSeconds, setTotalElapsedSeconds] = useState(0);
  const [isTimerRunning] = useState(true);

  // Link release modal
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkSuccess, setLinkSuccess] = useState(false);

  // Load session from server
  useEffect(() => {
    let isMounted = true;

    async function loadAdminState() {
      if (!token) return;
      try {
        const adminData = await presentationApi.getAdminSession(
          sessionCode,
          token,
        );
        if (isMounted) {
          setSlideIndex(adminData.currentSlideIndex);
          setStepIndex(adminData.currentStepIndex);
          setIsBlackout(adminData.isBlackout);
          if (adminData.speakerNotes) {
            setSpeakerNotes(adminData.speakerNotes);
          }
          if (adminData.deck) {
            setDeck(adminData.deck);
          }
        }
      } catch (err) {
        console.warn("Usando fallback de controle remoto:", err);
      }
    }

    loadAdminState();

    const disconnect = connectPresentationSocket(sessionCode, "host", token, {
      onSlideChanged: (data) => {
        setSlideIndex(data.currentSlideIndex);
        setStepIndex(data.currentStepIndex);
        setIsBlackout(data.isBlackout);
        setSlideElapsedSeconds(0);
      },
      onStepChanged: (data) => {
        setSlideIndex(data.currentSlideIndex);
        setStepIndex(data.currentStepIndex);
      },
      onBlackoutToggled: (data) => {
        setIsBlackout(data.isBlackout);
      },
      onTimerUpdated: (data) => {
        setTotalElapsedSeconds(data.elapsedSeconds);
      },
    });

    return () => {
      isMounted = false;
      disconnect();
    };
  }, [sessionCode, token]);

  // Pacing timer tick
  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = setInterval(() => {
      setSlideElapsedSeconds((s) => s + 1);
      setTotalElapsedSeconds((t) => t + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning]);

  const currentSlide: SlideContent | undefined =
    deck.slides[slideIndex] || deck.slides[0];
  const nextSlide: SlideContent | undefined = deck.slides[slideIndex + 1];
  const targetDuration = currentSlide?.durationSeconds || 60;
  const isOverTime = slideElapsedSeconds > targetDuration;

  const handleNext = async () => {
    const maxSteps = currentSlide?.steps?.length || 0;
    let nextSlideIdx = slideIndex;
    let nextStepIdx: number;

    if (maxSteps > 0 && stepIndex < maxSteps - 1) {
      nextStepIdx = stepIndex + 1;
    } else if (slideIndex < deck.slides.length - 1) {
      nextSlideIdx = slideIndex + 1;
      nextStepIdx = 0;
      setSlideElapsedSeconds(0);
    } else {
      return;
    }

    setSlideIndex(nextSlideIdx);
    setStepIndex(nextStepIdx);

    try {
      await presentationApi.navigate(sessionCode, token, {
        slideIndex: nextSlideIdx,
        stepIndex: nextStepIdx,
      });
    } catch {
      // offline fallback
    }
  };

  const handlePrev = async () => {
    let prevSlideIdx = slideIndex;
    let prevStepIdx: number;

    if (stepIndex > 0) {
      prevStepIdx = stepIndex - 1;
    } else if (slideIndex > 0) {
      prevSlideIdx = slideIndex - 1;
      const prevSteps = deck.slides[prevSlideIdx]?.steps?.length || 0;
      prevStepIdx = prevSteps > 0 ? prevSteps - 1 : 0;
      setSlideElapsedSeconds(0);
    } else {
      return;
    }

    setSlideIndex(prevSlideIdx);
    setStepIndex(prevStepIdx);

    try {
      await presentationApi.navigate(sessionCode, token, {
        slideIndex: prevSlideIdx,
        stepIndex: prevStepIdx,
      });
    } catch {
      // offline fallback
    }
  };

  const handleToggleBlackout = async () => {
    const nextVal = !isBlackout;
    setIsBlackout(nextVal);
    try {
      await presentationApi.blackout(sessionCode, token, {
        isBlackout: nextVal,
      });
    } catch {
      // offline fallback
    }
  };

  const handleReleaseLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkTitle || !linkUrl) return;

    try {
      await presentationApi.releaseLink(sessionCode, token, {
        linkId: `link-${Date.now()}`,
        released: true,
      });
      setLinkSuccess(true);
      setTimeout(() => {
        setLinkSuccess(false);
        setShowLinkModal(false);
        setLinkTitle("");
        setLinkUrl("");
      }, 1500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert(`Falha ao compartilhar link: ${msg}`);
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
        <div className="w-full max-w-sm p-6 rounded-2xl bg-card border border-border space-y-4 text-center">
          <h2 className="text-lg font-bold">Autenticação do Orador</h2>
          <p className="text-xs text-muted-foreground">
            Insira o Host Token fornecido no gerenciador para controlar esta
            sessão.
          </p>
          <input
            type="text"
            placeholder="Cole o Host Token aqui..."
            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs font-mono"
            onKeyDown={(e) => {
              if (e.key === "Enter")
                setToken((e.target as HTMLInputElement).value.trim());
            }}
          />
          <button
            onClick={(e) => {
              const input = e.currentTarget
                .previousElementSibling as HTMLInputElement;
              setToken(input.value.trim());
            }}
            className="w-full py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
          >
            Acessar Controle Remoto
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 max-w-lg mx-auto select-none">
      {/* Top Bar: Session Info & Connection */}
      <header className="flex items-center justify-between pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span className="font-mono text-xs font-bold text-slate-300">
            Sessão: <strong className="text-blue-400">{sessionCode}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleToggleBlackout}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              isBlackout
                ? "bg-amber-500 text-black shadow-lg"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            {isBlackout ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            {isBlackout ? "Blackout Ativo" : "Blackout"}
          </button>

          <button
            onClick={() => setShowLinkModal(true)}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400"
            title="Compartilhar Link com Plateia"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Pacing Timer Section */}
      <div className="my-2 p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
            Tempo no Slide {slideIndex + 1}
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-xl font-mono font-extrabold ${
                isOverTime ? "text-red-400 animate-pulse" : "text-white"
              }`}
            >
              {Math.floor(slideElapsedSeconds / 60)
                .toString()
                .padStart(2, "0")}
              :{(slideElapsedSeconds % 60).toString().padStart(2, "0")}
            </span>
            <span className="text-xs font-mono text-slate-500">
              / {Math.floor(targetDuration / 60)}:
              {(targetDuration % 60).toString().padStart(2, "0")}
            </span>
            {isOverTime && (
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 inline ml-1" />
            )}
          </div>
        </div>

        <div className="text-right">
          <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
            Total
          </div>
          <div className="font-mono text-sm text-slate-300">
            {Math.floor(totalElapsedSeconds / 60)
              .toString()
              .padStart(2, "0")}
            :{(totalElapsedSeconds % 60).toString().padStart(2, "0")}
          </div>
        </div>
      </div>

      {/* Teleprompter / Speaker Notes (Prominently displayed) */}
      <div className="flex-1 my-2 p-4 rounded-2xl bg-amber-950/20 border border-amber-500/30 overflow-y-auto flex flex-col justify-between">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-amber-400 font-semibold uppercase tracking-wider pb-1 border-b border-amber-500/20">
            <span className="flex items-center gap-1.5">
              <FileText className="w-4 h-4" /> Notas do Orador
            </span>
            <span className="font-mono text-[11px] text-amber-300">
              Slide {slideIndex + 1}/{deck.slides.length}
            </span>
          </div>

          <p className="text-sm md:text-base leading-relaxed text-amber-100/90 font-medium whitespace-pre-line py-1">
            {speakerNotes ||
              currentSlide?.notes ||
              "Nenhuma anotação adicionada para este slide."}
          </p>
        </div>

        {/* Next Slide Preview */}
        {nextSlide && (
          <div className="mt-4 pt-3 border-t border-amber-500/20 text-xs text-amber-200/60">
            <span className="uppercase text-[10px] font-bold text-amber-400/80 block">
              A Seguir:
            </span>
            <span className="truncate font-semibold text-amber-100">
              {nextSlide.title}
            </span>
          </div>
        )}
      </div>

      {/* Navigation Thumb Controls */}
      <footer className="pt-2">
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={handlePrev}
            disabled={slideIndex === 0 && stepIndex === 0}
            className="py-4 rounded-2xl bg-slate-800 active:bg-slate-700 disabled:opacity-30 text-white font-bold text-sm flex items-center justify-center gap-2 border border-slate-700 shadow-md transition-transform active:scale-95"
          >
            <ChevronLeft className="w-5 h-5" /> Voltar
          </button>

          <button
            onClick={handleNext}
            disabled={
              slideIndex === deck.slides.length - 1 &&
              (!currentSlide?.steps ||
                stepIndex >= currentSlide.steps.length - 1)
            }
            className="py-4 rounded-2xl bg-blue-600 active:bg-blue-500 disabled:opacity-30 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 transition-transform active:scale-95"
          >
            Avançar <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </footer>

      {/* Share Link Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Share2 className="w-4 h-4 text-blue-400" /> Liberar Link para a
              Plateia
            </h3>

            {linkSuccess ? (
              <div className="py-6 text-center text-emerald-400 text-xs font-semibold">
                Link enviado com sucesso para todos os participantes!
              </div>
            ) : (
              <form onSubmit={handleReleaseLink} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Título
                  </label>
                  <input
                    type="text"
                    required
                    value={linkTitle}
                    onChange={(e) => setLinkTitle(e.target.value)}
                    placeholder="Ex: Repositório GitHub do MeetStack"
                    className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    URL
                  </label>
                  <input
                    type="url"
                    required
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://github.com/..."
                    className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowLinkModal(false)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" /> Liberar Link
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
