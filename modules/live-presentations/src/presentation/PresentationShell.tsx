import { useState } from "react";
import {
  Presentation,
  Tv,
  Smartphone,
  WifiOff,
  Layers,
  Users,
  ExternalLink,
} from "lucide-react";
import { DeckManager } from "./DeckManager.js";
import { StageView } from "./StageView.js";
import { RemoteControlView } from "./RemoteControlView.js";
import { AudienceView } from "./AudienceView.js";
import type { CreatePresentationSessionResult } from "./client.js";

export function PresentationShell() {
  const [activeTab, setActiveTab] = useState<
    "manager" | "stage" | "remote" | "audience"
  >("manager");
  const [activeSession, setActiveSession] =
    useState<CreatePresentationSessionResult | null>(() => {
      if (typeof window !== "undefined") {
        const saved = localStorage.getItem("meetstack_active_session");
        if (saved) {
          try {
            return JSON.parse(saved);
          } catch {
            // ignore
          }
        }
      }
      return null;
    });

  const sessionCode = activeSession?.code || "DEMO01";

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-teal/10 text-teal border border-teal/20">
            <Presentation className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Live Presentations
              </h1>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-teal/10 text-teal border border-teal/20">
                Talk in Loop
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Motor de apresentações interativas com sincronização de telão,
              controle remoto e resiliência offline.
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap bg-muted/50 p-1 rounded-lg border border-border">
          <button
            onClick={() => setActiveTab("manager")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
              activeTab === "manager"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Gerenciador de Decks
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
          <button
            onClick={() => setActiveTab("audience")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
              activeTab === "audience"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Plateia (Mobile)
          </button>
        </div>
      </div>

      {/* Offline Guarantee Notice */}
      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
        <WifiOff className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-amber-300">
            Resiliência Offline no Palco (Stage Resilience)
          </h4>
          <p className="text-xs text-amber-200/80 leading-relaxed">
            Uma vez carregada a apresentação, o telão opera independente da
            conectividade com a API. Os slides permanecem no cache local e o
            palestrante pode avançar localmente ou via rede mesmo em caso de
            falha de internet no local do evento.
          </p>
        </div>
      </div>

      {/* Tab Contents */}
      {activeTab === "manager" && (
        <DeckManager
          onSessionStarted={(session) => {
            setActiveSession(session);
          }}
        />
      )}

      {activeTab === "stage" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              Visualização integrada do telão para a sessão:{" "}
              <strong className="text-foreground font-mono">
                {sessionCode}
              </strong>
            </span>
            <a
              href={`/stage/${sessionCode}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-lg bg-teal hover:opacity-90 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Abrir em Nova Janela
              Fullscreen
            </a>
          </div>
          <div className="rounded-2xl overflow-hidden border border-border relative aspect-video max-h-[600px]">
            <StageView sessionCode={sessionCode} />
          </div>
        </div>
      )}

      {activeTab === "remote" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              Controle remoto mobile para a sessão:{" "}
              <strong className="text-foreground font-mono">
                {sessionCode}
              </strong>
            </span>
            {activeSession && (
              <a
                href={`/remote/${sessionCode}${activeSession?.hostToken ? `?token=${activeSession.hostToken}` : ""}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Abrir Controle no
                Celular
              </a>
            )}
          </div>
          <div className="rounded-2xl overflow-hidden border border-border relative aspect-video max-h-[600px]">
            <RemoteControlView
              sessionCode={sessionCode}
              initialToken={activeSession?.hostToken}
            />
          </div>
        </div>
      )}

      {activeTab === "audience" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              Visão do participante mobile para a sessão:{" "}
              <strong className="text-foreground font-mono">
                {sessionCode}
              </strong>
            </span>
            <a
              href={`/session/${sessionCode}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-lg bg-teal hover:opacity-90 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Abrir Tela do
              Participante
            </a>
          </div>
          <div className="rounded-2xl overflow-hidden border border-border">
            <AudienceView sessionCode={sessionCode} />
          </div>
        </div>
      )}
    </div>
  );
}
