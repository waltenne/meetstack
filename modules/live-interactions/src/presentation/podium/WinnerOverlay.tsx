import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Award, Crown, Medal, Sparkles, Trophy } from "lucide-react";
import type {
  QuizLeaderboardEntryV2,
  QuizPodiumPhase,
  QuizPodiumStyle,
} from "@meetstack/contracts";
import { resolvePodiumThemePreset } from "./podium-theme-presets.js";
import type { ProjectedAnchor } from "./podium-scene.js";

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "?";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1)
    return [...parts[0]!].slice(0, 2).join("").toUpperCase();
  return (
    ([...parts[0]!][0] ?? "") + ([...parts[parts.length - 1]!][0] ?? "")
  ).toUpperCase();
}

function AnimatedScore({
  value,
  reducedMotion,
}: {
  value: number;
  reducedMotion: boolean;
}) {
  const [display, setDisplay] = useState(reducedMotion ? value : 0);

  useEffect(() => {
    if (reducedMotion) {
      setDisplay(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 650;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(value * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reducedMotion]);

  return <>{display.toLocaleString("pt-BR")} pts</>;
}

export interface WinnerOverlayProps {
  phase: QuizPodiumPhase;
  style: QuizPodiumStyle;
  accentColor?: string;
  podium: readonly QuizLeaderboardEntryV2[];
  revealedRanks: readonly number[];
  anchors?: readonly ProjectedAnchor[];
  totalParticipants: number;
  reducedMotion: boolean;
}

export function WinnerOverlay({
  phase,
  style,
  accentColor,
  podium,
  revealedRanks,
  anchors,
  totalParticipants,
  reducedMotion,
}: WinnerOverlayProps) {
  const { t } = useTranslation(["quiz"]);
  const preset = resolvePodiumThemePreset(style, accentColor);

  const groupedByRank: Record<1 | 2 | 3, QuizLeaderboardEntryV2[]> = {
    1: podium.filter((e) => e.rank === 1),
    2: podium.filter((e) => e.rank === 2),
    3: podium.filter((e) => e.rank === 3),
  };

  const bannerText =
    phase === "intro" || phase === "idle"
      ? t("quiz:podium.introBanner", "E os vencedores são...")
      : phase === "champion_suspense"
        ? t("quiz:podium.championSuspense", "E o grande campeão é...")
        : phase === "champion"
          ? t("quiz:podium.championBanner", "Temos um campeão!")
          : phase === "finale" || phase === "celebration_idle"
            ? totalParticipants === 0
              ? t(
                  "quiz:podium.noParticipants",
                  "Sessão concluída sem participantes",
                )
              : t("quiz:podium.congratsBanner", "Parabéns aos vencedores!")
            : phase === "bronze"
              ? t("quiz:podium.bronzeBanner", "3º Lugar — Bronze")
              : t("quiz:podium.silverBanner", "2º Lugar — Prata");

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none">
      {/* Top Cinematic Title Banner */}
      <div className="absolute inset-x-0 top-5 flex flex-col items-center gap-1.5 text-center px-4 z-20">
        <span
          className="text-[11px] font-bold uppercase tracking-[0.28em] opacity-75"
          style={{ color: preset.titleAccent }}
        >
          {t("quiz:stage.finalPodium", "Pódio Final")}
        </span>
        <div
          style={{
            backgroundColor: preset.overlayBg,
            borderColor: preset.overlayBorder,
          }}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-full border backdrop-blur-md shadow-xl"
        >
          <Sparkles className="w-4 h-4" style={{ color: preset.titleAccent }} />
          <span
            className="text-sm sm:text-base font-extrabold uppercase tracking-widest"
            style={{ color: preset.titleAccent }}
          >
            {bannerText}
          </span>
        </div>
      </div>

      {/* Projected 3D->2D Winner Cards */}
      {([1, 2, 3] as const).map((rank) => {
        const entries = groupedByRank[rank];
        if (entries.length === 0 || !revealedRanks.includes(rank)) return null;
        const anchor = anchors?.find((a) => a.rank === rank);
        if (anchors && anchor && !anchor.visible) return null;

        const leftPct = anchor
          ? Math.max(15, Math.min(85, anchor.xPct))
          : rank === 1
            ? 50
            : rank === 2
              ? 24
              : 76;
        const topPct = anchor
          ? Math.max(24, Math.min(68, anchor.yPct - (rank === 1 ? 4 : 2)))
          : rank === 1
            ? 28
            : rank === 2
              ? 44
              : 50;

        const medalColor =
          rank === 1
            ? "text-amber-400 border-amber-400/60"
            : rank === 2
              ? "text-slate-200 border-slate-300/60"
              : "text-amber-600 border-amber-600/60";

        return (
          <div
            key={rank}
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: "translate(-50%, -92%)",
              backgroundColor: preset.overlayBg,
              borderColor:
                rank === 1 ? "rgba(251, 191, 36, 0.75)" : preset.overlayBorder,
            }}
            className={`absolute z-10 w-[min(220px,25vw)] rounded-2xl border-2 px-3.5 py-2.5 text-center backdrop-blur-md shadow-2xl quiz-animate-podium ${
              rank === 1 ? "ring-2 ring-amber-400/40" : ""
            }`}
          >
            <div className="flex items-center justify-center gap-2 mb-1.5">
              <span
                className={`inline-flex items-center justify-center w-8 h-8 rounded-full border bg-black/40 font-black text-xs ${medalColor}`}
              >
                {rank === 1 ? (
                  <Crown className="w-4 h-4" />
                ) : rank === 2 ? (
                  <Trophy className="w-4 h-4" />
                ) : (
                  <Medal className="w-4 h-4" />
                )}
              </span>
              <span className="text-xs font-extrabold uppercase tracking-wider opacity-85">
                #{rank}
                {entries.length > 1 ? ` · Empate (${entries.length})` : ""}
              </span>
            </div>

            <div className="space-y-1.5">
              {entries.slice(0, 3).map((entry) => (
                <div
                  key={entry.participantId}
                  className="flex items-center justify-center gap-2 min-w-0"
                >
                  <span className="w-7 h-7 rounded-full bg-white/15 border border-white/25 text-[11px] font-extrabold flex items-center justify-center shrink-0">
                    {getInitials(entry.displayName)}
                  </span>
                  <span className="text-base sm:text-lg font-black text-white truncate">
                    {entry.displayName}
                  </span>
                </div>
              ))}
              {entries.length > 3 && (
                <p className="text-[11px] opacity-75">
                  +{entries.length - 3} empatado(s)
                </p>
              )}
            </div>

            <div className="mt-1.5 flex items-center justify-center gap-3 text-xs sm:text-sm font-bold text-amber-300 tabular-nums">
              <AnimatedScore
                value={entries[0]!.score}
                reducedMotion={reducedMotion}
              />
              <span className="opacity-70 text-white font-medium">
                {entries[0]!.correctCount}✓
              </span>
            </div>
          </div>
        );
      })}

      {/* Zero participants state */}
      {totalParticipants === 0 && (
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <div
            style={{
              backgroundColor: preset.overlayBg,
              borderColor: preset.overlayBorder,
            }}
            className="px-8 py-6 rounded-3xl border backdrop-blur-md text-center space-y-2"
          >
            <Award className="w-10 h-10 mx-auto text-amber-400" />
            <p className="text-xl font-bold text-white">
              {t("quiz:podium.emptySessionTitle", "Quiz encerrado")}
            </p>
            <p className="text-sm text-white/75">
              {t(
                "quiz:podium.emptySessionDesc",
                "Nenhum participante pontuou nesta sessão.",
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
