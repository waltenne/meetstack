import React, { useState, useEffect } from "react";
import {
  Gift,
  Play,
  Eye,
  Lock,
  Unlock,
  Users,
  Trophy,
  Copy,
  ExternalLink,
  Check,
  AlertCircle,
  Timer,
  Info,
} from "lucide-react";
import {
  raffleApi,
  type CreateSessionResult,
  type RaffleSocketCallbacks,
} from "./client.js";
import { Button, Input } from "@meetstack/ui";
import type {
  RafflePublicSnapshot,
  RaffleHistoryRound,
  RaffleWinner,
} from "@meetstack/contracts";

interface HostPanelProps {
  initialCode?: string;
  initialToken?: string;
  onOpenStage?: (code: string) => void;
}

export function HostPanel({
  initialCode = "",
  initialToken = "",
  onOpenStage,
}: HostPanelProps) {
  const [session, setSession] = useState<CreateSessionResult | null>(() => {
    if (initialCode && initialToken) {
      return { id: "", code: initialCode, hostToken: initialToken };
    }
    const saved = localStorage.getItem("meetstack_host_session");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return null;
      }
    }
    return null;
  });

  const [title, setTitle] = useState("Sorteio da Comunidade");
  const [prizeImageUrl, setPrizeImageUrl] = useState("");
  const [maxWinners, setMaxWinners] = useState(1);
  const [allowRepeat, setAllowRepeat] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Live state
  const [snapshot, setSnapshot] = useState<RafflePublicSnapshot | null>(null);
  const [history, setHistory] = useState<RaffleHistoryRound[]>([]);
  const [participants, setParticipants] = useState<string[]>([]);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [winnerCount, setWinnerCount] = useState(1);
  const [lastRevealedWinners, setLastRevealedWinners] = useState<
    RaffleWinner[]
  >([]);

  // Save session to localStorage
  useEffect(() => {
    if (session) {
      localStorage.setItem("meetstack_host_session", JSON.stringify(session));
    }
  }, [session]);

  // Connect socket and load state
  useEffect(() => {
    if (!session?.code) return;

    let timerId: NodeJS.Timeout | null = null;

    const refreshState = async () => {
      try {
        const snap = await raffleApi.getPublicState(session.code);
        setSnapshot(snap);
        const hist = await raffleApi.getHistory(
          session.code,
          session.hostToken,
        );
        setHistory(hist.rounds);
      } catch (err: unknown) {
        console.error("Erro ao sincronizar estado:", err);
      }
    };

    refreshState();

    const callbacks: RaffleSocketCallbacks = {
      onSnapshot: (data) => {
        setSnapshot(data);
        if (data.rounds) setHistory(data.rounds);
      },
      onParticipantJoined: (data) => {
        setSnapshot((prev) =>
          prev ? { ...prev, totalParticipants: data.count } : null,
        );
        setParticipants((prev) => [data.participantName, ...prev]);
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
      onWinners: (data) => {
        setLastRevealedWinners(data.winners);
        setCountdown(null);
        refreshState();
      },
      onError: (err) => {
        console.warn("Socket host error:", err.message);
      },
    };

    const socket = raffleApi.connectSocket(
      session.code,
      "host",
      session.hostToken,
      callbacks,
    );

    return () => {
      if (timerId) clearInterval(timerId);
      socket.disconnect();
    };
  }, [session]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await raffleApi.createSession({
        title,
        prizeImageUrl: prizeImageUrl.trim() || undefined,
        maxWinnersPerDraw: maxWinners,
        allowRepeatWinners: allowRepeat,
      });
      setSession(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Falha ao criar sessão");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleRegistration = async () => {
    if (!session || !snapshot) return;
    setLoading(true);
    try {
      const nextState = snapshot.registrationsOpen ? "closed" : "open";
      const updated = await raffleApi.updateRegistration(
        session.code,
        session.hostToken,
        nextState,
      );
      setSnapshot(updated);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro na operação");
    } finally {
      setLoading(false);
    }
  };

  const handleDraw = async () => {
    if (!session || !snapshot) return;
    setLoading(true);
    setError(null);
    try {
      const nextRound = (snapshot.currentRound || 0) + 1;
      await raffleApi.draw(
        session.code,
        session.hostToken,
        nextRound,
        winnerCount,
      );
      setSnapshot((current) =>
        current ? { ...current, state: "drawing" } : current,
      );
      setCountdown(5);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro no sorteio");
    } finally {
      setLoading(false);
    }
  };

  const handleReveal = async () => {
    if (!session || !snapshot) return;
    setLoading(true);
    setError(null);
    try {
      const roundToReveal = snapshot.currentRound;
      const res = await raffleApi.reveal(
        session.code,
        session.hostToken,
        roundToReveal,
      );
      setLastRevealedWinners(res.winners);
      setCountdown(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro na revelação");
    } finally {
      setLoading(false);
    }
  };

  const participantUrl = session
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/session/${session.code}`
    : "";

  const copyLink = () => {
    if (!participantUrl) return;
    navigator.clipboard.writeText(participantUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isLocalHost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");

  if (!session) {
    return (
      <div className="max-w-xl mx-auto p-6 rounded-2xl bg-card border border-border space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-border">
          <div className="p-2.5 rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/20">
            <Gift className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">
              Criar Sessão de Sorteio
            </h2>
            <p className="text-xs text-muted-foreground">
              Configure as regras e gere o código de 6 caracteres para os
              participantes.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-foreground mb-1.5">
              Título do Sorteio
            </label>
            <Input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Sorteio de Brindes Meetup SP"
              className="rounded-lg border-border text-foreground focus-visible:ring-purple-500/30"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground mb-1.5">
              URL da Imagem do Prêmio (Opcional — RustFS / S3)
            </label>
            <Input
              type="text"
              value={prizeImageUrl}
              onChange={(e) => setPrizeImageUrl(e.target.value)}
              placeholder="Ex: /api/storage/files/:id ou https://..."
              className="rounded-lg border-border text-foreground focus-visible:ring-purple-500/30"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-foreground mb-1.5">
                Máximo Vencedores / Rodada
              </label>
              <Input
                type="number"
                min={1}
                max={50}
                value={maxWinners}
                onChange={(e) =>
                  setMaxWinners(parseInt(e.target.value, 10) || 1)
                }
                className="rounded-lg border-border text-foreground focus-visible:ring-purple-500/30"
              />
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none pb-2">
                <input
                  type="checkbox"
                  checked={allowRepeat}
                  onChange={(e) => setAllowRepeat(e.target.checked)}
                  className="rounded border-border text-purple-600 focus:ring-purple-500"
                />
                Permitir repetir ganhador
              </label>
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-medium text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
          >
            {loading ? "Criando..." : "Criar Sorteio"}
          </Button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Session Header Card */}
      <div className="p-6 rounded-2xl bg-card border border-border flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="text-3xl font-black font-mono tracking-widest text-purple-400 bg-purple-500/10 px-4 py-1 rounded-xl border border-purple-500/20">
              {session.code}
            </span>
            <span
              className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                snapshot?.registrationsOpen
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                  : "bg-amber-500/10 text-amber-400 border-amber-500/20"
              }`}
            >
              {snapshot?.registrationsOpen
                ? "Inscrições Abertas"
                : "Inscrições Fechadas"}
            </span>
            {(snapshot?.state === "drawing" || countdown !== null) && (
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center gap-1 animate-pulse">
                <Timer className="w-3 h-3" /> Sorteando
              </span>
            )}
          </div>
          <p className="text-sm font-medium text-foreground">
            {snapshot?.title || "Sorteio Ativo"}
          </p>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={copyLink}
            className="px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-foreground text-xs font-medium border border-border flex items-center gap-1.5 transition-colors"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? "Copiado!" : "Copiar Link"}
          </Button>

          {onOpenStage && (
            <Button
              onClick={() => onOpenStage(session.code)}
              className="px-3 py-1.5 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 text-xs font-medium border border-purple-500/20 flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Abrir Telão
            </Button>
          )}

          <Button
            onClick={() => {
              localStorage.removeItem("meetstack_host_session");
              setSession(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive text-xs font-medium transition-colors"
          >
            Encerrar Painel
          </Button>
        </div>
      </div>

      {/* Local Mode Notice if on localhost */}
      {isLocalHost && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs flex items-start gap-2.5">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-semibold text-amber-300">
              Modo de Execução Local Ativo
            </span>
            <p className="text-amber-200/80 leading-relaxed">
              Você está rodando em <code>localhost</code> sem túnel configurado.
              Dispositivos móveis externos na mesma rede necessitam de{" "}
              <code>LAN_URL</code> ou <code>TUNNEL_MODE=quick</code> para
              escanear o QR Code. Para testar nesta máquina, utilize o link de
              participante ou a aba Mobile.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Management Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Col 1: Registration & Draw Controls */}
        <div className="p-5 rounded-xl bg-card border border-border space-y-5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Gift className="w-4 h-4 text-purple-400" /> Controles do Sorteio
            </h3>
            <span className="text-xs text-muted-foreground">
              Rodada atual: {snapshot?.currentRound || 0}
            </span>
          </div>

          {/* Toggle registration */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground block">
              Entrada de Participantes
            </label>
            <Button
              onClick={handleToggleRegistration}
              disabled={loading}
              className={`w-full py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors border ${
                snapshot?.registrationsOpen
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20"
                  : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20"
              }`}
            >
              {snapshot?.registrationsOpen ? (
                <>
                  <Lock className="w-3.5 h-3.5" /> Fechar Inscrições
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5" /> Abrir Inscrições
                </>
              )}
            </Button>
          </div>

          {/* Winner count selector */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground block">
              Quantidade de Ganhadores
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 5].map((n) => (
                <Button
                  key={n}
                  onClick={() => setWinnerCount(n)}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    winnerCount === n
                      ? "bg-purple-600 text-white border-purple-600 shadow-sm"
                      : "bg-background border-border text-foreground hover:bg-muted"
                  }`}
                >
                  {n}
                </Button>
              ))}
            </div>
          </div>

          {/* Action buttons: Draw or Reveal */}
          {snapshot?.state === "drawing" || countdown !== null ? (
            <div className="space-y-3 pt-2">
              <div className="p-4 rounded-xl bg-purple-950/40 border border-purple-500/30 text-center space-y-2">
                <div className="flex items-center justify-center gap-2 text-purple-400">
                  <Timer className="w-5 h-5 animate-spin" />
                  <span className="text-sm font-semibold">
                    Janela de Suspense
                  </span>
                </div>
                <div className="text-3xl font-black font-mono text-purple-300">
                  {countdown !== null && countdown > 0
                    ? `${countdown}s`
                    : "Pronto!"}
                </div>
                <p className="text-[11px] text-purple-300/70">
                  Animação ocorrendo no telão sem expor o ganhador na rede.
                </p>
              </div>

              <Button
                onClick={handleReveal}
                disabled={loading || (countdown !== null && countdown > 0)}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
              >
                <Eye className="w-4 h-4" /> Revelar Vencedores
              </Button>
            </div>
          ) : (
            <Button
              onClick={handleDraw}
              disabled={loading || (snapshot?.totalParticipants || 0) === 0}
              className="w-full py-2.5 px-4 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
            >
              <Play className="w-4 h-4" /> Sortear Agora
            </Button>
          )}
        </div>

        {/* Col 2: Participants Realtime Feed */}
        <div className="p-5 rounded-xl bg-card border border-border space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" /> Participantes
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-muted text-xs font-mono font-bold text-foreground">
              {snapshot?.totalParticipants || 0}
            </span>
          </div>

          <div className="h-64 overflow-y-auto space-y-1.5 pr-1">
            {participants.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 text-muted-foreground text-xs space-y-1">
                <Users className="w-8 h-8 opacity-30" />
                <p>Nenhum participante conectado recentemente.</p>
                <p className="text-[11px] opacity-70">
                  Compartilhe o link ou código {session.code}
                </p>
              </div>
            ) : (
              participants.map((name, i) => (
                <div
                  key={`${name}-${i}`}
                  className="px-3 py-1.5 rounded-lg bg-muted/40 border border-border/50 text-xs text-foreground flex items-center justify-between"
                >
                  <span className="font-medium truncate">{name}</span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    #{(snapshot?.totalParticipants || 0) - i}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Col 3: Winner History */}
        <div className="p-5 rounded-xl bg-card border border-border space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" /> Histórico de Rodadas
            </h3>
            <span className="text-xs text-muted-foreground font-mono">
              {history.length} rodadas
            </span>
          </div>

          <div className="h-64 overflow-y-auto space-y-3 pr-1">
            {history.length === 0 && lastRevealedWinners.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 text-muted-foreground text-xs space-y-1">
                <Trophy className="w-8 h-8 opacity-30" />
                <p>Nenhum sorteio realizado ainda.</p>
              </div>
            ) : (
              history.map((round) => (
                <div
                  key={round.roundNumber}
                  className="p-3 rounded-lg bg-muted/40 border border-border/70 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                    <span>Rodada #{round.roundNumber}</span>
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {new Date(round.revealedAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {round.winners.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center gap-1.5 text-xs text-amber-300 font-medium bg-amber-500/10 px-2 py-1 rounded border border-amber-500/20"
                      >
                        <Trophy className="w-3 h-3 shrink-0" />
                        <span className="truncate">{w.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default HostPanel;
