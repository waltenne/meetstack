import type { QuizPodiumSettings, QuizSettings } from "@meetstack/contracts";
import { Button, Select } from "@meetstack/ui";
import { Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CinematicPodium } from "./podium/CinematicPodium.js";
import { SettingSwitch } from "./SettingSwitch.js";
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

export function QuizPodiumSettingsPanel({
  setShowPodiumPreview,
  showPodiumPreview,
  podiumConfig,
  settings,
  updatePodium,
}: {
  setShowPodiumPreview: React.Dispatch<React.SetStateAction<boolean>>;
  showPodiumPreview: boolean;
  podiumConfig: QuizPodiumSettings;
  settings: QuizSettings;
  updatePodium: (patch: Partial<QuizPodiumSettings>) => void;
}) {
  const { t } = useTranslation(["quiz", "common"]);
  return (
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
        <Button
          variant="primary"
          type="button"
          onClick={() => setShowPodiumPreview((prev) => !prev)}
          className="h-auto items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold hover:opacity-90 shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          {showPodiumPreview
            ? t("quiz:podium.hidePreview", "Ocultar Prévia 3D")
            : t("quiz:podium.previewTitle", "Prévia 3D Isolada")}
        </Button>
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
        label={t("quiz:podium.enableLabel", "Ativar Pódio Cinematográfico 3D")}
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
              {t("quiz:podium.styleAwards", "Cinematic Awards (Padrão)")}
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
            <option value="auto">Automático (Timeline autoritativa)</option>
            <option value="manual">Manual (Controlado pelo Host)</option>
            <option value="simultaneous">
              {t("quiz:podium.revealSimultaneous", "Simultânea (Todos juntos)")}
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
                quality: e.target.value as QuizPodiumSettings["quality"],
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
          {t("quiz:podium.effectsIntensityLabel", "Intensidade de efeitos")}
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
          label={t("quiz:podium.confettiLabel", "Confetes 3D na celebração")}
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
  );
}
