import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_MASCOT_PALETTES, ALL_MASCOT_SPECIES } from "@meetstack/contracts";
import { MascotRacerService } from "../src/application/mascot-racer-service.js";
import { InMemoryRafflePort } from "./support/in-memory-raffle-port.js";

const WINNER_PROFILE = [0.95, 1.02, 1.08, 1.15];

function setup() {
  const raffle = new InMemoryRafflePort();
  const racer = new MascotRacerService(null, raffle);
  return { raffle, racer };
}

async function setupSession(
  raceInput: Record<string, unknown> = {},
  names: string[] = [],
) {
  const { raffle, racer } = setup();
  const race = racer.createRace({ title: "Test Cup", ...raceInput });
  const session = await racer.createSession(race.id);
  const participants = [];
  for (const name of names) {
    participants.push(await racer.joinParticipant(session.code, { name }));
  }
  return { raffle, racer, race, session, participants };
}

describe("MascotRacerService", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-25T14:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe("race catalog", () => {
    it("forces participant choice over the full native catalog on create and update", () => {
      const { racer } = setup();
      const race = racer.createRace({
        title: "Restricted",
        mascotMode: "single",
        allowMascotSelection: false,
        allowedSpecies: ["duck"],
        allowedPalettes: ["gold"],
      });
      const expected = {
        mascotMode: "participant_choice",
        customMascotId: null,
        allowMascotSelection: true,
        allowPaletteSelection: true,
        allowedSpecies: [...ALL_MASCOT_SPECIES],
        allowedPalettes: [...ALL_MASCOT_PALETTES],
      };
      expect(race).toMatchObject(expected);
      expect(
        racer.updateRace(race.id, {
          mascotMode: "single",
          allowedSpecies: ["frog"],
        }),
      ).toMatchObject(expected);
    });

    it("lists races per workspace, newest first, hiding archived ones by default", () => {
      const { racer } = setup();
      const older = racer.createRace({ title: "Older" }, "ws-a");
      vi.advanceTimersByTime(1_000);
      const newer = racer.createRace({ title: "Newer" }, "ws-a");

      expect(racer.listRaces("ws-a").map((r) => r.id)).toEqual([
        newer.id,
        older.id,
      ]);

      vi.advanceTimersByTime(1_000);
      racer.setRaceActive(older.id, false, "ws-a");
      expect(racer.listRaces("ws-a").map((r) => r.id)).toEqual([newer.id]);
      expect(racer.listRaces("ws-a", true).map((r) => r.id)).toEqual([
        older.id,
        newer.id,
      ]);
      expect(() => racer.getRace(older.id, "ws-a")).toThrow(
        expect.objectContaining({ code: "RACE_NOT_FOUND", statusCode: 404 }),
      );
      expect(() => racer.getRace(newer.id, "ws-b")).toThrow(
        expect.objectContaining({ code: "RACE_NOT_FOUND" }),
      );
    });

    it("seeds a demo race only into an empty default workspace", () => {
      const { racer } = setup();
      expect(racer.listRaces().map((r) => r.id)).toEqual(["demo-duck-race"]);
      expect(racer.listRaces("ws-a")).toEqual([]);
    });

    it("duplicates a race as a fresh copy without its session", async () => {
      const { racer, race } = await setupSession({}, ["Ana"]);
      const copy = racer.duplicateRace(race.id);

      expect(copy.id).not.toBe(race.id);
      expect(copy).toMatchObject({
        title: "Test Cup (Cópia)",
        activeSessionCode: null,
        sessionStatus: null,
        participantCount: 0,
        roundNumber: 1,
      });
    });

    it("deleting a race drops its sessions", async () => {
      const { racer, race, session } = await setupSession();
      racer.deleteRace(race.id);
      await expect(racer.getPublicState(session.code)).rejects.toMatchObject({
        code: "SESSION_NOT_FOUND",
        statusCode: 404,
      });
    });

    it("scopes custom mascots to their workspace", () => {
      const { racer } = setup();
      const mascot = racer.createMascot(
        {
          name: "Blue",
          mimeType: "image/png",
          imageDataUrl: `data:image/png;base64,${"A".repeat(16)}`,
        },
        "ws-a",
      );
      expect(racer.listMascots("ws-a")).toEqual([mascot]);
      expect(racer.listMascots("ws-b")).toEqual([]);
      expect(() => racer.deleteMascot(mascot.id, "ws-b")).toThrow(
        expect.objectContaining({ code: "MASCOT_NOT_FOUND" }),
      );
      racer.deleteMascot(mascot.id, "ws-a");
      expect(racer.listMascots("ws-a")).toEqual([]);
    });
  });

  describe("sessions", () => {
    it("provisions a single session per race, even for concurrent requests", async () => {
      const { racer, raffle } = setup();
      const race = racer.createRace({ title: "Once" });

      const [a, b] = await Promise.all([
        racer.createSession(race.id),
        racer.createSession(race.id),
      ]);
      const c = await racer.createSession(race.id);

      expect(raffle.createCalls).toBe(1);
      expect(new Set([a.code, b.code, c.code]).size).toBe(1);
      expect(racer.getRace(race.id).activeSessionCode).toBe(a.code);
    });

    it("resolves session codes case-insensitively", async () => {
      const { racer, session } = await setupSession();
      const state = await racer.getPublicState(
        ` ${session.code.toLowerCase()} `,
      );
      expect(state.code).toBe(session.code);
      await expect(racer.getPublicState("ZZZZZZ")).rejects.toMatchObject({
        code: "SESSION_NOT_FOUND",
      });
    });

    it.each([
      [undefined, "UNAUTHORIZED", 401],
      ["wrong-token", "FORBIDDEN", 403],
    ])(
      "rejects host actions with token %j",
      async (token, code, statusCode) => {
        const { racer, session, participants } = await setupSession({}, [
          "Ana",
        ]);
        const actions = [
          () => racer.setRegistration(session.code, token, false),
          () => racer.startRace(session.code, token),
          () => racer.revealRace(session.code, token),
          () => racer.nextRound(session.code, token),
          () => racer.finishSession(session.code, token),
          () => racer.getAdminState(session.code, token),
          () =>
            racer.removeParticipant(
              session.code,
              token,
              participants[0]!.participantId,
            ),
        ];
        for (const action of actions) {
          await expect(action()).rejects.toMatchObject({ code, statusCode });
        }
      },
    );
  });

  describe("joining", () => {
    it("disambiguates duplicate names for the raffle while keeping the display name", async () => {
      const { raffle, participants } = await setupSession({}, [
        "Ana",
        " ana ",
        "Bia",
      ]);

      expect(raffle.registeredNames).toEqual(["Ana", "ana (#2)", "Bia"]);
      expect(
        participants.at(-1)!.state.allParticipants.map((p) => p.name),
      ).toEqual(["Ana", "ana", "Bia"]);
      expect(
        participants.at(-1)!.state.allParticipants.map((p) => p.racerNumber),
      ).toEqual([1, 2, 3]);
    });

    it("starts participants on the race defaults when random assignment is off", async () => {
      const { participants } = await setupSession(
        {
          assignRandomOnJoin: false,
          defaultSpecies: "robot",
          defaultPalette: "gold",
        },
        ["Ana"],
      );
      expect(participants[0]!.state.allParticipants[0]).toMatchObject({
        species: "robot",
        palette: "gold",
        selectionSource: "default",
        readinessStatus: "SELECTING",
      });
    });

    it("assigns unique mascot combinations when duplicates are disallowed", async () => {
      const names = Array.from({ length: 12 }, (_, i) => `P${i + 1}`);
      const { participants } = await setupSession(
        { allowDuplicateCombinations: false },
        names,
      );
      const combos = participants
        .at(-1)!
        .state.allParticipants.map((p) => `${p.species}::${p.palette}`);
      expect(new Set(combos).size).toBe(names.length);
    });

    it("rejects joins after registration closes", async () => {
      const { racer, session } = await setupSession({}, ["Ana"]);
      await racer.setRegistration(session.code, session.hostToken, false);
      await expect(
        racer.joinParticipant(session.code, { name: "Late" }),
      ).rejects.toMatchObject({ code: "REGISTRATION_CLOSED", statusCode: 403 });
    });

    it("publishes the new state through the realtime hook", async () => {
      const { racer, session } = await setupSession();
      const hook = vi.fn();
      racer.setRealtimeHook(hook);

      await racer.joinParticipant(session.code, { name: "Ana" });

      expect(hook).toHaveBeenCalledWith(
        session.code,
        "racer:state",
        expect.objectContaining({ participantCount: 1 }),
      );
    });
  });

  describe("participant authentication", () => {
    it("returns a participant token on join without exposing it in public state", async () => {
      const { racer, session, participants } = await setupSession({}, ["Ana"]);
      const joined = participants[0]!;
      expect(joined.participantToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
      const publicJson = JSON.stringify(
        await racer.getPublicState(session.code),
      );
      expect(publicJson).not.toContain(joined.participantToken);
      expect(publicJson).not.toContain("tokenHash");
    });

    it("rejects selection updates without a participant token", async () => {
      const { racer, session, participants } = await setupSession({}, ["Ana"]);
      await expect(
        racer.updateParticipantSelection(
          session.code,
          participants[0]!.participantId,
          undefined,
          { ready: true },
        ),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED", statusCode: 401 });
    });

    it("rejects selection updates signed with another participant's token", async () => {
      const { racer, session, participants } = await setupSession({}, [
        "Ana",
        "Bia",
      ]);
      await expect(
        racer.updateParticipantSelection(
          session.code,
          participants[0]!.participantId,
          participants[1]!.participantToken,
          { species: "dragon", ready: false },
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
      const state = await racer.getPublicState(session.code);
      expect(state.allParticipants[0]!.readinessStatus).toBe("SELECTING");
    });

    it("rejects legacy persisted participants without a token hash instead of crashing", async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "racer-legacy-"));
      const storePath = path.join(dir, "store.json");
      try {
        const raffle = new InMemoryRafflePort();
        const racer = new MascotRacerService(storePath, raffle);
        const race = racer.createRace({ title: "Legacy" });
        const session = await racer.createSession(race.id);
        const joined = await racer.joinParticipant(session.code, {
          name: "Ana",
        });
        const store = JSON.parse(fs.readFileSync(storePath, "utf-8"));
        for (const s of store.sessions) {
          for (const p of s.participants) delete p.tokenHash;
        }
        fs.writeFileSync(storePath, JSON.stringify(store));

        const restarted = new MascotRacerService(storePath, raffle);
        await expect(
          restarted.updateParticipantSelection(
            session.code,
            joined.participantId,
            joined.participantToken,
            { ready: true },
          ),
        ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
  });

  describe("host tokens", () => {
    function withStore<T>(run: (storePath: string) => Promise<T>) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "racer-host-"));
      return run(path.join(dir, "store.json")).finally(() =>
        fs.rmSync(dir, { recursive: true, force: true }),
      );
    }

    it("persists only hashes of the host token", () =>
      withStore(async (storePath) => {
        const racer = new MascotRacerService(
          storePath,
          new InMemoryRafflePort(),
        );
        const race = racer.createRace({ title: "Hashed" });
        const session = await racer.createSession(race.id);
        expect(session.hostToken).toMatch(/^[a-f0-9]{64}$/);

        const raw = fs.readFileSync(storePath, "utf-8");
        expect(raw).not.toContain(session.hostToken);
        const stored = JSON.parse(raw).sessions[0];
        expect(stored).not.toHaveProperty("hostToken");
        expect(stored.hostTokenHashes).toHaveLength(1);
      }));

    it("gives a returning host a new token and keeps the earlier ones valid", async () => {
      const { racer, race, session } = await setupSession({}, ["Ana"]);
      const again = await racer.createSession(race.id);

      expect(again.code).toBe(session.code);
      expect(again.hostToken).not.toBe(session.hostToken);
      await expect(
        racer.getAdminState(session.code, session.hostToken),
      ).resolves.toBeDefined();
      await expect(
        racer.getAdminState(session.code, again.hostToken),
      ).resolves.toBeDefined();
    });

    it("expires the oldest host token after ten newer ones", async () => {
      const { racer, race, session } = await setupSession();
      const tokens = [session.hostToken];
      for (let i = 0; i < 10; i++)
        tokens.push((await racer.createSession(race.id)).hostToken);

      await expect(
        racer.getAdminState(session.code, tokens[0]),
      ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
      for (const token of tokens.slice(1))
        await expect(
          racer.getAdminState(session.code, token),
        ).resolves.toBeDefined();
    });

    it("upgrades sessions saved with the host token in clear", () =>
      withStore(async (storePath) => {
        const raffle = new InMemoryRafflePort();
        const racer = new MascotRacerService(storePath, raffle);
        const race = racer.createRace({ title: "Legacy host" });
        const session = await racer.createSession(race.id);
        const legacyToken = "a".repeat(64);
        const store = JSON.parse(fs.readFileSync(storePath, "utf-8"));
        for (const stored of store.sessions) {
          delete stored.hostTokenHashes;
          stored.hostToken = legacyToken;
          stored.hostTokenHash = createHash("sha256")
            .update(legacyToken)
            .digest("hex");
        }
        fs.writeFileSync(storePath, JSON.stringify(store));

        const restarted = new MascotRacerService(storePath, raffle);
        await restarted.setRegistration(session.code, legacyToken, false);

        const raw = fs.readFileSync(storePath, "utf-8");
        expect(raw).not.toContain(legacyToken);
        expect(JSON.parse(raw).sessions[0]).not.toHaveProperty("hostTokenHash");
        await expect(
          restarted.getAdminState(session.code, session.hostToken),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });
      }));

    it("finishes a race started before a restart without any stored token", () =>
      withStore(async (storePath) => {
        const raffle = new InMemoryRafflePort();
        const racer = new MascotRacerService(storePath, raffle);
        const race = racer.createRace({
          title: "Restart",
          durationSeconds: 10,
        });
        const session = await racer.createSession(race.id);
        const ana = await racer.joinParticipant(session.code, { name: "Ana" });
        await racer.updateParticipantSelection(
          session.code,
          ana.participantId,
          ana.participantToken,
          { ready: true },
        );
        await racer.setRegistration(session.code, session.hostToken, false);
        await racer.startRace(session.code, session.hostToken);

        const restarted = new MascotRacerService(storePath, raffle);
        vi.advanceTimersByTime(13_000);
        const state = await restarted.getPublicState(session.code);
        expect(state.status).toBe("revealed");
        expect(state.winners).toEqual([
          expect.objectContaining({ participantId: ana.participantId }),
        ]);
      }));
  });

  describe("logging", () => {
    it("does not write debug traces with tokens or participant names", async () => {
      const log = vi.spyOn(console, "log");
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "racer-log-"));
      const storePath = path.join(dir, "store.json");
      try {
        const raffle = new InMemoryRafflePort();
        const racer = new MascotRacerService(storePath, raffle);
        const race = racer.createRace({ title: "Quiet" });
        const session = await racer.createSession(race.id);
        for (let i = 0; i < 30; i++) {
          await racer.joinParticipant(session.code, { name: `Secret ${i}` });
        }
        await racer.setRegistration(session.code, session.hostToken, false);
        new MascotRacerService(storePath, raffle);
        expect(log).not.toHaveBeenCalled();
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
  });

  describe("ready check", () => {
    it("locks an empty session and refuses to start it", async () => {
      const { racer, session } = await setupSession();
      const state = await racer.setRegistration(
        session.code,
        session.hostToken,
        false,
      );
      expect(state.status).toBe("locked");
      expect(state.readiness.startBlockedReason).toBe(
        "Nenhum participante elegível.",
      );
      await expect(
        racer.startRace(session.code, session.hostToken),
      ).rejects.toMatchObject({ code: "NO_ELIGIBLE_PARTICIPANTS" });
    });

    it("skips the ready check when everyone confirmed before closing", async () => {
      const { racer, session, participants } = await setupSession({}, ["Ana"]);
      await racer.updateParticipantSelection(
        session.code,
        participants[0]!.participantId,
        participants[0]!.participantToken,
        { ready: true },
      );
      const state = await racer.setRegistration(
        session.code,
        session.hostToken,
        false,
      );
      expect(state.status).toBe("ready_to_start");
      expect(state.readiness.canStartRace).toBe(true);
      expect(state.selectionExpiresAt).toBe("2026-11-25T14:00:30.000Z");
    });

    it("returns to the ready check when a participant withdraws readiness", async () => {
      const { racer, session, participants } = await setupSession({}, [
        "Ana",
        "Bia",
      ]);
      for (const p of participants) {
        await racer.updateParticipantSelection(
          session.code,
          p.participantId,
          p.participantToken,
          {
            ready: true,
          },
        );
      }
      await racer.setRegistration(session.code, session.hostToken, false);

      const { state } = await racer.updateParticipantSelection(
        session.code,
        participants[1]!.participantId,
        participants[1]!.participantToken,
        { ready: false },
      );

      expect(state.status).toBe("ready_check");
      expect(state.readiness).toMatchObject({
        canStartRace: false,
        selecting: 1,
        ready: 1,
        startBlockedReason: "Aguardando 1 participante.",
      });
    });

    it("unblocks the start when the last pending participant is removed", async () => {
      const { racer, session, participants } = await setupSession({}, [
        "Ana",
        "Bia",
      ]);
      await racer.updateParticipantSelection(
        session.code,
        participants[0]!.participantId,
        participants[0]!.participantToken,
        { ready: true },
      );
      await racer.setRegistration(session.code, session.hostToken, false);

      const state = await racer.removeParticipant(
        session.code,
        session.hostToken,
        participants[1]!.participantId,
      );

      expect(state.status).toBe("ready_to_start");
      expect(state.readiness).toMatchObject({ total: 1, removed: 1 });
      expect(state.allParticipants.map((p) => p.name)).toEqual(["Ana"]);
      await expect(
        racer.updateParticipantSelection(
          session.code,
          participants[1]!.participantId,
          participants[1]!.participantToken,
          {
            ready: true,
          },
        ),
      ).rejects.toMatchObject({ code: "PARTICIPANT_NOT_FOUND" });
    });

    it("reopening registration returns to the lobby and clears the selection window", async () => {
      const { racer, session } = await setupSession({}, ["Ana"]);
      await racer.setRegistration(session.code, session.hostToken, false);
      const state = await racer.setRegistration(
        session.code,
        session.hostToken,
        true,
      );
      expect(state).toMatchObject({
        status: "lobby",
        selectionStartsAt: null,
        selectionExpiresAt: null,
      });
      expect(state.readiness.startBlockedReason).toBe(
        "Aguardando fechamento das inscrições.",
      );
    });

    it("rejects species outside the catalog", async () => {
      const { racer, session, participants } = await setupSession({}, ["Ana"]);
      await expect(
        racer.updateParticipantSelection(
          session.code,
          participants[0]!.participantId,
          participants[0]!.participantToken,
          {
            species: "dragon",
          },
        ),
      ).rejects.toThrow();
    });
  });

  describe("race lifecycle", () => {
    async function readySession(
      raceInput: Record<string, unknown>,
      names: string[],
    ) {
      const ctx = await setupSession(raceInput, names);
      for (const p of ctx.participants) {
        await ctx.racer.updateParticipantSelection(
          ctx.session.code,
          p.participantId,
          p.participantToken,
          {
            ready: true,
          },
        );
      }
      await ctx.racer.setRegistration(
        ctx.session.code,
        ctx.session.hostToken,
        false,
      );
      return ctx;
    }

    it("runs countdown, race and reveal on the server clock", async () => {
      const { racer, raffle, session, participants } = await readySession(
        { durationSeconds: 10 },
        ["Ana", "Bia"],
      );
      const { code, hostToken } = session;

      const started = await racer.startRace(code, hostToken);
      expect(started).toMatchObject({
        status: "countdown",
        countdownEndsAt: "2026-11-25T14:00:03.000Z",
        raceEndsAt: "2026-11-25T14:00:13.000Z",
      });

      vi.advanceTimersByTime(3_000);
      const racing = await racer.getPublicState(code);
      expect(racing.status).toBe("racing");
      expect(racing.winners).toEqual([]);
      expect(racing.racers.every((r) => r.speedProfile.length === 4)).toBe(
        true,
      );

      // A second start while racing is a no-op and must not redraw.
      await racer.startRace(code, hostToken);
      expect(raffle.drawInputs).toEqual([{ roundNumber: 1, count: 1 }]);
      await expect(
        racer.updateParticipantSelection(
          code,
          participants[0]!.participantId,
          participants[0]!.participantToken,
          {
            ready: false,
          },
        ),
      ).rejects.toMatchObject({ code: "ROUND_LOCKED" });
      await expect(
        racer.removeParticipant(
          code,
          hostToken,
          participants[0]!.participantId,
        ),
      ).rejects.toMatchObject({ code: "ROUND_LOCKED" });
      await expect(
        racer.setRegistration(code, hostToken, true),
      ).rejects.toMatchObject({ code: "ROUND_LOCKED" });

      vi.advanceTimersByTime(10_000);
      const revealed = await racer.getPublicState(code);
      expect(revealed.status).toBe("revealed");
      expect(revealed.winners).toEqual([
        expect.objectContaining({
          participantId: participants[0]!.participantId,
          name: "Ana",
          position: 1,
          racerNumber: 1,
        }),
      ]);
      expect(revealed.history).toHaveLength(1);
      expect(revealed.history[0]!.winners).toEqual(revealed.winners);
      expect(revealed.history[0]!.eligibleCount).toBe(2);

      await expect(racer.startRace(code, hostToken)).rejects.toMatchObject({
        code: "ROUND_ALREADY_FINISHED",
      });
    });

    it("never draws more winners than eligible racers", async () => {
      const { racer, raffle, session } = await readySession(
        { winnerCount: 3 },
        ["Ana", "Bia"],
      );
      await racer.startRace(session.code, session.hostToken, {
        skipCountdown: true,
      });
      expect(raffle.drawInputs).toEqual([{ roundNumber: 1, count: 2 }]);
    });

    it("reveals on host demand only after the race started", async () => {
      const { racer, session } = await readySession({}, ["Ana"]);
      await expect(
        racer.revealRace(session.code, session.hostToken),
      ).rejects.toMatchObject({ code: "RACE_NOT_STARTED" });

      await racer.startRace(session.code, session.hostToken);
      const state = await racer.revealRace(session.code, session.hostToken);
      expect(state.status).toBe("revealed");
      expect(state.winners).toHaveLength(1);
    });

    it.each([
      [false, 1],
      [true, 2],
    ])(
      "with allowRepeatWinners=%j the next round has %i eligible racers",
      async (allowRepeatWinners, eligible) => {
        const { racer, session } = await readySession({ allowRepeatWinners }, [
          "Ana",
          "Bia",
        ]);
        await racer.startRace(session.code, session.hostToken);
        await racer.revealRace(session.code, session.hostToken);

        const next = await racer.nextRound(session.code, session.hostToken);

        expect(next.roundNumber).toBe(2);
        expect(next.readiness.eligible).toBe(eligible);
        expect(next.readiness.total).toBe(2);
      },
    );

    it("treats a finished session as terminal", async () => {
      const { racer, session, participants } = await readySession({}, ["Ana"]);
      const finished = await racer.finishSession(
        session.code,
        session.hostToken,
      );
      expect(finished.status).toBe("finished");

      await expect(
        racer.nextRound(session.code, session.hostToken),
      ).rejects.toMatchObject({ code: "RACE_FINISHED" });
      await expect(
        racer.updateParticipantSelection(
          session.code,
          participants[0]!.participantId,
          participants[0]!.participantToken,
          {
            ready: true,
          },
        ),
      ).rejects.toMatchObject({ code: "ROUND_LOCKED" });
      await expect(
        racer.setRegistration(session.code, session.hostToken, true),
      ).rejects.toMatchObject({ code: "ROUND_LOCKED" });
    });
  });

  describe("racer lanes", () => {
    it("groups more than 24 racers into peloton lanes led by the winner", async () => {
      const names = Array.from({ length: 30 }, (_, i) => `P${i + 1}`);
      const { racer, raffle, session, participants } = await setupSession(
        { durationSeconds: 5, selectionTimeoutSeconds: 10 },
        names,
      );
      const lobby = await racer.getPublicState(session.code);
      expect(lobby.racers).toHaveLength(24);
      expect(lobby.racers.every((r) => r.speedProfile.length === 0)).toBe(true);

      await racer.setRegistration(session.code, session.hostToken, false);
      vi.advanceTimersByTime(10_000);
      const autoReady = await racer.getPublicState(session.code);
      expect(autoReady.status).toBe("ready_to_start");

      // P25 shares lane 0 with P1 (25 % 24 wraps to lane 0).
      raffle.winnerIds = [participants[24]!.participantId];
      await racer.startRace(session.code, session.hostToken, {
        skipCountdown: true,
      });
      vi.advanceTimersByTime(5_000);
      const state = await racer.getPublicState(session.code);

      expect(state.status).toBe("revealed");
      expect(state.racers).toHaveLength(24);
      expect(state.racers.reduce((sum, r) => sum + r.pelotonSize, 0)).toBe(30);
      expect(state.racers[0]).toMatchObject({
        id: participants[24]!.participantId,
        name: "P25 (+1)",
        lane: 0,
        pelotonSize: 2,
        speedProfile: WINNER_PROFILE,
      });
      expect(state.racers[6]).toMatchObject({
        name: "P7",
        pelotonSize: 1,
      });
      expect(state.racers[6]!.speedProfile).not.toEqual(WINNER_PROFILE);
      expect(state.allParticipants).toHaveLength(30);
    });
  });
});
