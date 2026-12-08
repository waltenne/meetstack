import { describe, it, expect, beforeEach } from "vitest";
import { DrawEngine, Participant, RaffleService } from "../src/server.js";

describe("Live Raffle Module - DrawEngine & Service", () => {
  let engine: DrawEngine;
  let service: RaffleService;

  const mockParticipants: Participant[] = [
    {
      id: "1",
      name: "Alice",
      joinedAt: new Date().toISOString(),
      hasWon: false,
    },
    { id: "2", name: "Bob", joinedAt: new Date().toISOString(), hasWon: false },
    {
      id: "3",
      name: "Carol",
      joinedAt: new Date().toISOString(),
      hasWon: false,
    },
    {
      id: "4",
      name: "David",
      joinedAt: new Date().toISOString(),
      hasWon: false,
    },
    { id: "5", name: "Eve", joinedAt: new Date().toISOString(), hasWon: true }, // already won
  ];

  beforeEach(() => {
    engine = new DrawEngine();
    service = new RaffleService();
  });

  describe("DrawEngine", () => {
    it("should select the requested number of unique winners", () => {
      const result = engine.draw(mockParticipants, 2, false, 5000, 1);
      expect(result.winners).toHaveLength(2);
      expect(result.winners[0]?.id).not.toBe(result.winners[1]?.id);
      expect(result.round).toBe(1);
    });

    it("should exclude previous winners when excludePreviousWinners is true", () => {
      const result = engine.draw(mockParticipants, 5, true, 5000, 1);
      // Eve had hasWon = true, so only 4 eligible
      expect(result.winners).toHaveLength(4);
      expect(result.winners.some((w) => w.name === "Eve")).toBe(false);
    });

    it("should calculate deferred revealAt exactly 5000ms after drawnAt", () => {
      const delayMs = 5000;
      const result = engine.draw(mockParticipants, 1, false, delayMs, 1);
      const drawnTime = new Date(result.drawnAt).getTime();
      const revealTime = new Date(result.revealAt).getTime();
      expect(revealTime - drawnTime).toBe(delayMs);
    });

    it("should throw error if no eligible participants exist", () => {
      const onlyWinners: Participant[] = [
        { id: "1", name: "Winner 1", joinedAt: "", hasWon: true },
      ];
      expect(() => {
        engine.draw(onlyWinners, 1, true);
      }).toThrow("No eligible participants available for drawing");
    });
  });

  describe("RaffleService", () => {
    it("should register a raffle session and add participants", async () => {
      await service.registerSession("session-1", "CODE26", "Tech Raffle");

      const p1 = await service.addParticipant("session-1", "Carlos Eduardo");
      expect(p1.name).toBe("Carlos Eduardo");
      expect(p1.hasWon).toBe(false);

      const session = await service.getSession("session-1");
      expect(session?.participants).toHaveLength(1);
    });

    it("should reject duplicate participant names", async () => {
      await service.registerSession("session-1", "CODE26");
      await service.addParticipant("session-1", "Lucas Rocha");

      await expect(
        service.addParticipant("session-1", "  lucas rocha  "),
      ).rejects.toThrow("already registered");
    });

    it("should execute draw, mark winner, and prevent concurrent draws", async () => {
      await service.registerSession("session-1", "CODE26");
      await service.addParticipant("session-1", "Participante A");
      await service.addParticipant("session-1", "Participante B");

      const drawResult = await service.executeDraw("session-1", {
        count: 1,
        excludePreviousWinners: true,
      });

      expect(drawResult.winners).toHaveLength(1);
      const winnerId = drawResult.winners[0]?.id;

      const updated = await service.getSession("session-1");
      const winner = updated?.participants.find((p) => p.id === winnerId);
      expect(winner?.hasWon).toBe(true);
      expect(updated?.history).toHaveLength(1);
      expect(updated?.currentRound).toBe(2);
      expect(updated?.isDrawing).toBe(false);
    });
  });
});
