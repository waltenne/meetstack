import type { QuizSettings } from "@meetstack/contracts";
import { Input, Select } from "@meetstack/ui";
import { useTranslation } from "react-i18next";
import { SettingSwitch } from "./SettingSwitch.js";
export function QuizAppearanceSettings({
  settings,
  title,
  onChangeSettings,
}: {
  settings: QuizSettings;
  title: string;
  onChangeSettings: (patch: Partial<QuizSettings>) => void;
}) {
  const { t } = useTranslation(["quiz", "common"]);
  return (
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
            settings.visualTheme === "classic" && settings.theme === "light"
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
                visualTheme: e.target.value as QuizSettings["visualTheme"],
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
            <Input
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
          <Input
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
          onChange={(v) => onChangeSettings({ showExplanationAfterAnswer: v })}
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
                  {t("quiz:settings.musicVolumeLabel", "Volume da música")}:{" "}
                  {Math.round((settings.audio?.musicVolume ?? 0.5) * 100)}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round((settings.audio?.musicVolume ?? 0.5) * 100)}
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
                  {t("quiz:settings.effectsVolumeLabel", "Volume dos efeitos")}:{" "}
                  {Math.round((settings.audio?.effectsVolume ?? 0.8) * 100)}%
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
              label={t("quiz:settings.lobbyMusicLabel", "Música no lobby")}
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
  );
}
