import type {
  WordCloudHostState,
  WordCloudVisualizationMode,
} from "@meetstack/contracts";
import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  SessionQRCode,
  usePublicOrigin,
} from "@meetstack/ui";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  Merge,
  MessageSquare,
  Pause,
  Play,
  SkipForward,
  Square,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { wordCloudApi } from "./word-cloud-client.js";
import { WordCloudVisualization } from "./WordCloudVisualization.js";
import { createSerializedPoller } from "@meetstack/realtime";

interface WordCloudControlRoomProps {
  sessionId: string;
  hostToken: string;
  onFinished: (sessionId: string) => void;
  onBack: () => void;
}

export function WordCloudControlRoom({
  sessionId,
  hostToken,
  onFinished,
  onBack,
}: WordCloudControlRoomProps) {
  const { t } = useTranslation(["wordCloud", "common"]);
  const [state, setState] = useState<WordCloudHostState | null>(null);
  const [tab, setTab] = useState<"words" | "moderation" | "participants">(
    "words",
  );
  const [termSearch, setTermSearch] = useState("");
  const [mergeSource, setMergeSource] = useState<string | null>(null);
  const [mergeTarget, setMergeTarget] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await wordCloudApi.getHostState(sessionId, hostToken);
      setState(next);
      if (next.status === "FINISHED") {
        onFinished(sessionId);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro de sincronização");
    }
  }, [sessionId, hostToken, onFinished]);

  useEffect(() => {
    const poller = createSerializedPoller(
      async (signal) => {
        if (signal.aborted) return;
        await refresh();
      },
      { intervalMs: 1200, maxBackoffMs: 5000 },
    );
    poller.start();
    return () => poller.stop();
  }, [refresh]);

  const publicOrigin = usePublicOrigin();

  if (!state) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        {error ? (
          <ErrorState title={error} />
        ) : (
          <LoadingState label={"Carregando painel da nuvem de palavras..."} />
        )}
      </div>
    );
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const joinUrl = `${publicOrigin}/interactions/wc/${state.joinCode}`;
  const stageUrl = `${origin}/interactions/wc-stage/${state.joinCode}`;

  const runAction = async (
    action:
      | "open"
      | "pause"
      | "resume"
      | "close"
      | "reveal"
      | "hide"
      | "next"
      | "finish",
  ) => {
    try {
      const next = await wordCloudApi.sessionAction(
        sessionId,
        hostToken,
        action,
      );
      setState(next);
      if (next.status === "FINISHED") onFinished(sessionId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao executar ação");
    }
  };

  const filteredTerms = state.allTerms.filter((t) =>
    t.displayText.toLowerCase().includes(termSearch.toLowerCase()),
  );

  return (
    <div className="h-full min-h-0 flex flex-col bg-background text-foreground">
      {/* Header */}
      <header className="px-4 py-2.5 border-b border-border bg-card flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Button
            variant="outline"
            type="button"
            onClick={onBack}
            className="h-auto items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-muted"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Sair</span>
          </Button>
          <h1 className="text-sm font-semibold truncate">
            {state.activityTitle}
          </h1>
          <span className="px-2 py-0.5 rounded bg-muted text-xs font-mono font-bold tabular-nums">
            #{state.joinCode}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary text-xs font-medium">
            {state.status}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums">
            <Users className="w-3.5 h-3.5" />
            {state.participantCount}
          </span>
          <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums">
            <MessageSquare className="w-3.5 h-3.5" />
            {state.totalResponses}
          </span>
          <Button
            variant="outline"
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(joinUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className="h-auto items-center gap-1 px-2.5 py-1.5 rounded-lg bg-background hover:bg-muted"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? "Link copiado" : "Copiar link"}</span>
          </Button>
          <a
            href={stageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted font-medium"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Abrir telão</span>
          </a>
        </div>
      </header>

      {error && (
        <ErrorState
          className="mx-4 mt-2 p-2.5 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-xs py-2"
          title={error}
        />
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 overflow-hidden">
        {/* Center: Live Visualization */}
        <main className="lg:col-span-8 min-h-0 rounded-xl bg-card border border-border p-4 flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border shrink-0">
            <div className="min-w-0">
              <div className="text-[11px] text-muted-foreground">
                Pergunta {state.currentQuestionIndex + 1} de{" "}
                {state.totalQuestions}
              </div>
              <h2 className="text-base font-bold truncate">
                {state.currentQuestion?.prompt || state.activityTitle}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-muted border border-border text-xs">
              {(
                [
                  { id: "classic", label: "Nuvem" },
                  {
                    id: "bubbles",
                    label: t("wordCloud:modes.bubbles", "Bolhas"),
                  },
                  {
                    id: "ranking",
                    label: t("wordCloud:modes.ranking", "Ranking"),
                  },
                  { id: "bars", label: t("wordCloud:modes.bars", "Barras") },
                  {
                    id: "tag_wall",
                    label: t("wordCloud:modes.tag_wall", "Tag Wall"),
                  },
                  {
                    id: "treemap",
                    label: t("wordCloud:modes.treemap", "Treemap"),
                  },
                ] as Array<{ id: WordCloudVisualizationMode; label: string }>
              ).map((m) => (
                <Button
                  variant="ghost"
                  key={m.id}
                  type="button"
                  onClick={async () => {
                    const next = await wordCloudApi.setVisualization(
                      sessionId,
                      hostToken,
                      m.id,
                    );
                    setState(next);
                  }}
                  className={`h-auto px-2.5 py-1 rounded-md font-medium ${
                    state.visualizationMode === m.id
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground"
                  }`}
                >
                  {m.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto flex items-center justify-center p-2">
            {state.status === "LOBBY" ? (
              <div className="flex flex-col items-center text-center space-y-4 py-4">
                <SessionQRCode
                  sessionCode={state.joinCode}
                  customUrl={joinUrl}
                  size="md"
                  showCode={false}
                  showCopy={false}
                  showStatus={false}
                />
                <div className="text-3xl font-bold tracking-widest tabular-nums">
                  {state.joinCode}
                </div>
                <p className="text-xs text-muted-foreground">{joinUrl}</p>
              </div>
            ) : (
              <WordCloudVisualization
                terms={state.terms}
                mode={state.visualizationMode}
                settings={state.settings}
              />
            )}
          </div>
        </main>

        {/* Right Panel: Words, Moderation, Participants */}
        <aside className="lg:col-span-4 min-h-0 rounded-xl bg-card border border-border flex flex-col overflow-hidden">
          <div className="grid grid-cols-3 border-b border-border bg-muted/40 text-xs shrink-0">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setTab("words")}
              className={`h-auto px-0 py-2.5 font-medium border-b-2 ${
                tab === "words"
                  ? "border-primary text-foreground bg-card"
                  : "border-transparent text-muted-foreground"
              }`}
            >
              Palavras ({state.allTerms.length})
            </Button>
            <Button
              variant="ghost"
              type="button"
              onClick={() => setTab("moderation")}
              className={`h-auto px-0 py-2.5 font-medium border-b-2 ${
                tab === "moderation"
                  ? "border-primary text-foreground bg-card"
                  : "border-transparent text-muted-foreground"
              }`}
            >
              {t("wordCloud:moderation", "Moderação")} (
              {state.pendingResponses.length})
            </Button>
            <Button
              variant="ghost"
              type="button"
              onClick={() => setTab("participants")}
              className={`h-auto px-0 py-2.5 font-medium border-b-2 ${
                tab === "participants"
                  ? "border-primary text-foreground bg-card"
                  : "border-transparent text-muted-foreground"
              }`}
            >
              Público ({state.participants.length})
            </Button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
            {tab === "words" && (
              <>
                <Input
                  type="text"
                  value={termSearch}
                  onChange={(e) => setTermSearch(e.target.value)}
                  placeholder="Filtrar termos..."
                  className="w-full px-3 py-1.5 rounded-lg bg-background border border-border text-xs"
                />
                {mergeSource && (
                  <div className="p-2.5 rounded-lg bg-muted border border-border space-y-2 text-xs">
                    <div className="font-semibold">
                      Mesclar "{mergeSource}" em:
                    </div>
                    <div className="flex gap-1.5">
                      <Input
                        type="text"
                        value={mergeTarget}
                        onChange={(e) => setMergeTarget(e.target.value)}
                        placeholder="Termo de destino..."
                        className="flex-1 px-2 py-1 rounded bg-background border border-border"
                      />
                      <Button
                        variant="primary"
                        type="button"
                        onClick={async () => {
                          if (!mergeTarget.trim()) return;
                          const next = await wordCloudApi.mergeTerms(
                            sessionId,
                            hostToken,
                            {
                              sourceNormalizedText: mergeSource,
                              targetDisplayText: mergeTarget.trim(),
                            },
                          );
                          setState(next);
                          setMergeSource(null);
                          setMergeTarget("");
                        }}
                        className="h-auto px-2.5 py-1 rounded font-semibold"
                      >
                        Mesclar
                      </Button>
                    </div>
                  </div>
                )}
                <div className="space-y-1.5">
                  {filteredTerms.map((t) => (
                    <div
                      key={t.normalizedText}
                      className="px-3 py-2 rounded-lg bg-background border border-border flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-foreground">
                          {t.displayText}
                        </span>
                        <span className="text-muted-foreground ml-2 tabular-nums">
                          {t.frequency}x ({t.percentage}%)
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        type="button"
                        onClick={() => {
                          setMergeSource(t.normalizedText);
                          setMergeTarget("");
                        }}
                        title="Mesclar termo"
                        className="h-auto p-1 text-muted-foreground hover:text-foreground"
                      >
                        <Merge className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              </>
            )}

            {tab === "moderation" && (
              <div className="space-y-2">
                {state.pendingResponses.length === 0 ? (
                  <EmptyState
                    className="border-0 bg-transparent p-4"
                    title="Nenhuma resposta aguardando moderação."
                  />
                ) : (
                  state.pendingResponses.map((r) => (
                    <div
                      key={r.id}
                      className="p-2.5 rounded-lg bg-background border border-border flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">
                          {r.originalText}
                        </div>
                        <div className="text-muted-foreground">
                          por {r.participantName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          type="button"
                          onClick={async () => {
                            const next = await wordCloudApi.moderateResponse(
                              sessionId,
                              hostToken,
                              r.id,
                              "approved",
                            );
                            setState(next);
                          }}
                          aria-label={t("wordCloud:approve", "Aprovar")}
                          className="h-auto p-1.5 rounded bg-emerald-500/15 text-emerald-500"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          type="button"
                          onClick={async () => {
                            const next = await wordCloudApi.moderateResponse(
                              sessionId,
                              hostToken,
                              r.id,
                              "rejected",
                            );
                            setState(next);
                          }}
                          aria-label={t("wordCloud:reject", "Rejeitar")}
                          className="h-auto p-1.5 rounded bg-destructive/15 text-destructive"
                        >
                          <X className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === "participants" && (
              <div className="space-y-1.5">
                {state.participants.map((p) => (
                  <div
                    key={p.id}
                    className="px-3 py-2 rounded-lg bg-background border border-border flex items-center justify-between text-xs"
                  >
                    <span className="font-medium">{p.displayName}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {p.responsesCount} envio(s)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Bottom Controls */}
      <footer className="px-4 py-2.5 border-t border-border bg-card flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            type="button"
            onClick={() =>
              void runAction(state.resultsVisible ? "hide" : "reveal")
            }
            className="h-auto items-center gap-1.5 px-3 py-1.5 rounded-lg bg-background text-xs font-medium hover:bg-muted"
          >
            {state.resultsVisible ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Ocultar resultados</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>
                  {t("wordCloud:revealResults", "Revelar resultados")}
                </span>
              </>
            )}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(state.status === "LOBBY" || state.status === "CLOSED") && (
            <Button
              variant="primary"
              type="button"
              onClick={() => void runAction("open")}
              className="h-auto quiz-pressable items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{t("wordCloud:openCollection", "Abrir coleta")}</span>
            </Button>
          )}
          {state.status === "COLLECTING" && (
            <>
              <Button
                variant="outline"
                type="button"
                onClick={() => void runAction("pause")}
                className="h-auto items-center gap-1.5 px-3 py-2 rounded-lg bg-background text-xs font-medium"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>{t("wordCloud:pauseCollection", "Pausar coleta")}</span>
              </Button>
              <Button
                variant="primary"
                type="button"
                onClick={() => void runAction("close")}
                className="h-auto quiz-pressable items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold"
              >
                <Square className="w-3.5 h-3.5" />
                <span>{t("wordCloud:closeCollection", "Encerrar coleta")}</span>
              </Button>
            </>
          )}
          {state.status === "PAUSED" && (
            <Button
              variant="primary"
              type="button"
              onClick={() => void runAction("resume")}
              className="h-auto quiz-pressable items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{t("wordCloud:resumeCollection", "Retomar coleta")}</span>
            </Button>
          )}
          {state.currentQuestionIndex + 1 < state.totalQuestions && (
            <Button
              variant="outline"
              type="button"
              onClick={() => void runAction("next")}
              className="h-auto items-center gap-1.5 px-3 py-2 rounded-lg bg-background text-xs font-medium"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Próxima pergunta</span>
            </Button>
          )}
          <Button
            variant="ghost"
            type="button"
            onClick={() => void runAction("finish")}
            className="h-auto items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-500 text-xs font-semibold"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Encerrar sessão</span>
          </Button>
        </div>
      </footer>
    </div>
  );
}
