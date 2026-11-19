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
  Heart,
} from "lucide-react";
import {
  raffleApi,
  type RaffleSocketCallbacks,
  type ParticipantOutcome,
} from "./client.js";
import type { RafflePublicSnapshot } from "@meetstack/contracts";
import { Card, Button, Input, Badge, Confetti } from "@meetstack/ui";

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
        setOutcome(null);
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
      onWinners: () => {
        setCountdown(null);
        if (participantId) {
          checkResult();
        }
      },
      onError: (err) => {
        console.warn("Socket participante error:", err.message);
      },
    };

    const socket = raffleApi.connectSocket(
      code,
      "participant",
      participantId || undefined,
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

  const isWinner = outcome?.hasWon === true;
  const isDrawing = countdown !== null || snapshot?.state === "drawing";
  const hasEndedAndNotWon =
    outcome && !outcome.hasWon && snapshot?.state === "completed";

  return (
    <Card className="w-full max-w-md mx-auto p-6 border border-border shadow-2xl space-y-6 animate-in fade-in-0 duration-200">
      {isWinner && <Confetti duration={4000} />}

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

      {/* Estado 1: Formulário de Entrada e Inscrição */}
      {!participantId ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1.5">
              Código do Sorteio
            </label>
            <Input
              type="text"
              required
              maxLength={6}
              value={code}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setCode(e.target.value.toUpperCase())
              }
              placeholder="MEET26"
              className="text-center font-mono font-black tracking-widest text-xl text-purple-400 uppercase h-12"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground block mb-1.5 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-muted-foreground" /> Seu Nome
              Completo
            </label>
            <Input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setName(e.target.value)
              }
              placeholder="Ex: Ana Clara Silveira"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground block mb-1.5 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-muted-foreground" /> Telefone /
              WhatsApp (Opcional)
            </label>
            <Input
              type="tel"
              value={phone}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setPhone(e.target.value)
              }
              placeholder="(11) 98765-4321"
            />
          </div>

          <Button
            type="submit"
            disabled={loading || snapshot?.registrationsOpen === false}
            className="w-full text-sm font-semibold h-11 gap-2"
          >
            {loading ? (
              "Enviando inscrição..."
            ) : snapshot?.registrationsOpen === false ? (
              "Inscrições Encerradas"
            ) : (
              <>
                <span>Entrar no Sorteio</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </Button>

          {snapshot?.registrationsOpen === false && (
            <p className="text-[11px] text-amber-400 text-center font-medium">
              As inscrições para esta rodada foram encerradas pelo organizador.
            </p>
          )}
        </form>
      ) : (
        /* Estado: Inscrito com Sucesso */
        <div className="space-y-5 text-center animate-in fade-in duration-300">
          {/* Confirmação de Inscrição Permanente */}
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 space-y-1.5">
            <div className="flex items-center justify-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <Badge variant="success" className="text-xs px-2.5 py-0.5">
                Inscrição Confirmada!
              </Badge>
            </div>
            <h3 className="text-lg font-bold text-foreground">
              {registeredName}
            </h3>
            <p className="text-xs text-muted-foreground">
              Você já está concorrendo neste sorteio!
            </p>
          </div>

          {/* Estado 6: Ganhador! */}
          {isWinner ? (
            <div className="py-4 text-center space-y-4 rounded-2xl bg-amber-500/10 border-2 border-amber-400/50 p-4 shadow-xl animate-in zoom-in-95 duration-500">
              <div className="relative inline-block">
                <div className="w-16 h-16 rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-amber-300 shadow-[0_0_40px_rgba(245,158,11,0.5)] mx-auto animate-bounce">
                  <Trophy className="w-8 h-8" />
                </div>
                <Sparkles className="w-5 h-5 text-amber-300 absolute -top-1 -right-1 animate-pulse" />
              </div>

              <div className="space-y-1">
                <Badge
                  variant="warning"
                  className="text-xs px-3 py-1 font-bold"
                >
                  PARABÉNS! VOCÊ FOI SORTEADO(A)
                </Badge>
                <p className="text-xs text-muted-foreground pt-1">
                  Apresente esta tela ao organizador no palco para retirar seu
                  prêmio!
                </p>
              </div>
            </div>
          ) : isDrawing ? (
            /* Estado 5: Sorteio em Andamento */
            <div className="py-6 text-center space-y-4 rounded-2xl bg-purple-950/20 border border-purple-500/30 p-4 animate-in fade-in duration-300">
              <div className="relative flex items-center justify-center mx-auto w-20 h-20">
                <div className="w-20 h-20 rounded-full border-4 border-purple-500/30 border-t-purple-500 animate-spin" />
                <span className="absolute text-2xl font-black font-mono text-purple-400">
                  {countdown ?? "..."}
                </span>
              </div>

              <div className="space-y-1">
                <h4 className="text-sm font-bold text-foreground">
                  Sorteio em Andamento!
                </h4>
                <p className="text-xs text-muted-foreground">
                  A roleta está girando. Acompanhe a revelação no telão do
                  evento!
                </p>
              </div>
            </div>
          ) : hasEndedAndNotWon ? (
            /* Estado 7: Não contemplado */
            <div className="py-4 text-center space-y-3 rounded-2xl bg-muted/40 border border-border p-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-muted border border-border flex items-center justify-center text-muted-foreground">
                <Heart className="w-6 h-6 opacity-70" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-foreground">
                  Não foi desta vez
                </h4>
                <p className="text-xs text-muted-foreground">
                  Obrigado por participar! Continue ligado nas próximas rodadas.
                </p>
              </div>
            </div>
          ) : (
            /* Estado 4: Aguardando Rodada */
            <div className="p-3.5 rounded-xl bg-accent/40 border border-border text-xs text-muted-foreground flex items-center justify-center gap-2">
              <Timer className="w-4 h-4 text-primary animate-pulse" />
              <span>Aguardando o organizador iniciar a rodada no palco...</span>
            </div>
          )}
        </div>
      )}

      {/* Footer info */}
      <div className="pt-4 border-t border-border flex items-center justify-between text-[11px] text-muted-foreground">
        <span>
          Sessão: <strong className="font-mono text-foreground">{code}</strong>
        </span>
        <span>MeetStack Live Raffle</span>
      </div>
    </Card>
  );
}
