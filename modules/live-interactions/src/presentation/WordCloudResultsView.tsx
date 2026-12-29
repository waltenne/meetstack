import type {
  WordCloudAnalytics,
  WordCloudVisualizationMode,
} from "@meetstack/contracts";
import { Button, ErrorState, LoadingState } from "@meetstack/ui";
import { ArrowLeft, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEngagementPermissions } from "./EngagementAccess.js";
import { wordCloudApi } from "./word-cloud-client.js";
import { WordCloudVisualization } from "./WordCloudVisualization.js";

export function WordCloudResultsView({
  sessionId,
  onBack,
}: {
  sessionId: string;
  onBack: () => void;
}) {
  const can = useEngagementPermissions();
  const { t } = useTranslation(["wordCloud", "common"]);
  const [analytics, setAnalytics] = useState<WordCloudAnalytics | null>(null);
  const [mode, setMode] = useState<WordCloudVisualizationMode>("classic");

  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    void wordCloudApi.getAnalytics(sessionId).then(
      (data) => {
        if (active) setAnalytics(data);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [sessionId, attempt]);
  if (failed)
    return (
      <div className="p-8 text-center">
        <ErrorState title={t("common:engagement.unavailable")} />
        <Button
          variant="ghost"
          type="button"
          onClick={() => setAttempt((n) => n + 1)}
        >
          {t("common:retry")}
        </Button>
      </div>
    );

  if (!analytics) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        <LoadingState label={t("common:engagement.loading")} />
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            type="button"
            onClick={onBack}
            className="h-auto items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-muted"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar</span>
          </Button>
          <div>
            <h1 className="text-xl font-bold">{analytics.activityTitle}</h1>
            <p className="text-xs text-muted-foreground">
              Sessão #{analytics.joinCode} · Resultados consolidados
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {can("results.export") && (
            <a
              href={`/api/word-cloud-sessions/${sessionId}/export?format=terms-csv`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV Termos</span>
            </a>
          )}
          {can("results.export") && (
            <a
              href={`/api/word-cloud-sessions/${sessionId}/export?format=responses-csv`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV Respostas</span>
            </a>
          )}
          {can("results.export") && (
            <a
              href={`/api/word-cloud-sessions/${sessionId}/export?format=json`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON</span>
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Participantes", value: analytics.totalParticipants },
          { label: "Respostas válidas", value: analytics.approvedResponses },
          { label: "Termos únicos", value: analytics.uniqueTermsCount },
          {
            label: "Termo principal",
            value: analytics.topTerm?.displayText ?? "—",
          },
        ].map((k) => (
          <div
            key={k.label}
            className="p-4 rounded-xl bg-card border border-border"
          >
            <div className="text-xs text-muted-foreground">{k.label}</div>
            <div className="text-2xl font-bold tabular-nums mt-1">
              {k.value}
            </div>
          </div>
        ))}
      </div>

      <div className="p-5 rounded-xl bg-card border border-border space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Visualização</h2>
          <div className="flex gap-1 p-1 rounded-lg bg-muted border border-border text-xs">
            {(["classic", "bubbles", "ranking", "bars"] as const).map((m) => (
              <Button
                variant="ghost"
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`h-auto px-2.5 py-1 rounded-md font-medium ${
                  mode === m
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground"
                }`}
              >
                {m === "classic"
                  ? t("wordCloud:modes.classic", "Nuvem de palavras")
                  : m === "bubbles"
                    ? t("wordCloud:modes.bubbles", "Bolhas")
                    : m === "ranking"
                      ? t("wordCloud:modes.ranking", "Ranking")
                      : t("wordCloud:modes.bars", "Barras")}
              </Button>
            ))}
          </div>
        </div>

        <WordCloudVisualization
          terms={analytics.terms}
          mode={mode}
          showExportButtons={can("results.export")}
          exportFilename={`wordcloud-${analytics.joinCode}`}
        />
      </div>
    </div>
  );
}
