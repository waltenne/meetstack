import type { WordCloudPublicState } from "@meetstack/contracts";
import {
  Button,
  LoadingState,
  SessionQRCode,
  usePublicOrigin,
} from "@meetstack/ui";
import {
  EyeOff,
  Maximize2,
  MessageSquare,
  Minimize2,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { createSerializedPoller } from "@meetstack/realtime";
import { wordCloudApi } from "./word-cloud-client.js";
import { WordCloudVisualization } from "./WordCloudVisualization.js";

export function WordCloudStageView({ code }: { code: string }) {
  const { t } = useTranslation(["wordCloud", "common"]);
  const [state, setState] = useState<WordCloudPublicState | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    let active = true;
    let sessionId: string | null = null;
    const poll = async () => {
      try {
        const next = sessionId
          ? await wordCloudApi.getPublicState(sessionId)
          : await wordCloudApi.getPublicByCode(code);
        if (!active) return;
        sessionId = next.sessionId;
        setState(next);
      } catch {
        /* ignore transient poll failure */
      }
    };
    const poller = createSerializedPoller(
      async (signal) => {
        if (signal.aborted) return;
        await poll();
      },
      { intervalMs: 1200, maxBackoffMs: 5000 },
    );
    poller.start();
    return () => {
      active = false;
      poller.stop();
    };
  }, [code]);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  const publicOrigin = usePublicOrigin();

  if (!state) {
    return (
      <div className="min-h-screen bg-background text-muted-foreground flex items-center justify-center text-sm">
        <LoadingState label="Carregando telão..." />
      </div>
    );
  }

  const joinUrl = `${publicOrigin}/interactions/wc/${state.joinCode}`;

  return (
    <div className="min-h-screen bg-background text-foreground p-6 sm:p-8 flex flex-col justify-between">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{state.activityTitle}</h2>
          <p className="text-xs text-muted-foreground">
            {state.totalResponses} respostas · {state.uniqueTermsCount} termos
            únicos
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="px-3 py-1.5 rounded-full bg-card border border-border text-sm font-medium inline-flex items-center gap-1.5 tabular-nums">
            <Users className="w-4 h-4 text-primary" />
            {state.participantCount}
          </span>
          <span className="px-3 py-1.5 rounded-full bg-card border border-border text-sm font-medium inline-flex items-center gap-1.5 tabular-nums">
            <MessageSquare className="w-4 h-4 text-primary" />
            {state.totalResponses}
          </span>
          <span className="px-3 py-1.5 rounded-full bg-card border border-border text-sm font-semibold tabular-nums">
            #{state.joinCode}
          </span>
          <Button
            variant="outline"
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label="Tela cheia"
            className="h-auto p-2 rounded-lg bg-card text-muted-foreground hover:text-foreground"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </Button>
        </div>
      </header>

      <main className="my-auto max-w-5xl w-full mx-auto py-6">
        {state.status === "LOBBY" ? (
          <div className="flex flex-col items-center text-center space-y-6 quiz-animate-slide-up">
            <SessionQRCode
              sessionCode={state.joinCode}
              customUrl={joinUrl}
              size="lg"
              showCode={false}
              showCopy={false}
              showStatus={false}
              theme="projector"
            />
            <div className="space-y-2">
              <p className="text-sm uppercase tracking-widest text-muted-foreground">
                Escaneie o QR Code ou acesse com o código
              </p>
              <h1 className="text-5xl sm:text-6xl font-extrabold tracking-widest tabular-nums">
                {state.joinCode}
              </h1>
              <p className="text-sm text-muted-foreground">{joinUrl}</p>
            </div>
          </div>
        ) : !state.resultsVisible ? (
          <div className="text-center space-y-4 py-12 quiz-animate-fade">
            <EyeOff className="w-12 h-12 text-primary mx-auto opacity-80" />
            <h1 className="text-3xl font-bold">
              {state.currentQuestion?.prompt}
            </h1>
            <p className="text-lg text-muted-foreground">
              Estamos coletando as respostas da audiência.
            </p>
            <div className="text-sm font-medium text-primary tabular-nums">
              {state.totalResponses} resposta(s) recebida(s)
            </div>
          </div>
        ) : (
          <div className="space-y-6 quiz-animate-slide-up">
            <h1 className="text-2xl sm:text-4xl font-bold text-center">
              {state.currentQuestion?.prompt || state.activityTitle}
            </h1>
            <WordCloudVisualization
              terms={state.terms}
              mode={state.visualizationMode}
              settings={state.settings}
            />
          </div>
        )}
      </main>

      <footer className="text-center text-xs text-muted-foreground">
        MeetStack · {t("wordCloud:title", "Nuvem de Palavras")} · #
        {state.joinCode}
      </footer>
    </div>
  );
}
