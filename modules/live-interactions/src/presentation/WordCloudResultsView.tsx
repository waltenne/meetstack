import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Download } from "lucide-react";
import type {
  WordCloudAnalytics,
  WordCloudVisualizationMode,
} from "@meetstack/contracts";
import { wordCloudApi } from "./word-cloud-client.js";
import { WordCloudVisualization } from "./WordCloudVisualization.js";

export function WordCloudResultsView({
  sessionId,
  onBack,
}: {
  sessionId: string;
  onBack: () => void;
}) {
  const { t } = useTranslation(["wordCloud", "common"]);
  const [analytics, setAnalytics] = useState<WordCloudAnalytics | null>(null);
  const [mode, setMode] = useState<WordCloudVisualizationMode>("classic");

  useEffect(() => {
    void wordCloudApi.getAnalytics(sessionId).then(setAnalytics);
  }, [sessionId]);

  if (!analytics) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        Carregando resultados da nuvem...
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar</span>
          </button>
          <div>
            <h1 className="text-xl font-bold">{analytics.activityTitle}</h1>
            <p className="text-xs text-muted-foreground">
              Sessão #{analytics.joinCode} · Resultados consolidados
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a
            href={`/api/word-cloud-sessions/${sessionId}/export?format=terms-csv`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Termos</span>
          </a>
          <a
            href={`/api/word-cloud-sessions/${sessionId}/export?format=responses-csv`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Respostas</span>
          </a>
          <a
            href={`/api/word-cloud-sessions/${sessionId}/export?format=json`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </a>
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
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-2.5 py-1 rounded-md font-medium ${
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
              </button>
            ))}
          </div>
        </div>

        <WordCloudVisualization
          terms={analytics.terms}
          mode={mode}
          showExportButtons
          exportFilename={`wordcloud-${analytics.joinCode}`}
        />
      </div>
    </div>
  );
}
