import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MascotRacerService,
  type RaffleServicePort,
} from "../src/application/mascot-racer-service.js";

class InMemoryRafflePort implements RaffleServicePort {
  private sequence = 0;
  lastDrawInput: unknown;
  private readonly participants = new Map<
    string,
    Array<{ id: string; name: string }>
  >();

  async create() {
    this.sequence += 1;
    const code = `RC${String(this.sequence).padStart(4, "0")}`;
    this.participants.set(code, []);
    return {
      id: `raffle-${this.sequence}`,
      code,
    };
  }

  async register(code: string, input: { name: string }) {
    const entries = this.participants.get(code) ?? [];
    const name = input.name;
    const participant = {
      id: `${code}-participant-${entries.length + 1}`,
      name,
    };
    entries.push(participant);
    this.participants.set(code, entries);
    return { ...participant, totalParticipants: entries.length };
  }

  async admin(code: string) {
    return {
      registrationsOpen: true,
      participants: this.participants.get(code) ?? [],
    };
  }

  async draw(_code: string, input: unknown) {
    this.lastDrawInput = input;
    return {
      roundNumber: 1,
      drawnAt: new Date().toISOString(),
      revealAt: new Date().toISOString(),
    };
  }

  async reveal(code: string) {
    return { winners: (this.participants.get(code) ?? []).slice(0, 1) };
  }

  async registration() {
    return {};
  }
}

function setupService(persistencePath: string | null = null) {
  const raffle = new InMemoryRafflePort();
  const racer = new MascotRacerService(persistencePath, raffle);
  return { raffle, racer };
}

describe("Mascot Racer 3.1 — Ready Check, Timeout, Auto-Assignment & Start Gate", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("blocks premature start while lobby or selecting, and requires explicit host start once all ready", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-25T14:00:00.000Z"));
    const { racer } = setupService();
    const race = racer.createRace({
      title: "Ready Gate Cup",
      selectionTimeoutSeconds: 30,
    });
    const session = await racer.createSession(race.id);
    const p1 = await racer.joinParticipant(session.code, { name: "Amanda" });
    const p2 = await racer.joinParticipant(session.code, { name: "Amanda" }); // duplicate name allowed

    expect(p1.id).not.toBe(p2.id);
    expect(p1.state.allParticipants[0]!.racerNumber).toBe(1);
    expect(p2.state.allParticipants[1]!.racerNumber).toBe(2);

    // Premature start in lobby must be rejected
    await expect(
      racer.startRace(session.code, session.hostToken),
    ).rejects.toMatchObject({ code: "REGISTRATION_STILL_OPEN" });

    // Close registration -> starts Ready Check
    const closed = await racer.setRegistration(
      session.code,
      session.hostToken,
      false,
    );
    expect(closed.status).toBe("ready_check");
    expect(closed.readiness.canStartRace).toBe(false);

    // Advance to just under 30s deadline so participants remain SELECTING,
    // allowing the test to verify that startRace rejects with PARTICIPANTS_NOT_READY
    // before any participant has explicitly confirmed readiness.
    // We advance to 29500ms (just under 30s timeout), NOT past it,
    // so the auto-selection timeout has NOT yet fired and participants
    // remain in SELECTING status.
    vi.advanceTimersByTime(29_500);

    // Note: We intentionally do NOT call syncTimeTransitions or advance
    // past the 30s timeout here. The auto-selection timeout behavior is
    // tested in test 2 ("auto-assigns missing choices and sets AUTO_READY").
    // If we fired the timeout, participants would become AUTO_READY and
    // startRace would succeed instead of rejecting.

    // Premature start while participants are SELECTING must be rejected
    await expect(
      racer.startRace(session.code, session.hostToken),
    ).rejects.toMatchObject({ code: "PARTICIPANTS_NOT_READY" });

    // P1 chooses mascot & palette and confirms (idempotent)
    await racer.updateParticipantSelection(
      session.code,
      p1.id,
      p1.participantToken,
      {
        species: "frog",
        palette: "mint",
        ready: true,
      },
    );
    const p1Again = await racer.updateParticipantSelection(
      session.code,
      p1.id,
      p1.participantToken,
      { ready: true },
    );
    expect(p1Again.participant.readinessStatus).toBe("READY");
    expect(p1Again.state.status).toBe("ready_check");

    // P2 confirms -> transitions to ready_to_start, NEVER auto-starts
    const p2Ready = await racer.updateParticipantSelection(
      session.code,
      p2.id,
      p2.participantToken,
      { species: "frog", palette: "mint", ready: true },
    );
    expect(p2Ready.state.status).toBe("ready_to_start");
    expect(p2Ready.state.readiness.canStartRace).toBe(true);

    // Explicit host start now succeeds
    const startPromise = racer.startRace(session.code, session.hostToken);
    const started = await startPromise;
    expect(started.status).toBe("countdown");
  });

  it("auto-assigns missing choices and sets AUTO_READY on server-side timeout without overwriting READY", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-25T15:00:00.000Z"));

    const { racer } = setupService();
    const race = racer.createRace({
      title: "Timeout Auto Ready",
      selectionTimeoutSeconds: 15,
      allowedSpecies: ["capybara", "duck", "robot"],
      allowedPalettes: ["original", "gold"],
    });
    const session = await racer.createSession(race.id);
    const pA = await racer.joinParticipant(session.code, { name: "Alice" });
    const pB = await racer.joinParticipant(session.code, { name: "Bruno" });
    const pC = await racer.joinParticipant(session.code, { name: "Carla" });

    // A: chooses & confirms
    await racer.updateParticipantSelection(
      session.code,
      pA.id,
      pA.participantToken,
      {
        species: "robot",
        palette: "gold",
        ready: true,
      },
    );
    // B: chooses species only, does not confirm
    await racer.updateParticipantSelection(
      session.code,
      pB.id,
      pB.participantToken,
      {
        species: "duck",
      },
    );

    await racer.setRegistration(session.code, session.hostToken, false);

    // Advance past 15s deadline
    vi.advanceTimersByTime(15_500);

    const afterTimeout = await racer.getPublicState(session.code);

    expect(afterTimeout.status).toBe("ready_to_start");
    expect(afterTimeout.readiness.canStartRace).toBe(true);

    const aState = afterTimeout.allParticipants.find((p) => p.id === pA.id)!;
    const bState = afterTimeout.allParticipants.find((p) => p.id === pB.id)!;
    const cState = afterTimeout.allParticipants.find((p) => p.id === pC.id)!;

    expect(aState.readinessStatus).toBe("READY");
    expect(aState.species).toBe("robot");
    expect(aState.palette).toBe("gold");

    // B preserved duck species and transitioned to AUTO_READY with valid native palette
    expect(bState.readinessStatus).toBe("AUTO_READY");
    expect(bState.species).toBe("duck");
    expect(["original", "mint", "blue", "pink", "purple", "gold"]).toContain(
      bState.palette,
    );

    // C transitioned to AUTO_READY with valid native species/palette
    expect(cState.readinessStatus).toBe("AUTO_READY");
    expect(cState.species).toBeTruthy();
    expect(["original", "mint", "blue", "pink", "purple", "gold"]).toContain(
      cState.palette,
    );

    // Reject manual change after expiration
    await expect(
      racer.updateParticipantSelection(
        session.code,
        pB.id,
        pB.participantToken,
        {
          species: "capybara",
        },
      ),
    ).rejects.toMatchObject({ code: "SELECTION_EXPIRED" });
  });

  it("resets readiness for nextRound while preserving racerNumber and pre-selection, and recovers from disk", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "meetstack-racer-"));
    const storePath = path.join(tmpDir, "store.json");

    try {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-11-25T15:10:00.000Z"));
      const { racer, raffle } = setupService(storePath);
      const race = racer.createRace({
        title: "Persistence & Rounds",
        durationSeconds: 5,
        selectionTimeoutSeconds: 30,
      });
      const session = await racer.createSession(race.id);
      const p1 = await racer.joinParticipant(session.code, { name: "Davi" });

      await racer.updateParticipantSelection(
        session.code,
        p1.id,
        p1.participantToken,
        {
          species: "penguin",
          palette: "blue",
          ready: true,
        },
      );
      await racer.setRegistration(session.code, session.hostToken, false);
      await racer.startRace(session.code, session.hostToken, {
        skipCountdown: true,
      });
      await racer.getPublicState(session.code); // transitions to revealed

      const next = await racer.nextRound(session.code, session.hostToken);
      expect(next.roundNumber).toBe(2);
      expect(next.status).toBe("lobby");
      expect(next.allParticipants[0]!.readinessStatus).toBe("SELECTING");
      expect(next.allParticipants[0]!.species).toBe("penguin");
      expect(next.allParticipants[0]!.palette).toBe("blue");
      expect(next.allParticipants[0]!.racerNumber).toBe(1);

      // Simulate backend restart reading from disk (correct arg order: persistencePath, raffleService)
      const recovered = new MascotRacerService(storePath, raffle);
      const recoveredState = await recovered.getPublicState(session.code);
      expect(recoveredState.roundNumber).toBe(2);
      expect(recoveredState.allParticipants[0]!.species).toBe("penguin");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("serializes concurrent public reads when the race reaches the reveal boundary", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-25T16:00:00.000Z"));
    const { racer, raffle } = setupService();
    const race = racer.createRace({
      title: "Concurrent Reveal",
      durationSeconds: 5,
    });
    const session = await racer.createSession(race.id);
    const participant = await racer.joinParticipant(session.code, {
      name: "Racer",
    });

    await racer.updateParticipantSelection(
      session.code,
      participant.id,
      participant.participantToken,
      {
        ready: true,
      },
    );
    await racer.setRegistration(session.code, session.hostToken, false);
    await racer.startRace(session.code, session.hostToken, {
      skipCountdown: true,
    });
    expect(raffle.lastDrawInput).toEqual({ roundNumber: 1, count: 1 });
    vi.advanceTimersByTime(5_001);

    const states = await Promise.all(
      Array.from({ length: 4 }, () => racer.getPublicState(session.code)),
    );

    expect(states.every((state) => state.status === "revealed")).toBe(true);
    expect(states.every((state) => state.winners.length === 1)).toBe(true);
  });
});

describe("Mascot Racer race updates and rounds", () => {
  it("keeps untouched race settings on a partial update", () => {
    const { racer } = setupService();
    const race = racer.createRace({
      title: "Settings Cup",
      durationSeconds: 30,
      winnerCount: 3,
    });
    const updated = racer.updateRace(race.id, { title: "Renamed Cup" });
    expect(updated.title).toBe("Renamed Cup");
    expect(updated.durationSeconds).toBe(30);
    expect(updated.winnerCount).toBe(3);
  });

  it("reopens registration for the next round", async () => {
    const { racer } = setupService();
    const race = racer.createRace({ title: "Two Rounds Cup" });
    const session = await racer.createSession(race.id);
    await racer.joinParticipant(session.code, { name: "Ana" });
    await racer.setRegistration(session.code, session.hostToken, false);

    await racer.nextRound(session.code, session.hostToken);

    const late = await racer.joinParticipant(session.code, { name: "Bruno" });
    expect(late.state.allParticipants).toHaveLength(2);
  });
});
