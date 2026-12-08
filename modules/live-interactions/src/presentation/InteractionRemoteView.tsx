import { useEffect, useState } from "react";
import { Play, Square, Eye, Trophy, ArrowRight } from "lucide-react";
import type { InteractionPublicState } from "@meetstack/contracts";
import { interactionApi } from "./client.js";

export function InteractionRemoteView({
  code,
  hostToken,
}: {
  code: string;
  hostToken: string;
}) {
  const [state, setState] = useState<InteractionPublicState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      const next = await interactionApi.getState(code);
      setState(next);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 2000);
    return () => clearInterval(id);
  }, [code]);

  const runAction = async (
    action: "open" | "close" | "reveal" | "leaderboard" | "next",
  ) => {
    try {
      const next = await interactionApi.hostAction(code, hostToken, action);
      setState(next);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (error) {
    return (
      <div className="min-h-screen bg-[#111513] text-red-400 p-6 flex items-center justify-center text-sm">
        {error}
      </div>
    );
  }

  if (!state) {
    return (
      <div className="min-h-screen bg-[#111513] text-zinc-400 p-6 flex items-center justify-center text-sm">
        Carregando controle...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#111513] text-[#F1F3EE] p-4 max-w-md mx-auto flex flex-col justify-between space-y-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-mono text-[#A8C5AE] pb-2 border-b border-[#334139]">
          <span>
            #{state.code} · {state.quizTitle}
          </span>
          <span>
            Q{state.currentQuestionIndex + 1}/{state.totalQuestions}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-[#1D2420] border border-[#334139] space-y-2">
          <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
            <span>Participantes: {state.participantCount}</span>
            <span>Respostas: {state.answerCount}</span>
          </div>
          <h2 className="text-base font-bold text-white">
            {state.publicQuestion?.prompt || "Aguardando"}
          </h2>
          <div className="text-xs font-mono text-emerald-400 uppercase">
            Estado: {state.questionStatus}
          </div>
        </div>
      </div>

      <div className="space-y-2.5 pb-4">
        {state.questionStatus === "waiting" && (
          <button
            type="button"
            onClick={() => runAction("open")}
            className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4" />
            <span>Abrir questão</span>
          </button>
        )}

        {state.questionStatus === "open" && (
          <button
            type="button"
            onClick={() => runAction("close")}
            className="w-full py-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <Square className="w-4 h-4" />
            <span>Fechar respostas</span>
          </button>
        )}

        {state.questionStatus === "closed" && (
          <button
            type="button"
            onClick={() => runAction("reveal")}
            className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <Eye className="w-4 h-4" />
            <span>Revelar gabarito</span>
          </button>
        )}

        {state.questionStatus === "revealed" && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => runAction("leaderboard")}
              className="py-3.5 rounded-xl bg-[#1D2420] border border-[#334139] text-white font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>Mostrar placar</span>
            </button>
            <button
              type="button"
              onClick={() => runAction("next")}
              className="py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <span>Próxima questão</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {state.questionStatus === "leaderboard" &&
          state.currentQuestionIndex + 1 < state.totalQuestions && (
            <button
              type="button"
              onClick={() => runAction("next")}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <span>Próxima questão</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
      </div>
    </div>
  );
}
