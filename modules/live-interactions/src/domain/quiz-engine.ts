import type {
  LeaderboardEntry,
  QuizActivity,
  QuizQuestion,
} from "@meetstack/contracts";

export interface ParticipantRecord {
  participantId: string;
  name: string;
  score: number;
  joinedAt: number;
}

export interface AnswerResult {
  accepted: boolean;
  isCorrect: boolean;
  pointsAwarded: number;
  reason?: "closed" | "expired" | "invalid_option" | "duplicate";
}

export function validateQuizForPublish(quiz: QuizActivity): string[] {
  const issues: string[] = [];
  if (!quiz.title.trim()) {
    issues.push("O título do quiz é obrigatório.");
  }
  if (!quiz.questions.length) {
    issues.push("Adicione pelo menos uma questão.");
  }
  quiz.questions.forEach((q, idx) => {
    if (!q.prompt.trim()) {
      issues.push(`Questão ${idx + 1}: enunciado obrigatório.`);
    }
    if (q.options.length < 2 || q.options.some((o) => !o.trim())) {
      issues.push(
        `Questão ${idx + 1}: informe pelo menos 2 alternativas válidas.`,
      );
    }
    if (q.correctIndex < 0 || q.correctIndex >= q.options.length) {
      issues.push(`Questão ${idx + 1}: selecione o gabarito.`);
    }
  });
  return issues;
}

export function scoreQuizAnswer(
  question: QuizQuestion,
  selectedIndex: number,
  submittedAtMs: number,
  deadlineAtMs: number | null,
): AnswerResult {
  if (deadlineAtMs !== null && submittedAtMs > deadlineAtMs) {
    return {
      accepted: false,
      isCorrect: false,
      pointsAwarded: 0,
      reason: "expired",
    };
  }
  if (selectedIndex < 0 || selectedIndex >= question.options.length) {
    return {
      accepted: false,
      isCorrect: false,
      pointsAwarded: 0,
      reason: "invalid_option",
    };
  }
  const isCorrect = selectedIndex === question.correctIndex;
  return {
    accepted: true,
    isCorrect,
    pointsAwarded: isCorrect ? question.points : 0,
  };
}

export function computeLeaderboard(
  participants: ParticipantRecord[],
): LeaderboardEntry[] {
  const sorted = [...participants].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.joinedAt - b.joinedAt;
  });

  const entries: LeaderboardEntry[] = [];
  let currentRank = 1;
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i]!;
    if (i > 0 && p.score < sorted[i - 1]!.score) {
      currentRank = i + 1;
    }
    entries.push({
      participantId: p.participantId,
      name: p.name,
      score: p.score,
      rank: currentRank,
    });
  }
  return entries;
}
