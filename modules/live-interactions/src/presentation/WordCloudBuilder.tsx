import { useEngagementPermissions } from "./EngagementAccess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Plus,
  Trash2,
  Copy,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RotateCcw,
  Send,
  Sliders,
  Palette,
  FileText,
  ShieldCheck,
} from "lucide-react";
import type {
  WordCloudActivity,
  WordCloudQuestion,
  WordCloudTerm,
  WordCloudVisualizationMode,
} from "@meetstack/contracts";
import { wordCloudApi } from "./word-cloud-client.js";
import { WordCloudVisualization } from "./WordCloudVisualization.js";
import { AlertDialog,
  Button,
  Input,
  Sheet,
  StudioHeader,
  StudioPreviewFrame,
  StudioShell,
  StudioUnsavedChangesGuard,
  type PreviewTarget,
  type StudioSaveState, Select } from "@meetstack/ui";

interface WordCloudBuilderProps {
  activityId: string;
  onBack: () => void;
  onStartSession: (activityId: string) => void;
}

const DEMO_RESPONSES = [
  "Inovação",
  "Colaboração",
  "Networking",
  "Inovação",
  "Tecnologia",
  "Comunidade",
  "Inovação",
  "Aprendizado",
  "Colaboração",
  "Inspiração",
  "Futuro",
  "Networking",
  "Experiência",
  "Agilidade",
  "Comunidade",
];

const VISUALIZATION_OPTIONS: Array<{
  id: WordCloudVisualizationMode;
  label: string;
}> = [
  { id: "classic", label: "Nuvem clássica" },
  { id: "bubbles", label: "Bolhas" },
  { id: "bars", label: "Barras" },
  { id: "ranking", label: "Ranking" },
  { id: "tag_wall", label: "Tag Wall" },
  { id: "treemap", label: "Treemap" },
];

const PALETTE_SWATCHES: Array<{
  id: WordCloudActivity["settings"]["palette"];
  label: string;
  colors: string[];
}> = [
  {
    id: "meetstack",
    label: "MeetStack",
    colors: ["#A8C5AE", "#5E9E8D", "#D4A18A"],
  },
  { id: "ocean", label: "Oceano", colors: ["#38BDF8", "#818CF8", "#2DD4BF"] },
  { id: "sunset", label: "Sunset", colors: ["#FB7185", "#FBBF24", "#F97316"] },
  {
    id: "monochrome",
    label: "Mono",
    colors: ["#F1F3EE", "#A1AAA2", "#7C877E"],
  },
];

function normalizeTermForPreview(
  raw: string,
  ignoreAccents: boolean,
  ignorePunctuation: boolean,
  aliases: Array<{ id: string; sourceTerm: string; targetTerm: string }>,
): { normalized: string; display: string } | null {
  let clean = raw.trim().replace(/\s+/g, " ");
  if (!clean) return null;
  let norm = clean.toLowerCase();
  if (ignoreAccents) {
    norm = norm.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  if (ignorePunctuation) {
    norm = norm.replace(/[^\p{L}\p{N}\s-]/gu, "").trim();
  }
  if (!norm) return null;

  for (const alias of aliases) {
    const aliasFrom = alias.sourceTerm.trim().toLowerCase();
    if (aliasFrom && norm === aliasFrom && alias.targetTerm.trim()) {
      clean = alias.targetTerm.trim();
      norm = clean.toLowerCase();
      if (ignoreAccents) {
        norm = norm.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      }
      break;
    }
  }
  return { normalized: norm, display: clean };
}

export function WordCloudBuilder({
  activityId,
  onBack,
  onStartSession,
}: WordCloudBuilderProps) {
  const can = useEngagementPermissions();
  const { t } = useTranslation(["wordCloud", "common"]);
  const [activity, setActivity] = useState<WordCloudActivity | null>(null);
  const [selectedQId, setSelectedQId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget>("stage");
  const [inspectorTab, setInspectorTab] = useState<
    "content" | "appearance" | "rules"
  >("content");
  const [simulatedInputs, setSimulatedInputs] =
    useState<string[]>(DEMO_RESPONSES);
  const [simDraft, setSimDraft] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [deleteQuestionTarget, setDeleteQuestionTarget] =
    useState<WordCloudQuestion | null>(null);
  const [unsavedGuardOpen, setUnsavedGuardOpen] = useState(false);
  const [aliasFrom, setAliasFrom] = useState("");
  const [aliasTo, setAliasTo] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const loaded = await wordCloudApi.getActivity(activityId);
        setActivity(loaded);
        setSelectedQId(loaded.questions[0]?.id ?? null);
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Erro ao carregar atividade",
        );
      }
    })();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [activityId]);

  const persist = async (target: WordCloudActivity) => {
    setSaving(true);
    setError(null);
    try {
      const saved = await wordCloudApi.updateActivity(target.id, {
        title: target.title,
        description: target.description,
        settings: target.settings,
        questions: target.questions,
      });
      setActivity(saved);
      setDirty(false);
      return true;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao salvar");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const scheduleSave = (next: WordCloudActivity) => {
    setActivity(next);
    setDirty(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void persist(next), 900);
  };

  const simulatedTerms: WordCloudTerm[] = useMemo(() => {
    if (!activity) return [];
    const ignoreAccents = activity.settings.ignoreAccents ?? true;
    const ignorePunctuation = activity.settings.ignorePunctuation ?? true;
    const aliases = activity.settings.aliases ?? [];
    const blocked = new Set(
      (activity.settings.blockedTerms ?? []).map((b) => b.toLowerCase()),
    );

    const map = new Map<
      string,
      {
        displayText: string;
        frequency: number;
        firstAt: number;
        lastAt: number;
      }
    >();
    let total = 0;

    simulatedInputs.forEach((raw, i) => {
      if (activity.settings.blockUrls && /https?:\/\//i.test(raw)) return;
      const res = normalizeTermForPreview(
        raw,
        ignoreAccents,
        ignorePunctuation,
        aliases,
      );
      if (!res || blocked.has(res.normalized)) return;
      total += 1;
      const existing = map.get(res.normalized);
      if (existing) {
        existing.frequency += 1;
        existing.lastAt = i;
      } else {
        map.set(res.normalized, {
          displayText: res.display,
          frequency: 1,
          firstAt: i,
          lastAt: i,
        });
      }
    });

    const nowIso = new Date().toISOString();
    return Array.from(map.entries())
      .map(([normalizedText, v]) => ({
        normalizedText,
        displayText: v.displayText,
        frequency: v.frequency,
        percentage: total > 0 ? Math.round((v.frequency / total) * 100) : 0,
        moderationStatus: "approved" as const,
        lastSubmittedAt: nowIso,
      }))
      .sort((a, b) => b.frequency - a.frequency);
  }, [activity, simulatedInputs]);

  if (!activity) {
    return (
      <div className="flex h-screen items-center justify-center bg-background p-8 text-sm text-muted-foreground">
        {error || "Carregando Word Cloud Studio..."}
      </div>
    );
  }

  const currentQ =
    activity.questions.find((q) => q.id === selectedQId) ??
    activity.questions[0] ??
    null;

  const updateQuestion = (patch: Partial<WordCloudQuestion>) => {
    if (!currentQ) return;
    scheduleSave({
      ...activity,
      questions: activity.questions.map((q) =>
        q.id === currentQ.id ? { ...q, ...patch } : q,
      ),
    });
  };

  const updateSettings = (patch: Partial<WordCloudActivity["settings"]>) => {
    scheduleSave({
      ...activity,
      settings: { ...activity.settings, ...patch },
    });
  };

  const addQuestion = () => {
    const newQ: WordCloudQuestion = {
      id: `wcq_${Date.now()}`,
      position: activity.questions.length,
      prompt: "",
      description: "",
      imageUrl: null,
      placeholder: "Digite sua resposta...",
      timeLimitSeconds: null,
      maxWordsPerSubmission: 2,
      maxCharsPerSubmission: 60,
      maxSubmissionsPerParticipant: 3,
      preventDuplicatePerParticipant: true,
      defaultVisualization: "classic",
    };
    scheduleSave({ ...activity, questions: [...activity.questions, newQ] });
    setSelectedQId(newQ.id);
  };

  const duplicateQuestion = (q: WordCloudQuestion) => {
    const copy: WordCloudQuestion = {
      ...q,
      id: `wcq_${Date.now()}`,
      position: activity.questions.length,
      prompt: q.prompt ? `${q.prompt} (cópia)` : "",
    };
    scheduleSave({ ...activity, questions: [...activity.questions, copy] });
    setSelectedQId(copy.id);
  };

  const validateBeforePublish = (): string | null => {
    if (!activity.title.trim()) {
      return "Defina um título para a atividade antes de publicar.";
    }
    const emptyPrompt = activity.questions.find((q) => !q.prompt.trim());
    if (emptyPrompt || activity.questions.length === 0) {
      return "Todas as perguntas precisam ter um enunciado preenchido antes de publicar.";
    }
    return null;
  };

  const handlePublish = async () => {
    const validationErr = validateBeforePublish();
    if (validationErr) {
      setError(validationErr);
      return;
    }
    if (dirty) {
      const ok = await persist(activity);
      if (!ok) return;
    }
    try {
      const pub = await wordCloudApi.publishActivity(activity.id);
      setActivity(pub);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao publicar");
    }
  };

  const handleStart = async () => {
    const validationErr = validateBeforePublish();
    if (validationErr) {
      setError(validationErr);
      return;
    }
    if (dirty) {
      const ok = await persist(activity);
      if (!ok) return;
    }
    try {
      if (activity.status === "draft") {
        await wordCloudApi.publishActivity(activity.id);
      }
      onStartSession(activity.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao iniciar sessão");
    }
  };

  const handleSimulateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = simDraft.trim();
    if (!clean) return;
    setSimulatedInputs((prev) => [...prev, clean]);
    setSimDraft("");
  };

  const saveState: StudioSaveState = error
    ? "error"
    : saving
      ? "saving"
      : dirty
        ? "pending"
        : "saved";

  const activeMode: WordCloudVisualizationMode =
    currentQ?.defaultVisualization ?? "classic";

  const sidebarContent = (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">
          {t("wordCloud:questions", "Perguntas")} ({activity.questions.length})
        </span>
        <Button
          size="sm"
          onClick={addQuestion}
          className="h-7 gap-1 px-2 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          Nova
        </Button>
      </div>

      <div className="space-y-1.5">
        {activity.questions.map((q, idx) => {
          const active = currentQ?.id === q.id;
          return (
            <div
              key={q.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedQId(q.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setSelectedQId(q.id);
              }}
              className={`group rounded-lg border p-2.5 text-xs transition-colors cursor-pointer ${
                active
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-muted text-[10px] font-bold text-foreground">
                      {idx + 1}
                    </span>
                    <span className="truncate font-medium text-foreground">
                      {q.prompt.trim() || "Pergunta sem enunciado"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {VISUALIZATION_OPTIONS.find(
                      (v) => v.id === q.defaultVisualization,
                    )?.label ?? "Nuvem clássica"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicateQuestion(q);
                    }}
                    className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    title="Duplicar pergunta"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  {activity.questions.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteQuestionTarget(q);
                      }}
                      className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title="Remover pergunta"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const canvasContent = (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Quick visualization bar */}
      {currentQ && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
          <div className="flex flex-wrap items-center gap-1">
            {VISUALIZATION_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateQuestion({ defaultVisualization: opt.id })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  activeMode === opt.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSimulateSubmit}
            className="flex items-center gap-1.5"
          >
            <Input
              value={simDraft}
              onChange={(e) => setSimDraft(e.target.value)}
              placeholder="Simular palavra..."
              className="h-7 w-36 text-xs"
            />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
            >
              <Sparkles className="h-3 w-3" />
              Simular
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={() => setSimulatedInputs(DEMO_RESPONSES)}
              title="Restaurar dados de demonstração"
            >
              <RotateCcw className="h-3 w-3" />
            </Button>
          </form>
        </div>
      )}

      {/* Dominant Preview Canvas */}
      <div className="min-h-0 flex-1">
        <StudioPreviewFrame
          target={previewTarget}
          onTargetChange={setPreviewTarget}
          simulatedLabel={`Pré-visualização ao vivo · ${simulatedInputs.length} respostas simuladas`}
          stageLabel="Telão"
          audienceLabel="Participante"
        >
          {previewTarget === "stage" ? (
            <div className="flex h-full w-full flex-col justify-between bg-background p-5 sm:p-6">
              <div className="space-y-1 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
                  {activity.title}
                </p>
                <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
                  {currentQ?.prompt.trim() ||
                    "Digite o enunciado da pergunta no Inspector"}
                </h2>
                {currentQ?.description && (
                  <p className="text-xs text-muted-foreground">
                    {currentQ.description}
                  </p>
                )}
              </div>

              <div className="my-auto py-2">
                <WordCloudVisualization
                  terms={simulatedTerms}
                  mode={activeMode}
                  settings={activity.settings}
                />
              </div>

              <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                <span>{simulatedTerms.length} termos únicos</span>
                <span>{simulatedInputs.length} respostas</span>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-between gap-4 p-2">
              <div className="space-y-2">
                <span className="inline-block rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                  {activity.title}
                </span>
                <h3 className="text-base font-bold text-foreground">
                  {currentQ?.prompt.trim() || "Sua pergunta aparecerá aqui"}
                </h3>
                {currentQ?.description && (
                  <p className="text-xs text-muted-foreground">
                    {currentQ.description}
                  </p>
                )}
              </div>

              <form onSubmit={handleSimulateSubmit} className="space-y-3">
                <Input
                  value={simDraft}
                  onChange={(e) => setSimDraft(e.target.value)}
                  placeholder={
                    currentQ?.placeholder || "Digite sua resposta..."
                  }
                  maxLength={currentQ?.maxCharsPerSubmission ?? 60}
                />
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    Até {currentQ?.maxWordsPerSubmission ?? 2} palavra(s)
                  </span>
                  <span>
                    Máx. {currentQ?.maxSubmissionsPerParticipant ?? 3} envios
                  </span>
                </div>
                <Button type="submit" size="sm" className="w-full gap-1.5">
                  <Send className="h-3.5 w-3.5" />
                  Enviar resposta de teste
                </Button>
              </form>

              <div className="rounded-lg border border-border bg-muted/40 p-2.5 text-[11px] text-muted-foreground">
                Respostas enviadas no preview atualizam o Telão
                instantaneamente.
              </div>
            </div>
          )}
        </StudioPreviewFrame>
      </div>
    </div>
  );

  const inspectorContent = (
    <div className="space-y-4">
      {/* Category tabs */}
      <div className="grid grid-cols-3 rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
        {[
          { id: "content", label: "Conteúdo", icon: FileText },
          { id: "appearance", label: "Aparência", icon: Palette },
          { id: "rules", label: "Regras", icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = inspectorTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setInspectorTab(tab.id as "content" | "appearance" | "rules")
              }
              className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 font-medium transition-colors ${
                active
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {inspectorTab === "content" && currentQ && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Título da atividade
            </label>
            <Input
              value={activity.title}
              onChange={(e) =>
                scheduleSave({ ...activity, title: e.target.value })
              }
              placeholder="Nome da nuvem de palavras"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Enunciado da pergunta
            </label>
            <textarea
              rows={3}
              value={currentQ.prompt}
              onChange={(e) => updateQuestion({ prompt: e.target.value })}
              placeholder="Ex: Em uma palavra, como você definiria nosso evento?"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Descrição auxiliar (opcional)
            </label>
            <Input
              value={currentQ.description ?? ""}
              onChange={(e) => updateQuestion({ description: e.target.value })}
              placeholder="Contexto exibido abaixo da pergunta"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Placeholder do participante
            </label>
            <Input
              value={currentQ.placeholder ?? ""}
              onChange={(e) => updateQuestion({ placeholder: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Visualização padrão
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {VISUALIZATION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    updateQuestion({ defaultVisualization: opt.id })
                  }
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    currentQ.defaultVisualization === opt.id
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {inspectorTab === "appearance" && (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-foreground">
              Paleta de cores
            </label>
            <div className="grid grid-cols-2 gap-2">
              {PALETTE_SWATCHES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => updateSettings({ palette: p.id })}
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                    activity.settings.palette === p.id
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span>{p.label}</span>
                  <span className="flex items-center gap-1">
                    {p.colors.map((c) => (
                      <span
                        key={c}
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="space-y-1">
              <label className="font-medium text-foreground">Escala</label>
              <Select
                value={activity.settings.scaleMode}
                onChange={(e) =>
                  updateSettings({
                    scaleMode: e.target
                      .value as WordCloudActivity["settings"]["scaleMode"],
                  })
                }
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground"
              >
                <option value="sqrt">Raiz quadrada</option>
                <option value="linear">Linear</option>
                <option value="log">Logarítmica</option>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="font-medium text-foreground">Orientação</label>
              <Select
                value={activity.settings.orientation}
                onChange={(e) =>
                  updateSettings({
                    orientation: e.target.value as "horizontal" | "mixed",
                  })
                }
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground"
              >
                <option value="horizontal">Horizontal</option>
                <option value="mixed">Mista</option>
              </Select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs">
            <span>Exibir contagem de votos</span>
            <input
              type="checkbox"
              checked={activity.settings.showCounts}
              onChange={(e) => updateSettings({ showCounts: e.target.checked })}
              className="accent-primary"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs">
            <span>Exibir percentuais</span>
            <input
              type="checkbox"
              checked={activity.settings.showPercentages ?? false}
              onChange={(e) =>
                updateSettings({ showPercentages: e.target.checked })
              }
              className="accent-primary"
            />
          </label>
        </div>
      )}

      {inspectorTab === "rules" && currentQ && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="space-y-1">
              <label className="font-medium text-foreground">
                Palavras / envio
              </label>
              <Select
                value={currentQ.maxWordsPerSubmission}
                onChange={(e) =>
                  updateQuestion({
                    maxWordsPerSubmission: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground"
              >
                <option value={1}>1 palavra</option>
                <option value={2}>Até 2</option>
                <option value={3}>Até 3</option>
                <option value={5}>Até 5</option>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="font-medium text-foreground">
                Envios / pessoa
              </label>
              <Select
                value={currentQ.maxSubmissionsPerParticipant}
                onChange={(e) =>
                  updateQuestion({
                    maxSubmissionsPerParticipant: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground"
              >
                <option value={1}>1 envio</option>
                <option value={2}>2 envios</option>
                <option value={3}>3 envios</option>
                <option value={5}>5 envios</option>
                <option value={10}>10 envios</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <label className="font-medium text-foreground">Moderação</label>
            <Select
              value={activity.settings.moderationMode}
              onChange={(e) =>
                updateSettings({
                  moderationMode: e.target.value as "auto" | "manual",
                })
              }
              className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-foreground"
            >
              <option value="auto">Automática (exibir imediatamente)</option>
              <option value="manual">Manual (aprovar antes do telão)</option>
            </Select>
          </div>

          {[
            {
              label: "Ocultar nuvem até revelação manual",
              checked: activity.settings.hideResultsUntilReveal,
              onChange: (v: boolean) =>
                updateSettings({ hideResultsUntilReveal: v }),
            },
            {
              label: "Permitir participação anônima",
              checked: activity.settings.allowAnonymous,
              onChange: (v: boolean) => updateSettings({ allowAnonymous: v }),
            },
            {
              label: "Bloquear URLs nas respostas",
              checked: activity.settings.blockUrls,
              onChange: (v: boolean) => updateSettings({ blockUrls: v }),
            },
            {
              label: "Impedir termo repetido por participante",
              checked: currentQ.preventDuplicatePerParticipant,
              onChange: (v: boolean) =>
                updateQuestion({ preventDuplicatePerParticipant: v }),
            },
          ].map((item) => (
            <label
              key={item.label}
              className="flex cursor-pointer items-center justify-between text-xs"
            >
              <span className="text-foreground">{item.label}</span>
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => item.onChange(e.target.checked)}
                className="accent-primary"
              />
            </label>
          ))}

          <Button
            variant="outline"
            size="sm"
            className="w-full gap-1.5 text-xs"
            onClick={() => setAdvancedOpen(true)}
          >
            <Sliders className="h-3.5 w-3.5" />
            Normalização e Aliases ({(activity.settings.aliases ?? []).length})
          </Button>
        </div>
      )}

      {activity.status === "published" && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Publicada e pronta para sessão ao vivo.</span>
        </div>
      )}
    </div>
  );

  return (
    <>
      <StudioShell
        sidebarTitle="Perguntas"
        inspectorTitle="Inspector"
        header={
          <StudioHeader
            title={activity.title}
            subtitle="Word Cloud Studio"
            statusLabel={
              activity.status === "published" ? "Publicado" : "Rascunho"
            }
            saveState={saveState}
            onBack={() => {
              if (dirty) {
                setUnsavedGuardOpen(true);
              } else {
                onBack();
              }
            }}
            backLabel="Nuvens"
            onSave={() => void persist(activity)}
            onPublish={() => void handlePublish()}
            onRunSession={
              can("wordcloud.moderate") ? () => void handleStart() : undefined
            }
            runSessionLabel="Iniciar sessão"
            extraActions={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setAdvancedOpen(true)}
                className="gap-1.5"
                title="Normalização e configurações avançadas"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Avançado</span>
              </Button>
            }
          />
        }
        sidebar={sidebarContent}
        canvas={canvasContent}
        inspector={inspectorContent}
        footer={
          <>
            <span>
              {activity.questions.length} pergunta(s) · Visualização:{" "}
              {VISUALIZATION_OPTIONS.find((v) => v.id === activeMode)?.label}
            </span>
            <span>Autosave ativo</span>
          </>
        }
      />

      {/* Advanced Normalization & Aliases Sheet */}
      <Sheet
        open={advancedOpen}
        onOpenChange={setAdvancedOpen}
        title="Normalização & Agrupamento (Aliases)"
        description="Configure como respostas equivalentes são normalizadas preservando os valores originais."
        size="md"
      >
        <div className="space-y-5">
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Normalização Unicode
            </h3>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border p-3 text-xs">
              <span>Ignorar acentos (ex.: Inovação = Inovacao)</span>
              <input
                type="checkbox"
                checked={activity.settings.ignoreAccents ?? true}
                onChange={(e) =>
                  updateSettings({ ignoreAccents: e.target.checked })
                }
                className="accent-primary"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border p-3 text-xs">
              <span>Ignorar pontuação e espaços extras</span>
              <input
                type="checkbox"
                checked={activity.settings.ignorePunctuation ?? true}
                onChange={(e) =>
                  updateSettings({ ignorePunctuation: e.target.checked })
                }
                className="accent-primary"
              />
            </label>
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Aliases explícitos
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={aliasFrom}
                onChange={(e) => setAliasFrom(e.target.value)}
                placeholder="Termo origem (ex: IA)"
              />
              <Input
                value={aliasTo}
                onChange={(e) => setAliasTo(e.target.value)}
                placeholder="Agrupar em (ex: Inteligência Artificial)"
              />
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={!aliasFrom.trim() || !aliasTo.trim()}
              onClick={() => {
                const nextAliases = [
                  ...(activity.settings.aliases ?? []),
                  {
                    id: `alias_${Date.now()}`,
                    sourceTerm: aliasFrom.trim(),
                    targetTerm: aliasTo.trim(),
                  },
                ];
                updateSettings({ aliases: nextAliases });
                setAliasFrom("");
                setAliasTo("");
              }}
            >
              Adicionar alias
            </Button>

            {(activity.settings.aliases ?? []).length > 0 && (
              <div className="space-y-1.5">
                {(activity.settings.aliases ?? []).map((a, i) => (
                  <div
                    key={a.id || `${a.sourceTerm}-${i}`}
                    className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs"
                  >
                    <span>
                      <strong>{a.sourceTerm}</strong> → {a.targetTerm}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          aliases: (activity.settings.aliases ?? []).filter(
                            (_, idx) => idx !== i,
                          ),
                        })
                      }
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Sheet>

      <AlertDialog
        open={Boolean(deleteQuestionTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteQuestionTarget(null);
        }}
        title="Remover pergunta?"
        description="Esta pergunta será removida da atividade. Você pode desfazer antes de publicar recriando o enunciado."
        confirmLabel="Remover"
        variant="danger"
        onConfirm={() => {
          if (!deleteQuestionTarget) return;
          const next = activity.questions.filter(
            (x) => x.id !== deleteQuestionTarget.id,
          );
          scheduleSave({ ...activity, questions: next });
          if (selectedQId === deleteQuestionTarget.id) {
            setSelectedQId(next[0]?.id ?? null);
          }
          setDeleteQuestionTarget(null);
        }}
      />

      <StudioUnsavedChangesGuard
        hasUnsavedChanges={dirty}
        open={unsavedGuardOpen}
        onOpenChange={setUnsavedGuardOpen}
        onDiscard={onBack}
      />
    </>
  );
}
