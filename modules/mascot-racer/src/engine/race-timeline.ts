import type { RaceSessionStatus } from "@meetstack/contracts";

export type VisualTimelinePhase =
  | "LOBBY"
  | "PREPARING"
  | "COUNTDOWN"
  | "RACING"
  | "FINAL_STRETCH"
  | "FINISHING"
  | "REVEALING"
  | "RESULTS";

export interface TimelineSnapshot {
  phase: VisualTimelinePhase;
  tNorm: number;
  countdownSeconds: number;
}

export function computeTimelineSnapshot(
  status: RaceSessionStatus,
  raceStartedAt: string | null,
  countdownEndsAt: string | null,
  durationSeconds: number,
  nowMs: number = Date.now(),
): TimelineSnapshot {
  if (status === "lobby") {
    return { phase: "LOBBY", tNorm: 0, countdownSeconds: 0 };
  }
  if (status === "locked") {
    return { phase: "PREPARING", tNorm: 0, countdownSeconds: 0 };
  }
  if (status === "countdown") {
    const endMs = countdownEndsAt ? new Date(countdownEndsAt).getTime() : nowMs;
    const sec = Math.max(1, Math.ceil((endMs - nowMs) / 1000));
    return { phase: "COUNTDOWN", tNorm: 0, countdownSeconds: sec };
  }
  if (status === "revealed" || status === "finished") {
    return { phase: "RESULTS", tNorm: 1, countdownSeconds: 0 };
  }

  const startMs = raceStartedAt ? new Date(raceStartedAt).getTime() : nowMs;
  const totalMs = Math.max(1000, durationSeconds * 1000);
  const tNorm = Math.max(0, Math.min(1, (nowMs - startMs) / totalMs));

  if (tNorm >= 0.94) {
    return { phase: "FINISHING", tNorm, countdownSeconds: 0 };
  }
  if (tNorm >= 0.72) {
    return { phase: "FINAL_STRETCH", tNorm, countdownSeconds: 0 };
  }
  return { phase: "RACING", tNorm, countdownSeconds: 0 };
}

export function interpolateRacerProgress(
  profile: number[],
  tNorm: number,
): number {
  if (tNorm <= 0) return 0;
  const segs = profile.length > 0 ? profile : [1, 1, 1, 1];
  const isWinner = (segs[segs.length - 1] ?? 1) >= 1.1;

  if (tNorm >= 1) {
    return isWinner
      ? 1
      : Math.min(0.94, (segs[segs.length - 1] ?? 0.92) * 0.95);
  }

  const scaled = tNorm * segs.length;
  const idx = Math.min(segs.length - 1, Math.floor(scaled));
  const avg = segs.slice(0, idx + 1).reduce((acc, v) => acc + v, 0) / (idx + 1);
  const raw = tNorm * avg;
  return isWinner ? Math.min(1, raw * 1.02) : Math.min(0.93, raw * 0.91);
}
