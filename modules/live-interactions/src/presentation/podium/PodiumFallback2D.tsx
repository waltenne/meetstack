import { useTranslation } from "react-i18next";
import { Award, Crown, Medal, Sparkles, Trophy } from "lucide-react";
import type {
  QuizLeaderboardEntryV2,
  QuizPodiumPhase,
  QuizPodiumStyle,
} from "@meetstack/contracts";
import { resolvePodiumThemePreset } from "./podium-theme-presets.js";

export interface PodiumFallback2DProps {
  phase: QuizPodiumPhase;
  style: QuizPodiumStyle;
  accentColor?: string;
  podium: readonly QuizLeaderboardEntryV2[];
  revealedRanks: readonly number[];
  totalParticipants: number;
  reducedMotion?: boolean;
  reason?: string;
}

export function PodiumFallback2D({
  phase,
  style,
  accentColor,
  podium,
  revealedRanks,
  totalParticipants,
  reducedMotion = false,
  reason,
}: PodiumFallback2DProps) {
  const { t } = useTranslation(["quiz"]);
  const preset = resolvePodiumThemePreset(style, accentColor);

  const slots: Array<{
    rank: 1 | 2 | 3;
    entries: QuizLeaderboardEntryV2[];
    heightClass: string;
    orderClass: string;
    ringClass: string;
  }> = [
    {
      rank: 2,
      entries: podium.filter((e) => e.rank === 2),
      heightClass: "min-h-[190px]",
      orderClass: "sm:order-1",
      ringClass: "border-slate-300/60 bg-slate-400/15",
    },
    {
      rank: 1,
      entries: podium.filter((e) => e.rank === 1),
      heightClass: "min-h-[250px]",
      orderClass: "sm:order-2",
      ringClass: "border-amber-400/80 bg-amber-500/20 shadow-2xl",
    },
    {
      rank: 3,
      entries: podium.filter((e) => e.rank === 3),
      heightClass: "min-h-[155px]",
      orderClass: "sm:order-3",
      ringClass: "border-amber-700/70 bg-amber-700/15",
    },
  ];

  const visibleSlots = slots.filter((s) => s.entries.length > 0);

  return (
    <div
      data-testid="cinematic-podium-fallback-2d"
      style={{
        background: `radial-gradient(circle at 50% 25%, ${preset.titleAccent}22 0%, #060916 70%)`,
      }}
      className="relative w-full min-h-[460px] sm:min-h-[540px] rounded-3xl border border-white/15 p-6 sm:p-10 flex flex-col justify-between overflow-hidden"
    >
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 text-xs sm:text-sm font-bold uppercase tracking-widest">
          <Sparkles className="w-4 h-4" style={{ color: preset.titleAccent }} />
          <span>
            {phase === "intro" || phase === "idle"
              ? t("quiz:podium.introBanner", "E os vencedores são...")
              : phase === "champion_suspense"
                ? t("quiz:podium.championSuspense", "E o grande campeão é...")
                : phase === "champion"
                  ? t("quiz:podium.championBanner", "Temos um campeão!")
                  : t("quiz:podium.congratsBanner", "Pódio Final")}
          </span>
        </div>
        {reason && (
          <p className="text-[11px] opacity-55">Modo 2D otimizado ({reason})</p>
        )}
      </div>

      {totalParticipants === 0 ? (
        <div className="my-auto text-center space-y-2 py-8">
          <Award className="w-12 h-12 text-amber-400 mx-auto" />
          <p className="text-xl font-bold text-white">
            {t("quiz:podium.emptySessionTitle", "Quiz encerrado")}
          </p>
          <p className="text-sm text-white/70">
            {t(
              "quiz:podium.emptySessionDesc",
              "Nenhum participante pontuou nesta sessão.",
            )}
          </p>
        </div>
      ) : (
        <div
          className={`my-auto grid gap-5 max-w-4xl w-full mx-auto items-end pt-8 ${
            visibleSlots.length === 1
              ? "grid-cols-1 max-w-sm"
              : visibleSlots.length === 2
                ? "grid-cols-1 sm:grid-cols-2 max-w-2xl"
                : "grid-cols-1 sm:grid-cols-3"
          }`}
        >
          {visibleSlots.map((slot) => {
            const revealed = revealedRanks.includes(slot.rank);
            if (!revealed) {
              return (
                <div
                  key={slot.rank}
                  className={`${slot.orderClass} ${slot.heightClass} rounded-3xl border border-dashed border-white/15 bg-white/5 flex flex-col items-center justify-center p-5 opacity-45`}
                >
                  <span className="text-2xl font-black tabular-nums">
                    #{slot.rank}
                  </span>
                  <span className="text-xs opacity-75 mt-1">Aguardando...</span>
                </div>
              );
            }
            return (
              <div
                key={slot.rank}
                className={`${slot.orderClass} ${slot.heightClass} ${slot.ringClass} rounded-3xl border-2 p-6 text-center flex flex-col justify-center space-y-2 ${reducedMotion ? "" : "quiz-animate-podium"}`}
              >
                <div className="flex justify-center">
                  {slot.rank === 1 ? (
                    <Crown className="w-11 h-11 text-amber-400" />
                  ) : slot.rank === 2 ? (
                    <Trophy className="w-9 h-9 text-slate-200" />
                  ) : (
                    <Medal className="w-9 h-9 text-amber-500" />
                  )}
                </div>
                <div className="text-2xl font-black tabular-nums text-white">
                  #{slot.rank}
                </div>
                <div className="space-y-1">
                  {slot.entries.slice(0, 3).map((e) => (
                    <div
                      key={e.participantId}
                      className="text-xl font-extrabold truncate text-white"
                    >
                      {e.displayName}
                    </div>
                  ))}
                  {slot.entries.length > 3 && (
                    <p className="text-xs opacity-75 text-white">
                      +{slot.entries.length - 3} empatado(s)
                    </p>
                  )}
                </div>
                <div className="text-base font-bold text-amber-300 tabular-nums">
                  {slot.entries[0]!.score.toLocaleString("pt-BR")} pts
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
