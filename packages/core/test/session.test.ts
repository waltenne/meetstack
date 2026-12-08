import { describe, it, expect, beforeEach } from "vitest";
import {
  CODE_CHARSET,
  generatePublicCode,
  InMemorySessionStore,
  SessionNotFoundError,
  SessionService,
} from "../src/index.js";

describe("MeetStack Core - SessionService & Codes", () => {
  let sessionService: SessionService;
  let store: InMemorySessionStore;

  beforeEach(() => {
    store = new InMemorySessionStore();
    sessionService = new SessionService(store);
  });

  describe("Public Code Generation", () => {
    it("should generate a 6-character uppercase code", () => {
      const code = generatePublicCode(6);
      expect(code).toHaveLength(6);
      expect(/^[A-Z0-9]{6}$/.test(code)).toBe(true);
    });

    it("should never use ambiguous characters (0, O, 1, I)", () => {
      for (let i = 0; i < 200; i++) {
        const code = generatePublicCode(6);
        expect(code).not.toContain("0");
        expect(code).not.toContain("O");
        expect(code).not.toContain("1");
        expect(code).not.toContain("I");
      }
    });

    it("should draw only from CODE_CHARSET", () => {
      for (let i = 0; i < 50; i++) {
        const code = generatePublicCode(6);
        for (const char of code) {
          expect(CODE_CHARSET.includes(char)).toBe(true);
        }
      }
    });
  });

  describe("Session Lifecycle", () => {
    it("should create a session with valid UUID, publicCode and pending status", async () => {
      const session = await sessionService.createSession({
        toolId: "live-raffle",
        title: "Meetup Tech Sorteio",
      });

      expect(session.id).toBeDefined();
      expect(session.publicCode).toHaveLength(6);
      expect(session.toolId).toBe("live-raffle");
      expect(session.status).toBe("pending");
      expect(session.version).toBe(1);

      const retrieved = await sessionService.getSession(session.id);
      expect(retrieved?.id).toBe(session.id);

      const byCode = await sessionService.getSessionByPublicCode(
        session.publicCode,
      );
      expect(byCode?.id).toBe(session.id);
    });

    it("should activate and close a session incrementing version", async () => {
      const session = await sessionService.createSession({
        toolId: "live-presentations",
      });

      const activated = await sessionService.activateSession(session.id);
      expect(activated.status).toBe("active");
      expect(activated.version).toBe(2);

      const closed = await sessionService.closeSession(session.id);
      expect(closed.status).toBe("finished");
      expect(closed.version).toBe(3);
    });

    it("should throw SessionNotFoundError for unknown session IDs", async () => {
      await expect(
        sessionService.getSessionOrThrow(
          "00000000-0000-0000-0000-000000000000",
        ),
      ).rejects.toThrow(SessionNotFoundError);
    });
  });
});
