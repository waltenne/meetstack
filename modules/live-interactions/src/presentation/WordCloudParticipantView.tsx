import type { WordCloudPublicState } from "@meetstack/contracts";
import { Button, ErrorState, Input, LoadingState } from "@meetstack/ui";
import { CheckCircle2, Clock, Cloud, PauseCircle, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { createSerializedPoller } from "@meetstack/realtime";
import { useTranslation } from "react-i18next";
import {
  getStoredWordCloudParticipant,
  storeWordCloudParticipant,
  wordCloudApi,
} from "./word-cloud-client.js";

export function WordCloudParticipantView({ code }: { code: string }) {
  const { t } = useTranslation(["wordCloud", "common"]);
  const [state, setState] = useState<WordCloudPublicState | null>(null);
  const [credentials, setCredentials] = useState(() =>
    getStoredWordCloudParticipant(code),
  );
  const [nameInput, setNameInput] = useState("");
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const next = credentials
          ? await wordCloudApi.getPublicState(
              credentials.sessionId,
              credentials.participantId,
              credentials.participantToken,
            )
          : await wordCloudApi.getPublicByCode(code);
        if (active) {
          setState(next);
          setError(null);
        }
      } catch (err: unknown) {
        if (active && !state) {
          setError(
            err instanceof Error ? err.message : "Sessão não encontrada",
          );
        }
      }
    };
    const poller = createSerializedPoller(
      async (signal) => {
        if (signal.aborted) return;
        await poll();
      },
      { intervalMs: 1500, maxBackoffMs: 6000 },
    );
    poller.start();
    return () => {
      active = false;
      poller.stop();
    };
  }, [code, credentials]);

  const handleJoin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    try {
      const joined = await wordCloudApi.joinByCode(code, {
        displayName: nameInput.trim() || undefined,
      });
      const creds = {
        sessionId: joined.sessionId,
        participantId: joined.participantId,
        participantToken: joined.participantToken,
      };
      storeWordCloudParticipant(code, creds);
      setCredentials(creds);
      setState(joined.state);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao entrar");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credentials || !text.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await wordCloudApi.submitResponse(credentials.sessionId, {
        participantId: credentials.participantId,
        participantToken: credentials.participantToken,
        text: text.trim(),
      });
      setState(res.state);
      setText("");
      setFeedback(
        res.state.settings.moderationMode === "manual"
          ? "Resposta enviada! Aguardando aprovação da moderação."
          : "Resposta adicionada à nuvem!",
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao enviar resposta");
    } finally {
      setSubmitting(false);
    }
  };

  if (!state) {
    return (
      <div className="min-h-[100dvh] bg-background text-foreground flex items-center justify-center p-6 text-sm text-muted-foreground">
        {error ? (
          <ErrorState title={error} />
        ) : (
          <LoadingState label={"Conectando..."} />
        )}
      </div>
    );
  }

  if (!credentials || !state.myParticipant) {
    return (
      <div className="min-h-[100dvh] bg-background text-foreground flex flex-col justify-center p-5 max-w-md mx-auto space-y-5">
        <div className="space-y-1 text-center">
          <Cloud className="w-8 h-8 text-primary mx-auto" />
          <div className="text-xs text-muted-foreground uppercase tracking-wider">
            #{state.joinCode} · {state.activityTitle}
          </div>
          <h1 className="text-2xl font-bold">Participar da Nuvem</h1>
        </div>

        <form onSubmit={handleJoin} className="space-y-3">
          {!state.settings.allowAnonymous || state.settings.requireName ? (
            <Input
              type="text"
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Seu nome ou apelido"
              className="w-full px-3.5 py-3 rounded-xl bg-card border border-border text-base"
            />
          ) : (
            <Input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Seu nome (opcional)"
              className="w-full px-3.5 py-3 rounded-xl bg-card border border-border text-base"
            />
          )}
          <Button
            variant="primary"
            type="submit"
            className="h-auto px-0 quiz-pressable w-full py-3 rounded-xl font-semibold text-base min-h-[44px]"
          >
            Entrar
          </Button>
        </form>
        {error && (
          <p className="text-xs text-destructive text-center">{error}</p>
        )}
      </div>
    );
  }

  const q = state.currentQuestion;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const remaining = state.myParticipant.remainingSubmissions;

  return (
    <div className="min-h-[100dvh] bg-background text-foreground p-5 max-w-md mx-auto flex flex-col justify-between pb-[env(safe-area-inset-bottom)]">
      <header className="flex items-center justify-between text-xs text-muted-foreground pb-3 border-b border-border">
        <span>{state.myParticipant.displayName}</span>
        <span>#{state.joinCode}</span>
      </header>

      <main className="my-auto py-6 space-y-5">
        {state.status === "LOBBY" && (
          <div className="p-6 rounded-2xl bg-card border border-border text-center space-y-2">
            <Clock className="w-8 h-8 text-primary mx-auto" />
            <h2 className="text-base font-semibold">Você está na sala!</h2>
            <p className="text-xs text-muted-foreground">
              Aguarde o apresentador abrir a coleta de palavras.
            </p>
          </div>
        )}

        {state.status === "PAUSED" && (
          <div className="p-6 rounded-2xl bg-card border border-border text-center space-y-2">
            <PauseCircle className="w-8 h-8 text-amber-500 mx-auto" />
            <h2 className="text-base font-semibold">
              {t("wordCloud:collectionPaused", "Coleta pausada")}
            </h2>
            <p className="text-xs text-muted-foreground">
              Aguarde o apresentador retomar os envios.
            </p>
          </div>
        )}

        {(state.status === "CLOSED" || state.status === "FINISHED") && (
          <div className="p-6 rounded-2xl bg-card border border-border text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <h2 className="text-base font-semibold">
              {state.status === "FINISHED"
                ? "Sessão encerrada"
                : t("wordCloud:collectionClosed", "Coleta encerrada")}
            </h2>
            <p className="text-xs text-muted-foreground">
              Obrigado por participar! Veja o resultado no telão.
            </p>
          </div>
        )}

        {state.status === "COLLECTING" && q && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-foreground">{q.prompt}</h1>
              <p className="text-xs text-muted-foreground">
                Máximo de {q.maxWordsPerSubmission} palavra(s) por envio ·{" "}
                <strong className="text-foreground tabular-nums">
                  {remaining} envio(s) restante(s)
                </strong>
              </p>
            </div>

            {remaining <= 0 ? (
              <div className="p-5 rounded-2xl bg-card border border-border text-center space-y-1">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <p className="text-sm font-semibold">
                  Você atingiu o limite de envios!
                </p>
                <p className="text-xs text-muted-foreground">
                  Suas palavras:{" "}
                  {state.myParticipant.submittedTermsCurrent.join(", ")}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <Input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={q.maxCharsPerSubmission}
                  placeholder={q.placeholder || "Digite sua resposta..."}
                  className="w-full px-4 py-3.5 rounded-xl bg-card border border-border text-base"
                />
                <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                  <span>
                    {wordCount} / {q.maxWordsPerSubmission} palavras
                  </span>
                  <span>
                    {text.length} / {q.maxCharsPerSubmission} caracteres
                  </span>
                </div>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={submitting || !text.trim()}
                  className="h-auto px-0 quiz-pressable w-full py-3.5 rounded-xl font-semibold text-base min-h-[44px] items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {submitting ? "Enviando..." : t("wordCloud:send", "Enviar")}
                  </span>
                </Button>
              </form>
            )}

            {feedback && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-500 text-xs">
                {feedback}
              </div>
            )}
            {error && (
              <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/25 text-destructive text-xs">
                {error}
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="text-center text-[11px] text-muted-foreground">
        MeetStack · Participação ao vivo
      </footer>
    </div>
  );
}
