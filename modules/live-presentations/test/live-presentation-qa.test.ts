import { describe, expect, it } from "vitest";
import { InMemoryPresentationRepository } from "@meetstack/core/server";
import { LivePresentationService } from "../src/application/live-presentation-service.js";

const sampleDeck = {
  title: "Q&A Test Presentation",
  slides: [
    { id: "slide-1", order: 0, title: "QR Entrance", content: "Scan QR" },
    { id: "slide-2", order: 1, title: "Main Topic", content: "Details" },
  ],
};

describe("Live presentation Q&A (Perguntas ao vivo)", () => {
  it("Scenario 1: Moderated round with target 5 answers, 7 questions submitted, publish vs highlight", async () => {
    const repository = new InMemoryPresentationRepository();
    const service = new LivePresentationService(repository);
    const deck = await service.createDeck(sampleDeck);
    const session = await service.createSession(deck.id, deck.hostToken);

    // 1. Open moderated round with target 5 answers
    const hostState1 = await service.openQa(
      session.code,
      {
        targetAnswers: 5,
        durationMinutes: null,
        moderation: "manual",
      },
      session.hostToken,
    );
    expect(hostState1.qa.open).toBe(true);
    expect(hostState1.qa.targetAnswers).toBe(5);
    expect(hostState1.qa.answeredCount).toBe(0);
    expect(hostState1.qa.moderation).toBe("manual");
    expect(hostState1.qa.acceptingSubmissions).toBe(true);

    // 2. Audience submits 7 questions (plateia can send more than target)
    for (let i = 1; i <= 7; i++) {
      await service.submitQuestion(session.code, {
        text: `Pergunta ${i}?`,
        authorName: `Participante ${i}`,
        cid: `aud_${i}`,
      });
    }

    const hostState2 = await service.admin(session.code, session.hostToken);
    expect(hostState2.questions).toHaveLength(7);
    // Moderated: none public yet
    const pubState1 = await service.publicState(session.code);
    expect(pubState1.publicQuestions).toHaveLength(0);

    // 3. Publish question 1 without projecting to stage
    const q1 = hostState2.questions[0];
    const hostState3 = await service.publishQuestion(
      session.code,
      q1.id,
      session.hostToken,
    );
    expect(hostState3.questions.find((q) => q.id === q1.id)?.status).toBe(
      "approved",
    );
    expect(hostState3.qa.showOnStage).toBe(false);

    const pubState2 = await service.publicState(session.code);
    expect(pubState2.publicQuestions).toHaveLength(1);
    expect(pubState2.publicQuestions[0].text).toBe("Pergunta 1?");
    expect(pubState2.qa.showOnStage).toBe(false);

    // 4. Highlight question 2 on stage (auto publishes if needed and highlights)
    const q2 = hostState2.questions[1];
    const hostState4 = await service.highlightQuestion(
      session.code,
      q2.id,
      session.hostToken,
    );
    expect(hostState4.qa.highlightedQuestionId).toBe(q2.id);
    expect(hostState4.qa.showOnStage).toBe(true);

    const pubState3 = await service.publicState(session.code);
    expect(pubState3.qa.highlightedQuestionId).toBe(q2.id);
    expect(pubState3.qa.showOnStage).toBe(true);
    expect(pubState3.publicQuestions.some((q) => q.id === q2.id)).toBe(true);
  });

  it("Scenario 2: Automatic publishing round delivers questions to audience and host without overriding highlighted stage question", async () => {
    const repository = new InMemoryPresentationRepository();
    const service = new LivePresentationService(repository);
    const deck = await service.createDeck(sampleDeck);
    const session = await service.createSession(deck.id, deck.hostToken);

    // Open round with automatic publishing
    await service.openQa(
      session.code,
      {
        targetAnswers: null,
        durationMinutes: 10,
        moderation: "auto",
      },
      session.hostToken,
    );

    // Question A arrives
    await service.submitQuestion(session.code, {
      text: "Primeira pergunta auto?",
      authorName: "Alice",
      cid: "aud_a",
    });

    const hostStateA = await service.admin(session.code, session.hostToken);
    const qA = hostStateA.questions[0];
    expect(qA.status).toBe("approved");

    // Presenter highlights Question A on stage
    await service.highlightQuestion(session.code, qA.id, session.hostToken);

    // Question B arrives
    await service.submitQuestion(session.code, {
      text: "Segunda pergunta auto?",
      authorName: "Bob",
      cid: "aud_b",
    });

    // Public list has both, but stage still keeps Question A highlighted!
    const pubState = await service.publicState(session.code);
    expect(pubState.publicQuestions).toHaveLength(2);
    expect(pubState.qa.highlightedQuestionId).toBe(qA.id);
    expect(pubState.qa.showOnStage).toBe(true);
  });

  it("Scenario 3: Timer expiration refuses new submissions but allows completing answer, and allows reopening", async () => {
    let mockTime = Date.now();
    const repository = new InMemoryPresentationRepository();
    const service = new LivePresentationService(repository, () => mockTime);
    const deck = await service.createDeck(sampleDeck);
    const session = await service.createSession(deck.id, deck.hostToken);

    // Open round with 1 minute duration
    await service.openQa(
      session.code,
      {
        targetAnswers: 3,
        durationMinutes: 1,
        moderation: "manual",
      },
      session.hostToken,
    );

    // Submit a question
    await service.submitQuestion(session.code, {
      text: "Pergunta antes do prazo?",
      cid: "aud_1",
    });

    const hostState1 = await service.admin(session.code, session.hostToken);
    const q1 = hostState1.questions[0];
    await service.highlightQuestion(session.code, q1.id, session.hostToken);

    // Advance clock past 1 minute (65 seconds)
    mockTime += 65 * 1000;

    // Submissions are now refused!
    await expect(
      service.submitQuestion(session.code, {
        text: "Pergunta atrasada?",
        cid: "aud_late",
      }),
    ).rejects.toThrow("Envio de perguntas encerrado");

    // But presenter can conclude the answer!
    const hostStateAnswered = await service.answerQuestion(
      session.code,
      q1.id,
      session.hostToken,
    );
    expect(hostStateAnswered.qa.answeredCount).toBe(1);
    expect(
      hostStateAnswered.questions.find((q) => q.id === q1.id)?.status,
    ).toBe("answered");

    // Reopen round with new time and adjusted target
    const hostStateReopened = await service.toggleQaSubmissions(
      session.code,
      {
        accept: true,
        durationMinutes: 5,
        targetAnswers: 5,
      },
      session.hostToken,
    );
    expect(hostStateReopened.qa.acceptingSubmissions).toBe(true);
    expect(hostStateReopened.qa.targetAnswers).toBe(5);

    // Submissions work again!
    await service.submitQuestion(session.code, {
      text: "Pergunta após reabertura?",
      cid: "aud_after",
    });
    const finalHost = await service.admin(session.code, session.hostToken);
    expect(finalHost.questions).toHaveLength(2);
  });

  it("Scenario 4: Reactions attach to the highlighted question and stop when answered", async () => {
    const repository = new InMemoryPresentationRepository();
    const service = new LivePresentationService(repository);
    const deck = await service.createDeck(sampleDeck);
    const session = await service.createSession(deck.id, deck.hostToken);

    await service.openQa(
      session.code,
      { targetAnswers: null, durationMinutes: null, moderation: "auto" },
      session.hostToken,
    );

    await service.submitQuestion(session.code, {
      text: "Pergunta Q1?",
      cid: "aud_1",
    });
    await service.submitQuestion(session.code, {
      text: "Pergunta Q2?",
      cid: "aud_2",
    });

    const hostState = await service.admin(session.code, session.hostToken);
    const [q1, q2] = hostState.questions;

    // Highlight Q1
    await service.highlightQuestion(session.code, q1.id, session.hostToken);

    // Reactions from audience
    await service.reactQa(session.code, { questionId: q1.id, emoji: "👏" });
    await service.reactQa(session.code, { questionId: q1.id, emoji: "👏" });
    await service.reactQa(session.code, { questionId: q1.id, emoji: "❤️" });

    let pubState = await service.publicState(session.code);
    const pubQ1 = pubState.publicQuestions.find((q) => q.id === q1.id);
    expect(pubQ1?.reactions?.["👏"]).toBe(2);
    expect(pubQ1?.reactions?.["❤️"]).toBe(1);

    // Answer Q1
    await service.answerQuestion(session.code, q1.id, session.hostToken);

    // Reactions to answered question are refused
    await expect(
      service.reactQa(session.code, { questionId: q1.id, emoji: "💡" }),
    ).rejects.toThrow("não aceita reações");

    // Highlight Q2
    await service.highlightQuestion(session.code, q2.id, session.hostToken);
    await service.reactQa(session.code, { questionId: q2.id, emoji: "💡" });

    pubState = await service.publicState(session.code);
    const pubQ2 = pubState.publicQuestions.find((q) => q.id === q2.id);
    expect(pubQ2?.reactions?.["💡"]).toBe(1);
    // Delayed reactions for Q1 are rejected and don't leak to Q2
    await expect(
      service.reactQa(session.code, { questionId: q1.id, emoji: "🙌" }),
    ).rejects.toThrow("Pergunta não está em destaque");
  });

  it("Scenario 5: Voltar aos slides and resume question preserves state and restricts private access", async () => {
    const repository = new InMemoryPresentationRepository();
    const service = new LivePresentationService(repository);
    const deck = await service.createDeck(sampleDeck);
    const session = await service.createSession(deck.id, deck.hostToken);

    await service.openQa(
      session.code,
      { targetAnswers: null, durationMinutes: null, moderation: "manual" },
      session.hostToken,
    );

    await service.submitQuestion(session.code, {
      text: "Pergunta privada?",
      authorName: "Secreto",
      cid: "aud_priv",
    });

    const hostState = await service.admin(session.code, session.hostToken);
    const q1 = hostState.questions[0];

    // Highlight and show on stage
    await service.highlightQuestion(session.code, q1.id, session.hostToken);
    expect((await service.publicState(session.code)).qa.showOnStage).toBe(true);

    // Voltar aos slides
    await service.setQaVisibility(
      session.code,
      { showOnStage: false },
      session.hostToken,
    );
    const pubStateAfterHide = await service.publicState(session.code);
    expect(pubStateAfterHide.qa.showOnStage).toBe(false);
    expect(pubStateAfterHide.qa.highlightedQuestionId).toBe(q1.id); // preserved!

    // Mostrar pergunta novamente
    await service.setQaVisibility(
      session.code,
      { showOnStage: true },
      session.hostToken,
    );
    const pubStateAfterResume = await service.publicState(session.code);
    expect(pubStateAfterResume.qa.showOnStage).toBe(true);
    expect(pubStateAfterResume.qa.highlightedQuestionId).toBe(q1.id);

    // Confirm unauthorized audience cannot perform host actions
    await expect(
      service.publishQuestion(session.code, q1.id, "fake_token"),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      service.dismissQuestion(session.code, q1.id, "fake_token"),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      service.closeQa(session.code, "fake_token"),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
