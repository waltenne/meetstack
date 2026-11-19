import { useState } from "react";
import {
  Gift,
  Tv,
  UserPlus,
  ShieldAlert,
  Users,
  Trophy,
  Lock,
  CheckCircle2,
} from "lucide-react";

export function RaffleShell() {
  const [activeTab, setActiveTab] = useState<"overview" | "stage" | "join">(
    "overview",
  );

  return (
    <div className="space-y-6">
      {/* Header do Módulo */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
            <Gift className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Live Raffle
              </h1>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Fase 0 · Shell Funcional
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Sorteios ao vivo com telão animado, código de 6 caracteres,
              Fisher-Yates criptográfico e revelação diferida com suspense.
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex bg-muted/50 p-1 rounded-lg border border-border">
          <button
            onClick={() => setActiveTab("overview")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              activeTab === "overview"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Visão Geral
          </button>
          <button
            onClick={() => setActiveTab("stage")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
              activeTab === "stage"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Tv className="w-3.5 h-3.5" /> Telão do Sorteio
          </button>
          <button
            onClick={() => setActiveTab("join")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
              activeTab === "join"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" /> Entrada Mobile
          </button>
        </div>
      </div>

      {/* Security & Randomness Guarantee */}
      <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-3">
        <Lock className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-emerald-300">
            Aleatoriedade Criptográfica e Revelação Diferida
          </h4>
          <p className="text-xs text-emerald-200/80 leading-relaxed">
            O sorteio ocorre 100% no backend através de Fisher-Yates com{" "}
            <code className="bg-emerald-950/60 px-1 py-0.5 rounded text-emerald-200">
              crypto.randomInt
            </code>
            . Uma janela de 5 segundos de revelação diferida (
            <code className="bg-emerald-950/60 px-1 py-0.5 rounded text-emerald-200">
              revealAt
            </code>
            ) sincroniza a animação de suspense no telão sem expor o ganhador
            antecipadamente no tráfego de rede.
          </p>
        </div>
      </div>

      {/* Tab Contents */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 rounded-xl bg-card border border-border space-y-4">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <Tv className="w-5 h-5 text-purple-400" />
              <h3>Telão Animado</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Exibição pública com QR Code e código alfanumérico legível de 6
              caracteres. Nomes dos inscritos flutuam no projetor conforme se
              cadastram, com roleta visual durante o sorteio.
            </p>
            <ul className="text-xs space-y-2 text-muted-foreground">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Código
                curto sem caracteres ambíguos
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Animação
                com física de flutuação
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Pódio
                final com confetes sincronizados
              </li>
            </ul>
          </div>

          <div className="p-5 rounded-xl bg-card border border-border space-y-4">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <ShieldAlert className="w-5 h-5 text-blue-400" />
              <h3>Controles & Segurança</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Operações atômicas impedem inscrições concorrentes inválidas,
              sorteios duplicados ou alteração indevida de estado por
              participantes.
            </p>
            <ul className="text-xs space-y-2 text-muted-foreground">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Bloqueio
                atômico de concorrência
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Exclusão
                opcional de ganhadores anteriores
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Suporte a
                múltiplos vencedores por rodada
              </li>
            </ul>
          </div>

          <div className="p-5 rounded-xl bg-card border border-border space-y-4">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <Trophy className="w-5 h-5 text-amber-400" />
              <h3>Capacidades Declaradas</h3>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[
                "cryptographic_randomness",
                "deferred_reveal",
                "atomic_draw",
                "realtime_names",
                "winner_history",
                "duplicate_prevention",
                "multi_winner_support",
              ].map((cap) => (
                <span
                  key={cap}
                  className="px-2 py-0.5 text-[11px] font-mono rounded bg-muted text-muted-foreground border border-border"
                >
                  {cap}
                </span>
              ))}
            </div>
            <div className="pt-2 text-xs text-muted-foreground border-t border-border">
              <p>Runtime: Backend + Realtime + Cache Ephemeral</p>
            </div>
          </div>
        </div>
      )}

      {activeTab === "stage" && (
        <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-slate-100 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <span className="text-2xl font-black tracking-widest text-purple-400 font-mono bg-purple-500/10 px-3 py-1 rounded-lg border border-purple-500/20">
                MEET26
              </span>
              <span className="text-xs text-slate-400">
                Código da Sessão do Sorteio
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-mono text-slate-300">
                48 participantes inscritos
              </span>
            </div>
          </div>

          <div className="min-h-[280px] rounded-xl bg-slate-900 border border-slate-800 p-6 flex flex-col justify-between relative overflow-hidden">
            <div className="flex flex-wrap gap-2 justify-center items-center py-8">
              {[
                "Mariana Silva",
                "Lucas Rocha",
                "Aline Mendes",
                "Felipe Costa",
                "Camila Santos",
                "Rodrigo Lima",
                "Beatriz Alves",
                "Gabriel Pires",
                "Juliana Castro",
                "Eduardo Martins",
                "Fernanda Souza",
                "Thiago Ribeiro",
              ].map((name, i) => (
                <span
                  key={name}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-transform ${
                    i % 2 === 0
                      ? "bg-purple-950/60 border-purple-500/30 text-purple-200"
                      : "bg-blue-950/60 border-blue-500/30 text-blue-200"
                  }`}
                >
                  {name}
                </span>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-slate-800 pt-4">
              <span className="text-xs text-slate-400">
                Rodada 01 · 1 Ganhador previsto
              </span>
              <span className="text-xs text-purple-300 font-medium">
                Aguardando organizador iniciar sorteio...
              </span>
            </div>
          </div>
        </div>
      )}

      {activeTab === "join" && (
        <div className="max-w-md mx-auto p-6 rounded-2xl bg-card border border-border space-y-5">
          <div className="text-center space-y-1">
            <h3 className="text-lg font-bold text-foreground">
              Entrar no Sorteio
            </h3>
            <p className="text-xs text-muted-foreground">
              Informe o código exibido no telão e seu nome completo
            </p>
          </div>

          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1.5">
                Código do Evento (6 caracteres)
              </label>
              <input
                type="text"
                disabled
                value="MEET26"
                className="w-full px-3 py-2 text-center font-mono font-bold tracking-widest text-lg rounded-lg bg-muted border border-border text-foreground"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-foreground block mb-1.5">
                Seu Nome
              </label>
              <input
                type="text"
                disabled
                placeholder="Ex: João da Silva"
                className="w-full px-3 py-2 rounded-lg bg-muted border border-border text-foreground text-sm"
              />
            </div>

            <div className="p-3 rounded-lg bg-muted/50 border border-border text-center">
              <span className="text-xs text-muted-foreground">
                Inscrição aberta aos participantes quando o organizador publicar
                a sessão.
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default RaffleShell;
