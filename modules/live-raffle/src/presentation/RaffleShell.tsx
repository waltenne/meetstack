import { useState } from "react";
import { Gift, Tv, UserPlus, SlidersHorizontal, Lock } from "lucide-react";
import { HostPanel } from "./HostPanel.js";
import { StagePanel } from "./StagePanel.js";
import { ParticipantView } from "./ParticipantView.js";

export function RaffleShell() {
  const [activeTab, setActiveTab] = useState<"host" | "stage" | "join">("host");
  const [activeCode, setActiveCode] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("meetstack_host_session");
      if (saved) {
        try {
          return JSON.parse(saved).code || "MEET26";
        } catch {
          return "MEET26";
        }
      }
    }
    return "MEET26";
  });

  const handleOpenStage = (code: string) => {
    setActiveCode(code);
    setActiveTab("stage");
  };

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
                Fase 03 · End-to-End Realtime
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Sorteios ao vivo com telão animado, Fisher-Yates criptográfico no
              PostgreSQL, Redis rate limiting e revelação com suspense.
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex bg-muted/50 p-1 rounded-lg border border-border">
          <button
            onClick={() => setActiveTab("host")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
              activeTab === "host"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Painel Organizador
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
      {activeTab === "host" && <HostPanel onOpenStage={handleOpenStage} />}

      {activeTab === "stage" && (
        <StagePanel sessionCode={activeCode || "MEET26"} />
      )}

      {activeTab === "join" && <ParticipantView initialCode={activeCode} />}
    </div>
  );
}

export default RaffleShell;
