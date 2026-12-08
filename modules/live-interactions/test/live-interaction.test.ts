import { describe, it, expect } from "vitest";
import { LiveInteractionService } from "../src/application/live-interaction-service.js";
import type { QuizActivity } from "@meetstack/contracts";

const sampleQuiz: QuizActivity = {
  id: "quiz-1",
  type: "quiz",
  title: "Quiz CI/CD",
  questions: [
    {
      id: "q-1",
      prompt: "O que significa CI?",
      options: ["Continuous Integration", "Code Inspection", "Cloud Infra"],
      correctIndex: 0,
      timeLimitSeconds: 30,
      points: 100,
    },
    {
      id: "q-2",
      prompt: "Qual algoritmo garante sorteio justo no MeetStack?",
      options: ["Bubble Sort", "Fisher-Yates", "Quick Sort"],
      correctIndex: 1,
      timeLimitSeconds: 30,
      points: 100,
    },
  ],
};

describe("LiveInteractionService - Quiz Engine", () => {
  it("hides correctIndex before reveal, scores once per participant, and computes leaderboard with ties", () => {
    const now = 1000;
    const service = new LiveInteractionService(() => now);
    const { code, hostToken } = service.createRoom({
      title: "Sala Quiz",
      quiz: sampleQuiz,
    });

    // Join 2 participants
    service.joinParticipant(code, { participantId: "p1", name: "Ana" });
    service.joinParticipant(code, { participantId: "p2", name: "Bruno" });

    // Open question 1
    const opened = service.openQuestion(code, hostToken);
    expect(opened.questionStatus).toBe("open");
    expect(opened.revealedCorrectIndex).toBeNull();

    // Ana answers correctly (twice -> second is duplicate and ignored)
    const first = service.submitAnswer(code, {
      participantId: "p1",
      selectedIndex: 0,
    });
    expect(first.accepted).toBe(true);
    const dup = service.submitAnswer(code, {
      participantId: "p1",
      selectedIndex: 1,
    });
    expect(dup.accepted).toBe(false);
    expect(dup.duplicate).toBe(true);

    // Bruno also answers correctly
    service.submitAnswer(code, { participantId: "p2", selectedIndex: 0 });

    // Before reveal: public state still hides correctIndex
    const beforeReveal = service.getPublicState(code, "p1");
    expect(beforeReveal.revealedCorrectIndex).toBeNull();
    expect(beforeReveal.myParticipant?.isCorrect).toBeNull();

    // Reveal
    const revealed = service.revealAnswer(code, hostToken);
    expect(revealed.revealedCorrectIndex).toBe(0);
    expect(revealed.leaderboard).toHaveLength(2);
    expect(revealed.leaderboard[0]?.score).toBe(100);
    expect(revealed.leaderboard[0]?.rank).toBe(1);
    expect(revealed.leaderboard[1]?.rank).toBe(1); // Tie!
  });

  it("rejects answers after server deadline expires", () => {
    let now = 10_000;
    const service = new LiveInteractionService(() => now);
    const { code, hostToken } = service.createRoom({
      title: "Timed Quiz",
      quiz: sampleQuiz,
    });
    service.joinParticipant(code, { participantId: "p1", name: "Carlos" });
    service.openQuestion(code, hostToken);

    now += 31_000; // past 30s limit
    expect(() =>
      service.submitAnswer(code, { participantId: "p1", selectedIndex: 0 }),
    ).toThrow("Tempo esgotado");
  });

  it("reuses same quiz in a second room with an empty leaderboard", () => {
    const service = new LiveInteractionService();
    const room1 = service.createRoom({ title: "Sala 1", quiz: sampleQuiz });
    service.joinParticipant(room1.code, { participantId: "p1", name: "Ana" });
    service.openQuestion(room1.code, room1.hostToken);
    service.submitAnswer(room1.code, { participantId: "p1", selectedIndex: 0 });
    service.revealAnswer(room1.code, room1.hostToken);

    const room2 = service.createRoom({ title: "Sala 2", quiz: sampleQuiz });
    expect(room2.state.participantCount).toBe(0);
    expect(room2.state.leaderboard).toEqual([]);
  });
});
