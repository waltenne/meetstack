import { useState, useEffect } from "react";
import {
  Trophy,
  Users,
  Maximize2,
  Minimize2,
  Sparkles,
  QrCode,
  Info,
} from "lucide-react";
import { raffleApi, type RaffleSocketCallbacks } from "./client.js";
import type { RafflePublicSnapshot, RaffleWinner } from "@meetstack/contracts";

interface StagePanelProps {
  sessionCode: string;
}

export function StagePanel({ sessionCode }: StagePanelProps) {
  const [snapshot, setSnapshot] = useState<RafflePublicSnapshot | null>(null);
  const [participants, setParticipants] = useState<string[]>([]);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [winners, setWinners] = useState<RaffleWinner[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [qrAvailable, setQrAvailable] = useState<boolean>(false);

  useEffect(() => {
    if (!sessionCode) return;

    let timerId: NodeJS.Timeout | null = null;

    // Fetch initial snapshot and QR / endpoint info
    const loadState = async () => {
      try {
        const snap = await raffleApi.getPublicState(sessionCode);
        setSnapshot(snap);

        // Fetch endpoint info / QR code from server if available
        try {
          const res = await fetch(`/api/sessions/${sessionCode}/endpoint`);
          if (res.ok) {
            const data = await res.json();
            setQrAvailable(Boolean(data.qrAvailable));
            if (data.qrAvailable && data.qrSvg) {
              setQrSvg(data.qrSvg);
            }
          }
        } catch {
          // Fallback: local mode
          setQrAvailable(false);
        }
      } catch (err) {
        console.error("Erro ao carregar telão:", err);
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
        setParticipants((prev) => [data.participantName, ...prev.slice(0, 40)]);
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
        setCountdown(data.durationSeconds || 5);
        if (timerId) clearInterval(timerId);
        let remaining = data.durationSeconds || 5;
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

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen()
        .then(() => {
          setIsFullscreen(true);
        })
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => {
          setIsFullscreen(false);
        })
        .catch(() => {});
    }
  };

  const isLocalHost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");

  const joinUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/session/${sessionCode}`
      : `/session/${sessionCode}`;

  return (
    <div className="min-h-[85vh] rounded-3xl bg-slate-950 text-slate-100 p-8 flex flex-col justify-between border border-slate-800 shadow-2xl relative overflow-hidden select-none">
      {/* Background ambient glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-purple-600/10 blur-[140px] pointer-events-none rounded-full" />
      <div className="absolute bottom-10 right-10 w-96 h-96 bg-blue-600/10 blur-[120px] pointer-events-none rounded-full" />

      {/* Top Bar */}
      <div className="flex items-center justify-between z-10 border-b border-slate-800/80 pb-6">
        <div className="flex items-center gap-4">
          <div className="px-5 py-2 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center gap-3">
            <span className="text-xs uppercase tracking-widest text-purple-300 font-semibold">
              Código
            </span>
            <span className="text-3xl md:text-4xl font-black font-mono tracking-widest text-purple-400">
              {sessionCode}
            </span>
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white">
              {snapshot?.title || "Sorteio MeetStack"}
            </h1>
            <p className="text-xs text-slate-400">
              Acesse <strong>{joinUrl}</strong> para concorrer
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800">
            <Users className="w-5 h-5 text-emerald-400" />
            <span className="text-lg font-bold font-mono text-emerald-400">
              {snapshot?.totalParticipants || 0}
            </span>
            <span className="text-xs text-slate-400 hidden sm:inline">
              inscritos
            </span>
          </div>

          <button
            onClick={toggleFullscreen}
            title={isFullscreen ? "Sair da Tela Cheia" : "Tela Cheia"}
            className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="w-5 h-5" />
            ) : (
              <Maximize2 className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="my-auto py-10 z-10">
        {/* State 1: Winners Announced (Podium) */}
        {winners.length > 0 && countdown === null ? (
          <div className="flex flex-col items-center justify-center text-center space-y-8 animate-in fade-in zoom-in duration-500">
            <div className="relative">
              <div className="w-24 h-24 rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-amber-300 shadow-[0_0_50px_rgba(245,158,11,0.4)] animate-bounce">
                <Trophy className="w-12 h-12" />
              </div>
              <Sparkles className="w-8 h-8 text-amber-300 absolute -top-2 -right-2 animate-pulse" />
            </div>

            <div className="space-y-2">
              {/* Prize Image */}
              {snapshot?.prizeImageUrl && (
                <div className="flex justify-center items-center my-2 max-h-36 overflow-hidden rounded-2xl border border-amber-400/30 bg-amber-950/20 shadow-lg">
                  <img
                    src={snapshot.prizeImageUrl}
                    alt="Prêmio"
                    className="max-h-32 max-w-xs object-contain rounded-xl"
                    loading="eager"
                  />
                </div>
              )}
              <h2 className="text-sm uppercase tracking-widest text-amber-400 font-bold">
                {winners.length === 1
                  ? "Vencedor Sorteado!"
                  : "Vencedores Sorteados!"}
              </h2>
              <div className="flex flex-wrap items-center justify-center gap-4 pt-4 max-w-4xl">
                {winners.map((winner, idx) => (
                  <div
                    key={winner.id}
                    className="p-6 md:p-8 rounded-3xl bg-gradient-to-b from-amber-500/20 to-purple-600/20 border-2 border-amber-400/40 shadow-2xl flex flex-col items-center gap-2 min-w-[280px]"
                  >
                    <span className="text-xs font-mono font-bold text-amber-300 uppercase tracking-widest bg-amber-500/20 px-3 py-1 rounded-full border border-amber-500/30">
                      Ganhador #{idx + 1}
                    </span>
                    <span className="text-3xl md:text-5xl font-black text-white tracking-tight pt-2">
                      {winner.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : countdown !== null ? (
          /* State 2: Suspense Countdown Wheel */
          <div className="flex flex-col items-center justify-center text-center space-y-6">
            <div className="relative flex items-center justify-center">
              <div className="w-56 h-56 rounded-full border-4 border-dashed border-purple-500 animate-[spin_10s_linear_infinite]" />
              <div className="absolute text-7xl md:text-8xl font-black font-mono text-purple-300 tracking-tighter">
                {countdown > 0 ? countdown : "!"}
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight animate-pulse">
                {countdown > 0 ? "Sorteando agora..." : "Vencedores prontos!"}
              </h2>
              <p className="text-sm text-slate-400">
                Segure o suspense! A revelação está chegando ao telão...
              </p>
            </div>
          </div>
        ) : (
          /* State 3: Waiting / Floating Names Wall */
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center">
            {/* Left: QR Code Card */}
            <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col items-center text-center space-y-4">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">
                Participe pelo Celular
              </h3>

              {qrAvailable && qrSvg ? (
                <div
                  className="w-48 h-48 bg-white p-3 rounded-xl flex items-center justify-center shadow-lg"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              ) : isLocalHost ? (
                <div className="w-48 h-48 bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col items-center justify-center text-center space-y-2 text-slate-400">
                  <QrCode className="w-12 h-12 text-slate-600" />
                  <span className="text-xs font-semibold text-slate-300">
                    Modo Local
                  </span>
                  <span className="text-[10px] text-slate-400 leading-tight">
                    Disponível no link direto:
                    <br />
                    <code className="text-purple-400 break-all font-mono">
                      /session/{sessionCode}
                    </code>
                  </span>
                </div>
              ) : (
                <div className="w-48 h-48 bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col items-center justify-center text-slate-500 text-xs">
                  <QrCode className="w-12 h-12 mb-2 opacity-40" />
                  Gerando QR Code...
                </div>
              )}

              <p className="text-xs text-slate-400 max-w-[220px]">
                Aponte a câmera ou digite o código{" "}
                <span className="font-mono font-bold text-purple-400">
                  {sessionCode}
                </span>
              </p>
            </div>

            {/* Right 2 cols: Live Participants Floating Cloud */}
            <div className="md:col-span-2 min-h-[300px] flex flex-col justify-center">
              <div className="text-center mb-6">
                <span className="text-xs font-semibold tracking-widest text-slate-400 uppercase">
                  Mural ao Vivo de Participantes
                </span>
              </div>

              {participants.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-slate-500 space-y-2 py-12">
                  <Users className="w-12 h-12 opacity-30" />
                  <p className="text-sm">Aguardando primeiros inscritos...</p>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2.5 justify-center items-center max-h-[340px] overflow-hidden">
                  {participants.map((name, i) => (
                    <span
                      key={`${name}-${i}`}
                      className={`px-4 py-2 rounded-2xl text-sm font-semibold border transition-all duration-300 ${
                        i % 3 === 0
                          ? "bg-purple-950/70 border-purple-500/40 text-purple-200"
                          : i % 3 === 1
                            ? "bg-blue-950/70 border-blue-500/40 text-blue-200"
                            : "bg-emerald-950/70 border-emerald-500/40 text-emerald-200"
                      }`}
                    >
                      {name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-800/80 pt-4 z-10">
        <div className="flex items-center gap-2">
          <Info className="w-3.5 h-3.5 text-purple-400" />
          <span>MeetStack Event OS · Live Raffle</span>
        </div>
        <div>
          <span>
            {snapshot?.registrationsOpen
              ? "🟢 Inscrições abertas aos participantes"
              : "🔴 Inscrições encerradas"}
          </span>
        </div>
      </div>
    </div>
  );
}

export default StagePanel;
