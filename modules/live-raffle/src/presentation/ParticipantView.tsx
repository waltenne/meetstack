import React, { useState, useEffect } from "react";
import {
  Gift,
  CheckCircle2,
  Sparkles,
  Trophy,
  AlertCircle,
  Timer,
  User,
  Phone,
  ArrowRight,
} from "lucide-react";
import {
  raffleApi,
  type RaffleSocketCallbacks,
  type ParticipantOutcome,
} from "./client.js";
import type { RafflePublicSnapshot } from "@meetstack/contracts";

interface ParticipantViewProps {
  initialCode?: string;
}

export function ParticipantView({ initialCode }: ParticipantViewProps) {
  // Extract code from prop or path /session/:code
  const [code, setCode] = useState<string>(() => {
    if (initialCode) return initialCode.toUpperCase();
    if (typeof window !== "undefined") {
      const match = window.location.pathname.match(
        /\/session\/([A-Za-z0-9]{6})/i,
      );
      if (match && match[1]) return match[1].toUpperCase();
    }
    return "";
  });

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [participantId, setParticipantId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(`meetstack_participant_${code}`) || null;
    }
    return null;
  });
  const [registeredName, setRegisteredName] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(`meetstack_participant_name_${code}`) || "";
    }
    return "";
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<RafflePublicSnapshot | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<ParticipantOutcome | null>(null);

  // Load session public snapshot
  useEffect(() => {
    if (!code || code.length !== 6) return;

    let timerId: NodeJS.Timeout | null = null;

    const fetchSnapshot = async () => {
      try {
        const snap = await raffleApi.getPublicState(code);
        setSnapshot(snap);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Sessão não encontrada");
      }
    };

    fetchSnapshot();

    // Check result if already registered
    const checkResult = async () => {
      if (!participantId) return;
      try {
        const res = await raffleApi.getResult(code, participantId);
        setOutcome(res);
      } catch {
        // Round not revealed or no wins yet
      }
    };

    if (participantId) {
      checkResult();
    }

    const callbacks: RaffleSocketCallbacks = {
      onSnapshot: (data) => {
        setSnapshot(data);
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
      onWinners: async () => {
        setCountdown(null);
        if (participantId) {
          try {
            const res = await raffleApi.getResult(code, participantId);
            setOutcome(res);
          } catch (e) {
            console.error("Erro ao verificar resultado:", e);
          }
        }
      },
      onError: (err) => {
        console.warn("Socket participant error:", err.message);
      },
    };

    const socket = raffleApi.connectSocket(
      code,
      "participant",
      undefined,
      callbacks,
    );

    return () => {
      if (timerId) clearInterval(timerId);
      socket.disconnect();
    };
  }, [code, participantId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || code.length !== 6) {
      setError("Código de sessão inválido (necessário 6 caracteres).");
      return;
    }
    if (!name.trim()) {
      setError("Por favor, informe seu nome.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await raffleApi.registerParticipant(code, {
        name: name.trim(),
        phone: phone.trim() || undefined,
      });

      setParticipantId(res.id);
      setRegisteredName(res.name);

      localStorage.setItem(`meetstack_participant_${code}`, res.id);
      localStorage.setItem(`meetstack_participant_name_${code}`, res.name);

      // Refresh public snapshot
      const snap = await raffleApi.getPublicState(code);
      setSnapshot(snap);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Falha ao se cadastrar no sorteio.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto p-6 rounded-3xl bg-card border border-border shadow-xl space-y-6">
      {/* Header */}
      <div className="text-center space-y-2 pb-4 border-b border-border">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center">
          <Gift className="w-7 h-7" />
        </div>
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {snapshot?.title || "Sorteio ao Vivo"}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            MeetStack Event OS · Participação da Plateia
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* State: Not yet registered */}
      {!participantId ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1.5">
              Código do Sorteio
            </label>
            <input
              type="text"
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="MEET26"
              className="w-full px-4 py-2.5 text-center font-mono font-black tracking-widest text-xl rounded-xl bg-muted/60 border border-border text-purple-400 focus:outline-none focus:ring-2 focus:ring-purple-500/30 uppercase"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground block mb-1.5 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-muted-foreground" /> Seu Nome
              Completo
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Ana Clara Silveira"
              className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground block mb-1.5 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-muted-foreground" /> Telefone /
              WhatsApp (Opcional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(11) 99999-9999"
              className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30"
            />
          </div>

          <button
            type="submit"
            disabled={
              loading || (snapshot !== null && !snapshot.registrationsOpen)
            }
            className="w-full py-3 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
          >
            {loading ? (
              "Inscrevendo..."
            ) : snapshot && !snapshot.registrationsOpen ? (
              "Inscrições Encerradas"
            ) : (
              <>
                Entrar no Sorteio <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      ) : (
        /* State: Registered! Showing live status & outcome */
        <div className="space-y-5 text-center">
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 space-y-1">
            <div className="flex items-center justify-center gap-1.5 text-sm font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Inscrição
              Confirmada!
            </div>
            <p className="text-xs text-emerald-200/80">
              Você está concorrendo como: <strong>{registeredName}</strong>
            </p>
          </div>

          {/* Outcome Winner Alert */}
          {outcome?.hasWon ? (
            <div className="p-6 rounded-2xl bg-gradient-to-b from-amber-500/20 to-purple-600/20 border-2 border-amber-400/50 shadow-lg space-y-3 animate-in zoom-in-95">
              <div className="w-16 h-16 mx-auto rounded-full bg-amber-400/20 border border-amber-400 text-amber-300 flex items-center justify-center shadow-[0_0_30px_rgba(245,158,11,0.5)] animate-bounce">
                <Trophy className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-black text-amber-300">
                  🎉 PARABÉNS! VOCÊ FOI SORTEADO!
                </h3>
                <p className="text-xs text-amber-100">
                  Apresente-se ao organizador do evento para retirar seu brinde!
                </p>
              </div>
            </div>
          ) : countdown !== null ? (
            /* Suspense Countdown banner */
            <div className="p-5 rounded-2xl bg-purple-950/40 border border-purple-500/30 space-y-2">
              <div className="flex items-center justify-center gap-2 text-purple-400">
                <Timer className="w-5 h-5 animate-spin" />
                <span className="text-sm font-semibold">
                  Sorteio em andamento!
                </span>
              </div>
              <div className="text-3xl font-black font-mono text-purple-300">
                {countdown > 0 ? `${countdown}s` : "Revelando..."}
              </div>
              <p className="text-xs text-purple-300/80">
                Torcendo por você! Olhe para o telão...
              </p>
            </div>
          ) : outcome && !outcome.hasWon && outcome.rounds.length > 0 ? (
            /* Not won this round */
            <div className="p-4 rounded-xl bg-muted/60 border border-border text-xs text-muted-foreground space-y-1">
              <p className="font-semibold text-foreground">
                Rodada revelada no telão!
              </p>
              <p>
                Não foi desta vez, mas seu ingresso continua valendo para os
                próximos sorteios!
              </p>
            </div>
          ) : (
            /* Waiting */
            <div className="p-4 rounded-xl bg-muted/40 border border-border text-xs text-muted-foreground space-y-1">
              <div className="flex items-center justify-center gap-1.5 text-foreground font-medium">
                <Sparkles className="w-4 h-4 text-purple-400" /> Aguardando o
                organizador
              </div>
              <p>Fique com esta página aberta. O resultado atualizará aqui!</p>
            </div>
          )}

          {/* Session details */}
          <div className="pt-2 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>Sessão: {code}</span>
            <span>Total de inscritos: {snapshot?.totalParticipants || 0}</span>
          </div>

          <button
            onClick={() => {
              localStorage.removeItem(`meetstack_participant_${code}`);
              localStorage.removeItem(`meetstack_participant_name_${code}`);
              setParticipantId(null);
              setRegisteredName("");
              setOutcome(null);
            }}
            className="text-[11px] text-muted-foreground hover:text-foreground transition-colors underline"
          >
            Cadastrar outra pessoa neste aparelho
          </button>
        </div>
      )}
    </div>
  );
}

export default ParticipantView;
