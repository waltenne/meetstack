import { afterEach, describe, expect, it, vi } from "vitest";
import {
  QuizManagementService,
  QuizSessionService,
  computeAvailablePodiumRanks,
  evaluatePodiumAtElapsed,
  getNextManualPhase,
  getPodiumPhaseSchedule,
  getRevealedRanksForPhase,
} from "../src/server.js";
import {
  PODIUM_THEME_PRESETS,
  resolvePodiumThemePreset,
} from "../src/presentation/podium/podium-theme-presets.js";
import {
  detectWebGLSupport,
  resolveQualityProfile,
  stepDownQualityTier,
} from "../src/presentation/podium/quality-manager.js";
import { QuizPodiumSettingsSchema } from "@meetstack/contracts";
import type {
  QuizLeaderboardEntryV2,
  QuizPodiumQuality,
  QuizPodiumRevealMode,
  QuizPodiumStyle,
} from "@meetstack/contracts";

function makeLeaderboardEntry(
  id: string,
  displayName: string,
  rank: number,
  score: number,
): QuizLeaderboardEntryV2 {
  return {
    participantId: id,
    displayName,
    rank,
    previousRank: null,
    rankDelta: 0,
    score,
    correctCount: 1,
    totalCorrectTimeMs: 1000,
  };
}

function createPublishedQuiz(
  mgmt: QuizManagementService,
  podiumOverrides: {
    enabled?: boolean;
    style?: QuizPodiumStyle;
    durationSeconds?: 10 | 20 | 30;
    reveal?: QuizPodiumRevealMode;
    quality?: QuizPodiumQuality;
  } = {},
) {
  const quiz = mgmt.createQuiz({
    workspaceId: "ws-podium",
    title: "Cinematic Podium Quiz",
    settings: {
      podium: {
        enabled: podiumOverrides.enabled ?? true,
        style: podiumOverrides.style ?? "neon",
        durationSeconds: podiumOverrides.durationSeconds ?? 20,
        camera: true,
        confetti: true,
        particles: true,
        trophy: true,
        sound: true,
        reveal: podiumOverrides.reveal ?? "auto",
        quality: podiumOverrides.quality ?? "auto",
        effectsIntensity: "high",
      },
    },
  });

  mgmt.addQuestion(
    quiz.id,
    {
      type: "single_choice",
      title: "Capital do Brasil?",
      timeLimitSeconds: 20,
      scoringMode: "time_based",
      maxPoints: 1000,
      minPoints: 500,
      options: [
        { id: "o-br", content: "Brasília", position: 0, isCorrect: true },
        { id: "o-rj", content: "Rio", position: 1, isCorrect: false },
      ],
    },
    "ws-podium",
  );

  return mgmt.publishQuiz(quiz.id, "ws-podium");
}

function runSessionWithParticipants(
  participantSpecs: Array<{
    name: string;
    answerOptionId: string;
    delayMs: number;
  }>,
  podiumOverrides: {
    enabled?: boolean;
    style?: QuizPodiumStyle;
    durationSeconds?: 10 | 20 | 30;
    reveal?: QuizPodiumRevealMode;
  } = {},
) {
  let now = 100_000;
  const mgmt = new QuizManagementService(() => now);
  const sessions = new QuizSessionService(mgmt, () => now);
  const quiz = createPublishedQuiz(mgmt, podiumOverrides);
  const created = sessions.createSession(quiz.id, {
    workspaceId: "ws-podium",
  });

  const joined = participantSpecs.map((spec) => {
    const res = sessions.joinByCode(created.joinCode, {
      displayName: spec.name,
    });
    return { ...spec, ...res };
  });

  sessions.startQuiz(created.sessionId, created.hostToken);
  sessions.startQuestion(created.sessionId, created.hostToken);

  const qStart = now;
  for (const p of joined) {
    now = qStart + p.delayMs;
    sessions.submitAnswer(created.sessionId, {
      participantId: p.participantId,
      participantToken: p.participantToken,
      payload: { type: "single_choice", selectedOptionId: p.answerOptionId },
    });
  }

  sessions.revealAnswer(created.sessionId, created.hostToken);
  const finished = sessions.finishSession(created.sessionId, created.hostToken);

  return {
    mgmt,
    sessions,
    created,
    joined,
    finished,
    getNow: () => now,
    advanceNow: (ms: number) => {
      now += ms;
    },
  };
}

describe("Cinematic Podium 3D — Domain Timeline & Session Integration", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("CP-01 & CP-02: consolidates a frozen ranking snapshot and keeps it immutable across replay and skip", () => {
    const ctx = runSessionWithParticipants(
      [
        { name: "Alice", answerOptionId: "o-br", delayMs: 1000 }, // 1st
        { name: "Bruno", answerOptionId: "o-br", delayMs: 4000 }, // 2nd
        { name: "Carla", answerOptionId: "o-br", delayMs: 8000 }, // 3rd
        { name: "Diego", answerOptionId: "o-rj", delayMs: 500 }, // 4th
      ],
      { durationSeconds: 20, reveal: "auto" },
    );

    const initialHost = ctx.sessions.getHostState(
      ctx.created.sessionId,
      ctx.created.hostToken,
    );
    const snapshotBefore = structuredClone(initialHost.privatePodium);
    expect(snapshotBefore.map((e) => [e.displayName, e.rank])).toEqual([
      ["Alice", 1],
      ["Bruno", 2],
      ["Carla", 3],
    ]);

    // Remove rank 1 participant after session finish -> snapshot must stay intact
    // even though removeParticipant changes live participant status/leaderboard eligibility
    const alice = ctx.joined[0]!;
    ctx.sessions.removeParticipant(
      ctx.created.sessionId,
      alice.participantId,
      false,
      ctx.created.hostToken,
    );

    // Advance to completion of the 20s ceremony
    ctx.advanceNow(20_000);
    const completedHost = ctx.sessions.getHostState(
      ctx.created.sessionId,
      ctx.created.hostToken,
    );
    expect(completedHost.privatePodium).toEqual(snapshotBefore);
    expect(completedHost.podium).toEqual(snapshotBefore);

    const afterReplay = ctx.sessions.podiumAction(
      ctx.created.sessionId,
      "replay",
      ctx.created.hostToken,
    );
    expect(afterReplay.privatePodium).toEqual(snapshotBefore);
    expect(afterReplay.podium).toEqual([]);
    expect(afterReplay.podiumState?.revealedRanks).toEqual([]);

    // Step to finale via manual next + skip -> exact same consolidated podium
    ctx.sessions.podiumAction(
      ctx.created.sessionId,
      "next",
      ctx.created.hostToken,
    );
    const afterSkip = ctx.sessions.podiumAction(
      ctx.created.sessionId,
      "skip",
      ctx.created.hostToken,
    );
    expect(afterSkip.podium).toEqual(snapshotBefore);
  });

  it("CP-04..CP-07: schedules 10s, 20s, and 30s ceremonies contiguously and reveals in 3 -> 2 -> 1 order", () => {
    const ranks = [1, 2, 3];

    for (const durationMs of [10_000, 20_000, 30_000]) {
      const schedule = getPodiumPhaseSchedule(durationMs, ranks);
      expect(schedule.map((s) => s.phase)).toEqual([
        "intro",
        "bronze",
        "silver",
        "champion_suspense",
        "champion",
        "finale",
      ]);
      expect(schedule[0]?.startMs).toBe(0);
      expect(schedule[schedule.length - 1]?.endMs).toBe(durationMs);
      for (let i = 0; i < schedule.length - 1; i++) {
        expect(schedule[i]!.endMs).toBe(schedule[i + 1]!.startMs);
      }

      // Check progressive reveal at midpoint of each scheduled segment
      const revealedSequence = schedule.map((seg) => {
        const mid = Math.floor((seg.startMs + seg.endMs) / 2);
        const evalRes = evaluatePodiumAtElapsed(mid, durationMs, ranks);
        return { phase: evalRes.phase, revealed: evalRes.revealedRanks };
      });
      expect(revealedSequence).toEqual([
        { phase: "intro", revealed: [] },
        { phase: "bronze", revealed: [3] },
        { phase: "silver", revealed: [2, 3] },
        { phase: "champion_suspense", revealed: [2, 3] },
        { phase: "champion", revealed: [1, 2, 3] },
        { phase: "finale", revealed: [1, 2, 3] },
      ]);

      const completed = evaluatePodiumAtElapsed(durationMs, durationMs, ranks);
      expect(completed.phase).toBe("celebration_idle");
      expect(completed.ceremonyCompleted).toBe(true);
      expect(completed.revealedRanks).toEqual([1, 2, 3]);
      expect(completed.nextTransitionAtMs).toBeNull();
    }

    // Also verify end-to-end auto progression through QuizSessionService (20s duration)
    const ctx = runSessionWithParticipants(
      [
        { name: "First", answerOptionId: "o-br", delayMs: 500 },
        { name: "Second", answerOptionId: "o-br", delayMs: 2500 },
        { name: "Third", answerOptionId: "o-br", delayMs: 5500 },
      ],
      { durationSeconds: 20, reveal: "auto" },
    );

    const schedule20 = getPodiumPhaseSchedule(20_000, [1, 2, 3]);
    const observedPhases: string[] = [];
    const observedRanks: number[][] = [];

    for (const seg of schedule20) {
      const targetElapsed = Math.floor((seg.startMs + seg.endMs) / 2);
      const currentElapsed =
        ctx.sessions.getPublicState(ctx.created.sessionId).podiumState
          ?.elapsedMs ?? 0;
      ctx.advanceNow(targetElapsed - currentElapsed);
      const pub = ctx.sessions.getPublicState(ctx.created.sessionId);
      observedPhases.push(pub.podiumState!.phase);
      observedRanks.push(pub.podiumState!.revealedRanks);
    }

    expect(observedPhases).toEqual([
      "intro",
      "bronze",
      "silver",
      "champion_suspense",
      "champion",
      "finale",
    ]);
    expect(observedRanks).toEqual([
      [],
      [3],
      [2, 3],
      [2, 3],
      [1, 2, 3],
      [1, 2, 3],
    ]);

    // Advance past end of 20s ceremony -> celebration_idle
    const beforeEnd =
      ctx.sessions.getPublicState(ctx.created.sessionId).podiumState
        ?.elapsedMs ?? 0;
    ctx.advanceNow(20_000 - beforeEnd);
    const done = ctx.sessions.getPublicState(ctx.created.sessionId);
    expect(done.podiumState?.phase).toBe("celebration_idle");
    expect(done.podiumState?.ceremonyCompleted).toBe(true);
  });

  it("CP-08..CP-11: supports manual reveal, pause/resume preserving elapsed time, skip, and replay", () => {
    // CP-08: Manual reveal mode
    const manualCtx = runSessionWithParticipants(
      [
        { name: "P1", answerOptionId: "o-br", delayMs: 500 },
        { name: "P2", answerOptionId: "o-br", delayMs: 2000 },
        { name: "P3", answerOptionId: "o-br", delayMs: 5000 },
      ],
      { durationSeconds: 20, reveal: "manual" },
    );

    expect(manualCtx.finished.podiumState?.phase).toBe("idle");
    expect(manualCtx.finished.podiumState?.revealMode).toBe("manual");
    expect(manualCtx.finished.podiumState?.revealedRanks).toEqual([]);

    // Passing time does NOT auto-advance manual ceremony
    manualCtx.advanceNow(30_000);
    expect(
      manualCtx.sessions.getPublicState(manualCtx.created.sessionId).podiumState
        ?.phase,
    ).toBe("idle");

    const step1 = manualCtx.sessions.podiumAction(
      manualCtx.created.sessionId,
      "next",
      manualCtx.created.hostToken,
    );
    expect(step1.podiumState?.phase).toBe("intro");
    expect(step1.podiumState?.revealedRanks).toEqual([]);

    const stepBronze = manualCtx.sessions.podiumAction(
      manualCtx.created.sessionId,
      "reveal-bronze",
      manualCtx.created.hostToken,
    );
    expect(stepBronze.podiumState?.phase).toBe("bronze");
    expect(stepBronze.podiumState?.revealedRanks).toEqual([3]);

    const stepSilver = manualCtx.sessions.podiumAction(
      manualCtx.created.sessionId,
      "reveal-silver",
      manualCtx.created.hostToken,
    );
    expect(stepSilver.podiumState?.phase).toBe("silver");
    expect(stepSilver.podiumState?.revealedRanks).toEqual([2, 3]);

    const stepChamp = manualCtx.sessions.podiumAction(
      manualCtx.created.sessionId,
      "reveal-champion",
      manualCtx.created.hostToken,
    );
    expect(stepChamp.podiumState?.phase).toBe("champion");
    expect(stepChamp.podiumState?.revealedRanks).toEqual([1, 2, 3]);

    const stepFinale = manualCtx.sessions.podiumAction(
      manualCtx.created.sessionId,
      "next",
      manualCtx.created.hostToken,
    );
    expect(stepFinale.podiumState?.phase).toBe("finale");
    expect(stepFinale.podiumState?.ceremonyCompleted).toBe(false);

    const stepDone = manualCtx.sessions.podiumAction(
      manualCtx.created.sessionId,
      "next",
      manualCtx.created.hostToken,
    );
    expect(stepDone.podiumState?.phase).toBe("celebration_idle");
    expect(stepDone.podiumState?.ceremonyCompleted).toBe(true);

    // CP-09, CP-10, CP-11: Auto mode pause/resume, skip, replay
    const autoCtx = runSessionWithParticipants(
      [
        { name: "P1", answerOptionId: "o-br", delayMs: 500 },
        { name: "P2", answerOptionId: "o-br", delayMs: 2000 },
        { name: "P3", answerOptionId: "o-br", delayMs: 5000 },
      ],
      { durationSeconds: 20, reveal: "auto" },
    );

    // Advance 4000ms into 20s ceremony -> bronze phase
    autoCtx.advanceNow(4000);
    const beforePause = autoCtx.sessions.getPublicState(
      autoCtx.created.sessionId,
    );
    expect(beforePause.podiumState?.phase).toBe("bronze");
    expect(beforePause.podiumState?.elapsedMs).toBe(4000);

    // Pause and let 15s pass on wall clock
    const paused = autoCtx.sessions.podiumAction(
      autoCtx.created.sessionId,
      "pause",
      autoCtx.created.hostToken,
    );
    expect(paused.podiumState?.pausedAt).not.toBeNull();

    autoCtx.advanceNow(15_000);
    const stillPaused = autoCtx.sessions.getPublicState(
      autoCtx.created.sessionId,
    );
    expect(stillPaused.podiumState?.phase).toBe("bronze");
    expect(stillPaused.podiumState?.elapsedMs).toBe(4000);

    // Resume and advance 4000ms -> total elapsed should be 8000ms (silver), not 23000ms
    const resumed = autoCtx.sessions.podiumAction(
      autoCtx.created.sessionId,
      "resume",
      autoCtx.created.hostToken,
    );
    expect(resumed.podiumState?.pausedAt).toBeNull();
    expect(resumed.podiumState?.accumulatedPauseMs).toBe(15_000);

    autoCtx.advanceNow(4000);
    const afterResumeAdvance = autoCtx.sessions.getPublicState(
      autoCtx.created.sessionId,
    );
    expect(afterResumeAdvance.podiumState?.elapsedMs).toBe(8000);
    expect(afterResumeAdvance.podiumState?.phase).toBe("silver");
    expect(afterResumeAdvance.podiumState?.ceremonyCompleted).toBe(false);

    // CP-10: Skip from manual control (or after next) immediately completes ceremony
    const skippedManual = manualCtx.sessions.podiumAction(
      manualCtx.created.sessionId,
      "replay",
      manualCtx.created.hostToken,
    );
    expect(skippedManual.podiumState?.revealedRanks).toEqual([]);
    const skipped = manualCtx.sessions.podiumAction(
      manualCtx.created.sessionId,
      "skip",
      manualCtx.created.hostToken,
    );
    expect(skipped.podiumState?.phase).toBe("celebration_idle");
    expect(skipped.podiumState?.ceremonyCompleted).toBe(true);
    expect(skipped.podiumState?.revealedRanks).toEqual([1, 2, 3]);
    expect(skipped.podiumState?.elapsedMs).toBe(20_000);

    // CP-11: Replay resets phase, elapsed, and revealedRanks and restores configured revealMode
    autoCtx.advanceNow(12_000);
    const completedAuto = autoCtx.sessions.getPublicState(
      autoCtx.created.sessionId,
    );
    expect(completedAuto.podiumState?.ceremonyCompleted).toBe(true);

    const replayed = autoCtx.sessions.podiumAction(
      autoCtx.created.sessionId,
      "replay",
      autoCtx.created.hostToken,
    );
    expect(replayed.podiumState?.phase).toBe("intro");
    expect(replayed.podiumState?.revealMode).toBe("auto");
    expect(replayed.podiumState?.revealedRanks).toEqual([]);
    expect(replayed.podiumState?.ceremonyCompleted).toBe(false);
    expect(replayed.podiumState?.elapsedMs).toBe(0);
    expect(replayed.podiumState?.accumulatedPauseMs).toBe(0);
    expect(replayed.podiumState?.pausedAt).toBeNull();
  });

  it("CP-12..CP-14: prevents premature champion leakage in public state & analytics while keeping host privatePodium visible", () => {
    const ctx = runSessionWithParticipants(
      [
        { name: "Champ", answerOptionId: "o-br", delayMs: 500 }, // Rank 1
        { name: "Silver", answerOptionId: "o-br", delayMs: 3000 }, // Rank 2
        { name: "Bronze", answerOptionId: "o-br", delayMs: 7000 }, // Rank 3
        { name: "Fourth", answerOptionId: "o-rj", delayMs: 200 }, // Rank 4
      ],
      { durationSeconds: 20, reveal: "auto" },
    );

    const [p1, p2, p3, p4] = ctx.joined;

    // 1) In intro (elapsed = 0): zero leakage
    const hostIntro = ctx.sessions.getHostState(
      ctx.created.sessionId,
      ctx.created.hostToken,
    );
    expect(hostIntro.privatePodium.map((e) => e.displayName)).toEqual([
      "Champ",
      "Silver",
      "Bronze",
    ]);

    const pubIntroP1 = ctx.sessions.getPublicState(
      ctx.created.sessionId,
      p1!.participantId,
      p1!.participantToken,
    );
    expect(pubIntroP1.podium).toEqual([]);
    expect(pubIntroP1.leaderboard).toEqual([]);
    expect(pubIntroP1.myParticipant?.rank).toBeNull();

    const pubIntroP4 = ctx.sessions.getPublicState(
      ctx.created.sessionId,
      p4!.participantId,
      p4!.participantToken,
    );
    expect(pubIntroP4.myParticipant?.rank).toBe(4);

    // Public getAnalytics without hostToken MUST fail while champion is hidden
    expect(() => ctx.sessions.getAnalytics(ctx.created.sessionId)).toThrow();
    // Host getAnalytics with hostToken succeeds
    expect(
      ctx.sessions.getAnalytics(ctx.created.sessionId, {
        hostToken: ctx.created.hostToken,
      }).leaderboard[0]?.displayName,
    ).toBe("Champ");

    // 2) In bronze (elapsed = 4000ms): only rank 3 visible; rank 1 & 2 still hidden
    ctx.advanceNow(4000);
    const pubBronzeP1 = ctx.sessions.getPublicState(
      ctx.created.sessionId,
      p1!.participantId,
      p1!.participantToken,
    );
    const pubBronzeP2 = ctx.sessions.getPublicState(
      ctx.created.sessionId,
      p2!.participantId,
      p2!.participantToken,
    );
    const pubBronzeP3 = ctx.sessions.getPublicState(
      ctx.created.sessionId,
      p3!.participantId,
      p3!.participantToken,
    );
    expect(pubBronzeP1.podium.map((e) => e.rank)).toEqual([3]);
    expect(pubBronzeP1.leaderboard).toEqual([]);
    expect(pubBronzeP1.myParticipant?.rank).toBeNull();
    expect(pubBronzeP2.myParticipant?.rank).toBeNull();
    expect(pubBronzeP3.myParticipant?.rank).toBe(3);
    expect(() => ctx.sessions.getAnalytics(ctx.created.sessionId)).toThrow();

    // 3) In champion_suspense (elapsed = 12_000ms): rank 2 & 3 visible; rank 1 STILL hidden
    ctx.advanceNow(8000);
    const pubSuspenseP1 = ctx.sessions.getPublicState(
      ctx.created.sessionId,
      p1!.participantId,
      p1!.participantToken,
    );
    const pubSuspenseP2 = ctx.sessions.getPublicState(
      ctx.created.sessionId,
      p2!.participantId,
      p2!.participantToken,
    );
    expect(pubSuspenseP1.podiumState?.phase).toBe("champion_suspense");
    expect(pubSuspenseP1.podium.map((e) => e.rank)).toEqual([2, 3]);
    expect(pubSuspenseP1.leaderboard).toEqual([]);
    expect(pubSuspenseP1.myParticipant?.rank).toBeNull();
    expect(pubSuspenseP2.myParticipant?.rank).toBe(2);
    expect(() => ctx.sessions.getAnalytics(ctx.created.sessionId)).toThrow();

    // 4) In champion (elapsed = 14_500ms): rank 1 revealed -> analytics unlocked & rank 1 visible
    ctx.advanceNow(2500);
    const pubChampP1 = ctx.sessions.getPublicState(
      ctx.created.sessionId,
      p1!.participantId,
      p1!.participantToken,
    );
    expect(pubChampP1.podiumState?.phase).toBe("champion");
    expect(pubChampP1.podium.map((e) => e.rank)).toEqual([1, 2, 3]);
    expect(pubChampP1.myParticipant?.rank).toBe(1);
    expect(
      ctx.sessions.getAnalytics(ctx.created.sessionId).leaderboard[0]
        ?.displayName,
    ).toBe("Champ");

    // 5) In finale / skip: leaderboard is exposed publicly too
    ctx.advanceNow(3000);
    const pubFinale = ctx.sessions.getPublicState(ctx.created.sessionId);
    expect(pubFinale.podiumState?.phase).toBe("finale");
    expect(pubFinale.leaderboard).toHaveLength(4);
  });

  it("CP-19..CP-23: handles 0, 1, 2, 3+ participants and shared-rank ties cleanly", () => {
    // 0 participants -> skips straight to celebration_idle
    const zeroCtx = runSessionWithParticipants([], { durationSeconds: 20 });
    expect(zeroCtx.finished.podiumState?.phase).toBe("celebration_idle");
    expect(zeroCtx.finished.podiumState?.ceremonyCompleted).toBe(true);
    expect(zeroCtx.finished.podiumState?.availableRanks).toEqual([]);
    expect(zeroCtx.finished.podium).toEqual([]);
    expect(getPodiumPhaseSchedule(20_000, []).map((s) => s.phase)).toEqual([
      "intro",
      "celebration_idle",
    ]);
    expect(evaluatePodiumAtElapsed(0, 20_000, []).phase).toBe(
      "celebration_idle",
    );

    // 1 participant -> skips bronze and silver phases
    const oneCtx = runSessionWithParticipants(
      [{ name: "Solo", answerOptionId: "o-br", delayMs: 1000 }],
      { durationSeconds: 20, reveal: "manual" },
    );
    expect(oneCtx.finished.podiumState?.availableRanks).toEqual([1]);
    expect(getPodiumPhaseSchedule(20_000, [1]).map((s) => s.phase)).toEqual([
      "intro",
      "champion_suspense",
      "champion",
      "finale",
    ]);
    expect(getNextManualPhase("intro", [1])).toBe("champion_suspense");

    // 2 participants -> skips bronze phase
    const twoCtx = runSessionWithParticipants(
      [
        { name: "First", answerOptionId: "o-br", delayMs: 1000 },
        { name: "Second", answerOptionId: "o-br", delayMs: 4000 },
      ],
      { durationSeconds: 20, reveal: "manual" },
    );
    expect(twoCtx.finished.podiumState?.availableRanks).toEqual([1, 2]);
    expect(getPodiumPhaseSchedule(20_000, [1, 2]).map((s) => s.phase)).toEqual([
      "intro",
      "silver",
      "champion_suspense",
      "champion",
      "finale",
    ]);
    expect(getNextManualPhase("intro", [1, 2])).toBe("silver");

    // Shared-rank ties: two tied for 1st place (rank 1, 1, 3 -> skips silver/rank 2!)
    const tiedCtx = runSessionWithParticipants(
      [
        { name: "TieA", answerOptionId: "o-br", delayMs: 2000 },
        { name: "TieB", answerOptionId: "o-br", delayMs: 2000 },
        { name: "Third", answerOptionId: "o-br", delayMs: 6000 },
      ],
      { durationSeconds: 20, reveal: "manual" },
    );
    expect(tiedCtx.finished.podiumState?.availableRanks).toEqual([1, 3]);
    expect(
      tiedCtx.finished.privatePodium.map((e) => [e.displayName, e.rank]),
    ).toEqual(
      expect.arrayContaining([
        ["TieA", 1],
        ["TieB", 1],
        ["Third", 3],
      ]),
    );
    expect(tiedCtx.finished.privatePodium).toHaveLength(3);

    // Reveal bronze -> only Third (rank 3) visible; next skips missing silver -> champion_suspense
    const afterBronze = tiedCtx.sessions.podiumAction(
      tiedCtx.created.sessionId,
      "reveal-bronze",
      tiedCtx.created.hostToken,
    );
    expect(afterBronze.podium.map((e) => e.displayName)).toEqual(["Third"]);
    expect(getNextManualPhase("bronze", [1, 3])).toBe("champion_suspense");

    // Reveal champion -> BOTH tied champions appear on podium
    const afterChamp = tiedCtx.sessions.podiumAction(
      tiedCtx.created.sessionId,
      "reveal-champion",
      tiedCtx.created.hostToken,
    );
    expect(afterChamp.podium.map((e) => e.displayName)).toEqual(
      expect.arrayContaining(["TieA", "TieB", "Third"]),
    );
    expect(afterChamp.podium).toHaveLength(3);

    // Domain helper sanity check with shared 2nd place tie
    const tiedRanks = computeAvailablePodiumRanks([
      makeLeaderboardEntry("a", "A", 1, 1000),
      makeLeaderboardEntry("b", "B", 2, 800),
      makeLeaderboardEntry("c", "C", 2, 800),
      makeLeaderboardEntry("d", "D", 4, 500),
    ]);
    expect(tiedRanks).toEqual([1, 2]);
    expect(getRevealedRanksForPhase("bronze", tiedRanks)).toEqual([]);
    expect(getRevealedRanksForPhase("silver", tiedRanks)).toEqual([2]);
    expect(getRevealedRanksForPhase("champion", tiedRanks)).toEqual([1, 2]);
  });

  it("CP-27: validates all 4 podium theme presets and quality tier resolution", () => {
    expect(Object.keys(PODIUM_THEME_PRESETS)).toEqual([
      "neon",
      "awards",
      "arcade",
      "classic",
    ]);

    for (const style of ["neon", "awards", "arcade", "classic"] as const) {
      const preset = resolvePodiumThemePreset(style);
      expect(preset.id).toBe(style);
      expect(preset.label.length).toBeGreaterThan(0);
      expect(preset.confettiPalette.length).toBeGreaterThanOrEqual(3);
      expect(preset.titleAccent).toMatch(/^#[0-9a-fA-F]{6}$/);
    }

    // Classic preset supports valid custom accentHex override
    const customClassic = resolvePodiumThemePreset("classic", "#FF5500");
    expect(customClassic.titleAccent).toBe("#FF5500");
    expect(customClassic.ringPrimary).toBe(0xff5500);
    expect(customClassic.pylonEmissive).toBe(0xff5500);

    // Invalid hex or non-classic preset keeps default tokens
    const invalidClassic = resolvePodiumThemePreset("classic", "not-a-hex");
    expect(invalidClassic.titleAccent).toBe(
      PODIUM_THEME_PRESETS.classic.titleAccent,
    );
    const neonWithAccent = resolvePodiumThemePreset("neon", "#FF5500");
    expect(neonWithAccent.titleAccent).toBe(
      PODIUM_THEME_PRESETS.neon.titleAccent,
    );

    // Explicit quality tiers
    vi.stubGlobal("window", { devicePixelRatio: 3 });
    const low = resolveQualityProfile("low");
    const med = resolveQualityProfile("medium");
    const high = resolveQualityProfile("high");
    expect(low).toEqual({
      tier: "low",
      dpr: 1,
      antialias: false,
      shadows: false,
      bloom: false,
      physicalMaterials: false,
      particleCount: 55,
      confettiCount: 45,
      effectsMultiplier: 1,
      idleTargetFps: 20,
    });
    const highLowFx = resolveQualityProfile("high", false, "low");
    const highMedFx = resolveQualityProfile("high", false, "medium");
    expect(highLowFx.particleCount).toBeLessThan(highMedFx.particleCount);
    expect(highMedFx.particleCount).toBeLessThan(high.particleCount);
    expect(highLowFx.confettiCount).toBeLessThan(high.confettiCount);
    expect(highLowFx.effectsMultiplier).toBe(0.45);
    expect(med.tier).toBe("medium");
    expect(med.dpr).toBe(1.5);
    expect(med.antialias).toBe(true);
    expect(high.tier).toBe("high");
    expect(high.dpr).toBe(2);
    expect(high.shadows).toBe(true);

    // Auto mode with reducedMotion -> low
    vi.stubGlobal("navigator", { hardwareConcurrency: 16 });
    expect(resolveQualityProfile("auto", true).tier).toBe("low");

    // Auto mode with low CPU cores -> low
    vi.stubGlobal("navigator", { hardwareConcurrency: 2 });
    expect(resolveQualityProfile("auto", false).tier).toBe("low");

    // Auto mode with 4 cores or high DPR -> medium
    vi.stubGlobal("navigator", { hardwareConcurrency: 4 });
    vi.stubGlobal("window", { devicePixelRatio: 1 });
    expect(resolveQualityProfile("auto", false).tier).toBe("medium");

    vi.stubGlobal("navigator", { hardwareConcurrency: 8 });
    vi.stubGlobal("window", { devicePixelRatio: 2.5 });
    expect(resolveQualityProfile("auto", false).tier).toBe("medium");

    // Auto mode with >=6 cores and normal DPR -> high
    vi.stubGlobal("navigator", { hardwareConcurrency: 8 });
    vi.stubGlobal("window", { devicePixelRatio: 1 });
    expect(resolveQualityProfile("auto", false).tier).toBe("high");

    // detectWebGLSupport returns false safely in Node (no DOM/WebGL)
    expect(detectWebGLSupport()).toBe(false);
  });

  it("2.1.1 hardening: preserves finalLeaderboardSnapshot in getAnalytics() and masks rankDelta during suspense", () => {
    const ctx = runSessionWithParticipants(
      [
        { name: "Champ", answerOptionId: "o-br", delayMs: 200 },
        { name: "Second", answerOptionId: "o-br", delayMs: 1200 },
        { name: "Third", answerOptionId: "o-br", delayMs: 3000 },
      ],
      { durationSeconds: 20, reveal: "manual" },
    );

    // During suspense, top-3 participant rank & rankDelta are masked
    const champ = ctx.joined[0]!;
    const suspenseState = ctx.sessions.getPublicState(
      ctx.created.sessionId,
      champ.participantId,
      champ.participantToken,
    );
    expect(suspenseState.myParticipant?.rank).toBeNull();
    expect(suspenseState.myParticipant?.rankDelta).toBe(0);

    // Skip to finale, then remove a participant post-FINISHED: getAnalytics must keep frozen snapshot
    ctx.sessions.podiumAction(
      ctx.created.sessionId,
      "skip",
      ctx.created.hostToken,
    );
    ctx.sessions.removeParticipant(
      ctx.created.sessionId,
      champ.participantId,
      false,
      ctx.created.hostToken,
    );
    const analytics = ctx.sessions.getAnalytics(ctx.created.sessionId);
    expect(analytics.leaderboard.map((e) => e.displayName)).toEqual([
      "Champ",
      "Second",
      "Third",
    ]);
  });

  it("CP-31: defaults to Cinematic Awards theme and supports simultaneous reveal mode", () => {
    const defaults = QuizPodiumSettingsSchema.parse({});
    expect(defaults.style).toBe("awards");
    expect(resolvePodiumThemePreset(undefined).id).toBe("awards");

    const schedule = getPodiumPhaseSchedule(20_000, [1, 2, 3], "simultaneous");
    expect(schedule.map((s) => s.phase)).toEqual(["intro", "finale"]);
    expect(schedule[0]!.endMs).toBe(5000);
    expect(schedule[1]!.endMs).toBe(20_000);

    const introEval = evaluatePodiumAtElapsed(
      2000,
      20_000,
      [1, 2, 3],
      "simultaneous",
    );
    expect(introEval.phase).toBe("intro");
    expect(introEval.revealedRanks).toEqual([]);

    const finaleEval = evaluatePodiumAtElapsed(
      6000,
      20_000,
      [1, 2, 3],
      "simultaneous",
    );
    expect(finaleEval.phase).toBe("finale");
    expect(finaleEval.revealedRanks).toEqual([1, 2, 3]);

    const ctx = runSessionWithParticipants(
      [
        { name: "Alice", answerOptionId: "o-br", delayMs: 200 },
        { name: "Bob", answerOptionId: "o-br", delayMs: 1200 },
        { name: "Carol", answerOptionId: "o-br", delayMs: 2500 },
      ],
      { durationSeconds: 10, reveal: "simultaneous", style: "awards" },
    );

    const initialPub = ctx.sessions.getPublicState(ctx.created.sessionId);
    expect(initialPub.podiumState?.revealMode).toBe("simultaneous");
    expect(initialPub.podiumState?.phase).toBe("intro");
    expect(initialPub.podium).toEqual([]);

    ctx.advanceNow(3000);
    const revealedPub = ctx.sessions.getPublicState(ctx.created.sessionId);
    expect(revealedPub.podiumState?.phase).toBe("finale");
    expect(revealedPub.podiumState?.revealedRanks).toEqual([1, 2, 3]);
    expect(revealedPub.podium).toHaveLength(3);

    ctx.advanceNow(8000);
    const donePub = ctx.sessions.getPublicState(ctx.created.sessionId);
    expect(donePub.podiumState?.phase).toBe("celebration_idle");
    expect(donePub.podiumState?.ceremonyCompleted).toBe(true);
  });

  it("CP-32: runtime adaptive quality step-down and Bloom / PhysicalMaterial gates", () => {
    expect(stepDownQualityTier("high")).toBe("medium");
    expect(stepDownQualityTier("medium")).toBe("low");
    expect(stepDownQualityTier("low")).toBe("low");

    const low = resolveQualityProfile("low", false, "high");
    const med = resolveQualityProfile("medium", false, "high");
    const high = resolveQualityProfile("high", false, "high");
    const highReduced = resolveQualityProfile("high", true, "high");

    expect(low.bloom).toBe(false);
    expect(low.physicalMaterials).toBe(false);
    expect(low.particleCount + low.confettiCount).toBe(100);

    expect(med.bloom).toBe(false);
    expect(med.physicalMaterials).toBe(true);
    expect(med.particleCount + med.confettiCount).toBe(300);

    expect(high.bloom).toBe(true);
    expect(high.physicalMaterials).toBe(true);
    expect(high.particleCount + high.confettiCount).toBe(800);

    expect(highReduced.bloom).toBe(false);
  });

  it("CP-33: consecutive ceremony stress test preserves immutable ranking and monotonic stateVersion", () => {
    const ctx = runSessionWithParticipants(
      [
        { name: "First", answerOptionId: "o-br", delayMs: 250 },
        { name: "Second", answerOptionId: "o-br", delayMs: 900 },
        { name: "Third", answerOptionId: "o-br", delayMs: 1800 },
      ],
      { durationSeconds: 10, reveal: "auto", style: "awards" },
    );

    let lastVersion = ctx.sessions.getHostState(
      ctx.created.sessionId,
      ctx.created.hostToken,
    ).stateVersion;

    for (let cycle = 0; cycle < 10; cycle++) {
      const prepared = ctx.sessions.podiumAction(
        ctx.created.sessionId,
        "prepare",
        ctx.created.hostToken,
      );
      expect(prepared.stateVersion).toBeGreaterThan(lastVersion);
      expect(prepared.podiumState?.phase).toBe("idle");
      lastVersion = prepared.stateVersion;

      const replayed = ctx.sessions.podiumAction(
        ctx.created.sessionId,
        "replay",
        ctx.created.hostToken,
      );
      expect(replayed.stateVersion).toBeGreaterThan(lastVersion);
      expect(replayed.podiumState?.phase).toBe("intro");
      lastVersion = replayed.stateVersion;

      const skipped = ctx.sessions.podiumAction(
        ctx.created.sessionId,
        "skip",
        ctx.created.hostToken,
      );
      expect(skipped.stateVersion).toBeGreaterThan(lastVersion);
      expect(skipped.podiumState?.ceremonyCompleted).toBe(true);
      expect(skipped.privatePodium.map((e) => e.displayName)).toEqual([
        "First",
        "Second",
        "Third",
      ]);
      lastVersion = skipped.stateVersion;
    }
  });
});
