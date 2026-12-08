import { randomBytes } from "node:crypto";
import type {
  InteractionPublicState,
  InteractionQuestionStatus,
  QuizActivity,
} from "@meetstack/contracts";
import {
  computeLeaderboard,
  scoreQuizAnswer,
  validateQuizForPublish,
  type ParticipantRecord,
} from "../domain/quiz-engine.js";

export interface InteractionRoom {
  code: string;
  hostToken: string;
  title: string;
  presentationCode?: string;
  quiz: QuizActivity;
  currentQuestionIndex: number;
  questionStatus: InteractionQuestionStatus;
  questionOpenedAt: number | null;
  questionDeadlineAt: number | null;
  participants: Map<string, ParticipantRecord>;
  // questionId -> participantId -> { selectedIndex, isCorrect, pointsAwarded }
  answers: Map<
    string,
    Map<
      string,
      { selectedIndex: number; isCorrect: boolean; pointsAwarded: number }
    >
  >;
  createdAt: number;
}

export class InteractionError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = "InteractionError";
  }
}

export class LiveInteractionService {
  private rooms = new Map<string, InteractionRoom>();
  private nowFn: () => number;

  constructor(nowFn: () => number = () => Date.now()) {
    this.nowFn = nowFn;
  }

  private generateCode(): string {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = randomBytes(6);
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[bytes[i]! % chars.length];
    }
    return code;
  }

  private requireRoom(code: string): InteractionRoom {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) throw new InteractionError("Sala não encontrada", 404);
    return room;
  }

  private requireHost(code: string, hostToken?: string): InteractionRoom {
    const room = this.requireRoom(code);
    if (!hostToken || hostToken !== room.hostToken) {
      throw new InteractionError("Não autorizado", 403);
    }
    return room;
  }

  createRoom(input: {
    title: string;
    quiz: QuizActivity;
    presentationCode?: string;
    code?: string;
  }): { code: string; hostToken: string; state: InteractionPublicState } {
    const issues = validateQuizForPublish(input.quiz);
    if (issues.length > 0) {
      throw new InteractionError(issues[0]!, 400);
    }

    const code = (input.code || this.generateCode()).toUpperCase();
    const hostToken = randomBytes(16).toString("hex");
    const room: InteractionRoom = {
      code,
      hostToken,
      title: input.title.trim() || input.quiz.title,
      presentationCode: input.presentationCode,
      quiz: input.quiz,
      currentQuestionIndex: 0,
      questionStatus: "waiting",
      questionOpenedAt: null,
      questionDeadlineAt: null,
      participants: new Map(),
      answers: new Map(),
      createdAt: this.nowFn(),
    };
    this.rooms.set(code, room);
    return {
      code,
      hostToken,
      state: this.getPublicState(code),
    };
  }

  joinParticipant(
    code: string,
    input: { participantId: string; name: string },
  ): InteractionPublicState {
    const room = this.requireRoom(code);
    const cleanName = input.name.trim().slice(0, 80);
    if (!cleanName) {
      throw new InteractionError("Informe seu nome para participar", 400);
    }
    const existing = room.participants.get(input.participantId);
    if (existing) {
      existing.name = cleanName;
    } else {
      room.participants.set(input.participantId, {
        participantId: input.participantId,
        name: cleanName,
        score: 0,
        joinedAt: this.nowFn(),
      });
    }
    return this.getPublicState(code, input.participantId);
  }

  openQuestion(code: string, hostToken?: string): InteractionPublicState {
    const room = this.requireHost(code, hostToken);
    const question = room.quiz.questions[room.currentQuestionIndex];
    if (!question) throw new InteractionError("Questão não encontrada", 404);

    const now = this.nowFn();
    room.questionStatus = "open";
    room.questionOpenedAt = now;
    room.questionDeadlineAt = question.timeLimitSeconds
      ? now + question.timeLimitSeconds * 1000
      : null;

    if (!room.answers.has(question.id)) {
      room.answers.set(question.id, new Map());
    }
    return this.getPublicState(code);
  }

  closeQuestion(code: string, hostToken?: string): InteractionPublicState {
    const room = this.requireHost(code, hostToken);
    room.questionStatus = "closed";
    return this.getPublicState(code);
  }

  submitAnswer(
    code: string,
    input: { participantId: string; selectedIndex: number },
  ): {
    accepted: boolean;
    duplicate?: boolean;
    state: InteractionPublicState;
  } {
    const room = this.requireRoom(code);
    if (room.questionStatus !== "open") {
      throw new InteractionError("Respostas fechadas para esta questão", 409);
    }
    const question = room.quiz.questions[room.currentQuestionIndex];
    if (!question) throw new InteractionError("Questão não encontrada", 404);

    const participant = room.participants.get(input.participantId);
    if (!participant) {
      throw new InteractionError("Participante não registrado na sala", 403);
    }

    let qAnswers = room.answers.get(question.id);
    if (!qAnswers) {
      qAnswers = new Map();
      room.answers.set(question.id, qAnswers);
    }

    // Idempotent: a participant's first accepted answer counts once
    if (qAnswers.has(input.participantId)) {
      return {
        accepted: false,
        duplicate: true,
        state: this.getPublicState(code, input.participantId),
      };
    }

    const result = scoreQuizAnswer(
      question,
      input.selectedIndex,
      this.nowFn(),
      room.questionDeadlineAt,
    );
    if (!result.accepted) {
      throw new InteractionError(
        result.reason === "expired"
          ? "Tempo esgotado para esta questão"
          : "Alternativa inválida",
        409,
      );
    }

    qAnswers.set(input.participantId, {
      selectedIndex: input.selectedIndex,
      isCorrect: result.isCorrect,
      pointsAwarded: result.pointsAwarded,
    });
    participant.score += result.pointsAwarded;

    return {
      accepted: true,
      state: this.getPublicState(code, input.participantId),
    };
  }

  revealAnswer(code: string, hostToken?: string): InteractionPublicState {
    const room = this.requireHost(code, hostToken);
    room.questionStatus = "revealed";
    return this.getPublicState(code);
  }

  showLeaderboard(code: string, hostToken?: string): InteractionPublicState {
    const room = this.requireHost(code, hostToken);
    room.questionStatus = "leaderboard";
    return this.getPublicState(code);
  }

  nextQuestion(code: string, hostToken?: string): InteractionPublicState {
    const room = this.requireHost(code, hostToken);
    if (room.currentQuestionIndex + 1 >= room.quiz.questions.length) {
      room.questionStatus = "leaderboard";
      return this.getPublicState(code);
    }
    room.currentQuestionIndex += 1;
    room.questionStatus = "waiting";
    room.questionOpenedAt = null;
    room.questionDeadlineAt = null;
    return this.getPublicState(code);
  }

  getPublicState(code: string, participantId?: string): InteractionPublicState {
    const room = this.requireRoom(code);
    const question = room.quiz.questions[room.currentQuestionIndex] || null;
    const isRevealed =
      room.questionStatus === "revealed" ||
      room.questionStatus === "leaderboard";

    const qAnswers = question ? room.answers.get(question.id) : undefined;
    const optionCounts = question
      ? question.options.map((_, idx) => {
          if (!qAnswers) return 0;
          let count = 0;
          for (const ans of qAnswers.values()) {
            if (ans.selectedIndex === idx) count++;
          }
          return count;
        })
      : [];

    const participant = participantId
      ? room.participants.get(participantId)
      : undefined;
    const myAns =
      participantId && qAnswers ? qAnswers.get(participantId) : undefined;

    return {
      code: room.code,
      title: room.title,
      activityType: "quiz",
      quizTitle: room.quiz.title,
      totalQuestions: room.quiz.questions.length,
      currentQuestionIndex: room.currentQuestionIndex,
      questionStatus: room.questionStatus,
      questionOpenedAt: room.questionOpenedAt,
      questionDeadlineAt: room.questionDeadlineAt,
      participantCount: room.participants.size,
      answerCount: qAnswers ? qAnswers.size : 0,
      publicQuestion: question
        ? {
            id: question.id,
            prompt: question.prompt,
            options: question.options,
            timeLimitSeconds: question.timeLimitSeconds,
            points: question.points,
          }
        : null,
      revealedCorrectIndex:
        isRevealed && question ? question.correctIndex : null,
      revealedExplanation:
        isRevealed && question ? question.explanation || null : null,
      optionCounts: isRevealed ? optionCounts : [],
      leaderboard: isRevealed
        ? computeLeaderboard(Array.from(room.participants.values()))
        : [],
      myParticipant: participant
        ? {
            participantId: participant.participantId,
            name: participant.name,
            score: participant.score,
            answeredCurrent: Boolean(myAns),
            selectedIndex: myAns ? myAns.selectedIndex : null,
            isCorrect: isRevealed && myAns ? myAns.isCorrect : null,
          }
        : null,
    };
  }
}
