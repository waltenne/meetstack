import type {
  QuizAnswerNormalization,
  QuizAnswerPayload,
  QuizDefinition,
  QuizLeaderboardEntryV2,
  QuizQuestionType,
  QuizQuestionV2,
  QuizValidationIssue,
} from "@meetstack/contracts";

const SCORABLE_TYPES = new Set<QuizQuestionType>([
  "single_choice",
  "multiple_choice",
  "true_false",
  "type_answer",
]);

export function isScorableQuestion(type: QuizQuestionType): boolean {
  return SCORABLE_TYPES.has(type);
}

export function sanitizeParticipantName(raw: string): string {
  return [...raw]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return (
        code > 31 && code !== 127 && character !== "<" && character !== ">"
      );
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  const needsPrefix = /^[=+\-@\t\r]/.test(str);
  const safe = needsPrefix ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function normalizeTypedAnswer(
  raw: string,
  norm: QuizAnswerNormalization,
): string {
  let out = raw;
  if (norm.trimWhitespace) {
    out = out.trim().replace(/\s+/g, " ");
  }
  if (norm.ignoreAccents) {
    out = out.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  if (norm.ignorePunctuation) {
    out = out.replace(/[.,/#!$%^&*;:{}=\-_`~()?"'[\]\\]/g, "");
    if (norm.trimWhitespace) {
      out = out.trim().replace(/\s+/g, " ");
    }
  }
  if (norm.caseInsensitive) {
    out = out.toLowerCase();
  }
  return out;
}

export function calculateEstimatedDurationSeconds(
  quiz: QuizDefinition,
): number {
  let total = 0;
  for (const q of quiz.questions) {
    if (isScorableQuestion(q.type)) {
      total +=
        (q.timeLimitSeconds ?? 30) +
        (quiz.settings.interQuestionDelaySeconds ?? 3);
    } else {
      total += 10;
    }
  }
  return total;
}

export function validateQuizV2ForPublish(
  quiz: QuizDefinition,
): QuizValidationIssue[] {
  const issues: QuizValidationIssue[] = [];

  if (!quiz.title.trim()) {
    issues.push({
      code: "MISSING_TITLE",
      message: "O título do quiz é obrigatório.",
      field: "title",
      severity: "error",
    });
  }

  const scorableQuestions = quiz.questions.filter((q) =>
    isScorableQuestion(q.type),
  );
  if (scorableQuestions.length === 0) {
    issues.push({
      code: "NO_SCORABLE_QUESTIONS",
      message: "Adicione pelo menos uma pergunta pontuável para publicar.",
      severity: "error",
    });
  }

  for (const q of quiz.questions) {
    if (!q.title.trim()) {
      issues.push({
        code: "MISSING_QUESTION_TITLE",
        message: "Enunciado ou título obrigatório.",
        questionId: q.id,
        field: "title",
        severity: "error",
      });
    }

    if (!isScorableQuestion(q.type)) {
      continue;
    }

    if (
      q.timeLimitSeconds !== null &&
      (q.timeLimitSeconds < 5 || q.timeLimitSeconds > 600)
    ) {
      issues.push({
        code: "INVALID_TIME_LIMIT",
        message: "O tempo limite deve estar entre 5 e 600 segundos.",
        questionId: q.id,
        field: "timeLimitSeconds",
        severity: "error",
      });
    }

    if (q.maxPoints < 0 || q.minPoints < 0 || q.minPoints > q.maxPoints) {
      issues.push({
        code: "INVALID_POINTS_RANGE",
        message: "A pontuação mínima não pode exceder a pontuação máxima.",
        questionId: q.id,
        field: "maxPoints",
        severity: "error",
      });
    }

    if (
      q.type === "single_choice" ||
      q.type === "multiple_choice" ||
      q.type === "true_false"
    ) {
      if (q.options.length < 2) {
        issues.push({
          code: "INSUFFICIENT_OPTIONS",
          message: "Informe pelo menos 2 alternativas.",
          questionId: q.id,
          field: "options",
          severity: "error",
        });
      }
      if (q.options.some((o) => !o.content.trim())) {
        issues.push({
          code: "EMPTY_OPTION",
          message: "Todas as alternativas devem estar preenchidas.",
          questionId: q.id,
          field: "options",
          severity: "error",
        });
      }
      const correctCount = q.options.filter((o) => o.isCorrect).length;
      if (
        (q.type === "single_choice" || q.type === "true_false") &&
        correctCount !== 1
      ) {
        issues.push({
          code: "SINGLE_CHOICE_NEEDS_ONE_CORRECT",
          message: "Escolha única deve ter exatamente 1 alternativa correta.",
          questionId: q.id,
          field: "options",
          severity: "error",
        });
      }
      if (q.type === "multiple_choice" && correctCount < 1) {
        issues.push({
          code: "MULTIPLE_CHOICE_NEEDS_CORRECT",
          message:
            "Múltipla escolha deve ter pelo menos 1 alternativa correta.",
          questionId: q.id,
          field: "options",
          severity: "error",
        });
      }
    }

    if (q.type === "type_answer") {
      const validAnswers = q.acceptedAnswers.filter(
        (a) => a.answer.trim().length > 0,
      );
      if (validAnswers.length === 0 && !q.settings.manualReviewRequired) {
        issues.push({
          code: "TYPE_ANSWER_NEEDS_ACCEPTED",
          message:
            "Informe pelo menos uma resposta aceita ou habilite correção manual.",
          questionId: q.id,
          field: "acceptedAnswers",
          severity: "error",
        });
      }
    }
  }

  return issues;
}

export interface ScoredResponseResult {
  isCorrect: boolean;
  awardedPoints: number;
  partialFactor: number;
}

export function scoreQuestionResponse(
  question: QuizQuestionV2,
  payload: QuizAnswerPayload,
  elapsedMs: number,
  availableMs: number | null,
  roundMultiplier = 1,
): ScoredResponseResult {
  const effectiveMultiplier =
    (question.scoreMultiplier || 1) * (roundMultiplier || 1);

  if (!isScorableQuestion(question.type) || question.scoringMode === "none") {
    return { isCorrect: false, awardedPoints: 0, partialFactor: 0 };
  }

  let isCorrect = false;
  let partialFactor = 0;

  if (
    (question.type === "single_choice" || question.type === "true_false") &&
    (payload.type === "single_choice" || payload.type === "true_false")
  ) {
    const chosen = question.options.find(
      (o) => o.id === payload.selectedOptionId,
    );
    isCorrect = Boolean(chosen?.isCorrect);
    partialFactor = isCorrect ? 1 : 0;
  } else if (
    question.type === "multiple_choice" &&
    payload.type === "multiple_choice"
  ) {
    const selectedSet = new Set(payload.selectedOptionIds);
    const correctIds = new Set(
      question.options.filter((o) => o.isCorrect).map((o) => o.id),
    );
    const incorrectIds = new Set(
      question.options.filter((o) => !o.isCorrect).map((o) => o.id),
    );

    const selectedCorrect = [...selectedSet].filter((id) =>
      correctIds.has(id),
    ).length;
    const selectedIncorrect = [...selectedSet].filter((id) =>
      incorrectIds.has(id),
    ).length;

    const isExactMatch =
      selectedCorrect === correctIds.size && selectedIncorrect === 0;
    isCorrect = isExactMatch;

    if (
      question.scoringMode === "partial" ||
      question.settings.partialScoring
    ) {
      const correctRatio =
        correctIds.size > 0 ? selectedCorrect / correctIds.size : 0;
      const incorrectRatio =
        incorrectIds.size > 0 ? selectedIncorrect / incorrectIds.size : 0;
      partialFactor = Math.max(0, Math.min(1, correctRatio - incorrectRatio));
    } else {
      partialFactor = isExactMatch ? 1 : 0;
    }
  } else if (
    question.type === "type_answer" &&
    payload.type === "type_answer"
  ) {
    const normalizedInput = normalizeTypedAnswer(
      payload.text,
      question.normalization,
    );
    const matched =
      normalizedInput.length > 0 &&
      question.acceptedAnswers.some(
        (acc) =>
          normalizeTypedAnswer(acc.answer, question.normalization) ===
          normalizedInput,
      );
    isCorrect = matched;
    partialFactor = matched ? 1 : 0;
  }

  if (partialFactor <= 0) {
    return { isCorrect: false, awardedPoints: 0, partialFactor: 0 };
  }

  let basePoints = question.maxPoints;
  if (
    question.scoringMode === "time_based" &&
    availableMs !== null &&
    availableMs > 0
  ) {
    const clampedElapsed = Math.max(0, Math.min(availableMs, elapsedMs));
    const speedRatio = 1 - clampedElapsed / availableMs;
    basePoints =
      question.minPoints +
      (question.maxPoints - question.minPoints) * speedRatio;
  }

  const rawPoints = basePoints * partialFactor * effectiveMultiplier;
  const maxAllowed = Math.round(question.maxPoints * effectiveMultiplier);
  const awardedPoints = Math.max(
    0,
    Math.min(maxAllowed, Math.round(rawPoints)),
  );

  return {
    isCorrect,
    awardedPoints,
    partialFactor,
  };
}

export interface LeaderboardParticipantInput {
  id: string;
  displayName: string;
  score: number;
  correctCount: number;
  totalCorrectTimeMs: number;
  joinedAt: number;
}

export function computeLeaderboardV2(
  participants: LeaderboardParticipantInput[],
  previousRankMap?: Map<string, number>,
): QuizLeaderboardEntryV2[] {
  const sorted = [...participants].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount)
      return b.correctCount - a.correctCount;
    if (a.totalCorrectTimeMs !== b.totalCorrectTimeMs) {
      return a.totalCorrectTimeMs - b.totalCorrectTimeMs;
    }
    if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt;
    return a.id.localeCompare(b.id);
  });

  const entries: QuizLeaderboardEntryV2[] = [];
  let currentRank = 1;

  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i]!;
    if (i > 0) {
      const prev = sorted[i - 1]!;
      const tied =
        p.score === prev.score &&
        p.correctCount === prev.correctCount &&
        p.totalCorrectTimeMs === prev.totalCorrectTimeMs;
      if (!tied) {
        currentRank = i + 1;
      }
    }
    const previousRank = previousRankMap?.get(p.id) ?? null;
    const rankDelta = previousRank !== null ? previousRank - currentRank : 0;

    entries.push({
      participantId: p.id,
      displayName: p.displayName,
      score: p.score,
      correctCount: p.correctCount,
      totalCorrectTimeMs: p.totalCorrectTimeMs,
      rank: currentRank,
      previousRank,
      rankDelta,
    });
  }

  return entries;
}
