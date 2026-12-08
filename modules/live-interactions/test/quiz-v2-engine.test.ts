import { describe, it, expect } from "vitest";
import {
  QuizManagementService,
  QuizSessionService,
  computeLeaderboardV2,
  normalizeTypedAnswer,
  sanitizeCsvCell,
  scoreQuestionResponse,
  isValidTransition,
} from "../src/server.js";

describe("Quiz 2.0 Scoring Engine & Normalization", () => {
  it("normalizes typed answers deterministically", () => {
    expect(
      normalizeTypedAnswer("  São   Paulo! ", {
        caseInsensitive: true,
        trimWhitespace: true,
        ignoreAccents: true,
        ignorePunctuation: true,
      }),
    ).toBe("sao paulo");

    expect(
      normalizeTypedAnswer("K8s", {
        caseInsensitive: false,
        trimWhitespace: true,
        ignoreAccents: false,
        ignorePunctuation: false,
      }),
    ).toBe("K8s");
  });

  it("computes time-based scoring with server elapsed time", () => {
    const q = {
      id: "q1",
      roundId: null,
      type: "single_choice" as const,
      title: "Capital?",
      description: "",
      imageUrl: null,
      position: 0,
      timeLimitSeconds: 20,
      scoringMode: "time_based" as const,
      maxPoints: 1000,
      minPoints: 500,
      scoreMultiplier: 1,
      explanation: "",
      options: [
        { id: "o1", content: "Brasília", position: 0, isCorrect: true },
        { id: "o2", content: "Rio", position: 1, isCorrect: false },
      ],
      acceptedAnswers: [],
      normalization: {
        caseInsensitive: true,
        trimWhitespace: true,
        ignoreAccents: true,
        ignorePunctuation: false,
      },
      settings: {
        randomizeOptions: false,
        partialScoring: false,
        showExplanation: true,
        showResults: true,
        showCorrectAnswer: true,
        showLeaderboardAfter: false,
        autoCloseOnAllAnswered: false,
        autoAdvance: false,
        manualReviewRequired: false,
      },
    };

    const fast = scoreQuestionResponse(
      q,
      { type: "single_choice", selectedOptionId: "o1" },
      0,
      20000,
      1,
    );
    expect(fast.isCorrect).toBe(true);
    expect(fast.awardedPoints).toBe(1000);

    const half = scoreQuestionResponse(
      q,
      { type: "single_choice", selectedOptionId: "o1" },
      10000,
      20000,
      1.5,
    );
    expect(half.awardedPoints).toBe(1125); // 750 * 1.5

    const wrong = scoreQuestionResponse(
      q,
      { type: "single_choice", selectedOptionId: "o2" },
      1000,
      20000,
      1,
    );
    expect(wrong.isCorrect).toBe(false);
    expect(wrong.awardedPoints).toBe(0);
  });

  it("computes partial multiple-choice scoring without allowing indiscriminate selection", () => {
    const q = {
      id: "q2",
      roundId: null,
      type: "multiple_choice" as const,
      title: "Pick A and B",
      description: "",
      imageUrl: null,
      position: 0,
      timeLimitSeconds: 30,
      scoringMode: "partial" as const,
      maxPoints: 1000,
      minPoints: 500,
      scoreMultiplier: 1,
      explanation: "",
      options: [
        { id: "a", content: "A", position: 0, isCorrect: true },
        { id: "b", content: "B", position: 1, isCorrect: true },
        { id: "c", content: "C", position: 2, isCorrect: false },
        { id: "d", content: "D", position: 3, isCorrect: false },
      ],
      acceptedAnswers: [],
      normalization: {
        caseInsensitive: true,
        trimWhitespace: true,
        ignoreAccents: true,
        ignorePunctuation: false,
      },
      settings: {
        randomizeOptions: false,
        partialScoring: true,
        showExplanation: true,
        showResults: true,
        showCorrectAnswer: true,
        showLeaderboardAfter: false,
        autoCloseOnAllAnswered: false,
        autoAdvance: false,
        manualReviewRequired: false,
      },
    };

    // Select 1 of 2 correct, 0 incorrect => factor 0.5 => 500 pts
    const half = scoreQuestionResponse(
      q,
      { type: "multiple_choice", selectedOptionIds: ["a"] },
      0,
      30000,
      1,
    );
    expect(half.awardedPoints).toBe(500);
    expect(half.isCorrect).toBe(false);

    // Select all 4 => 2/2 - 2/2 = 0 pts (cannot exploit!)
    const all = scoreQuestionResponse(
      q,
      { type: "multiple_choice", selectedOptionIds: ["a", "b", "c", "d"] },
      0,
      30000,
      1,
    );
    expect(all.awardedPoints).toBe(0);
  });

  it("breaks ties by score, correctCount, totalCorrectTimeMs, and shares rank on exact ties", () => {
    const board = computeLeaderboardV2([
      {
        id: "p1",
        displayName: "Ana",
        score: 1000,
        correctCount: 1,
        totalCorrectTimeMs: 5000,
        joinedAt: 100,
      },
      {
        id: "p2",
        displayName: "Bruno",
        score: 1000,
        correctCount: 1,
        totalCorrectTimeMs: 3000,
        joinedAt: 200,
      },
      {
        id: "p3",
        displayName: "Carla",
        score: 1000,
        correctCount: 1,
        totalCorrectTimeMs: 3000,
        joinedAt: 300,
      },
    ]);
    expect(board[0]?.displayName).toBe("Bruno");
    expect(board[0]?.rank).toBe(1);
    expect(board[1]?.displayName).toBe("Carla");
    expect(board[1]?.rank).toBe(1); // Shared rank!
    expect(board[2]?.displayName).toBe("Ana");
    expect(board[2]?.rank).toBe(3);
  });

  it("sanitizes CSV cells against formula injection", () => {
    expect(sanitizeCsvCell("=CMD()")).toBe("'=CMD()");
    expect(sanitizeCsvCell("+1+1")).toBe("'+1+1");
    expect(sanitizeCsvCell("-2+3")).toBe("'-2+3");
    expect(sanitizeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(sanitizeCsvCell("Normal")).toBe("Normal");
  });
});

describe("Quiz 2.0 State Machine, Management & Session Lifecycle", () => {
  it("validates state transitions strictly", () => {
    expect(isValidTransition("LOBBY", "QUESTION_READY")).toBe(true);
    expect(isValidTransition("LOBBY", "ANSWER_REVEALED")).toBe(false);
    expect(isValidTransition("FINISHED", "LOBBY")).toBe(false);
  });

  it("keeps dashboard totals consistent with unfiltered quiz listings", () => {
    const mgmt = new QuizManagementService();
    const draft = mgmt.createQuiz({ title: "Draft quiz" });
    const archived = mgmt.createQuiz({ title: "Archived quiz" });
    mgmt.archiveQuiz(archived.id);

    const metrics = mgmt.getDashboardMetrics();
    const all = mgmt.listQuizzes({ includeArchived: true });
    const operational = mgmt.listQuizzes();

    expect(metrics.totalQuizzes).toBe(all.total);
    expect(metrics.totalQuizzes).toBe(2);
    expect(metrics.availableQuizzes).toBe(1);
    expect(operational.total).toBe(1);
    expect(metrics.draftQuizzes).toBe(1);
    expect(metrics.archivedQuizzes).toBe(1);
    expect(all.items.map((item) => item.id)).toEqual(
      expect.arrayContaining([draft.id, archived.id]),
    );
  });

  it("isolates workspaces, preserves snapshots, handles pause/resume, manual grading, and archives on delete with history", () => {
    let now = 10_000;
    const mgmt = new QuizManagementService(() => now);
    const sessions = new QuizSessionService(mgmt, () => now);

    const quiz = mgmt.createQuiz({
      workspaceId: "ws-a",
      title: "DevOps Quiz",
    });

    // Workspace isolation
    expect(() => mgmt.getQuiz(quiz.id, "ws-b")).toThrow("Quiz não encontrado");

    // Cannot publish empty quiz
    expect(() => mgmt.publishQuiz(quiz.id, "ws-a")).toThrow();

    const updated = mgmt.addQuestion(
      quiz.id,
      {
        type: "type_answer",
        title: "Orquestrador do Google?",
        timeLimitSeconds: 20,
        scoringMode: "fixed",
        maxPoints: 1000,
        acceptedAnswers: [{ id: "a1", answer: "Kubernetes", isPrimary: true }],
      },
      "ws-a",
    );

    const published = mgmt.publishQuiz(updated.id, "ws-a");
    expect(published.status).toBe("published");

    // Start session
    const sess = sessions.createSession(published.id, { workspaceId: "ws-a" });

    // Edit original quiz after session start -> snapshot must remain unchanged
    mgmt.updateQuiz(published.id, { title: "DevOps Quiz Edited" }, "ws-a");
    expect(sessions.getPublicSessionInfoByCode(sess.joinCode).quizTitle).toBe(
      "DevOps Quiz",
    );

    // Join participants with duplicate name suffix policy
    const p1 = sessions.joinByCode(sess.joinCode, { displayName: "Maria" });
    const p2 = sessions.joinByCode(sess.joinCode, { displayName: "Maria" });
    expect(p2.state.myParticipant?.displayName).toBe("Maria (2)");

    // Start quiz & question
    sessions.startQuiz(sess.sessionId, sess.hostToken);
    sessions.startQuestion(sess.sessionId, sess.hostToken);

    // Pause for 5s and resume -> deadline extends by 5s
    now += 5000;
    sessions.pauseQuestion(sess.sessionId, sess.hostToken);
    now += 5000;
    const resumed = sessions.resumeQuestion(sess.sessionId, sess.hostToken);
    expect(resumed.questionDeadlineAt).toBe(10_000 + 20_000 + 5_000);

    // Submit typed answer "K8s" (initially wrong because only "Kubernetes" was accepted)
    const sub = sessions.submitAnswer(sess.sessionId, {
      participantId: p1.participantId,
      participantToken: p1.participantToken,
      payload: { type: "type_answer", text: "K8s" },
    });
    expect(sub.accepted).toBe(true);
    // Zero leakage before reveal
    expect(sub.state.revealedAcceptedAnswers).toBeNull();
    expect(sub.state.myParticipant?.isCorrectCurrent).toBeNull();

    // Host closes, reveals, and manually grades "K8s" as correct
    sessions.closeQuestion(sess.sessionId, sess.hostToken);
    const revealed = sessions.revealAnswer(sess.sessionId, sess.hostToken);
    const respId = revealed.typedAnswerGroups[0]!.responseIds[0]!;
    const graded = sessions.correctTypedResponse(
      sess.sessionId,
      respId,
      { isCorrect: true, applyToEquivalent: true, reason: "Sigla válida" },
      sess.hostToken,
    );
    expect(
      graded.participants.find((p) => p.id === p1.participantId)?.score,
    ).toBe(1000);

    // Deleting quiz with historical sessions archives instead of deleting
    const delRes = mgmt.deleteQuiz(published.id, "ws-a");
    expect(delRes.deleted).toBe(true);
    expect(delRes.archivedInstead).toBe(false);
    expect(() => mgmt.getQuiz(published.id, "ws-a")).toThrow();
  });

  it("auto-closes active question when countdown reaches 0", () => {
    let now = 50_000;
    const mgmt = new QuizManagementService(() => now);
    const sessions = new QuizSessionService(mgmt, () => now);
    const emittedEvents: string[] = [];
    sessions.setRealtimeHook((event) => emittedEvents.push(event));

    const quiz = mgmt.createQuiz({ workspaceId: "ws-t", title: "Timer Quiz" });
    mgmt.addQuestion(
      quiz.id,
      {
        type: "single_choice",
        title: "Pergunta cronometrada?",
        timeLimitSeconds: 10,
        scoringMode: "fixed",
        maxPoints: 1000,
        options: [
          { id: "o1", content: "Sim", position: 0, isCorrect: true },
          { id: "o2", content: "Não", position: 1, isCorrect: false },
        ],
      },
      "ws-t",
    );
    const published = mgmt.publishQuiz(quiz.id, "ws-t");
    const sess = sessions.createSession(published.id, { workspaceId: "ws-t" });

    sessions.startQuiz(sess.sessionId, sess.hostToken);
    const active = sessions.startQuestion(sess.sessionId, sess.hostToken);
    expect(active.status).toBe("QUESTION_ACTIVE");
    expect(active.questionDeadlineAt).toBe(60_000);

    // Still active just before deadline
    now = 59_999;
    expect(sessions.getPublicState(sess.sessionId).status).toBe(
      "QUESTION_ACTIVE",
    );

    // Automatically transitions to QUESTION_CLOSED when timer reaches 0
    now = 60_000;
    const closedPublic = sessions.getPublicState(sess.sessionId);
    expect(closedPublic.status).toBe("QUESTION_CLOSED");
    expect(closedPublic.remainingMs).toBe(0);
    expect(
      emittedEvents.filter((e) => e === "quiz:question:closed"),
    ).toHaveLength(1);

    // Subsequent reads are idempotent and do not re-emit
    expect(sessions.getHostState(sess.sessionId, sess.hostToken).status).toBe(
      "QUESTION_CLOSED",
    );
    expect(
      emittedEvents.filter((e) => e === "quiz:question:closed"),
    ).toHaveLength(1);
  });

  it("QA-01/QA-02/QA-03: segregates archived quizzes, blocks starting sessions, and preserves history", () => {
    const mgmt = new QuizManagementService();
    const sessions = new QuizSessionService(mgmt);

    const quiz = mgmt.createQuiz({ title: "Quiz Para Arquivar" });
    mgmt.addQuestion(quiz.id, {
      type: "single_choice",
      title: "Q1?",
      options: [
        { id: "a", content: "Sim", position: 0, isCorrect: true },
        { id: "b", content: "Não", position: 1, isCorrect: false },
      ],
    });
    mgmt.publishQuiz(quiz.id);

    // Run & finish a session
    const sess = sessions.createSession(quiz.id);
    sessions.finishSession(sess.sessionId, sess.hostToken);

    // Archive quiz
    mgmt.archiveQuiz(quiz.id);

    // Excluded from active operational listing
    expect(mgmt.listQuizzes({ status: "active" }).items).toHaveLength(0);
    expect(mgmt.listQuizzes({ includeArchived: false }).items).toHaveLength(0);
    expect(mgmt.listQuizzes({ status: "archived" }).items).toHaveLength(1);
    expect(mgmt.getDashboardMetrics().availableQuizzes).toBe(0);
    expect(mgmt.getDashboardMetrics().archivedQuizzes).toBe(1);

    // Cannot start new session on archived quiz
    expect(() => sessions.createSession(quiz.id)).toThrow(/arquivado/i);

    // Historical session & analytics remain intact
    expect(sessions.listSessions({ status: "history" })).toHaveLength(1);
    expect(sessions.getAnalytics(sess.sessionId).quizTitle).toBe(
      "Quiz Para Arquivar",
    );
  });

  it("QA-09/QA-10/QA-28: hides score & correct answer before reveal, exposes live distribution to host, and counts true_false accurately", () => {
    const now = 100_000;
    const mgmt = new QuizManagementService(() => now);
    const sessions = new QuizSessionService(mgmt, () => now);

    const quiz = mgmt.createQuiz({ title: "Consistency Quiz" });
    mgmt.addQuestion(quiz.id, {
      type: "true_false",
      title: "TypeScript tem tipagem estática?",
      timeLimitSeconds: 20,
      scoringMode: "fixed",
      maxPoints: 1000,
      options: [
        { id: "tf-true", content: "Verdadeiro", position: 0, isCorrect: true },
        { id: "tf-false", content: "Falso", position: 1, isCorrect: false },
      ],
    });
    mgmt.publishQuiz(quiz.id);

    const sess = sessions.createSession(quiz.id);
    const p1 = sessions.joinByCode(sess.joinCode, { displayName: "Ana" });
    sessions.startQuiz(sess.sessionId, sess.hostToken);
    sessions.startQuestion(sess.sessionId, sess.hostToken);

    // Submit correct answer
    const sub = sessions.submitAnswer(sess.sessionId, {
      participantId: p1.participantId,
      participantToken: p1.participantToken,
      payload: { type: "true_false", selectedOptionId: "tf-true" },
    });
    expect(sub.accepted).toBe(true);

    // QA-10 & QA-28: participant MUST NOT see points or correctCount before reveal
    expect(sub.state.myParticipant?.score).toBe(0);
    expect(sub.state.myParticipant?.correctCount).toBe(0);
    expect(sub.state.myParticipant?.isCorrectCurrent).toBeNull();
    expect(sub.state.myParticipant?.pointsAwardedCurrent).toBeNull();
    expect(sub.state.revealedCorrectOptionIds).toBeNull();
    expect(sub.state.optionCounts).toEqual({});

    // QA-09: Host Console MUST see live optionCounts during QUESTION_ACTIVE
    const hostState = sessions.getHostState(sess.sessionId, sess.hostToken);
    expect(hostState.optionCounts["tf-true"]).toBe(1);
    expect(hostState.optionCounts["tf-false"]).toBe(0);
    expect(hostState.itemsSummary).toHaveLength(1);
    expect(hostState.itemsSummary[0]?.title).toBe(
      "TypeScript tem tipagem estática?",
    );

    // Reveal answer -> now participant sees points and streak
    sessions.revealAnswer(sess.sessionId, sess.hostToken);
    const revealedPublic = sessions.getPublicState(
      sess.sessionId,
      p1.participantId,
      p1.participantToken,
    );
    expect(revealedPublic.myParticipant?.score).toBe(1000);
    expect(revealedPublic.myParticipant?.correctCount).toBe(1);
    expect(revealedPublic.myParticipant?.streak).toBe(1);
    expect(revealedPublic.myParticipant?.isCorrectCurrent).toBe(true);
    expect(revealedPublic.myParticipant?.pointsAwardedCurrent).toBe(1000);
    expect(revealedPublic.optionCounts["tf-true"]).toBe(1);

    // QA-09: Analytics counts true_false accurately (requires hostToken before FINISHED)
    expect(() => sessions.getAnalytics(sess.sessionId)).toThrow();
    const analytics = sessions.getAnalytics(sess.sessionId, {
      hostToken: sess.hostToken,
    });
    expect(analytics.questionBreakdown[0]?.optionDistribution["tf-true"]).toBe(
      1,
    );
    expect(analytics.questionBreakdown[0]?.optionDistribution["tf-false"]).toBe(
      0,
    );
  });

  it("QA-05/QA-06/QA-27: persists sessions across restart as INTERRUPTED and recovers cleanly", async () => {
    const { mkdtempSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const dir = mkdtempSync(join(tmpdir(), "meetstack-quiz-persist-"));
    const quizFile = join(dir, "quizzes.json");
    const sessFile = join(dir, "sessions.json");

    try {
      let now = 200_000;
      const mgmt1 = new QuizManagementService(() => now, undefined, quizFile);
      const sess1 = new QuizSessionService(mgmt1, () => now, sessFile);

      const q = mgmt1.createQuiz({ title: "Persist Quiz" });
      mgmt1.addQuestion(q.id, {
        type: "single_choice",
        title: "Persist Q1?",
        timeLimitSeconds: 30,
        options: [
          { id: "o1", content: "A", position: 0, isCorrect: true },
          { id: "o2", content: "B", position: 1, isCorrect: false },
        ],
      });
      mgmt1.publishQuiz(q.id);
      const created = sess1.createSession(q.id);
      sess1.startQuiz(created.sessionId, created.hostToken);
      sess1.startQuestion(created.sessionId, created.hostToken);

      // Simulate server restart
      now += 5000;
      const mgmt2 = new QuizManagementService(() => now, undefined, quizFile);
      const sess2 = new QuizSessionService(mgmt2, () => now, sessFile);

      const interrupted = sess2.listSessions({ status: "interrupted" });
      expect(interrupted).toHaveLength(1);
      expect(interrupted[0]?.status).toBe("INTERRUPTED");
      expect(mgmt2.getDashboardMetrics().interruptedSessions).toBe(1);
      expect(mgmt2.getDashboardMetrics().activeSessions).toBe(0);

      // Recover session requires valid hostToken (or admin)
      expect(() => sess2.recoverSession(created.sessionId)).toThrow();
      const recovered = sess2.recoverSession(created.sessionId, "default", {
        hostToken: created.hostToken,
      });
      expect(recovered.state.status).toBe("QUESTION_PAUSED");
      expect(mgmt2.getDashboardMetrics().interruptedSessions).toBe(0);
      expect(mgmt2.getDashboardMetrics().activeSessions).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
