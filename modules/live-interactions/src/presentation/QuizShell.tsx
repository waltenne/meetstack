import "./quiz-motion.css";
import { useState } from "react";
import { quizApi } from "./quiz-client.js";
import { QuizDashboard } from "./QuizDashboard.js";
import { QuizBuilder } from "./QuizBuilder.js";
import { QuizSessionLobby } from "./QuizSessionLobby.js";
import { QuizControlRoom } from "./QuizControlRoom.js";
import { QuizResultsView } from "./QuizResultsView.js";
import { EngagementAccess } from "./EngagementAccess.js";

type QuizShellView =
  | { name: "dashboard" }
  | { name: "builder"; quizId: string; createdAsDraft?: boolean }
  | { name: "lobby"; sessionId: string; hostToken: string }
  | { name: "control"; sessionId: string; hostToken: string }
  | { name: "results"; sessionId: string; hostToken?: string };

export function QuizShell() {
  return (
    <EngagementAccess permission="quiz.manage">
      <QuizShellContent />
    </EngagementAccess>
  );
}

function QuizShellContent() {
  const [view, setView] = useState<QuizShellView>({ name: "dashboard" });
  const [error, setError] = useState<string | null>(null);

  const handleStartQuizSession = async (quizId: string) => {
    setError(null);
    try {
      const created = await quizApi.createSession(quizId);
      setView({
        name: "lobby",
        sessionId: created.sessionId,
        hostToken: created.hostToken,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Erro ao iniciar sessão de quiz",
      );
    }
  };

  const isWorkspace = view.name === "builder" || view.name === "control";

  return (
    <div
      data-testid="quiz-shell"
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
        <QuizDashboard
          onOpenBuilder={(quizId, createdAsDraft) =>
            setView({ name: "builder", quizId, createdAsDraft })
          }
          onStartSession={handleStartQuizSession}
          onOpenResults={(sessionId) => setView({ name: "results", sessionId })}
        />
      )}

      {view.name === "builder" && (
        <QuizBuilder
          quizId={view.quizId}
          initialCreatedAsDraft={view.createdAsDraft}
          onBack={() => setView({ name: "dashboard" })}
          onStartSession={handleStartQuizSession}
        />
      )}

      {view.name === "lobby" && (
        <QuizSessionLobby
          sessionId={view.sessionId}
          hostToken={view.hostToken}
          onStarted={() =>
            setView({
              name: "control",
              sessionId: view.sessionId,
              hostToken: view.hostToken,
            })
          }
          onBack={() => setView({ name: "dashboard" })}
        />
      )}

      {view.name === "control" && (
        <QuizControlRoom
          sessionId={view.sessionId}
          hostToken={view.hostToken}
          onFinished={(sessionId) =>
            setView({
              name: "results",
              sessionId,
              hostToken: view.hostToken,
            })
          }
          onBack={() => setView({ name: "dashboard" })}
        />
      )}

      {view.name === "results" && (
        <QuizResultsView
          sessionId={view.sessionId}
          hostToken={view.hostToken}
          onBack={() => setView({ name: "dashboard" })}
        />
      )}
    </div>
  );
}
