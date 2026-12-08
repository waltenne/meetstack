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
      hostToken: `host-token-${this.sequence}`,
    };
  }

  async register(code: string, input: unknown) {
    const entries = this.participants.get(code) ?? [];
    const name = String((input as { name?: string }).name ?? "Participant");
    const participant = {
      id: `${code}-participant-${entries.length + 1}`,
      name,
    };
    entries.push(participant);
    this.participants.set(code, entries);
    return { ...participant, totalParticipants: entries.length };
  }

  async admin(code: string) {
    return { participants: this.participants.get(code) ?? [] };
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
    await racer.updateParticipantSelection(session.code, p1.id, {
      species: "frog",
      palette: "mint",
      ready: true,
    });
    const p1Again = await racer.updateParticipantSelection(
      session.code,
      p1.id,
      { ready: true },
    );
    expect(p1Again.participant.readinessStatus).toBe("READY");
    expect(p1Again.state.status).toBe("ready_check");

    // P2 confirms -> transitions to ready_to_start, NEVER auto-starts
    const p2Ready = await racer.updateParticipantSelection(
      session.code,
      p2.id,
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
    await racer.updateParticipantSelection(session.code, pA.id, {
      species: "robot",
      palette: "gold",
      ready: true,
    });
    // B: chooses species only, does not confirm
    await racer.updateParticipantSelection(session.code, pB.id, {
      species: "duck",
    });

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
      racer.updateParticipantSelection(session.code, pB.id, {
        species: "capybara",
      }),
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

      await racer.updateParticipantSelection(session.code, p1.id, {
        species: "penguin",
        palette: "blue",
        ready: true,
      });
      await racer.setRegistration(session.code, session.hostToken, false);
      await racer.startRace(session.code, session.hostToken, {
        skipCountdown: true,
      });
      console.log("=== After startRace ===");
      const s1 = racer.getSessionOrThrow(session.code);
      console.log("status:", s1.status);
      console.log("selectionExpiresAt:", s1.selectionExpiresAt);
      console.log("roundNumber:", s1.roundNumber);
      console.log("registrationOpen:", s1.registrationOpen);
      console.log("participants.length:", s1.participants.length);

      console.log("=== After advance 5500ms ===");
      const s2 = racer.getSessionOrThrow(session.code);
      console.log("status:", s2.status);
      console.log("selectionExpiresAt:", s2.selectionExpiresAt);
      console.log("roundNumber:", s2.roundNumber);
      console.log("registrationOpen:", s2.registrationOpen);
      console.log("participants.length:", s2.participants.length);

      console.log("=== Calling getPublicState ===");
      await racer.getPublicState(session.code); // transitions to revealed
      console.log("=== After getPublicState ===");
      const s3 = racer.getSessionOrThrow(session.code);
      console.log("status:", s3.status);
      console.log("selectionExpiresAt:", s3.selectionExpiresAt);
      console.log("roundNumber:", s3.roundNumber);
      console.log("registrationOpen:", s3.registrationOpen);
      console.log("participants.length:", s3.participants.length);

      console.log("=== About to call nextRound ===");
      const next = await racer.nextRound(session.code, session.hostToken);
      console.log("=== After nextRound ===");
      console.log("roundNumber:", next.roundNumber);
      console.log("status:", next.status);
      console.log(
        "allParticipants[0].readinessStatus:",
        next.allParticipants[0]?.readinessStatus,
      );
      console.log(
        "allParticipants[0].species:",
        next.allParticipants[0]?.species,
      );
      console.log(
        "allParticipants[0].palette:",
        next.allParticipants[0]?.palette,
      );
      console.log(
        "allParticipants[0].racerNumber:",
        next.allParticipants[0]?.racerNumber,
      );
      console.log("allParticipants.length:", next.allParticipants.length);
      expect(next.roundNumber).toBe(2);
      expect(next.status).toBe("lobby");
      expect(next.allParticipants[0]!.readinessStatus).toBe("SELECTING");
      expect(next.allParticipants[0]!.species).toBe("penguin");
      expect(next.allParticipants[0]!.palette).toBe("blue");
      expect(next.allParticipants[0]!.racerNumber).toBe(1);

      // Simulate backend restart reading from disk (correct arg order: persistencePath, raffleService)
      console.log("=== About to recover from disk ===");
      const recovered = new MascotRacerService(storePath, raffle);
      console.log("=== Recovered service created ===");
      console.log(
        "Recovered sessionsByCode size:",
        recovered.sessionsByCode.size,
      );
      for (const [code, s] of recovered.sessionsByCode.entries()) {
        console.log(
          "Recovered session code=",
          code,
          "status=",
          s.status,
          "selectionExpiresAt=",
          s.selectionExpiresAt,
          "registrationOpen=",
          s.registrationOpen,
        );
        console.log(
          "Recovered participants:",
          s.participants.map((p) => ({
            name: p.name,
            readinessStatus: p.readinessStatus,
            racerNumber: p.racerNumber,
            species: p.species,
          })),
        );
      }
      const recoveredState = await recovered.getPublicState(session.code);
      console.log("=== Recovered state ===");
      console.log("roundNumber:", recoveredState.roundNumber);
      console.log("status:", recoveredState.status);
      console.log(
        "allParticipants[0].species:",
        recoveredState.allParticipants[0]?.species,
      );
      expect(recoveredState.roundNumber).toBe(2);
      expect(recoveredState.allParticipants[0]!.species).toBe("penguin");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
