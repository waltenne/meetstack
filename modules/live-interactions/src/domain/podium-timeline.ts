import type {
  QuizLeaderboardEntryV2,
  QuizPodiumPhase,
  QuizPodiumRevealMode,
} from "@meetstack/contracts";

export interface PodiumPhaseSegment {
  phase: QuizPodiumPhase;
  startMs: number;
  endMs: number;
}

export interface PodiumTimelineEvaluation {
  phase: QuizPodiumPhase;
  phaseProgress: number;
  revealedRanks: number[];
  nextTransitionAtMs: number | null;
  ceremonyCompleted: boolean;
}

export function computeAvailablePodiumRanks(
  leaderboard: readonly QuizLeaderboardEntryV2[],
): number[] {
  const ranks = new Set<number>();
  for (const entry of leaderboard) {
    if (entry.rank >= 1 && entry.rank <= 3) {
      ranks.add(entry.rank);
    }
  }
  return [...ranks].sort((a, b) => a - b);
}

export function getRevealedRanksForPhase(
  phase: QuizPodiumPhase,
  availableRanks: readonly number[],
): number[] {
  const has = (r: number) => availableRanks.includes(r);
  switch (phase) {
    case "idle":
    case "intro":
      return [];
    case "bronze":
      return has(3) ? [3] : [];
    case "silver":
    case "champion_suspense":
      return [2, 3].filter(has);
    case "champion":
    case "finale":
    case "celebration_idle":
      return [...availableRanks];
  }
}

export function getPodiumPhaseSchedule(
  durationMs: number,
  availableRanks: readonly number[],
  revealMode: QuizPodiumRevealMode = "auto",
): PodiumPhaseSegment[] {
  if (availableRanks.length === 0) {
    return [
      { phase: "intro", startMs: 0, endMs: Math.round(durationMs * 0.2) },
      {
        phase: "celebration_idle",
        startMs: Math.round(durationMs * 0.2),
        endMs: durationMs,
      },
    ];
  }

  if (revealMode === "simultaneous") {
    const introEnd = Math.round(durationMs * 0.25);
    return [
      { phase: "intro", startMs: 0, endMs: introEnd },
      { phase: "finale", startMs: introEnd, endMs: durationMs },
    ];
  }

  const has3 = availableRanks.includes(3);
  const has2 = availableRanks.includes(2);
  const has1 = availableRanks.includes(1);

  const weights: Array<{ phase: QuizPodiumPhase; weight: number }> = [
    { phase: "intro", weight: 3 },
  ];
  if (has3) weights.push({ phase: "bronze", weight: 4 });
  if (has2) weights.push({ phase: "silver", weight: 4 });
  if (has1) {
    weights.push({ phase: "champion_suspense", weight: 2 });
    weights.push({ phase: "champion", weight: 3 });
  }
  weights.push({ phase: "finale", weight: 4 });

  const totalWeight = weights.reduce((acc, w) => acc + w.weight, 0);
  const segments: PodiumPhaseSegment[] = [];
  let cursor = 0;

  for (let i = 0; i < weights.length; i++) {
    const item = weights[i]!;
    const segDuration =
      i === weights.length - 1
        ? durationMs - cursor
        : Math.round((item.weight / totalWeight) * durationMs);
    segments.push({
      phase: item.phase,
      startMs: cursor,
      endMs: cursor + segDuration,
    });
    cursor += segDuration;
  }

  return segments;
}

export function evaluatePodiumAtElapsed(
  elapsedMs: number,
  durationMs: number,
  availableRanks: readonly number[],
  revealMode: QuizPodiumRevealMode = "auto",
): PodiumTimelineEvaluation {
  const safeElapsed = Math.max(0, elapsedMs);
  if (availableRanks.length === 0) {
    return {
      phase: "celebration_idle",
      phaseProgress: 1,
      revealedRanks: [],
      nextTransitionAtMs: null,
      ceremonyCompleted: true,
    };
  }

  const schedule = getPodiumPhaseSchedule(
    durationMs,
    availableRanks,
    revealMode,
  );
  for (const seg of schedule) {
    if (safeElapsed < seg.endMs) {
      const span = Math.max(1, seg.endMs - seg.startMs);
      const progress = Math.max(
        0,
        Math.min(1, (safeElapsed - seg.startMs) / span),
      );
      return {
        phase: seg.phase,
        phaseProgress: progress,
        revealedRanks: getRevealedRanksForPhase(seg.phase, availableRanks),
        nextTransitionAtMs: seg.endMs,
        ceremonyCompleted: false,
      };
    }
  }

  return {
    phase: "celebration_idle",
    phaseProgress: 1,
    revealedRanks: [...availableRanks],
    nextTransitionAtMs: null,
    ceremonyCompleted: true,
  };
}

export function getNextManualPhase(
  currentPhase: QuizPodiumPhase,
  availableRanks: readonly number[],
): QuizPodiumPhase {
  const has3 = availableRanks.includes(3);
  const has2 = availableRanks.includes(2);
  const has1 = availableRanks.includes(1);

  const ordered: QuizPodiumPhase[] = ["idle", "intro"];
  if (has3) ordered.push("bronze");
  if (has2) ordered.push("silver");
  if (has1) {
    ordered.push("champion_suspense", "champion");
  }
  ordered.push("finale", "celebration_idle");

  const idx = ordered.indexOf(currentPhase);
  if (idx === -1 || idx >= ordered.length - 1) return "celebration_idle";
  return ordered[idx + 1]!;
}
