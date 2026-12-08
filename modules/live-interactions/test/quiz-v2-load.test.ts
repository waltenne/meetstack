import { describe, it, expect } from "vitest";
import { QuizManagementService, QuizSessionService } from "../src/server.js";

describe("Quiz 2.0 Performance & Load Validation", () => {
  it("handles 500 concurrent participants joining, answering, and computing leaderboard within SLA", () => {
    const mgmt = new QuizManagementService();
    const sessions = new QuizSessionService(mgmt);

    const quiz = mgmt.createQuiz({ title: "Load Test 500" });
    mgmt.addQuestion(quiz.id, {
      type: "single_choice",
      title: "Q1",
      timeLimitSeconds: 60,
      scoringMode: "time_based",
      maxPoints: 1000,
      options: [
        { id: "o1", content: "Yes", position: 0, isCorrect: true },
        { id: "o2", content: "No", position: 1, isCorrect: false },
      ],
    });
    mgmt.publishQuiz(quiz.id);

    const { sessionId, joinCode, hostToken } = sessions.createSession(quiz.id);
    sessions.startQuiz(sessionId, hostToken);
    sessions.startQuestion(sessionId, hostToken);

    const startJoin = performance.now();
    const participants: Array<{ id: string; token: string }> = [];
    for (let i = 0; i < 500; i++) {
      const joined = sessions.joinByCode(joinCode, {
        displayName: `User_${i}`,
      });
      participants.push({
        id: joined.participantId,
        token: joined.participantToken,
      });
    }
    const joinMs = performance.now() - startJoin;

    const startAns = performance.now();
    for (let i = 0; i < 500; i++) {
      const p = participants[i]!;
      const res = sessions.submitAnswer(sessionId, {
        participantId: p.id,
        participantToken: p.token,
        payload: {
          type: "single_choice",
          selectedOptionId: i % 2 === 0 ? "o1" : "o2",
        },
      });
      expect(res.accepted).toBe(true);
    }
    const ansMs = performance.now() - startAns;

    const startBoard = performance.now();
    const boardState = sessions.showLeaderboard(sessionId, hostToken);
    const boardMs = performance.now() - startBoard;

    expect(boardState.participantCount).toBe(500);
    expect(boardState.answerCount).toBe(500);
    expect(joinMs).toBeLessThan(2000);
    expect(ansMs).toBeLessThan(3000);
    expect(boardMs).toBeLessThan(500);
  });

  it("validates progressive load tiers (10, 50, 100, 250, 500) and QA-22 simultaneous session isolation", () => {
    const tiers = [10, 50, 100, 250, 500];
    const results: Array<{
      tier: number;
      joinMs: number;
      answerMs: number;
      boardMs: number;
    }> = [];

    for (const count of tiers) {
      const mgmt = new QuizManagementService();
      const sessions = new QuizSessionService(mgmt);
      const quiz = mgmt.createQuiz({ title: `Tier ${count}` });
      mgmt.addQuestion(quiz.id, {
        type: "single_choice",
        title: "Q1",
        timeLimitSeconds: 60,
        scoringMode: "time_based",
        maxPoints: 1000,
        options: [
          { id: "o1", content: "A", position: 0, isCorrect: true },
          { id: "o2", content: "B", position: 1, isCorrect: false },
        ],
      });
      mgmt.publishQuiz(quiz.id);

      const s = sessions.createSession(quiz.id);
      sessions.startQuiz(s.sessionId, s.hostToken);
      sessions.startQuestion(s.sessionId, s.hostToken);

      const t0 = performance.now();
      const participants: Array<{ id: string; token: string }> = [];
      for (let i = 0; i < count; i++) {
        const j = sessions.joinByCode(s.joinCode, { displayName: `P_${i}` });
        participants.push({ id: j.participantId, token: j.participantToken });
      }
      const joinMs = Math.round(performance.now() - t0);

      const t1 = performance.now();
      for (let i = 0; i < count; i++) {
        const p = participants[i]!;
        sessions.submitAnswer(s.sessionId, {
          participantId: p.id,
          participantToken: p.token,
          payload: {
            type: "single_choice",
            selectedOptionId: i % 2 === 0 ? "o1" : "o2",
          },
        });
      }
      const answerMs = Math.round(performance.now() - t1);

      const t2 = performance.now();
      const board = sessions.showLeaderboard(s.sessionId, s.hostToken);
      const boardMs = Math.round(performance.now() - t2);

      expect(board.participantCount).toBe(count);
      expect(board.answerCount).toBe(count);
      results.push({ tier: count, joinMs, answerMs, boardMs });
    }

    expect(results).toHaveLength(5);

    // QA-22: Two simultaneous sessions on the same quiz stay strictly isolated
    const mgmt = new QuizManagementService();
    const sessions = new QuizSessionService(mgmt);
    const quiz = mgmt.createQuiz({ title: "Concurrent Quiz" });
    mgmt.addQuestion(quiz.id, {
      type: "single_choice",
      title: "Isolation Q1",
      options: [
        { id: "o1", content: "Yes", position: 0, isCorrect: true },
        { id: "o2", content: "No", position: 1, isCorrect: false },
      ],
    });
    mgmt.publishQuiz(quiz.id);

    const s1 = sessions.createSession(quiz.id);
    const s2 = sessions.createSession(quiz.id);
    expect(s1.joinCode).not.toBe(s2.joinCode);

    const p1 = sessions.joinByCode(s1.joinCode, { displayName: "Alice" });
    sessions.joinByCode(s2.joinCode, { displayName: "Bob" });

    sessions.startQuiz(s1.sessionId, s1.hostToken);
    sessions.startQuestion(s1.sessionId, s1.hostToken);

    // s2 MUST still be in LOBBY and cannot accept s1's participant token
    expect(sessions.getPublicState(s2.sessionId).status).toBe("LOBBY");
    expect(sessions.getPublicState(s2.sessionId).participantCount).toBe(1);
    expect(() =>
      sessions.getPublicState(
        s2.sessionId,
        p1.participantId,
        p1.participantToken,
      ),
    ).toThrow();
  });
});
