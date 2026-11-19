import { useState } from "react";
import {
  Presentation,
  Tv,
  Smartphone,
  WifiOff,
  Clock,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";

export function PresentationShell() {
  const [activeTab, setActiveTab] = useState<"overview" | "stage" | "remote">(
    "overview",
  );

  return (
    <div className="space-y-6">
      {/* Header do Módulo */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <Presentation className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Live Presentations
              </h1>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                Fase 0 · Shell Funcional
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Motor de apresentações interativas com sincronização de telão,
              controle remoto e resiliência offline.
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
            <Tv className="w-3.5 h-3.5" /> Telão (Stage)
          </button>
          <button
            onClick={() => setActiveTab("remote")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
              activeTab === "remote"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" /> Controle Remoto
          </button>
        </div>
      </div>

      {/* Offline Guarantee Banner */}
      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
        <WifiOff className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-amber-300">
            Resiliência Offline no Palco (Stage Resilience)
          </h4>
          <p className="text-xs text-amber-200/80 leading-relaxed">
            Uma vez carregada a apresentação, o telão opera independente da
            conectividade com a API. Os slides permanecem no cache local
            (IndexedDB/Storage) e o palestrante pode avançar localmente ou via
            rede ad-hoc mesmo em caso de falha de internet no local do evento.
          </p>
        </div>
      </div>

      {/* Tab Contents */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 rounded-xl bg-card border border-border space-y-4">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <Tv className="w-5 h-5 text-blue-400" />
              <h3>Telão / Palco</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Exibição em alta definição para projetores, renderização de slides
              ricos em código e diagramas, com recepção de reações em lote e QR
              Code dinâmico para a plateia.
            </p>
            <ul className="text-xs space-y-2 text-muted-foreground">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Cache
                offline de slides
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> QR Code
                com código curto
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Reações da
                plateia em burst
              </li>
            </ul>
          </div>

          <div className="p-5 rounded-xl bg-card border border-border space-y-4">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <Smartphone className="w-5 h-5 text-purple-400" />
              <h3>Controle Remoto (Host)</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Interface mobile orientada ao palestrante. Apresenta notas de
              rodapé, teleprompter, cálculo de ritmo de tempo (pacing) e
              controles gestuais de transição.
            </p>
            <ul className="text-xs space-y-2 text-muted-foreground">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Notas
                privadas do speaker
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Cronômetro
                com desvio de pacing
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Ponteiro
                laser e holofote virtual
              </li>
            </ul>
          </div>

          <div className="p-5 rounded-xl bg-card border border-border space-y-4">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <h3>Capacidades Declaradas</h3>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[
                "offline_capable",
                "realtime_sync",
                "remote_control",
                "audience_reactions",
                "speaker_notes",
                "pacing_timer",
                "laser_spotlight",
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
              <p>Runtime: Backend (Fastify) + Realtime (Socket.IO)</p>
            </div>
          </div>
        </div>
      )}

      {activeTab === "stage" && (
        <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-slate-100 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-mono text-slate-400">
                STAGE PROJECTION PREVIEW
              </span>
            </div>
            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
              Slide 1 de 12 · 05:42 decorridos
            </span>
          </div>

          <div className="aspect-video w-full rounded-xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center p-8 text-center relative overflow-hidden">
            <div className="absolute top-4 right-4 bg-slate-800/80 backdrop-blur px-3 py-1.5 rounded-lg border border-slate-700 text-left">
              <p className="text-[10px] text-slate-400">
                Participe pelo smartphone:
              </p>
              <p className="text-xs font-mono font-bold text-blue-400">
                meetstack.live/ABCD12
              </p>
            </div>
            <span className="text-xs font-semibold text-blue-400 uppercase tracking-widest mb-2">
              MeetStack Event OS
            </span>
            <h2 className="text-3xl font-bold tracking-tight text-white mb-4">
              Arquitetura Modular para Eventos de Tecnologia
            </h2>
            <p className="text-sm text-slate-400 max-w-xl">
              Como construir sistemas em tempo real escaláveis e com
              continuidade operacional mesmo sob falhas de conectividade.
            </p>
          </div>
        </div>
      )}

      {activeTab === "remote" && (
        <div className="max-w-md mx-auto p-6 rounded-2xl bg-card border border-border space-y-5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-semibold text-foreground">
                05:42 / 30:00
              </span>
            </div>
            <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium">
              No ritmo (+12s pacing)
            </span>
          </div>

          <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-2">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Notas do Apresentador (Privado)
            </span>
            <p className="text-xs text-foreground leading-relaxed">
              Enfatizar a separação entre o motor do telão e o controle remoto.
              Lembrar de mencionar a experiência prática de eventos onde a
              internet da conferência caiu e a apresentação continuou sem
              sobressaltos.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="p-3 rounded-lg bg-muted text-center border border-border">
              <span className="text-xs text-muted-foreground">Slide Atual</span>
              <p className="text-lg font-bold text-foreground">01 / 12</p>
            </div>
            <div className="p-3 rounded-lg bg-muted text-center border border-border">
              <span className="text-xs text-muted-foreground">
                Próximo Slide
              </span>
              <p className="text-lg font-bold text-foreground">02 — Conceito</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PresentationShell;
