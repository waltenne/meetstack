import type {
  QuizDefinition,
  QuizQuestionType,
  QuizQuestionV2,
} from "@meetstack/contracts";

import {
  CheckSquare,
  Layers,
  ListChecks,
  Monitor,
  ToggleLeft,
  Type,
} from "lucide-react";

export const QUESTION_TYPE_META: Record<
  QuizQuestionType,
  {
    labelKey: string;
    label: string;
    descKey: string;
    description: string;
    icon: typeof ListChecks;
    scorable: boolean;
  }
> = {
  single_choice: {
    labelKey: "quiz:questionTypes.single_choice",
    label: "Escolha única",
    descKey: "quiz:builder.typeDescSingle",
    description: "Participante escolhe 1 alternativa correta",
    icon: ListChecks,
    scorable: true,
  },
  multiple_choice: {
    labelKey: "quiz:questionTypes.multiple_choice",
    label: "Múltipla escolha",
    descKey: "quiz:builder.typeDescMultiple",
    description: "1 ou mais alternativas corretas",
    icon: CheckSquare,
    scorable: true,
  },
  true_false: {
    labelKey: "quiz:questionTypes.true_false",
    label: "Verdadeiro ou falso",
    descKey: "quiz:builder.typeDescTrueFalse",
    description: "Duas alternativas predefinidas (Verdadeiro / Falso)",
    icon: ToggleLeft,
    scorable: true,
  },
  type_answer: {
    labelKey: "quiz:questionTypes.type_answer",
    label: "Resposta digitada",
    descKey: "quiz:builder.typeDescTypeAnswer",
    description: "Texto curto com normalização e correção manual",
    icon: Type,
    scorable: true,
  },
  welcome_screen: {
    labelKey: "quiz:questionTypes.welcome_screen",
    label: "Tela de boas-vindas",
    descKey: "quiz:builder.typeDescWelcome",
    description: "Abertura informativa sem pontuação",
    icon: Monitor,
    scorable: false,
  },
  round_separator: {
    labelKey: "quiz:questionTypes.round_separator",
    label: "Separador de rodada",
    descKey: "quiz:builder.typeDescRound",
    description: "Introdução visual de uma nova rodada",
    icon: Layers,
    scorable: false,
  },
  info_screen: {
    labelKey: "quiz:questionTypes.info_screen",
    label: "Tela informativa",
    descKey: "quiz:builder.typeDescInfo",
    description: "Slide explicativo intermediário",
    icon: Monitor,
    scorable: false,
  },
  leaderboard_screen: {
    labelKey: "quiz:questionTypes.leaderboard_screen",
    label: "Ranking intermediário",
    descKey: "quiz:builder.typeDescLeaderboard",
    description: "Exibe o placar parcial",
    icon: Monitor,
    scorable: false,
  },
  podium_screen: {
    labelKey: "quiz:questionTypes.podium_screen",
    label: "Pódio final",
    descKey: "quiz:builder.typeDescPodium",
    description: "Destaca os 3 primeiros colocados",
    icon: Monitor,
    scorable: false,
  },
  closing_screen: {
    labelKey: "quiz:questionTypes.closing_screen",
    label: "Tela de encerramento",
    descKey: "quiz:builder.typeDescClosing",
    description: "Mensagem final para a audiência",
    icon: Monitor,
    scorable: false,
  },
};

export const TIME_PRESETS = [10, 20, 30, 60] as const;

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const PICKER_QUESTION_TYPES: QuizQuestionType[] = [
  "single_choice",
  "multiple_choice",
  "true_false",
  "type_answer",
];

export function createQuestion(
  type: QuizQuestionType,
  position: number,
  quiz: QuizDefinition,
  roundId: string | null = null,
): QuizQuestionV2 {
  const isChoice = type === "single_choice" || type === "multiple_choice";
  return {
    id: makeId("q"),
    roundId,
    type,
    title: "",
    description: "",
    imageUrl: null,
    position,
    timeLimitSeconds: QUESTION_TYPE_META[type].scorable
      ? quiz.settings.defaultTimeLimitSeconds
      : null,
    scoringMode: QUESTION_TYPE_META[type].scorable
      ? quiz.settings.defaultScoringMode
      : "none",
    maxPoints: quiz.settings.defaultMaxPoints,
    minPoints: quiz.settings.defaultMinPoints,
    scoreMultiplier: 1,
    explanation: "",
    options:
      type === "true_false"
        ? [
            {
              id: makeId("opt"),
              content: "Verdadeiro",
              position: 0,
              isCorrect: true,
            },
            {
              id: makeId("opt"),
              content: "Falso",
              position: 1,
              isCorrect: false,
            },
          ]
        : isChoice
          ? [
              { id: makeId("opt"), content: "", position: 0, isCorrect: true },
              { id: makeId("opt"), content: "", position: 1, isCorrect: false },
            ]
          : [],
    acceptedAnswers:
      type === "type_answer"
        ? [{ id: makeId("ans"), answer: "", isPrimary: true }]
        : [],
    normalization: {
      caseInsensitive: true,
      trimWhitespace: true,
      ignoreAccents: true,
      ignorePunctuation: false,
    },
    settings: {
      randomizeOptions: quiz.settings.randomizeOptions,
      partialScoring: quiz.settings.defaultScoringMode === "partial",
      showExplanation: true,
      showResults: true,
      showCorrectAnswer: true,
      showLeaderboardAfter: false,
      autoCloseOnAllAnswered: quiz.settings.autoCloseOnAllAnswered,
      autoAdvance: quiz.settings.autoAdvance,
      manualReviewRequired: false,
    },
  };
}

export function getLocalQuestionIssues(q: QuizQuestionV2): string[] {
  const errs: string[] = [];
  if (!q.title.trim()) errs.push("Informe o enunciado da pergunta.");
  if (!QUESTION_TYPE_META[q.type].scorable) return errs;

  if (
    q.type === "single_choice" ||
    q.type === "multiple_choice" ||
    q.type === "true_false"
  ) {
    if (q.options.length < 2)
      errs.push("Adicione pelo menos duas alternativas.");
    if (q.options.some((o) => !o.content.trim()))
      errs.push("Preencha todas as alternativas.");
    const correct = q.options.filter((o) => o.isCorrect).length;
    if (
      (q.type === "single_choice" || q.type === "true_false") &&
      correct !== 1
    )
      errs.push("Selecione exatamente 1 alternativa correta.");
    if (q.type === "multiple_choice" && correct < 1)
      errs.push("Selecione ao menos 1 alternativa correta.");
  }
  if (q.type === "type_answer") {
    if (
      q.acceptedAnswers.filter((a) => a.answer.trim()).length === 0 &&
      !q.settings.manualReviewRequired
    ) {
      errs.push("Informe ao menos 1 resposta aceita.");
    }
  }
  return errs;
}

export interface LayoutPrefs {
  leftWidth: number;
  rightWidth: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
}

export const DEFAULT_LAYOUT: LayoutPrefs = {
  leftWidth: 268,
  rightWidth: 308,
  leftCollapsed: false,
  rightCollapsed: false,
};
