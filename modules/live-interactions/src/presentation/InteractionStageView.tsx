import type { InteractionPublicState } from "@meetstack/contracts";
import { LoadingState, SessionQRCode, usePublicOrigin } from "@meetstack/ui";
import { CheckCircle2, Trophy, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { createSerializedPoller } from "@meetstack/realtime";
import { interactionApi } from "./client.js";
import "./quiz-motion.css";

export function InteractionStageView({ code }: { code: string }) {
  const [state, setState] = useState<InteractionPublicState | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const next = await interactionApi.getState(code);
        setState(next);
      } catch {
        /* ignore */
      }
    };
    const poller = createSerializedPoller(
      async (signal) => {
        if (signal.aborted) return;
        await load();
      },
      { intervalMs: 1500, maxBackoffMs: 6000 },
    );
    poller.start();
    return () => poller.stop();
  }, [code]);

  const publicOrigin = usePublicOrigin();

  if (!state) {
    return (
      <div className="min-h-screen bg-[#0B0F0C] text-zinc-400 flex items-center justify-center font-mono">
        <LoadingState label="Carregando telão..." />
      </div>
    );
  }

  const joinUrl = publicOrigin
    ? `${publicOrigin}/interactions/session/${state.code}`
    : "";

  return (
    <div className="min-h-screen bg-[#0B0F0C] text-white p-8 flex flex-col justify-between">
      <div className="flex items-center justify-between text-sm font-mono text-[#A8C5AE]">
        <span>{state.quizTitle}</span>
        <span className="inline-flex items-center gap-2">
          <Users className="w-4 h-4" />
          {state.participantCount} participantes
        </span>
      </div>

      {state.questionStatus === "waiting" ? (
        <div className="my-auto flex flex-col items-center text-center space-y-6">
          <SessionQRCode
            sessionCode={state.code}
            customUrl={joinUrl}
            theme="projector"
          />
          <div className="space-y-1">
            <h1 className="text-3xl font-black">
              Entre pelo QR Code ou digite #{state.code}
            </h1>
            <p className="text-zinc-400">
              Aguardando o apresentador abrir a questão{" "}
              {state.currentQuestionIndex + 1}
            </p>
          </div>
        </div>
      ) : state.questionStatus === "leaderboard" ? (
        <div className="my-auto max-w-3xl w-full mx-auto space-y-6">
          <div className="flex items-center gap-3 text-amber-400">
            <Trophy className="w-8 h-8" />
            <h1 className="text-4xl font-black text-white">Placar</h1>
          </div>
          <div className="space-y-3">
            {state.leaderboard.slice(0, 10).map((entry) => (
              <div
                key={entry.participantId}
                className="p-4 rounded-2xl bg-[#1D2420] border border-[#334139] flex items-center justify-between text-xl font-bold"
              >
                <span className="flex items-center gap-3">
                  <span className="font-mono text-[#A8C5AE]">
                    #{entry.rank}
                  </span>
                  <span>{entry.name}</span>
                </span>
                <span className="font-mono text-emerald-400">
                  {entry.score} pts
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="my-auto max-w-4xl w-full mx-auto space-y-8">
          <h1 className="text-4xl sm:text-5xl font-black leading-tight">
            {state.publicQuestion?.prompt}
          </h1>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {state.publicQuestion?.options.map((opt, idx) => {
              const isRevealed = state.questionStatus === "revealed";
              const isCorrect =
                isRevealed && state.revealedCorrectIndex === idx;
              return (
                <div
                  key={idx}
                  className={`p-5 rounded-2xl border-2 flex items-center justify-between text-xl font-bold transition-all ${
                    isCorrect
                      ? "bg-emerald-500/20 border-emerald-400 text-white"
                      : "bg-[#1D2420] border-[#334139] text-zinc-200"
                  }`}
                >
                  <span>{opt}</span>
                  {isCorrect && (
                    <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="text-xs font-mono text-zinc-500 text-center">
        MeetStack · #{state.code}
      </div>
    </div>
  );
}
