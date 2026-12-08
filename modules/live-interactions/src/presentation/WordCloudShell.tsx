import { useState } from "react";
import { wordCloudApi } from "./word-cloud-client.js";
import { WordCloudDashboard } from "./WordCloudDashboard.js";
import { WordCloudBuilder } from "./WordCloudBuilder.js";
import { WordCloudControlRoom } from "./WordCloudControlRoom.js";
import { WordCloudResultsView } from "./WordCloudResultsView.js";

type WordCloudShellView =
  | { name: "dashboard" }
  | { name: "builder"; activityId: string }
  | { name: "control"; sessionId: string; hostToken: string }
  | { name: "results"; sessionId: string };

export function WordCloudShell() {
  const [view, setView] = useState<WordCloudShellView>({ name: "dashboard" });
  const [error, setError] = useState<string | null>(null);

  const handleStartWcSession = async (activityId: string) => {
    setError(null);
    try {
      const created = await wordCloudApi.createSession(activityId);
      setView({
        name: "control",
        sessionId: created.sessionId,
        hostToken: created.hostToken,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao iniciar sessão de nuvem de palavras",
      );
    }
  };

  const isWorkspace = view.name === "builder" || view.name === "control";

  return (
    <div
      data-testid="word-cloud-shell"
      className={`flex flex-col bg-background text-foreground ${
        isWorkspace
          ? "h-full min-h-0 overflow-hidden"
          : "flex-1 min-h-0 overflow-y-auto"
      }`}
    >
      {error && (
        <div className="mx-auto w-full max-w-[1440px] shrink-0 px-4 pt-3 sm:px-6">
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        </div>
      )}

      {view.name === "dashboard" && (
        <WordCloudDashboard
          onOpenBuilder={(activityId) =>
            setView({ name: "builder", activityId })
          }
          onStartSession={handleStartWcSession}
          onOpenResults={(sessionId) => setView({ name: "results", sessionId })}
        />
      )}

      {view.name === "builder" && (
        <WordCloudBuilder
          activityId={view.activityId}
          onBack={() => setView({ name: "dashboard" })}
          onStartSession={handleStartWcSession}
        />
      )}

      {view.name === "control" && (
        <WordCloudControlRoom
          sessionId={view.sessionId}
          hostToken={view.hostToken}
          onFinished={(sessionId) => setView({ name: "results", sessionId })}
          onBack={() => setView({ name: "dashboard" })}
        />
      )}

      {view.name === "results" && (
        <WordCloudResultsView
          sessionId={view.sessionId}
          onBack={() => setView({ name: "dashboard" })}
        />
      )}
    </div>
  );
}
