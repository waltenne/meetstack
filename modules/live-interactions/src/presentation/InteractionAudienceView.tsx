import type { InteractionPublicState } from "@meetstack/contracts";
import { Button, ErrorState, Input, LoadingState } from "@meetstack/ui";
import { CheckCircle2, Trophy, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { createSerializedPoller } from "@meetstack/realtime";
import { getOrCreateParticipantId, interactionApi } from "./client.js";
import "./quiz-motion.css";

export function InteractionAudienceView({ code }: { code: string }) {
  const [participantId] = useState(() => getOrCreateParticipantId());
  const [nameInput, setNameInput] = useState("");
  const [state, setState] = useState<InteractionPublicState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    try {
      const next = await interactionApi.getState(code, participantId);
      setState(next);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    const poller = createSerializedPoller(
      async (signal) => {
        if (signal.aborted) return;
        await load();
      },
      { intervalMs: 1500, maxBackoffMs: 6000 },
    );
    poller.start();
    return () => poller.stop();
  }, [code, participantId]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setError(null);
    try {
      const next = await interactionApi.join(code, {
        participantId,
        name: nameInput.trim(),
      });
      setState(next);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAnswer = async (selectedIndex: number) => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await interactionApi.submitAnswer(code, {
        participantId,
        selectedIndex,
      });
      setState(res.state);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (error && !state) {
    return (
      <div className="min-h-screen bg-[#111513] text-red-400 p-6 flex items-center justify-center text-sm">
        <ErrorState title={error} />
      </div>
    );
  }

  if (!state) {
    return (
      <div className="min-h-screen bg-[#111513] text-zinc-400 p-6 flex items-center justify-center text-sm">
        <LoadingState label="Conectando..." />
      </div>
    );
  }

  if (!state.myParticipant) {
    return (
      <div className="min-h-screen bg-[#111513] text-white p-5 flex flex-col justify-center max-w-md mx-auto space-y-4">
        <div className="text-xs font-mono text-[#A8C5AE] uppercase">
          #{state.code} · {state.quizTitle}
        </div>
        <h1 className="text-2xl font-bold">Entrar no Quiz</h1>
        <form onSubmit={handleJoin} className="space-y-3">
          <Input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Seu nome"
            required
            className="h-auto px-3.5 py-3 rounded-xl bg-[#1D2420] border-[#334139] text-white"
          />
          <Button
            variant="ghost"
            type="submit"
            className="h-auto px-0 w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-sm"
          >
            Participar
          </Button>
        </form>
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#111513] text-white p-4 max-w-md mx-auto space-y-4">
      <div className="flex items-center justify-between text-xs font-mono text-[#A8C5AE] pb-2 border-b border-[#334139]">
        <span>{state.myParticipant.name}</span>
        <span>{state.myParticipant.score} pts</span>
      </div>

      {state.questionStatus === "waiting" && (
        <div className="p-6 rounded-2xl bg-[#1D2420] border border-[#334139] text-center space-y-2">
          <p className="text-base font-bold">Você está na sala!</p>
          <p className="text-xs text-zinc-400">
            Aguarde o apresentador abrir a próxima questão.
          </p>
        </div>
      )}

      {(state.questionStatus === "open" ||
        state.questionStatus === "closed" ||
        state.questionStatus === "revealed") &&
        state.publicQuestion && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold">{state.publicQuestion.prompt}</h2>
            <div className="space-y-2">
              {state.publicQuestion.options.map((opt, idx) => {
                const isSelected = state.myParticipant?.selectedIndex === idx;
                const isRevealed = state.questionStatus === "revealed";
                const isCorrect =
                  isRevealed && state.revealedCorrectIndex === idx;
                return (
                  <Button
                    variant="ghost"
                    key={idx}
                    type="button"
                    disabled={
                      state.questionStatus !== "open" ||
                      state.myParticipant?.answeredCurrent ||
                      submitting
                    }
                    onClick={() => handleAnswer(idx)}
                    className={`h-auto w-full p-4 rounded-xl border text-left text-sm font-semibold flex items-center justify-between transition-all ${
                      isCorrect
                        ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                        : isSelected
                          ? "bg-blue-500/20 border-blue-400 text-white"
                          : "bg-[#1D2420] border-[#334139] text-zinc-200"
                    }`}
                  >
                    <span>{opt}</span>
                    {isCorrect && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    )}
                    {isRevealed && isSelected && !isCorrect && (
                      <XCircle className="w-4 h-4 text-red-400" />
                    )}
                  </Button>
                );
              })}
            </div>

            {state.myParticipant.answeredCurrent &&
              state.questionStatus === "open" && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 font-medium">
                  Resposta confirmada! Aguarde o gabarito.
                </div>
              )}
          </div>
        )}

      {state.questionStatus === "leaderboard" && (
        <div className="p-5 rounded-2xl bg-[#1D2420] border border-[#334139] space-y-3">
          <div className="flex items-center gap-2 text-amber-400 font-bold">
            <Trophy className="w-5 h-5" />
            <span>Sua pontuação: {state.myParticipant.score} pts</span>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
