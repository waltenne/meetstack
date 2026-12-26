import { Select } from "@meetstack/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Sliders,
  Timer,
  Trophy,
  Users,
  Palette,
  GitBranch,
  Sparkles,
  Play,
} from "lucide-react";
import type { QuizPodiumSettings, QuizSettings } from "@meetstack/contracts";
import { CinematicPodium } from "./podium/CinematicPodium.js";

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

const PREVIEW_WINNERS = [
  {
    participantId: "preview-1",
    displayName: "Ana Silva",
    score: 2850,
    rank: 1,
    correctCount: 5,
    totalCorrectTimeMs: 12000,
    previousRank: 2,
    rankDelta: 1,
  },
  {
    participantId: "preview-2",
    displayName: "Lucas Mendes",
    score: 2490,
    rank: 2,
    correctCount: 4,
    totalCorrectTimeMs: 14500,
    previousRank: 1,
    rankDelta: -1,
  },
  {
    participantId: "preview-3",
    displayName: "Mariana Costa",
    score: 2120,
    rank: 3,
    correctCount: 4,
    totalCorrectTimeMs: 16800,
    previousRank: 3,
    rankDelta: 0,
  },
];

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

function SettingSwitch({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-border/60 last:border-b-0">
      <div className="space-y-0.5">
        <div className="text-sm font-medium text-foreground">{label}</div>
        <div className="text-xs text-muted-foreground">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-ring ${
          checked ? "bg-primary" : "bg-muted"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-background shadow transition-transform ${
            checked ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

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
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`inline-flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors text-left ${
                  active
                    ? "bg-card text-foreground border border-border shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{t(cat.labelKey, cat.fallbackLabel)}</span>
              </button>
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
                  <input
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
                  <input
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
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) =>
                    onChangeMeta({ description: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  {t(
                    "quiz:settings.instructionsLabel",
                    "Instruções na sala de espera",
                  )}
                </label>
                <textarea
                  rows={2}
                  value={settings.instructions ?? ""}
                  onChange={(e) =>
                    onChangeSettings({ instructions: e.target.value })
                  }
                  placeholder={t(
                    "quiz:settings.instructionsPlaceholder",
                    "Ex: Responda rápido para ganhar bônus de velocidade!",
                  )}
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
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
                  <input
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
                  <input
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
                  <input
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
                  <input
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
                <input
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
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  {t(
                    "quiz:settings.appearanceTitle",
                    "Experiência ao vivo: Visual, Motion e Áudio",
                  )}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "quiz:settings.appearanceDesc",
                    "Personalize tema visual, animações, confetes e trilha sonora exclusiva do telão.",
                  )}
                </p>
              </div>

              {/* Live Visual Preview */}
              <div
                className="rounded-xl border border-border p-4 transition-colors"
                style={{
                  background:
                    settings.visualTheme === "arcade"
                      ? "linear-gradient(135deg, #1b1136 0%, #2d1457 100%)"
                      : settings.visualTheme === "gameshow"
                        ? "linear-gradient(135deg, #0b1936 0%, #102a5c 100%)"
                        : settings.visualTheme === "cozy"
                          ? "linear-gradient(135deg, #27221d 0%, #3a3128 100%)"
                          : settings.theme === "light"
                            ? "#f8fafc"
                            : "#0f172a",
                  color:
                    settings.visualTheme === "classic" &&
                    settings.theme === "light"
                      ? "#0f172a"
                      : "#f8fafc",
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs opacity-80">
                  <span className="font-semibold uppercase tracking-wider">
                    {t("quiz:settings.livePreview", "Preview do Telão")} ·{" "}
                    {settings.visualTheme ?? "classic"}
                  </span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                    style={{
                      backgroundColor: settings.accentColor ?? "#356C58",
                    }}
                  >
                    {settings.motionIntensity ?? "standard"}
                  </span>
                </div>
                <p className="mt-2 text-base font-bold">
                  {title || "Exemplo de pergunta ao vivo"}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-medium">
                  <div className="rounded-lg bg-rose-500/85 px-3 py-1.5 text-white">
                    ▲ Alternativa A
                  </div>
                  <div className="rounded-lg bg-sky-500/85 px-3 py-1.5 text-white">
                    ◆ Alternativa B
                  </div>
                  <div className="rounded-lg bg-amber-500/85 px-3 py-1.5 text-white">
                    ● Alternativa C
                  </div>
                  <div className="rounded-lg bg-emerald-500/85 px-3 py-1.5 text-white">
                    ■ Alternativa D
                  </div>
                </div>
              </div>

              {/* Visual Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:settings.visualThemeLabel", "Tema visual do quiz")}
                  </label>
                  <Select
                    value={settings.visualTheme ?? "classic"}
                    onChange={(e) =>
                      onChangeSettings({
                        visualTheme: e.target
                          .value as QuizSettings["visualTheme"],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <option value="classic">MeetStack Classic (Padrão)</option>
                    <option value="arcade">Arcade</option>
                    <option value="gameshow">Game Show</option>
                    <option value="cozy">Cozy</option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:settings.themeLabel", "Modo claro / escuro")}
                  </label>
                  <Select
                    value={settings.theme}
                    onChange={(e) =>
                      onChangeSettings({
                        theme: e.target.value as QuizSettings["theme"],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <option value="dark">
                      {t("quiz:settings.themeDark", "Escuro (Padrão)")}
                    </option>
                    <option value="light">
                      {t("quiz:settings.themeLight", "Claro")}
                    </option>
                    <option value="system">
                      {t("quiz:settings.themeSystem", "Sistema")}
                    </option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:settings.accentColorLabel", "Cor de destaque")}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.accentColor ?? "#356C58"}
                      onChange={(e) =>
                        onChangeSettings({ accentColor: e.target.value })
                      }
                      className="h-9 w-12 cursor-pointer rounded-md border border-border bg-background p-1"
                    />
                    <input
                      type="text"
                      value={settings.accentColor ?? "#356C58"}
                      onChange={(e) =>
                        onChangeSettings({ accentColor: e.target.value })
                      }
                      className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t(
                      "quiz:settings.motionIntensityLabel",
                      "Intensidade das animações",
                    )}
                  </label>
                  <Select
                    value={settings.motionIntensity ?? "standard"}
                    onChange={(e) =>
                      onChangeSettings({
                        motionIntensity: e.target
                          .value as QuizSettings["motionIntensity"],
                        reducedMotion: e.target.value === "reduced",
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <option value="reduced">
                      {t("quiz:settings.motionReduced", "Reduzido (acessível)")}
                    </option>
                    <option value="standard">
                      {t("quiz:settings.motionStandard", "Padrão")}
                    </option>
                    <option value="enhanced">
                      {t("quiz:settings.motionEnhanced", "Expressivo")}
                    </option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t(
                      "quiz:settings.preparationSecondsLabel",
                      "Tempo de preparação (segundos)",
                    )}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={settings.preparationSeconds ?? 3}
                    onChange={(e) =>
                      onChangeSettings({
                        preparationSeconds: Math.max(
                          0,
                          Math.min(15, Number(e.target.value) || 0),
                        ),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="pt-1">
                <SettingSwitch
                  label={t(
                    "quiz:settings.showProgressLabel",
                    "Exibir indicador de progresso",
                  )}
                  description={t(
                    "quiz:settings.showProgressDesc",
                    "Mostra a barra e contagem da pergunta atual no telão.",
                  )}
                  checked={settings.showProgress ?? true}
                  onChange={(v) => onChangeSettings({ showProgress: v })}
                />
                <SettingSwitch
                  label={t(
                    "quiz:settings.showExplanationAfterAnswerLabel",
                    "Exibir explicação após resposta",
                  )}
                  description={t(
                    "quiz:settings.showExplanationAfterAnswerDesc",
                    "Apresenta o comentário explicativo na fase de revelação.",
                  )}
                  checked={settings.showExplanationAfterAnswer ?? true}
                  onChange={(v) =>
                    onChangeSettings({ showExplanationAfterAnswer: v })
                  }
                />
                <SettingSwitch
                  label={t(
                    "quiz:settings.enableConfettiLabel",
                    "Exibir confetes no pódio",
                  )}
                  description={t(
                    "quiz:settings.enableConfettiDesc",
                    "Celebração visual ao anunciar o pódio final.",
                  )}
                  checked={settings.enableConfetti ?? true}
                  onChange={(v) => onChangeSettings({ enableConfetti: v })}
                />
                <SettingSwitch
                  label={t(
                    "quiz:settings.showImagesLabel",
                    "Exibir imagens nas perguntas",
                  )}
                  description={t(
                    "quiz:settings.showImagesDesc",
                    "Mostra mídias anexadas no telão e no celular.",
                  )}
                  checked={settings.showImages}
                  onChange={(v) => onChangeSettings({ showImages: v })}
                />
                <SettingSwitch
                  label={t(
                    "quiz:settings.reducedMotionLabel",
                    "Movimento reduzido (acessibilidade)",
                  )}
                  description={t(
                    "quiz:settings.reducedMotionDesc",
                    "Desativa animações intensas para conforto visual.",
                  )}
                  checked={settings.reducedMotion}
                  onChange={(v) =>
                    onChangeSettings({
                      reducedMotion: v,
                      motionIntensity: v ? "reduced" : "standard",
                    })
                  }
                />
              </div>

              {/* Stage Audio Settings */}
              <div className="border-t border-border pt-5 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    {t(
                      "quiz:settings.audioTitle",
                      "Áudio exclusivo do Telão (Local-First)",
                    )}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "quiz:settings.audioDesc",
                      "Reproduzido somente no telão público, nunca no console do host ou celular do participante.",
                    )}
                  </p>
                </div>

                <SettingSwitch
                  label={t(
                    "quiz:settings.audioEnabledLabel",
                    "Habilitar áudio do telão",
                  )}
                  description={t(
                    "quiz:settings.audioEnabledDesc",
                    "Ativa trilha ambiente e efeitos sonoros na apresentação.",
                  )}
                  checked={settings.audio?.enabled ?? false}
                  onChange={(v) =>
                    onChangeSettings({
                      enableSoundEffects: v,
                      audio: {
                        ...(settings.audio ?? {
                          enabled: false,
                          soundTheme: "classic",
                          backgroundMusic: true,
                          soundEffects: true,
                          musicVolume: 0.5,
                          effectsVolume: 0.8,
                          lobbyMusic: true,
                          questionMusic: true,
                          countdownEffect: true,
                          celebrationMusic: true,
                        }),
                        enabled: v,
                      },
                    })
                  }
                />

                {(settings.audio?.enabled ?? false) && (
                  <div className="space-y-4 pl-1">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-foreground">
                          {t("quiz:settings.soundThemeLabel", "Tema sonoro")}
                        </label>
                        <Select
                          value={settings.audio?.soundTheme ?? "classic"}
                          onChange={(e) =>
                            onChangeSettings({
                              audio: {
                                ...settings.audio,
                                soundTheme: e.target
                                  .value as QuizSettings["audio"]["soundTheme"],
                              },
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                        >
                          <option value="classic">MeetStack Classic</option>
                          <option value="arcade">Arcade</option>
                          <option value="gameshow">Game Show</option>
                          <option value="cozy">Cozy</option>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-foreground">
                          {t(
                            "quiz:settings.musicVolumeLabel",
                            "Volume da música",
                          )}
                          :{" "}
                          {Math.round(
                            (settings.audio?.musicVolume ?? 0.5) * 100,
                          )}
                          %
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(
                            (settings.audio?.musicVolume ?? 0.5) * 100,
                          )}
                          onChange={(e) =>
                            onChangeSettings({
                              audio: {
                                ...settings.audio,
                                musicVolume: Number(e.target.value) / 100,
                              },
                            })
                          }
                          className="w-full"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-foreground">
                          {t(
                            "quiz:settings.effectsVolumeLabel",
                            "Volume dos efeitos",
                          )}
                          :{" "}
                          {Math.round(
                            (settings.audio?.effectsVolume ?? 0.8) * 100,
                          )}
                          %
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(
                            (settings.audio?.effectsVolume ?? 0.8) * 100,
                          )}
                          onChange={(e) =>
                            onChangeSettings({
                              audio: {
                                ...settings.audio,
                                effectsVolume: Number(e.target.value) / 100,
                              },
                            })
                          }
                          className="w-full"
                        />
                      </div>
                    </div>

                    <SettingSwitch
                      label={t(
                        "quiz:settings.lobbyMusicLabel",
                        "Música no lobby",
                      )}
                      description={t(
                        "quiz:settings.lobbyMusicDesc",
                        "Trilha ambiente enquanto participantes entram.",
                      )}
                      checked={settings.audio?.lobbyMusic ?? true}
                      onChange={(v) =>
                        onChangeSettings({
                          audio: { ...settings.audio, lobbyMusic: v },
                        })
                      }
                    />
                    <SettingSwitch
                      label={t(
                        "quiz:settings.questionMusicLabel",
                        "Música durante perguntas",
                      )}
                      description={t(
                        "quiz:settings.questionMusicDesc",
                        "Loop instrumental rítmico enquanto o cronômetro corre.",
                      )}
                      checked={settings.audio?.questionMusic ?? true}
                      onChange={(v) =>
                        onChangeSettings({
                          audio: { ...settings.audio, questionMusic: v },
                        })
                      }
                    />
                    <SettingSwitch
                      label={t(
                        "quiz:settings.countdownEffectLabel",
                        "Efeito de contagem regressiva",
                      )}
                      description={t(
                        "quiz:settings.countdownEffectDesc",
                        "Pulsos sonoros na preparação e nos segundos finais.",
                      )}
                      checked={settings.audio?.countdownEffect ?? true}
                      onChange={(v) =>
                        onChangeSettings({
                          audio: { ...settings.audio, countdownEffect: v },
                        })
                      }
                    />
                    <SettingSwitch
                      label={t(
                        "quiz:settings.celebrationMusicLabel",
                        "Música de celebração",
                      )}
                      description={t(
                        "quiz:settings.celebrationMusicDesc",
                        "Fanfarra e trilha comemorativa no pódio final.",
                      )}
                      checked={settings.audio?.celebrationMusic ?? true}
                      onChange={(v) =>
                        onChangeSettings({
                          audio: { ...settings.audio, celebrationMusic: v },
                        })
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {category === "podium" && (
            <div className="space-y-5" data-testid="quiz-podium-settings">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    {t("quiz:podium.title", "Pódio Cinematográfico 3D")}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "quiz:podium.settingsDesc",
                      "Configure a cerimônia 3D de encerramento exibida no telão (Three.js com fallback 2D automático).",
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPodiumPreview((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  {showPodiumPreview
                    ? t("quiz:podium.hidePreview", "Ocultar Prévia 3D")
                    : t("quiz:podium.previewTitle", "Prévia 3D Isolada")}
                </button>
              </div>

              {showPodiumPreview && (
                <div className="space-y-2">
                  <div className="relative w-full h-[360px] rounded-2xl overflow-hidden border border-border bg-black">
                    <CinematicPodium
                      phase="finale"
                      revealedRanks={[3, 2, 1]}
                      availableRanks={[3, 2, 1]}
                      podium={PREVIEW_WINNERS}
                      totalParticipants={3}
                      settings={podiumConfig}
                      accentColor={settings.accentColor}
                      reducedMotion={settings.motionIntensity === "reduced"}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {t(
                      "quiz:podium.previewDisclaimer",
                      "Prévia isolada com participantes fictícios. Não altera sessões reais nem histórico.",
                    )}
                  </p>
                </div>
              )}

              <SettingSwitch
                label={t(
                  "quiz:podium.enableLabel",
                  "Ativar Pódio Cinematográfico 3D",
                )}
                description={t(
                  "quiz:podium.enableDesc",
                  "Exibe a arena 3D com revelação progressiva ao finalizar o quiz.",
                )}
                checked={podiumConfig.enabled}
                onChange={(enabled) => updatePodium({ enabled })}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:podium.styleLabel", "Estilo visual do pódio")}
                  </label>
                  <Select
                    value={podiumConfig.style}
                    onChange={(e) =>
                      updatePodium({
                        style: e.target.value as QuizPodiumSettings["style"],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <option value="awards">
                      {t(
                        "quiz:podium.styleAwards",
                        "Cinematic Awards (Padrão)",
                      )}
                    </option>
                    <option value="neon">
                      {t("quiz:podium.styleNeon", "Neon Arena")}
                    </option>
                    <option value="arcade">
                      {t("quiz:podium.styleArcade", "Retro Arcade")}
                    </option>
                    <option value="classic">
                      {t("quiz:podium.styleClassic", "MeetStack Classic")}
                    </option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:podium.durationLabel", "Duração da cerimônia")}
                  </label>
                  <Select
                    value={String(podiumConfig.durationSeconds)}
                    onChange={(e) =>
                      updatePodium({
                        durationSeconds: Number(e.target.value) as 10 | 20 | 30,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <option value="10">10s — Rápida</option>
                    <option value="20">20s — Cinematográfica (Padrão)</option>
                    <option value="30">30s — Evento / Palco</option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:podium.revealModeLabel", "Modo de revelação")}
                  </label>
                  <Select
                    value={podiumConfig.reveal}
                    onChange={(e) =>
                      updatePodium({
                        reveal: e.target.value as QuizPodiumSettings["reveal"],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <option value="auto">
                      Automático (Timeline autoritativa)
                    </option>
                    <option value="manual">
                      Manual (Controlado pelo Host)
                    </option>
                    <option value="simultaneous">
                      {t(
                        "quiz:podium.revealSimultaneous",
                        "Simultânea (Todos juntos)",
                      )}
                    </option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("quiz:podium.qualityLabel", "Qualidade gráfica WebGL")}
                  </label>
                  <Select
                    value={podiumConfig.quality}
                    onChange={(e) =>
                      updatePodium({
                        quality: e.target
                          .value as QuizPodiumSettings["quality"],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <option value="auto">Automática (Adaptativa)</option>
                    <option value="low">Leve (Máxima fluidez)</option>
                    <option value="medium">Balanceada</option>
                    <option value="high">Alta (Palco dedicado)</option>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  {t(
                    "quiz:podium.effectsIntensityLabel",
                    "Intensidade de efeitos",
                  )}
                </label>
                <Select
                  value={podiumConfig.effectsIntensity}
                  onChange={(e) =>
                    updatePodium({
                      effectsIntensity: e.target
                        .value as QuizPodiumSettings["effectsIntensity"],
                    })
                  }
                  className="w-full sm:w-64 px-3 py-2 rounded-lg bg-background border border-border text-sm"
                >
                  <option value="low">Reduzida</option>
                  <option value="medium">Normal</option>
                  <option value="high">Alta</option>
                </Select>
              </div>

              <div className="pt-2">
                <SettingSwitch
                  label={t(
                    "quiz:podium.cameraLabel",
                    "Movimento de câmera cinematográfico",
                  )}
                  description={t(
                    "quiz:podium.cameraDesc",
                    "Enquadramento dinâmico acompanhando cada revelação no pódio.",
                  )}
                  checked={podiumConfig.camera}
                  onChange={(camera) => updatePodium({ camera })}
                />
                <SettingSwitch
                  label={t("quiz:podium.trophyLabel", "Troféu 3D do Campeão")}
                  description={t(
                    "quiz:podium.trophyDesc",
                    "Exibe o troféu metálico 3D do MeetStack acima do 1º lugar.",
                  )}
                  checked={podiumConfig.trophy}
                  onChange={(trophy) => updatePodium({ trophy })}
                />
                <SettingSwitch
                  label={t("quiz:podium.particlesLabel", "Partículas de arena")}
                  description={t(
                    "quiz:podium.particlesDesc",
                    "Faíscas e luzes flutuantes no ambiente 3D.",
                  )}
                  checked={podiumConfig.particles}
                  onChange={(particles) => updatePodium({ particles })}
                />
                <SettingSwitch
                  label={t(
                    "quiz:podium.confettiLabel",
                    "Confetes 3D na celebração",
                  )}
                  description={t(
                    "quiz:podium.confettiDesc",
                    "Explosão de confetes 3D quando o campeão é revelado.",
                  )}
                  checked={podiumConfig.confetti}
                  onChange={(confetti) => updatePodium({ confetti })}
                />
                <SettingSwitch
                  label={t(
                    "quiz:podium.soundLabel",
                    "Trilha e fanfarra do pódio (apenas Stage)",
                  )}
                  description={t(
                    "quiz:podium.soundDesc",
                    "Coreografia sonora exclusiva do telão sincronizada às revelações.",
                  )}
                  checked={podiumConfig.sound}
                  onChange={(sound) => updatePodium({ sound })}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
