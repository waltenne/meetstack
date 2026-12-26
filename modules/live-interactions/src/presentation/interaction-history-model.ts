import type { QuizSessionStatus } from "@meetstack/contracts";

export type ShellView =
  | { name: "hub" }
  | { name: "quiz-dashboard" }
  | { name: "quiz-builder"; quizId: string; createdAsDraft?: boolean }
  | { name: "quiz-lobby"; sessionId: string; hostToken: string }
  | { name: "quiz-control"; sessionId: string; hostToken: string }
  | { name: "quiz-results"; sessionId: string; hostToken?: string }
  | { name: "wc-dashboard" }
  | { name: "wc-builder"; activityId: string }
  | { name: "wc-control"; sessionId: string; hostToken: string }
  | { name: "wc-results"; sessionId: string };

export interface RecentItem {
  id: string;
  kind: "quiz" | "wordcloud";
  title: string;
  status: string;
  updatedAt: string;
}

export const SESSION_STATUS_LABELS: Record<
  QuizSessionStatus,
  { key: string; fallback: string }
> = {
  CREATED: { key: "quiz:controlRoom.statusCreated", fallback: "Criada" },
  LOBBY: { key: "quiz:controlRoom.statusLobby", fallback: "Lobby" },
  QUESTION_READY: { key: "quiz:controlRoom.statusReady", fallback: "Pronta" },
  COUNTDOWN: { key: "quiz:controlRoom.statusCountdown", fallback: "Contagem" },
  QUESTION_ACTIVE: {
    key: "quiz:controlRoom.statusActive",
    fallback: "Ao vivo",
  },
  QUESTION_PAUSED: {
    key: "quiz:controlRoom.statusPaused",
    fallback: "Pausada",
  },
  QUESTION_CLOSED: {
    key: "quiz:controlRoom.statusClosed",
    fallback: "Tempo encerrado",
  },
  ANSWER_REVEALED: {
    key: "quiz:controlRoom.statusRevealed",
    fallback: "Revelada",
  },
  LEADERBOARD: {
    key: "quiz:controlRoom.statusLeaderboard",
    fallback: "Placar",
  },
  ROUND_TRANSITION: {
    key: "quiz:controlRoom.statusRoundTransition",
    fallback: "Nova rodada",
  },
  INTERRUPTED: {
    key: "quiz:controlRoom.statusInterrupted",
    fallback: "Interrompida",
  },
  FINISHED: { key: "quiz:controlRoom.statusFinished", fallback: "Finalizada" },
  CANCELLED: { key: "quiz:controlRoom.statusCancelled", fallback: "Cancelada" },
};

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
