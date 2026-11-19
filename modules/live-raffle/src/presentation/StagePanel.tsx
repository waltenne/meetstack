import { useState, useEffect, useRef } from "react";
import {
  Trophy,
  Users,
  Maximize2,
  Minimize2,
  Sparkles,
  Lock,
  Gift,
  Timer,
} from "lucide-react";
import { raffleApi, type RaffleSocketCallbacks } from "./client.js";
import type { RafflePublicSnapshot, RaffleWinner } from "@meetstack/contracts";
import { SessionQRCode, Confetti, Badge } from "@meetstack/ui";

interface StagePanelProps {
  sessionCode: string;
}

export function StagePanel({ sessionCode }: StagePanelProps) {
  const [snapshot, setSnapshot] = useState<RafflePublicSnapshot | null>(null);
  const [participants, setParticipants] = useState<string[]>([]);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [winners, setWinners] = useState<RaffleWinner[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [rouletteIndex, setRouletteIndex] = useState(0);
  const hasTriggeredConfettiRef = useRef(false);

  useEffect(() => {
    if (!sessionCode) return;

    let timerId: NodeJS.Timeout | null = null;

    // Fetch initial snapshot
    const loadState = async () => {
      try {
        const snap = await raffleApi.getPublicState(sessionCode);
        setSnapshot(snap);
      } catch (err) {
        console.error("Erro ao carregar telão do sorteio:", err);
      }
    };

    loadState();

    const callbacks: RaffleSocketCallbacks = {
      onSnapshot: (data) => {
        setSnapshot(data);
        if (data.rounds && data.rounds.length > 0) {
          const lastRound = data.rounds[data.rounds.length - 1];
          if (lastRound && lastRound.winners && lastRound.winners.length > 0) {
            setWinners(lastRound.winners);
          }
        }
      },
      onParticipantJoined: (data) => {
        setSnapshot((prev) =>
          prev ? { ...prev, totalParticipants: data.count } : null,
        );
        setParticipants((prev) => {
          if (prev.includes(data.participantName)) return prev;
          return [data.participantName, ...prev.slice(0, 50)];
        });
      },
      onState: (data) => {
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                state: data.state,
                registrationsOpen: data.registrationsOpen,
              }
            : null,
        );
      },
      onCountdown: (data) => {
        setWinners([]);
        hasTriggeredConfettiRef.current = false;
        const dur = data.durationSeconds || 5;
        setCountdown(dur);
        if (timerId) clearInterval(timerId);
        let remaining = dur;
        timerId = setInterval(() => {
          remaining -= 1;
          if (remaining <= 0) {
            setCountdown(0);
            if (timerId) clearInterval(timerId);
          } else {
            setCountdown(remaining);
          }
        }, 1000);
      },
      onWinners: (data) => {
        setWinners(data.winners);
        setCountdown(null);
      },
      onError: (err) => {
        console.warn("Socket stage error:", err.message);
      },
    };

    const socket = raffleApi.connectSocket(
      sessionCode,
      "screen",
      undefined,
      callbacks,
    );

    return () => {
      if (timerId) clearInterval(timerId);
      socket.disconnect();
    };
  }, [sessionCode]);

  // Roulette animation while countdown or drawing
  useEffect(() => {
    if (countdown === null && snapshot?.state !== "drawing") return;
    if (participants.length === 0) return;

    const interval = setInterval(() => {
      setRouletteIndex((prev) => (prev + 1) % participants.length);
    }, 120);

    return () => clearInterval(interval);
  }, [countdown, snapshot?.state, participants]);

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

  // Determine current active state
  const isStateD_Winners = winners.length > 0 && countdown === null;
  const isStateC_Drawing = countdown !== null || snapshot?.state === "drawing";
  const isStateB_Preparing =
    !isStateD_Winners &&
    !isStateC_Drawing &&
    snapshot?.registrationsOpen === false;
  const isStateA_Open =
    !isStateD_Winners &&
    !isStateC_Drawing &&
    (snapshot?.registrationsOpen ?? true);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-6 sm:p-10 select-none relative overflow-hidden font-sans">
      {/* Confetti celebration for winners */}
      {isStateD_Winners && <Confetti duration={4000} />}

      {/* Background ambient lighting */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] bg-purple-600/15 blur-[160px] pointer-events-none rounded-full" />
      <div className="absolute bottom-10 right-10 w-[500px] h-[500px] bg-blue-600/10 blur-[140px] pointer-events-none rounded-full" />

      {/* Stage Header */}
      <header className="flex items-center justify-between z-10 border-b border-slate-800/80 pb-5">
        <div className="flex items-center gap-4">
          <div className="px-4 py-2 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center gap-2.5">
            <span className="text-[11px] uppercase tracking-wider text-purple-300 font-bold">
              Código
            </span>
            <span className="text-2xl sm:text-3xl font-black font-mono tracking-widest text-purple-400">
              {sessionCode.toUpperCase()}
            </span>
          </div>

          <div>
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Gift className="w-5 h-5 text-purple-400" />
              <span>{snapshot?.title || "Sorteio ao Vivo"}</span>
            </h1>
            <p className="text-xs text-slate-400 hidden sm:block">
              MeetStack Event OS · Telão do Palco
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <Users className="w-4 h-4 text-emerald-400" />
            <span className="text-base font-bold font-mono text-emerald-400">
              {snapshot?.totalParticipants || 0}
            </span>
            <span className="text-xs text-slate-400 hidden sm:inline">
              inscritos
            </span>
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Sair da Tela Cheia" : "Tela Cheia"}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Stage Viewport (4 Distinct States) */}
      <main className="my-auto py-8 z-10 flex flex-col items-center justify-center">
        {/* ESTADO D: Resultado (Vencedores revelados) */}
        {isStateD_Winners && (
          <div className="flex flex-col items-center justify-center text-center space-y-8 animate-in fade-in zoom-in-95 duration-500 max-w-4xl w-full">
            <div className="relative">
              <div className="w-24 h-24 rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-amber-300 shadow-[0_0_60px_rgba(245,158,11,0.4)] animate-bounce">
                <Trophy className="w-12 h-12" />
              </div>
              <Sparkles className="w-8 h-8 text-amber-300 absolute -top-2 -right-2 animate-pulse" />
            </div>

            {snapshot?.prizeImageUrl && (
              <div className="max-h-40 overflow-hidden rounded-2xl border border-amber-400/30 bg-amber-950/20 shadow-xl p-2">
                <img
                  src={snapshot.prizeImageUrl}
                  alt="Prêmio do Sorteio"
                  className="max-h-36 max-w-md object-contain rounded-xl"
                />
              </div>
            )}

            <div className="space-y-3">
              <span className="text-xs uppercase tracking-widest text-amber-400 font-bold bg-amber-500/10 px-4 py-1.5 rounded-full border border-amber-500/30">
                {winners.length === 1
                  ? "Ganhador da Rodada"
                  : "Ganhadores da Rodada"}
              </span>

              <div className="flex flex-wrap items-center justify-center gap-6 pt-4">
                {winners.map((winner, idx) => (
                  <div
                    key={winner.id}
                    className="p-6 sm:p-8 rounded-3xl bg-gradient-to-b from-amber-500/20 via-slate-900/80 to-purple-900/30 border-2 border-amber-400/50 shadow-2xl flex flex-col items-center gap-2 min-w-[280px] sm:min-w-[340px] animate-in zoom-in-90 duration-300"
                  >
                    <span className="text-xs font-mono font-bold text-amber-300 uppercase tracking-widest bg-amber-500/20 px-3 py-1 rounded-full border border-amber-500/30">
                      #{idx + 1}
                    </span>
                    <span className="text-3xl sm:text-5xl font-black text-white tracking-tight pt-1">
                      {winner.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ESTADO C: Sorteando (Roleta e Contagem Sincronizada) */}
        {isStateC_Drawing && (
          <div className="flex flex-col items-center justify-center text-center space-y-8 animate-in fade-in duration-300 max-w-2xl w-full">
            <div className="relative flex items-center justify-center">
              <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-full border-4 border-purple-500/30 border-t-purple-400 animate-spin flex items-center justify-center" />
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-5xl sm:text-6xl font-black font-mono text-purple-300 animate-pulse">
                  {countdown ?? 5}
                </span>
              </div>
            </div>

            <div className="space-y-3 w-full">
              <span className="text-xs font-bold uppercase tracking-widest text-purple-400 flex items-center justify-center gap-1.5">
                <Timer className="w-4 h-4 animate-spin" /> Sorteando
                participantes...
              </span>

              {/* Roulette Wheel Simulation */}
              <div className="h-16 rounded-2xl bg-slate-900 border border-purple-500/40 flex items-center justify-center overflow-hidden shadow-inner">
                <span className="text-2xl sm:text-3xl font-extrabold text-white tracking-wide transition-all duration-100">
                  {participants[rouletteIndex] || "Carregando..."}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ESTADO B: Preparação (Inscrições Fechadas, Pronto para Rodada) */}
        {isStateB_Preparing && (
          <div className="flex flex-col items-center justify-center text-center space-y-6 animate-in fade-in duration-300 max-w-xl">
            <div className="w-20 h-20 rounded-full bg-amber-500/10 border-2 border-amber-500/30 flex items-center justify-center text-amber-400">
              <Lock className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-white">
                Inscrições Encerradas
              </h2>
              <p className="text-sm text-slate-400 max-w-md">
                Temos{" "}
                <strong className="text-white font-mono">
                  {snapshot?.totalParticipants || 0}
                </strong>{" "}
                participantes elegíveis. Aguardando o organizador iniciar a
                rodada no palco.
              </p>
            </div>

            <Badge variant="warning" className="text-xs px-3 py-1">
              Pronto para o Sorteio
            </Badge>
          </div>
        )}

        {/* ESTADO A: Inscrições Abertas (Hero QR Code + Mural Animado) */}
        {isStateA_Open && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center max-w-5xl w-full">
            {/* Left: Prominent QR Code */}
            <div className="flex flex-col items-center justify-center">
              <h3 className="text-xl font-bold text-white mb-3 tracking-wide">
                Participe pelo Celular
              </h3>
              <SessionQRCode
                sessionCode={sessionCode}
                tool="live-raffle"
                size="hero"
                theme="projector"
                className="w-full max-w-sm"
              />
            </div>

            {/* Right: Live Participant Wall */}
            <div className="flex flex-col space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Users className="w-4 h-4 text-purple-400" /> Mural de
                  Inscritos
                </span>
                <span className="text-xs font-mono text-purple-300">
                  {participants.length > 0
                    ? `${participants.length} recentes`
                    : "Aguardando..."}
                </span>
              </div>

              {participants.length === 0 ? (
                <div className="h-64 flex flex-col items-center justify-center border border-dashed border-slate-800 rounded-2xl text-slate-500 text-xs text-center p-6 space-y-2">
                  <Sparkles className="w-6 h-6 text-purple-500/40 animate-pulse" />
                  <span>
                    Escaneie o QR Code ao lado para aparecer no telão!
                  </span>
                </div>
              ) : (
                <div className="h-72 overflow-hidden flex flex-wrap content-start gap-2 p-1">
                  {participants.map((p, i) => (
                    <span
                      key={`${p}-${i}`}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs font-medium animate-in fade-in slide-in-from-bottom-2 duration-300"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Stage Footer */}
      <footer className="flex items-center justify-between z-10 border-t border-slate-800/80 pt-4 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>Palco Conectado</span>
        </div>
        <span className="font-mono text-[11px]">MeetStack Event OS</span>
      </footer>
    </div>
  );
}
