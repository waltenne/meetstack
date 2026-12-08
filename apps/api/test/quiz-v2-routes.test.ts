import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildServer } from "../src/server.js";

describe("Quiz 2.0 REST API Integration", () => {
  const app = buildServer();

  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("supports end-to-end quiz CRUD, publish, session, join, answer, reveal, analytics & CSV export", async () => {
    // 1. Create quiz
    const createRes = await app.inject({
      method: "POST",
      url: "/api/quizzes",
      payload: { title: "Integration Quiz", description: "API test" },
    });
    expect(createRes.statusCode).toBe(201);
    const quiz = JSON.parse(createRes.payload);

    // 2. Add single_choice question
    const addQRes = await app.inject({
      method: "POST",
      url: `/api/quizzes/${quiz.id}/questions`,
      payload: {
        type: "single_choice",
        title: "2 + 2?",
        timeLimitSeconds: 30,
        scoringMode: "fixed",
        maxPoints: 500,
        options: [
          { id: "o1", content: "3", position: 0, isCorrect: false },
          { id: "o2", content: "4", position: 1, isCorrect: true },
        ],
      },
    });
    expect(addQRes.statusCode).toBe(201);

    // 3. Publish
    const pubRes = await app.inject({
      method: "POST",
      url: `/api/quizzes/${quiz.id}/publish`,
    });
    expect(pubRes.statusCode).toBe(200);
    expect(JSON.parse(pubRes.payload).status).toBe("published");

    // 4. Create session
    const sessRes = await app.inject({
      method: "POST",
      url: `/api/quizzes/${quiz.id}/sessions`,
    });
    expect(sessRes.statusCode).toBe(201);
    const { sessionId, joinCode, hostToken } = JSON.parse(sessRes.payload);

    // 5. Public join
    const joinRes = await app.inject({
      method: "POST",
      url: `/api/public/quiz-sessions/${joinCode}/join`,
      payload: { displayName: "Alice" },
    });
    expect(joinRes.statusCode).toBe(201);
    const { participantId, participantToken } = JSON.parse(joinRes.payload);

    // 6. Unauthorized host action fails with 403
    const unauthRes = await app.inject({
      method: "POST",
      url: `/api/quiz-sessions/${sessionId}/start`,
      headers: { authorization: "Bearer wrong-token" },
    });
    expect(unauthRes.statusCode).toBe(403);

    // 7. Start quiz & question
    await app.inject({
      method: "POST",
      url: `/api/quiz-sessions/${sessionId}/start`,
      headers: { authorization: `Bearer ${hostToken}` },
    });
    await app.inject({
      method: "POST",
      url: `/api/quiz-sessions/${sessionId}/start-question`,
      headers: { authorization: `Bearer ${hostToken}` },
    });

    // 8. Submit answer
    const ansRes = await app.inject({
      method: "POST",
      url: `/api/public/quiz-sessions/${sessionId}/answers`,
      payload: {
        participantId,
        participantToken,
        payload: { type: "single_choice", selectedOptionId: "o2" },
      },
    });
    expect(ansRes.statusCode).toBe(200);
    const ansBody = JSON.parse(ansRes.payload);
    expect(ansBody.accepted).toBe(true);
    expect(ansBody.state.revealedCorrectOptionIds).toBeNull();

    // 9. Reveal & finish
    await app.inject({
      method: "POST",
      url: `/api/quiz-sessions/${sessionId}/reveal-answer`,
      headers: { authorization: `Bearer ${hostToken}` },
    });
    await app.inject({
      method: "POST",
      url: `/api/quiz-sessions/${sessionId}/finish`,
      headers: { authorization: `Bearer ${hostToken}` },
    });

    // 9b. Anti-leakage: public analytics blocked during podium suspense before champion reveal
    const suspenseAnalyticsRes = await app.inject({
      method: "GET",
      url: `/api/quiz-sessions/${sessionId}/analytics`,
    });
    expect(suspenseAnalyticsRes.statusCode).toBe(403);

    // 9c. Unauthorized podium action fails with 403; authorized skip completes ceremony
    const unauthPodium = await app.inject({
      method: "POST",
      url: `/api/quiz-sessions/${sessionId}/podium/skip`,
      headers: { authorization: "Bearer wrong-token" },
    });
    expect(unauthPodium.statusCode).toBe(403);

    const skipPodiumRes = await app.inject({
      method: "POST",
      url: `/api/quiz-sessions/${sessionId}/podium/skip`,
      headers: { authorization: `Bearer ${hostToken}` },
    });
    expect(skipPodiumRes.statusCode).toBe(200);
    const skippedState = JSON.parse(skipPodiumRes.payload);
    expect(skippedState.podiumState.ceremonyCompleted).toBe(true);
    expect(skippedState.podiumState.revealedRanks).toContain(1);

    // 10. Analytics & CSV export (available publicly once ceremony reveals champion)
    const analyticsRes = await app.inject({
      method: "GET",
      url: `/api/quiz-sessions/${sessionId}/analytics`,
    });
    expect(analyticsRes.statusCode).toBe(200);
    const analytics = JSON.parse(analyticsRes.payload);
    expect(analytics.totalParticipants).toBe(1);
    expect(analytics.leaderboard[0].score).toBe(500);

    const csvRes = await app.inject({
      method: "GET",
      url: `/api/quiz-sessions/${sessionId}/export?format=leaderboard-csv`,
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.payload).toContain("Alice,500");
  });

  it("QA-01/QA-02/QA-04: excludes archived quizzes from default GET /api/quizzes, blocks session start on archived quiz, and manages active/history sessions", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/quizzes",
      payload: { title: "Archived API Test Quiz" },
    });
    const quiz = JSON.parse(createRes.payload);
    await app.inject({
      method: "POST",
      url: `/api/quizzes/${quiz.id}/questions`,
      payload: {
        type: "single_choice",
        title: "Q1?",
        options: [
          { id: "o1", content: "Yes", position: 0, isCorrect: true },
          { id: "o2", content: "No", position: 1, isCorrect: false },
        ],
      },
    });
    await app.inject({
      method: "POST",
      url: `/api/quizzes/${quiz.id}/archive`,
    });

    // Default listing excludes archived quizzes
    const defaultList = await app.inject({
      method: "GET",
      url: "/api/quizzes",
    });
    const defaultItems = JSON.parse(defaultList.payload).items as Array<{
      id: string;
    }>;
    expect(defaultItems.some((q) => q.id === quiz.id)).toBe(false);

    // Explicit archived listing includes it
    const archList = await app.inject({
      method: "GET",
      url: "/api/quizzes?status=archived",
    });
    const archItems = JSON.parse(archList.payload).items as Array<{
      id: string;
    }>;
    expect(archItems.some((q) => q.id === quiz.id)).toBe(true);

    // Starting session on archived quiz fails with 409
    const startArch = await app.inject({
      method: "POST",
      url: `/api/quizzes/${quiz.id}/sessions`,
    });
    expect(startArch.statusCode).toBe(409);

    // Restore, start session, verify GET /api/quiz-sessions?status=active, then force-close
    await app.inject({
      method: "POST",
      url: `/api/quizzes/${quiz.id}/restore`,
    });
    const started = await app.inject({
      method: "POST",
      url: `/api/quizzes/${quiz.id}/sessions`,
    });
    expect(started.statusCode).toBe(201);
    const { sessionId, joinCode, hostToken } = JSON.parse(started.payload);

    // Security checks: unauthenticated participant state, analytics mid-session, recover & force-close MUST fail
    const joined = await app.inject({
      method: "POST",
      url: `/api/public/quiz-sessions/${joinCode}/join`,
      payload: { displayName: "Bob" },
    });
    const { participantId } = JSON.parse(joined.payload);

    const noTokenState = await app.inject({
      method: "GET",
      url: `/api/public/quiz-sessions/${sessionId}/state?participantId=${participantId}`,
    });
    expect(noTokenState.statusCode).toBe(401);

    const unauthAnalytics = await app.inject({
      method: "GET",
      url: `/api/quiz-sessions/${sessionId}/analytics`,
    });
    expect(unauthAnalytics.statusCode).toBe(403);

    const unauthRecover = await app.inject({
      method: "POST",
      url: `/api/quiz-sessions/${sessionId}/recover`,
    });
    expect(unauthRecover.statusCode).toBe(403);

    const unauthClose = await app.inject({
      method: "POST",
      url: `/api/quiz-sessions/${sessionId}/force-close`,
      payload: { mode: "finish" },
    });
    expect(unauthClose.statusCode).toBe(403);

    const activeList = await app.inject({
      method: "GET",
      url: "/api/quiz-sessions?status=active",
    });
    expect(
      (JSON.parse(activeList.payload) as Array<{ sessionId: string }>).some(
        (s) => s.sessionId === sessionId,
      ),
    ).toBe(true);

    const closeRes = await app.inject({
      method: "POST",
      url: `/api/quiz-sessions/${sessionId}/force-close`,
      headers: { authorization: `Bearer ${hostToken}` },
      payload: { mode: "finish" },
    });
    expect(closeRes.statusCode).toBe(200);

    const activeAfter = await app.inject({
      method: "GET",
      url: "/api/quiz-sessions?status=active",
    });
    expect(
      (JSON.parse(activeAfter.payload) as Array<{ sessionId: string }>).some(
        (s) => s.sessionId === sessionId,
      ),
    ).toBe(false);
  });
});
