import type { QuizPodiumSettings, QuizSettings } from "@meetstack/contracts";
import { Button, Input, Select, Textarea } from "@meetstack/ui";
import {
  GitBranch,
  Palette,
  Sliders,
  Sparkles,
  Timer,
  Trophy,
  Users,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QuizAppearanceSettings } from "./QuizAppearanceSettings.js";
import { QuizPodiumSettingsPanel } from "./QuizPodiumSettingsPanel.js";
import { SettingSwitch } from "./SettingSwitch.js";

interface QuizSettingsPanelProps {
  title: string;
  description: string;
  settings: QuizSettings;
  onChangeMeta: (patch: { title?: string; description?: string }) => void;
  onChangeSettings: (patch: Partial<QuizSettings>) => void;
}

type SettingsCategory =
  | "general"
  | "flow"
  | "gameplay"
  | "scoring"
  | "participation"
  | "appearance"
  | "podium";

const DEFAULT_PODIUM_SETTINGS: QuizPodiumSettings = {
  enabled: true,
  style: "awards",
  durationSeconds: 20,
  reveal: "auto",
  quality: "auto",
  effectsIntensity: "high",
  camera: true,
  confetti: true,
  particles: true,
  trophy: true,
  sound: true,
};

const CATEGORIES: Array<{
  id: SettingsCategory;
  labelKey: string;
  fallbackLabel: string;
  icon: typeof Sliders;
}> = [
  {
    id: "general",
    labelKey: "quiz:settings.catGeneral",
    fallbackLabel: "Geral",
    icon: Sliders,
  },
  {
    id: "flow",
    labelKey: "quiz:settings.catFlow",
    fallbackLabel: "Fluxo da competição",
    icon: GitBranch,
  },
  {
    id: "gameplay",
    labelKey: "quiz:settings.catGameplay",
    fallbackLabel: "Gameplay",
    icon: Timer,
  },
  {
    id: "scoring",
    labelKey: "quiz:settings.catScoring",
    fallbackLabel: "Pontuação",
    icon: Trophy,
  },
  {
    id: "participation",
    labelKey: "quiz:settings.catParticipation",
    fallbackLabel: "Participação",
    icon: Users,
  },
  {
    id: "appearance",
    labelKey: "quiz:settings.catAppearance",
    fallbackLabel: "Aparência e Áudio",
    icon: Palette,
  },
  {
    id: "podium",
    labelKey: "quiz:settings.catPodium",
    fallbackLabel: "Pódio 3D",
    icon: Sparkles,
  },
];

export function QuizSettingsPanel({
  title,
  description,
  settings,
  onChangeMeta,
  onChangeSettings,
}: QuizSettingsPanelProps) {
  const { t } = useTranslation(["quiz", "common"]);
  const [category, setCategory] = useState<SettingsCategory>("general");
  const [showPodiumPreview, setShowPodiumPreview] = useState(false);

  const podiumConfig: QuizPodiumSettings = {
    ...DEFAULT_PODIUM_SETTINGS,
    ...(settings.podium ?? {}),
  };

  const updatePodium = (patch: Partial<QuizPodiumSettings>) => {
    onChangeSettings({
      podium: {
        ...podiumConfig,
        ...patch,
      },
    });
  };

  return (
    <div className="w-full max-w-5xl mx-auto p-4 sm:p-6 quiz-animate-fade">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Category Navigation (Sidebar on Desktop, Scrollable Tabs on Mobile) */}
        <nav
          aria-label={t(
            "quiz:settings.categoriesAria",
            "Categorias de configuração",
          )}
          className="md:col-span-3 flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0"
        >
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = category === cat.id;
            return (
              <Button
                variant="ghost"
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`h-auto items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap justify-start text-left ${
                  active
                    ? "bg-card text-foreground border border-border shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{t(cat.labelKey, cat.fallbackLabel)}</span>
              </Button>
            );
          })}
        </nav>

        {/* Main Content */}
        <div className="md:col-span-9 rounded-xl bg-card border border-border p-5 sm:p-6 space-y-5">
          {category === "general" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  {t("quiz:settings.generalTitle", "Informações gerais")}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "quiz:settings.generalDesc",
                    "Identificação do quiz e orientações iniciais aos participantes.",
                  )}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:settings.titleLabel", "Título")}
                  </label>
                  <Input
                    type="text"
                    value={title}
                    onChange={(e) => onChangeMeta({ title: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:settings.categoryLabel", "Categoria")}
                  </label>
                  <Input
                    type="text"
                    value={settings.category ?? ""}
                    onChange={(e) =>
                      onChangeSettings({ category: e.target.value })
                    }
                    placeholder={t(
                      "quiz:settings.categoryPlaceholder",
                      "Ex: Tecnologia, Onboarding, Evento",
                    )}
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  {t("quiz:settings.descriptionLabel", "Descrição")}
                </label>
                <Textarea
                  rows={2}
                  value={description}
                  onChange={(e) =>
                    onChangeMeta({ description: e.target.value })
                  }
                  className="min-h-0 rounded-lg border-border"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  {t(
                    "quiz:settings.instructionsLabel",
                    "Instruções na sala de espera",
                  )}
                </label>
                <Textarea
                  rows={2}
                  value={settings.instructions ?? ""}
                  onChange={(e) =>
                    onChangeSettings({ instructions: e.target.value })
                  }
                  placeholder={t(
                    "quiz:settings.instructionsPlaceholder",
                    "Ex: Responda rápido para ganhar bônus de velocidade!",
                  )}
                  className="min-h-0 rounded-lg border-border"
                />
              </div>
            </div>
          )}

          {category === "flow" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  {t("quiz:settings.flowTitle", "Fluxo da competição")}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "quiz:settings.flowDesc",
                    "Configure etapas automáticas de apresentação, revelação e ranking.",
                  )}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t(
                      "quiz:settings.leaderboardFreqLabel",
                      "Frequência do ranking intermediário",
                    )}
                  </label>
                  <Select
                    value={
                      settings.competitionFlow?.leaderboardFrequency ??
                      "after_each"
                    }
                    onChange={(e) =>
                      onChangeSettings({
                        competitionFlow: {
                          ...settings.competitionFlow,
                          leaderboardFrequency: e.target.value as NonNullable<
                            QuizSettings["competitionFlow"]
                          >["leaderboardFrequency"],
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <option value="after_each">
                      {t("quiz:settings.freqAfterEach", "Após cada pergunta")}
                    </option>
                    <option value="every_n">
                      {t("quiz:settings.freqEveryN", "A cada N perguntas")}
                    </option>
                    <option value="end_of_round">
                      {t(
                        "quiz:settings.freqEndOfRound",
                        "Ao final de cada rodada",
                      )}
                    </option>
                    <option value="manual">
                      {t(
                        "quiz:settings.freqManual",
                        "Manualmente pelo apresentador",
                      )}
                    </option>
                    <option value="end_only">
                      {t("quiz:settings.freqEndOnly", "Apenas ao final")}
                    </option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:settings.advanceModeLabel", "Modo de avanço")}
                  </label>
                  <Select
                    value={settings.competitionFlow?.advanceMode ?? "manual"}
                    onChange={(e) =>
                      onChangeSettings({
                        competitionFlow: {
                          ...settings.competitionFlow,
                          advanceMode: e.target.value as "manual" | "auto",
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <option value="manual">
                      {t(
                        "quiz:settings.advanceManual",
                        "Manual pelo apresentador",
                      )}
                    </option>
                    <option value="auto">
                      {t("quiz:settings.advanceAuto", "Avanço automático")}
                    </option>
                  </Select>
                </div>
              </div>
              <div className="pt-2">
                <SettingSwitch
                  label={t(
                    "quiz:settings.showLobbyIntroLabel",
                    "Exibir introdução na sala de espera",
                  )}
                  description={t(
                    "quiz:settings.showLobbyIntroDesc",
                    "Mostra instruções e boas-vindas antes da primeira pergunta.",
                  )}
                  checked={settings.competitionFlow?.showLobbyIntro ?? true}
                  onChange={(v) =>
                    onChangeSettings({
                      competitionFlow: {
                        ...settings.competitionFlow,
                        showLobbyIntro: v,
                      },
                    })
                  }
                />
                <SettingSwitch
                  label={t(
                    "quiz:settings.showRoundIntroLabel",
                    "Exibir introdução das rodadas",
                  )}
                  description={t(
                    "quiz:settings.showRoundIntroDesc",
                    "Apresenta automaticamente o título da rodada antes de suas perguntas.",
                  )}
                  checked={settings.competitionFlow?.showRoundIntro ?? true}
                  onChange={(v) =>
                    onChangeSettings({
                      competitionFlow: {
                        ...settings.competitionFlow,
                        showRoundIntro: v,
                      },
                    })
                  }
                />
                <SettingSwitch
                  label={t(
                    "quiz:settings.revealAnswersLabel",
                    "Revelar respostas corretas e explicações",
                  )}
                  description={t(
                    "quiz:settings.revealAnswersDesc",
                    "Exibe o gabarito e o comentário explicativo após encerrar a pergunta.",
                  )}
                  checked={
                    settings.competitionFlow?.revealCorrectAnswers ?? true
                  }
                  onChange={(v) =>
                    onChangeSettings({
                      competitionFlow: {
                        ...settings.competitionFlow,
                        revealCorrectAnswers: v,
                        showExplanations: v,
                      },
                    })
                  }
                />
                <SettingSwitch
                  label={t(
                    "quiz:settings.showPodiumLabel",
                    "Exibir pódio e encerramento final",
                  )}
                  description={t(
                    "quiz:settings.showPodiumDesc",
                    "Mostra automaticamente os 3 primeiros colocados ao concluir o quiz.",
                  )}
                  checked={settings.competitionFlow?.showPodium ?? true}
                  onChange={(v) =>
                    onChangeSettings({
                      competitionFlow: {
                        ...settings.competitionFlow,
                        showPodium: v,
                        showFinalLeaderboard: v,
                        showClosingMessage: v,
                      },
                    })
                  }
                />
              </div>
            </div>
          )}

          {category === "gameplay" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  {t("quiz:settings.gameplayTitle", "Ritmo e fluxo da sessão")}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "quiz:settings.gameplayDesc",
                    "Defina padrões de tempo, ordenação e avanço automático.",
                  )}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t(
                      "quiz:settings.defaultTimeLimitLabel",
                      "Tempo padrão por pergunta (segundos)",
                    )}
                  </label>
                  <Input
                    type="number"
                    min={5}
                    max={600}
                    value={settings.defaultTimeLimitSeconds}
                    onChange={(e) =>
                      onChangeSettings({
                        defaultTimeLimitSeconds: Number(e.target.value) || 30,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t(
                      "quiz:settings.interQuestionDelayLabel",
                      "Intervalo entre perguntas (segundos)",
                    )}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={60}
                    value={settings.interQuestionDelaySeconds}
                    onChange={(e) =>
                      onChangeSettings({
                        interQuestionDelaySeconds: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="pt-2">
                <SettingSwitch
                  label={t(
                    "quiz:settings.randomizeOptionsLabel",
                    "Randomizar alternativas por padrão",
                  )}
                  description={t(
                    "quiz:settings.randomizeOptionsDesc",
                    "Embaralha a ordem das opções para novas perguntas.",
                  )}
                  checked={settings.randomizeOptions}
                  onChange={(v) => onChangeSettings({ randomizeOptions: v })}
                />
                <SettingSwitch
                  label={t(
                    "quiz:settings.autoCloseLabel",
                    "Encerrar quando todos responderem",
                  )}
                  description={t(
                    "quiz:settings.autoCloseDesc",
                    "Fecha automaticamente a pergunta assim que todos os conectados enviarem resposta.",
                  )}
                  checked={settings.autoCloseOnAllAnswered}
                  onChange={(v) =>
                    onChangeSettings({ autoCloseOnAllAnswered: v })
                  }
                />
                <SettingSwitch
                  label={t(
                    "quiz:settings.showIntermediateLeaderboardLabel",
                    "Exibir ranking intermediário",
                  )}
                  description={t(
                    "quiz:settings.showIntermediateLeaderboardDesc",
                    "Mostra a classificação entre perguntas no telão.",
                  )}
                  checked={settings.showIntermediateLeaderboard}
                  onChange={(v) =>
                    onChangeSettings({ showIntermediateLeaderboard: v })
                  }
                />
              </div>
            </div>
          )}

          {category === "scoring" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  {t(
                    "quiz:settings.scoringTitle",
                    "Regras de pontuação padrão",
                  )}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "quiz:settings.scoringDesc",
                    "Valores herdados automaticamente por novas perguntas.",
                  )}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:settings.defaultScoringModeLabel", "Modo padrão")}
                  </label>
                  <Select
                    value={settings.defaultScoringMode}
                    onChange={(e) =>
                      onChangeSettings({
                        defaultScoringMode: e.target
                          .value as QuizSettings["defaultScoringMode"],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <option value="time_based">
                      {t("quiz:scoringModes.time_based", "Baseada no tempo")}
                    </option>
                    <option value="fixed">
                      {t("quiz:scoringModes.fixed", "Pontuação fixa")}
                    </option>
                    <option value="partial">
                      {t("quiz:scoringModes.partial", "Pontuação parcial")}
                    </option>
                    <option value="none">
                      {t("quiz:scoringModes.none", "Sem pontuação")}
                    </option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:settings.maxPointsLabel", "Pontuação máxima")}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={10000}
                    value={settings.defaultMaxPoints}
                    onChange={(e) =>
                      onChangeSettings({
                        defaultMaxPoints: Number(e.target.value) || 1000,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:settings.minPointsLabel", "Pontuação mínima")}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={10000}
                    value={settings.defaultMinPoints}
                    onChange={(e) =>
                      onChangeSettings({
                        defaultMinPoints: Number(e.target.value) || 500,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="space-y-1.5 max-w-xs">
                <label className="text-xs font-medium text-foreground">
                  {t(
                    "quiz:settings.leaderboardTopNLabel",
                    "Quantidade exibida no ranking (Top N)",
                  )}
                </label>
                <Input
                  type="number"
                  min={3}
                  max={50}
                  value={settings.leaderboardTopN}
                  onChange={(e) =>
                    onChangeSettings({
                      leaderboardTopN: Number(e.target.value) || 10,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm tabular-nums"
                />
              </div>
            </div>
          )}

          {category === "participation" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  {t("quiz:settings.participationTitle", "Acesso e moderação")}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "quiz:settings.participationDesc",
                    "Controle como participantes entram e reconectam na sessão.",
                  )}
                </p>
              </div>
              <div className="space-y-1.5 max-w-xs">
                <label className="text-xs font-medium text-foreground">
                  {t(
                    "quiz:settings.duplicateNamePolicyLabel",
                    "Política de nomes duplicados",
                  )}
                </label>
                <Select
                  value={settings.duplicateNamePolicy}
                  onChange={(e) =>
                    onChangeSettings({
                      duplicateNamePolicy: e.target
                        .value as QuizSettings["duplicateNamePolicy"],
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                >
                  <option value="suffix">
                    {t(
                      "quiz:settings.policySuffix",
                      "Adicionar sufixo numérico",
                    )}
                  </option>
                  <option value="allow">
                    {t("quiz:settings.policyAllow", "Permitir idênticos")}
                  </option>
                  <option value="reject">
                    {t("quiz:settings.policyReject", "Rejeitar duplicados")}
                  </option>
                </Select>
              </div>
              <div className="pt-2">
                <SettingSwitch
                  label={t(
                    "quiz:settings.allowLateJoinLabel",
                    "Permitir entrada após o início",
                  )}
                  description={t(
                    "quiz:settings.allowLateJoinDesc",
                    "Novos participantes podem entrar mesmo com o quiz em andamento.",
                  )}
                  checked={settings.allowLateJoin}
                  onChange={(v) => onChangeSettings({ allowLateJoin: v })}
                />
                <SettingSwitch
                  label={t(
                    "quiz:settings.allowReconnectLabel",
                    "Permitir reconexão automática",
                  )}
                  description={t(
                    "quiz:settings.allowReconnectDesc",
                    "Mantém pontuação e histórico se o participante recarregar a página.",
                  )}
                  checked={settings.allowReconnect}
                  onChange={(v) => onChangeSettings({ allowReconnect: v })}
                />
                <SettingSwitch
                  label={t(
                    "quiz:settings.lockJoinOnStartLabel",
                    "Bloquear entradas ao iniciar",
                  )}
                  description={t(
                    "quiz:settings.lockJoinOnStartDesc",
                    "Trava automaticamente o lobby assim que o quiz começa.",
                  )}
                  checked={settings.lockJoinOnStart}
                  onChange={(v) => onChangeSettings({ lockJoinOnStart: v })}
                />
              </div>
            </div>
          )}

          {category === "appearance" && (
            <QuizAppearanceSettings
              settings={settings}
              title={title}
              onChangeSettings={onChangeSettings}
            />
          )}

          {category === "podium" && (
            <QuizPodiumSettingsPanel
              setShowPodiumPreview={setShowPodiumPreview}
              showPodiumPreview={showPodiumPreview}
              podiumConfig={podiumConfig}
              settings={settings}
              updatePodium={updatePodium}
            />
          )}
        </div>
      </div>
    </div>
  );
}
