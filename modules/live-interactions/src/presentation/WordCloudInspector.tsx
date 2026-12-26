import type {
  WordCloudActivity,
  WordCloudQuestion,
} from "@meetstack/contracts";
import { Button, Input, Select, Textarea } from "@meetstack/ui";
import {
  CheckCircle2,
  FileText,
  Palette,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import {
  PALETTE_SWATCHES,
  VISUALIZATION_OPTIONS,
} from "./word-cloud-options.js";
export function WordCloudInspector({
  inspectorTab,
  setInspectorTab,
  currentQ,
  activity,
  scheduleSave,
  updateQuestion,
  updateSettings,
  setAdvancedOpen,
}: {
  inspectorTab: "content" | "appearance" | "rules";
  setInspectorTab: React.Dispatch<
    React.SetStateAction<"content" | "appearance" | "rules">
  >;
  currentQ: WordCloudQuestion | null;
  activity: WordCloudActivity;
  scheduleSave: (next: WordCloudActivity) => void;
  updateQuestion: (patch: Partial<WordCloudQuestion>) => void;
  updateSettings: (patch: Partial<WordCloudActivity["settings"]>) => void;
  setAdvancedOpen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  return (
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
            <Button
              variant="ghost"
              key={tab.id}
              type="button"
              onClick={() =>
                setInspectorTab(tab.id as "content" | "appearance" | "rules")
              }
              className={`h-auto px-0 items-center justify-center gap-1 rounded-md py-1.5 font-medium ${
                active
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </Button>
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
            <Textarea
              rows={3}
              value={currentQ.prompt}
              onChange={(e) => updateQuestion({ prompt: e.target.value })}
              placeholder="Ex: Em uma palavra, como você definiria nosso evento?"
              className="min-h-0 rounded-lg border-border text-foreground"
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
                <Button
                  variant="ghost"
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    updateQuestion({ defaultVisualization: opt.id })
                  }
                  className={`h-auto rounded-lg border px-2.5 py-2 text-left text-xs font-medium ${
                    currentQ.defaultVisualization === opt.id
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </Button>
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
                <Button
                  variant="ghost"
                  key={p.id}
                  type="button"
                  onClick={() => updateSettings({ palette: p.id })}
                  className={`h-auto flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium ${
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
                </Button>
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
}
