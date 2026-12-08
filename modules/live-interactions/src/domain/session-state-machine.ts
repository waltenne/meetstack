import type { QuizSessionStatus } from "@meetstack/contracts";

export const ALLOWED_SESSION_TRANSITIONS: Record<
  QuizSessionStatus,
  readonly QuizSessionStatus[]
> = {
  CREATED: ["LOBBY", "CANCELLED"],
  LOBBY: [
    "ROUND_TRANSITION",
    "QUESTION_READY",
    "COUNTDOWN",
    "QUESTION_ACTIVE",
    "INTERRUPTED",
    "FINISHED",
    "CANCELLED",
  ],
  ROUND_TRANSITION: [
    "QUESTION_READY",
    "COUNTDOWN",
    "QUESTION_ACTIVE",
    "INTERRUPTED",
    "FINISHED",
    "CANCELLED",
  ],
  QUESTION_READY: [
    "COUNTDOWN",
    "QUESTION_ACTIVE",
    "INTERRUPTED",
    "FINISHED",
    "CANCELLED",
  ],
  COUNTDOWN: ["QUESTION_ACTIVE", "QUESTION_CLOSED", "INTERRUPTED", "CANCELLED"],
  QUESTION_ACTIVE: [
    "QUESTION_PAUSED",
    "QUESTION_CLOSED",
    "INTERRUPTED",
    "CANCELLED",
  ],
  QUESTION_PAUSED: [
    "QUESTION_ACTIVE",
    "QUESTION_CLOSED",
    "INTERRUPTED",
    "CANCELLED",
  ],
  QUESTION_CLOSED: [
    "ANSWER_REVEALED",
    "LEADERBOARD",
    "ROUND_TRANSITION",
    "QUESTION_READY",
    "COUNTDOWN",
    "QUESTION_ACTIVE",
    "INTERRUPTED",
    "FINISHED",
    "CANCELLED",
  ],
  ANSWER_REVEALED: [
    "LEADERBOARD",
    "ROUND_TRANSITION",
    "QUESTION_READY",
    "COUNTDOWN",
    "QUESTION_ACTIVE",
    "INTERRUPTED",
    "FINISHED",
    "CANCELLED",
  ],
  LEADERBOARD: [
    "ROUND_TRANSITION",
    "QUESTION_READY",
    "COUNTDOWN",
    "QUESTION_ACTIVE",
    "INTERRUPTED",
    "FINISHED",
    "CANCELLED",
  ],
  INTERRUPTED: [
    "LOBBY",
    "ROUND_TRANSITION",
    "QUESTION_READY",
    "QUESTION_PAUSED",
    "QUESTION_CLOSED",
    "ANSWER_REVEALED",
    "LEADERBOARD",
    "FINISHED",
    "CANCELLED",
  ],
  FINISHED: [],
  CANCELLED: [],
};

export function isValidTransition(
  from: QuizSessionStatus,
  to: QuizSessionStatus,
): boolean {
  return ALLOWED_SESSION_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canAcceptAnswers(status: QuizSessionStatus): boolean {
  return status === "QUESTION_ACTIVE";
}

export function isTerminalStatus(status: QuizSessionStatus): boolean {
  return status === "FINISHED" || status === "CANCELLED";
}

export function isActiveSessionStatus(status: QuizSessionStatus): boolean {
  return !isTerminalStatus(status) && status !== "INTERRUPTED";
}
