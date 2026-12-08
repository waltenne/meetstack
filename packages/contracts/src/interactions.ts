import { z } from "zod";

// ============================================================================
// Legacy / Existing Live Interactions Contracts (Preserved for compatibility)
// ============================================================================

export const PollFormatSchema = z.enum([
  "multiple_choice",
  "scale",
  "ranking",
  "points",
  "grid_2x2",
  "open_text",
]);
export type PollFormat = z.infer<typeof PollFormatSchema>;

export const QuizQuestionSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().trim().min(1).max(400),
  options: z.array(z.string().trim().min(1).max(160)).min(2).max(6),
  correctIndex: z.number().int().min(0),
  timeLimitSeconds: z.number().int().min(5).max(300).nullable().default(null),
  points: z.number().int().min(1).max(1000).default(100),
  explanation: z.string().trim().max(400).optional(),
});
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

export const PublicQuizQuestionSchema = QuizQuestionSchema.omit({
  correctIndex: true,
  explanation: true,
});
export type PublicQuizQuestion = z.infer<typeof PublicQuizQuestionSchema>;

export const QuizActivitySchema = z.object({
  id: z.string().min(1),
  type: z.literal("quiz"),
  title: z.string().trim().min(1).max(160),
  questions: z.array(QuizQuestionSchema).min(1),
});
export type QuizActivity = z.infer<typeof QuizActivitySchema>;

export const InteractionQuestionStatusSchema = z.enum([
  "waiting",
  "open",
  "closed",
  "revealed",
  "leaderboard",
]);
export type InteractionQuestionStatus = z.infer<
  typeof InteractionQuestionStatusSchema
>;

export const LeaderboardEntrySchema = z.object({
  participantId: z.string(),
  name: z.string(),
  score: z.number().int().min(0),
  rank: z.number().int().min(1),
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

export const InteractionPublicStateSchema = z.object({
  code: z.string(),
  title: z.string(),
  activityType: z.enum(["idle", "quiz", "poll", "qa"]),
  quizTitle: z.string().nullable(),
  totalQuestions: z.number().int().min(0),
  currentQuestionIndex: z.number().int().min(0),
  questionStatus: InteractionQuestionStatusSchema,
  questionOpenedAt: z.number().nullable(),
  questionDeadlineAt: z.number().nullable(),
  participantCount: z.number().int().min(0),
  answerCount: z.number().int().min(0),
  publicQuestion: PublicQuizQuestionSchema.nullable(),
  revealedCorrectIndex: z.number().int().nullable(),
  revealedExplanation: z.string().nullable(),
  optionCounts: z.array(z.number().int().min(0)).default([]),
  leaderboard: z.array(LeaderboardEntrySchema).default([]),
  myParticipant: z
    .object({
      participantId: z.string(),
      name: z.string(),
      score: z.number().int().min(0),
      answeredCurrent: z.boolean(),
      selectedIndex: z.number().int().nullable(),
      isCorrect: z.boolean().nullable(),
    })
    .nullable()
    .default(null),
});
export type InteractionPublicState = z.infer<
  typeof InteractionPublicStateSchema
>;

// ============================================================================
// Live Quiz Experience 2.0 Contracts
// ============================================================================

export const QuizStatusSchema = z.enum(["draft", "published", "archived"]);
export type QuizStatus = z.infer<typeof QuizStatusSchema>;

export const QuizQuestionTypeSchema = z.enum([
  "single_choice",
  "multiple_choice",
  "true_false",
  "type_answer",
  "welcome_screen",
  "round_separator",
  "info_screen",
  "leaderboard_screen",
  "podium_screen",
  "closing_screen",
]);
export type QuizQuestionType = z.infer<typeof QuizQuestionTypeSchema>;

export const ScorableQuestionTypeSchema = z.enum([
  "single_choice",
  "multiple_choice",
  "true_false",
  "type_answer",
]);
export type ScorableQuestionType = z.infer<typeof ScorableQuestionTypeSchema>;

export const QuizScoringModeSchema = z.enum([
  "fixed",
  "time_based",
  "partial",
  "none",
]);
export type QuizScoringMode = z.infer<typeof QuizScoringModeSchema>;

export const QuizDuplicateNamePolicySchema = z.enum([
  "allow",
  "suffix",
  "reject",
]);
export type QuizDuplicateNamePolicy = z.infer<
  typeof QuizDuplicateNamePolicySchema
>;

export const QuizOptionSchema = z.object({
  id: z.string().min(1),
  content: z.string().max(300),
  position: z.number().int().min(0),
  isCorrect: z.boolean().default(false),
});
export type QuizOption = z.infer<typeof QuizOptionSchema>;

export const PublicQuizOptionSchema = QuizOptionSchema.omit({
  isCorrect: true,
});
export type PublicQuizOption = z.infer<typeof PublicQuizOptionSchema>;

export const QuizAnswerNormalizationSchema = z.object({
  caseInsensitive: z.boolean().default(true),
  trimWhitespace: z.boolean().default(true),
  ignoreAccents: z.boolean().default(true),
  ignorePunctuation: z.boolean().default(false),
});
export type QuizAnswerNormalization = z.infer<
  typeof QuizAnswerNormalizationSchema
>;

export const QuizAcceptedAnswerSchema = z.object({
  id: z.string().min(1),
  answer: z.string().max(300),
  isPrimary: z.boolean().default(false),
});
export type QuizAcceptedAnswer = z.infer<typeof QuizAcceptedAnswerSchema>;

export const QuizQuestionSettingsSchema = z.object({
  randomizeOptions: z.boolean().default(false),
  partialScoring: z.boolean().default(false),
  showExplanation: z.boolean().default(true),
  showResults: z.boolean().default(true),
  showCorrectAnswer: z.boolean().default(true),
  showLeaderboardAfter: z.boolean().default(false),
  autoCloseOnAllAnswered: z.boolean().default(false),
  autoAdvance: z.boolean().default(false),
  manualReviewRequired: z.boolean().default(false),
});
export type QuizQuestionSettings = z.infer<typeof QuizQuestionSettingsSchema>;

export const QuizQuestionV2Schema = z.object({
  id: z.string().min(1),
  roundId: z.string().nullable().default(null),
  type: QuizQuestionTypeSchema,
  title: z.string().max(500),
  description: z.string().max(1000).optional().default(""),
  imageUrl: z.string().max(2048).nullable().optional().default(null),
  position: z.number().int().min(0),
  timeLimitSeconds: z.number().int().min(5).max(600).nullable().default(30),
  scoringMode: QuizScoringModeSchema.default("time_based"),
  maxPoints: z.number().int().min(0).max(10000).default(1000),
  minPoints: z.number().int().min(0).max(10000).default(500),
  scoreMultiplier: z.number().min(0.5).max(5).default(1),
  explanation: z.string().max(1000).optional().default(""),
  options: z.array(QuizOptionSchema).default([]),
  acceptedAnswers: z.array(QuizAcceptedAnswerSchema).default([]),
  normalization: QuizAnswerNormalizationSchema.default({
    caseInsensitive: true,
    trimWhitespace: true,
    ignoreAccents: true,
    ignorePunctuation: false,
  }),
  settings: QuizQuestionSettingsSchema.prefault({}),
});
export type QuizQuestionV2 = z.infer<typeof QuizQuestionV2Schema>;

export const PublicQuizQuestionV2Schema = QuizQuestionV2Schema.omit({
  acceptedAnswers: true,
  explanation: true,
}).extend({
  options: z.array(PublicQuizOptionSchema).default([]),
});
export type PublicQuizQuestionV2 = z.infer<typeof PublicQuizQuestionV2Schema>;

export const QuizRoundSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(160),
  description: z.string().max(500).optional().default(""),
  position: z.number().int().min(0),
  scoreMultiplier: z.number().min(0.5).max(5).default(1),
  showLeaderboardAfter: z.boolean().default(true),
  showIntroScreen: z.boolean().default(true),
});
export type QuizRound = z.infer<typeof QuizRoundSchema>;

export const QuizVisualThemeSchema = z.enum([
  "classic",
  "arcade",
  "gameshow",
  "cozy",
]);
export type QuizVisualTheme = z.infer<typeof QuizVisualThemeSchema>;

export const QuizMotionIntensitySchema = z.enum([
  "reduced",
  "standard",
  "enhanced",
]);
export type QuizMotionIntensity = z.infer<typeof QuizMotionIntensitySchema>;

export const QuizSoundThemeSchema = z.enum([
  "classic",
  "arcade",
  "gameshow",
  "cozy",
]);
export type QuizSoundTheme = z.infer<typeof QuizSoundThemeSchema>;

export const QuizPodiumStyleSchema = z.enum([
  "awards",
  "neon",
  "arcade",
  "classic",
]);
export type QuizPodiumStyle = z.infer<typeof QuizPodiumStyleSchema>;

export const QuizPodiumRevealModeSchema = z.enum([
  "auto",
  "manual",
  "simultaneous",
]);
export type QuizPodiumRevealMode = z.infer<typeof QuizPodiumRevealModeSchema>;

export const QuizPodiumQualitySchema = z.enum([
  "auto",
  "low",
  "medium",
  "high",
]);
export type QuizPodiumQuality = z.infer<typeof QuizPodiumQualitySchema>;

export const QuizPodiumPhaseSchema = z.enum([
  "idle",
  "intro",
  "bronze",
  "silver",
  "champion_suspense",
  "champion",
  "finale",
  "celebration_idle",
]);
export type QuizPodiumPhase = z.infer<typeof QuizPodiumPhaseSchema>;

export const QuizPodiumSettingsSchema = z.object({
  enabled: z.boolean().default(true),
  style: QuizPodiumStyleSchema.default("awards"),
  durationSeconds: z
    .union([z.literal(10), z.literal(20), z.literal(30)])
    .default(20),
  camera: z.boolean().default(true),
  confetti: z.boolean().default(true),
  particles: z.boolean().default(true),
  trophy: z.boolean().default(true),
  sound: z.boolean().default(true),
  reveal: QuizPodiumRevealModeSchema.default("auto"),
  quality: QuizPodiumQualitySchema.default("auto"),
  effectsIntensity: z.enum(["low", "medium", "high"]).default("high"),
});
export type QuizPodiumSettings = z.infer<typeof QuizPodiumSettingsSchema>;

export const QuizPodiumStateSchema = z.object({
  phase: QuizPodiumPhaseSchema,
  revealMode: QuizPodiumRevealModeSchema,
  durationMs: z.number().int().min(1000),
  startedAt: z.number().nullable(),
  pausedAt: z.number().nullable(),
  accumulatedPauseMs: z.number().int().min(0).default(0),
  elapsedMs: z.number().int().min(0).default(0),
  revealedRanks: z.array(z.number().int().min(1)).default([]),
  availableRanks: z.array(z.number().int().min(1)).default([]),
  ceremonyCompleted: z.boolean().default(false),
  totalParticipants: z.number().int().min(0).default(0),
});
export type QuizPodiumState = z.infer<typeof QuizPodiumStateSchema>;

export const QuizAudioSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  soundTheme: QuizSoundThemeSchema.default("classic"),
  backgroundMusic: z.boolean().default(true),
  soundEffects: z.boolean().default(true),
  musicVolume: z.number().min(0).max(1).default(0.5),
  effectsVolume: z.number().min(0).max(1).default(0.8),
  lobbyMusic: z.boolean().default(true),
  questionMusic: z.boolean().default(true),
  countdownEffect: z.boolean().default(true),
  celebrationMusic: z.boolean().default(true),
});
export type QuizAudioSettings = z.infer<typeof QuizAudioSettingsSchema>;

export const QuizSettingsSchema = z.object({
  category: z.string().max(80).optional().default(""),
  tags: z.array(z.string().max(40)).max(20).default([]),
  coverImageUrl: z.string().max(2048).nullable().optional().default(null),
  instructions: z.string().max(1000).optional().default(""),
  defaultTimeLimitSeconds: z.number().int().min(5).max(600).default(30),
  defaultMaxPoints: z.number().int().min(0).max(10000).default(1000),
  defaultMinPoints: z.number().int().min(0).max(10000).default(500),
  defaultScoringMode: QuizScoringModeSchema.default("time_based"),
  randomizeQuestionOrder: z.boolean().default(false),
  randomizeOptions: z.boolean().default(false),
  allowLateJoin: z.boolean().default(true),
  allowReconnect: z.boolean().default(true),
  autoCloseOnAllAnswered: z.boolean().default(false),
  autoAdvance: z.boolean().default(false),
  interQuestionDelaySeconds: z.number().int().min(0).max(60).default(3),
  preparationSeconds: z.number().int().min(0).max(15).default(3),
  showProgress: z.boolean().default(true),
  showExplanationAfterAnswer: z.boolean().default(true),
  showIntermediateLeaderboard: z.boolean().default(true),
  leaderboardTopN: z.number().int().min(3).max(50).default(10),
  eventLogoUrl: z.string().max(2048).nullable().optional().default(null),
  accentColor: z.string().max(32).optional().default("#356C58"),
  theme: z.enum(["system", "light", "dark"]).default("dark"),
  visualTheme: QuizVisualThemeSchema.default("classic"),
  motionIntensity: QuizMotionIntensitySchema.default("standard"),
  showImages: z.boolean().default(true),
  enableAnimations: z.boolean().default(true),
  enableConfetti: z.boolean().default(true),
  enableSoundEffects: z.boolean().default(false),
  reducedMotion: z.boolean().default(false),
  audio: QuizAudioSettingsSchema.prefault({}),
  podium: QuizPodiumSettingsSchema.prefault({}),
  maxParticipants: z.number().int().min(2).max(5000).nullable().default(null),
  requireNickname: z.boolean().default(true),
  duplicateNamePolicy: QuizDuplicateNamePolicySchema.default("suffix"),
  moderateParticipants: z.boolean().default(false),
  lockJoinOnStart: z.boolean().default(false),
  competitionFlow: z
    .object({
      showLobbyIntro: z.boolean().default(true),
      showRoundIntro: z.boolean().default(true),
      revealCorrectAnswers: z.boolean().default(true),
      showExplanations: z.boolean().default(true),
      showResultsAfterQuestion: z.boolean().default(true),
      showIntermediateLeaderboard: z.boolean().default(true),
      leaderboardFrequency: z
        .enum(["after_each", "every_n", "end_of_round", "manual", "end_only"])
        .default("after_each"),
      leaderboardEveryN: z.number().int().min(1).max(20).default(2),
      showFinalLeaderboard: z.boolean().default(true),
      showPodium: z.boolean().default(true),
      showClosingMessage: z.boolean().default(true),
      advanceMode: z.enum(["manual", "auto"]).default("manual"),
    })
    .prefault({}),
});
export type QuizSettings = z.infer<typeof QuizSettingsSchema>;

export const QuizDefinitionSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1).default("default"),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(1000).optional().default(""),
  status: QuizStatusSchema.default("draft"),
  version: z.number().int().min(1).default(1),
  settings: QuizSettingsSchema.prefault({}),
  rounds: z.array(QuizRoundSchema).default([]),
  questions: z.array(QuizQuestionV2Schema).default([]),
  estimatedDurationSeconds: z.number().int().min(0).default(0),
  sessionsCount: z.number().int().min(0).default(0),
  lastRunAt: z.string().nullable().default(null),
  createdBy: z.string().default("organizer"),
  createdAt: z.string(),
  updatedAt: z.string(),
  archivedAt: z.string().nullable().default(null),
});
export type QuizDefinition = z.infer<typeof QuizDefinitionSchema>;

export const QuizValidationIssueSchema = z.object({
  code: z.string(),
  message: z.string(),
  questionId: z.string().optional(),
  roundId: z.string().optional(),
  field: z.string().optional(),
  severity: z.enum(["error", "warning"]).default("error"),
});
export type QuizValidationIssue = z.infer<typeof QuizValidationIssueSchema>;

export const QuizSessionStatusSchema = z.enum([
  "CREATED",
  "LOBBY",
  "QUESTION_READY",
  "COUNTDOWN",
  "QUESTION_ACTIVE",
  "QUESTION_PAUSED",
  "QUESTION_CLOSED",
  "ANSWER_REVEALED",
  "LEADERBOARD",
  "ROUND_TRANSITION",
  "INTERRUPTED",
  "FINISHED",
  "CANCELLED",
]);
export type QuizSessionStatus = z.infer<typeof QuizSessionStatusSchema>;

export const QuizParticipantStatusSchema = z.enum([
  "connected",
  "disconnected",
  "removed",
  "blocked",
]);
export type QuizParticipantStatus = z.infer<typeof QuizParticipantStatusSchema>;

export const QuizParticipantSummarySchema = z.object({
  id: z.string(),
  displayName: z.string(),
  status: QuizParticipantStatusSchema,
  score: z.number().int().min(0),
  correctCount: z.number().int().min(0),
  wrongCount: z.number().int().min(0),
  totalCorrectTimeMs: z.number().int().min(0),
  rank: z.number().int().min(1),
  previousRank: z.number().int().min(1).nullable().default(null),
  rankDelta: z.number().int().default(0),
  joinedAt: z.number(),
  lastSeenAt: z.number(),
});
export type QuizParticipantSummary = z.infer<
  typeof QuizParticipantSummarySchema
>;

export const QuizAnswerPayloadSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("single_choice"),
    selectedOptionId: z.string().min(1),
  }),
  z.object({
    type: z.literal("true_false"),
    selectedOptionId: z.string().min(1),
  }),
  z.object({
    type: z.literal("multiple_choice"),
    selectedOptionIds: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    type: z.literal("type_answer"),
    text: z.string().max(500),
  }),
]);
export type QuizAnswerPayload = z.infer<typeof QuizAnswerPayloadSchema>;

export const QuizLeaderboardEntryV2Schema = z.object({
  participantId: z.string(),
  displayName: z.string(),
  score: z.number().int().min(0),
  correctCount: z.number().int().min(0),
  totalCorrectTimeMs: z.number().int().min(0),
  rank: z.number().int().min(1),
  previousRank: z.number().int().min(1).nullable().default(null),
  rankDelta: z.number().int().default(0),
});
export type QuizLeaderboardEntryV2 = z.infer<
  typeof QuizLeaderboardEntryV2Schema
>;

export const QuizPublicStateV2Schema = z.object({
  sessionId: z.string(),
  quizId: z.string(),
  joinCode: z.string(),
  quizTitle: z.string(),
  status: QuizSessionStatusSchema,
  stateVersion: z.number().int().min(0),
  serverNow: z.number(),
  joinLocked: z.boolean(),
  allowLateJoin: z.boolean(),
  totalItems: z.number().int().min(0),
  totalScorableQuestions: z.number().int().min(0),
  currentItemIndex: z.number().int().min(0),
  currentScorableNumber: z.number().int().min(0),
  currentRound: QuizRoundSchema.nullable(),
  questionStartedAt: z.number().nullable(),
  questionDeadlineAt: z.number().nullable(),
  preparationEndsAt: z.number().nullable().default(null),
  remainingMs: z.number().int().min(0).nullable(),
  participantCount: z.number().int().min(0),
  connectedCount: z.number().int().min(0),
  answerCount: z.number().int().min(0),
  publicQuestion: PublicQuizQuestionV2Schema.nullable(),
  revealedCorrectOptionIds: z.array(z.string()).nullable(),
  revealedAcceptedAnswers: z.array(z.string()).nullable(),
  revealedExplanation: z.string().nullable(),
  optionCounts: z.record(z.string(), z.number().int().min(0)).prefault({}),
  leaderboard: z.array(QuizLeaderboardEntryV2Schema).default([]),
  podium: z.array(QuizLeaderboardEntryV2Schema).default([]),
  podiumState: QuizPodiumStateSchema.nullable().default(null),
  settings: z.object({
    theme: z.enum(["system", "light", "dark"]),
    visualTheme: QuizVisualThemeSchema.default("classic"),
    motionIntensity: QuizMotionIntensitySchema.default("standard"),
    accentColor: z.string(),
    eventLogoUrl: z.string().nullable(),
    showImages: z.boolean(),
    showProgress: z.boolean().default(true),
    showExplanationAfterAnswer: z.boolean().default(true),
    showIntermediateLeaderboard: z.boolean().default(true),
    preparationSeconds: z.number().int().min(0).max(15).default(3),
    enableAnimations: z.boolean(),
    enableConfetti: z.boolean().default(true),
    reducedMotion: z.boolean(),
    leaderboardTopN: z.number().int(),
    instructions: z.string(),
    audio: QuizAudioSettingsSchema.prefault({}),
    podium: QuizPodiumSettingsSchema.prefault({}),
  }),
  myParticipant: z
    .object({
      id: z.string(),
      displayName: z.string(),
      status: QuizParticipantStatusSchema,
      score: z.number().int().min(0),
      rank: z.number().int().min(1).nullable(),
      rankDelta: z.number().int().default(0),
      correctCount: z.number().int().min(0),
      wrongCount: z.number().int().min(0),
      streak: z.number().int().min(0).default(0),
      answeredCurrent: z.boolean(),
      submittedPayload: QuizAnswerPayloadSchema.nullable(),
      isCorrectCurrent: z.boolean().nullable(),
      pointsAwardedCurrent: z.number().int().nullable(),
    })
    .nullable()
    .default(null),
});
export type QuizPublicStateV2 = z.infer<typeof QuizPublicStateV2Schema>;

export const QuizSessionEventSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  eventType: z.string(),
  actorId: z.string(),
  payload: z.record(z.string(), z.unknown()).prefault({}),
  createdAt: z.string(),
});
export type QuizSessionEvent = z.infer<typeof QuizSessionEventSchema>;

export const QuizTypedAnswerGroupSchema = z.object({
  normalizedText: z.string(),
  sampleText: z.string(),
  count: z.number().int().min(1),
  responseIds: z.array(z.string()),
  participantNames: z.array(z.string()),
  isCorrect: z.boolean().nullable(),
  correctionStatus: z.enum(["auto", "manual_correct", "manual_incorrect"]),
});
export type QuizTypedAnswerGroup = z.infer<typeof QuizTypedAnswerGroupSchema>;

export const QuizSessionItemSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  type: QuizQuestionTypeSchema,
  position: z.number().int().min(0),
  roundId: z.string().nullable(),
  status: z.enum(["pending", "active", "completed"]),
});
export type QuizSessionItemSummary = z.infer<
  typeof QuizSessionItemSummarySchema
>;

export const QuizHostStateV2Schema = QuizPublicStateV2Schema.extend({
  participants: z.array(QuizParticipantSummarySchema),
  privateQuestion: QuizQuestionV2Schema.nullable(),
  privatePodium: z.array(QuizLeaderboardEntryV2Schema).default([]),
  itemsSummary: z.array(QuizSessionItemSummarySchema).default([]),
  recentEvents: z.array(QuizSessionEventSchema),
  typedAnswerGroups: z.array(QuizTypedAnswerGroupSchema).default([]),
  pendingCount: z.number().int().min(0),
  lastActivityAt: z.string().nullable().default(null),
  stageConnectedCount: z.number().int().min(0).default(0),
  stageAudioEnabled: z.boolean().default(false),
});
export type QuizHostStateV2 = z.infer<typeof QuizHostStateV2Schema>;

export const QuizSessionSummarySchema = z.object({
  sessionId: z.string(),
  quizId: z.string(),
  quizTitle: z.string(),
  joinCode: z.string(),
  status: QuizSessionStatusSchema,
  participantCount: z.number().int().min(0),
  connectedCount: z.number().int().min(0).default(0),
  totalQuestions: z.number().int().min(0),
  currentItemIndex: z.number().int().min(0).default(0),
  totalItems: z.number().int().min(0).default(0),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  lastActivityAt: z.string().nullable().default(null),
  createdAt: z.string(),
  canResume: z.boolean().default(false),
});
export type QuizSessionSummary = z.infer<typeof QuizSessionSummarySchema>;

export const QuizQuestionAnalyticsSchema = z.object({
  questionId: z.string(),
  title: z.string(),
  type: QuizQuestionTypeSchema,
  totalResponses: z.number().int().min(0),
  correctCount: z.number().int().min(0),
  incorrectCount: z.number().int().min(0),
  blankCount: z.number().int().min(0),
  accuracyRate: z.number().min(0).max(1),
  averageTimeMs: z.number().min(0),
  medianTimeMs: z.number().min(0),
  averagePoints: z.number().min(0),
  optionDistribution: z
    .record(z.string(), z.number().int().min(0))
    .prefault({}),
});
export type QuizQuestionAnalytics = z.infer<typeof QuizQuestionAnalyticsSchema>;

export const QuizSessionAnalyticsSchema = z.object({
  sessionId: z.string(),
  quizId: z.string(),
  quizTitle: z.string(),
  joinCode: z.string(),
  status: QuizSessionStatusSchema,
  totalParticipants: z.number().int().min(0),
  completedParticipants: z.number().int().min(0),
  completionRate: z.number().min(0).max(1),
  totalResponses: z.number().int().min(0),
  accuracyRate: z.number().min(0).max(1),
  averageScore: z.number().min(0),
  averageResponseTimeMs: z.number().min(0),
  hardestQuestion: z
    .object({
      questionId: z.string(),
      title: z.string(),
      accuracyRate: z.number(),
    })
    .nullable(),
  easiestQuestion: z
    .object({
      questionId: z.string(),
      title: z.string(),
      accuracyRate: z.number(),
    })
    .nullable(),
  questionBreakdown: z.array(QuizQuestionAnalyticsSchema),
  leaderboard: z.array(QuizLeaderboardEntryV2Schema),
});
export type QuizSessionAnalytics = z.infer<typeof QuizSessionAnalyticsSchema>;

export const QuizDashboardMetricsSchema = z.object({
  totalQuizzes: z.number().int().min(0),
  availableQuizzes: z.number().int().min(0).default(0),
  publishedQuizzes: z.number().int().min(0),
  draftQuizzes: z.number().int().min(0),
  archivedQuizzes: z.number().int().min(0),
  activeSessions: z.number().int().min(0),
  interruptedSessions: z.number().int().min(0).default(0),
  completedSessions: z.number().int().min(0),
  totalParticipations: z.number().int().min(0),
});
export type QuizDashboardMetrics = z.infer<typeof QuizDashboardMetricsSchema>;

// ============================================================================
// Quiz 2.0 Realtime Events & Auth
// ============================================================================

export const QuizSocketAuthSchema = z.object({
  sessionId: z.string().min(1),
  role: z.enum(["host", "screen", "participant"]),
  hostToken: z.string().optional(),
  participantId: z.string().optional(),
  participantToken: z.string().optional(),
});
export type QuizSocketAuth = z.infer<typeof QuizSocketAuthSchema>;

export const QuizEvents = {
  sessionUpdated: "quiz:session:updated",
  sessionInterrupted: "quiz:session:interrupted",
  sessionRecovered: "quiz:session:recovered",
  stageStatusUpdated: "quiz:stage:status",
  participantJoined: "quiz:participant:joined",
  participantLeft: "quiz:participant:left",
  participantRemoved: "quiz:participant:removed",
  questionReady: "quiz:question:ready",
  questionCountdown: "quiz:question:countdown",
  questionStarted: "quiz:question:started",
  questionPaused: "quiz:question:paused",
  questionResumed: "quiz:question:resumed",
  questionClosed: "quiz:question:closed",
  answerAccepted: "quiz:answer:accepted",
  answerRejected: "quiz:answer:rejected",
  answerRevealed: "quiz:answer:revealed",
  responsesUpdated: "quiz:responses:updated",
  scoreUpdated: "quiz:score:updated",
  leaderboardUpdated: "quiz:leaderboard:updated",
  roundStarted: "quiz:round:started",
  sessionFinished: "quiz:session:finished",
  podiumUpdated: "quiz:podium:updated",
  sessionCancelled: "quiz:session:cancelled",
} as const;

// ============================================================================
// Word Cloud / Nuvem de Palavras Contracts (Live Engagement 2.2)
// ============================================================================

export const WordCloudVisualizationModeSchema = z.enum([
  "classic",
  "bubbles",
  "ranking",
  "bars",
  "tag_wall",
  "treemap",
]);
export type WordCloudVisualizationMode = z.infer<
  typeof WordCloudVisualizationModeSchema
>;

export const WordCloudScaleModeSchema = z.enum(["sqrt", "linear", "log"]);
export type WordCloudScaleMode = z.infer<typeof WordCloudScaleModeSchema>;

export const WordCloudModerationStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
  "hidden",
]);
export type WordCloudModerationStatus = z.infer<
  typeof WordCloudModerationStatusSchema
>;

export const WordCloudAliasSchema = z.object({
  id: z.string().min(1),
  sourceTerm: z.string().trim().min(1).max(120),
  targetTerm: z.string().trim().min(1).max(120),
});
export type WordCloudAlias = z.infer<typeof WordCloudAliasSchema>;

export const WordCloudQuestionSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().min(0),
  prompt: z.string().max(400),
  description: z.string().max(600).optional().default(""),
  imageUrl: z.string().max(2048).nullable().optional().default(null),
  placeholder: z.string().max(120).optional().default("Digite sua resposta..."),
  timeLimitSeconds: z.number().int().min(10).max(3600).nullable().default(null),
  maxWordsPerSubmission: z.number().int().min(1).max(10).default(2),
  maxCharsPerSubmission: z.number().int().min(10).max(200).default(60),
  maxSubmissionsPerParticipant: z.number().int().min(1).max(20).default(3),
  preventDuplicatePerParticipant: z.boolean().default(true),
  defaultVisualization: WordCloudVisualizationModeSchema.default("classic"),
});
export type WordCloudQuestion = z.infer<typeof WordCloudQuestionSchema>;

export const WordCloudSettingsSchema = z.object({
  category: z.string().max(80).optional().default(""),
  instructions: z.string().max(800).optional().default(""),
  allowAnonymous: z.boolean().default(true),
  requireName: z.boolean().default(false),
  collectionMode: z.enum(["continuous", "timed"]).default("continuous"),
  moderationMode: z.enum(["auto", "manual"]).default("auto"),
  hideResultsUntilReveal: z.boolean().default(false),
  ignoreAccents: z.boolean().default(true),
  ignorePunctuation: z.boolean().default(true),
  blockUrls: z.boolean().default(true),
  blockedTerms: z.array(z.string().max(60)).max(200).default([]),
  aliases: z.array(WordCloudAliasSchema).max(200).default([]),
  theme: z.enum(["dark", "light", "system"]).default("dark"),
  visualizationStyle: WordCloudVisualizationModeSchema.default("classic"),
  scaleMode: WordCloudScaleModeSchema.default("sqrt"),
  orientation: z.enum(["horizontal", "mixed"]).default("horizontal"),
  palette: z
    .enum(["meetstack", "ocean", "sunset", "monochrome"])
    .default("meetstack"),
  minFontSize: z.number().int().min(10).max(32).default(14),
  maxFontSize: z.number().int().min(28).max(96).default(56),
  maxVisibleTerms: z.number().int().min(10).max(200).default(80),
  showCounts: z.boolean().default(true),
  showPercentages: z.boolean().default(false),
  enableAnimations: z.boolean().default(true),
  reducedMotion: z.boolean().default(false),
  eventLogoUrl: z.string().max(2048).nullable().optional().default(null),
});
export type WordCloudSettings = z.infer<typeof WordCloudSettingsSchema>;

export const WordCloudActivitySchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1).default("default"),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(1000).optional().default(""),
  status: QuizStatusSchema.default("draft"),
  version: z.number().int().min(1).default(1),
  settings: WordCloudSettingsSchema.prefault({}),
  questions: z.array(WordCloudQuestionSchema).default([]),
  sessionsCount: z.number().int().min(0).default(0),
  totalResponsesCount: z.number().int().min(0).default(0),
  lastRunAt: z.string().nullable().default(null),
  createdBy: z.string().default("organizer"),
  createdAt: z.string(),
  updatedAt: z.string(),
  archivedAt: z.string().nullable().default(null),
});
export type WordCloudActivity = z.infer<typeof WordCloudActivitySchema>;

export const WordCloudSessionStatusSchema = z.enum([
  "LOBBY",
  "COLLECTING",
  "PAUSED",
  "CLOSED",
  "FINISHED",
]);
export type WordCloudSessionStatus = z.infer<
  typeof WordCloudSessionStatusSchema
>;

export const WordCloudTermSchema = z.object({
  normalizedText: z.string(),
  displayText: z.string(),
  frequency: z.number().int().min(0),
  percentage: z.number().min(0).max(100),
  moderationStatus: WordCloudModerationStatusSchema,
  lastSubmittedAt: z.string(),
});
export type WordCloudTerm = z.infer<typeof WordCloudTermSchema>;

export const WordCloudResponseRecordSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  questionId: z.string(),
  participantId: z.string(),
  participantName: z.string(),
  originalText: z.string(),
  normalizedText: z.string(),
  moderationStatus: WordCloudModerationStatusSchema,
  submittedAt: z.string(),
});
export type WordCloudResponseRecord = z.infer<
  typeof WordCloudResponseRecordSchema
>;

export const WordCloudPublicStateSchema = z.object({
  sessionId: z.string(),
  activityId: z.string(),
  joinCode: z.string(),
  activityTitle: z.string(),
  status: WordCloudSessionStatusSchema,
  stateVersion: z.number().int().min(0),
  resultsVisible: z.boolean(),
  visualizationMode: WordCloudVisualizationModeSchema,
  currentQuestionIndex: z.number().int().min(0),
  totalQuestions: z.number().int().min(0),
  currentQuestion: WordCloudQuestionSchema.nullable(),
  participantCount: z.number().int().min(0),
  totalResponses: z.number().int().min(0),
  uniqueTermsCount: z.number().int().min(0),
  collectionDeadlineAt: z.number().nullable(),
  serverNow: z.number(),
  terms: z.array(WordCloudTermSchema).default([]),
  settings: WordCloudSettingsSchema,
  myParticipant: z
    .object({
      id: z.string(),
      displayName: z.string(),
      submittedCountCurrent: z.number().int().min(0),
      remainingSubmissions: z.number().int().min(0),
      pendingModerationCount: z.number().int().min(0),
      submittedTermsCurrent: z.array(z.string()),
    })
    .nullable()
    .default(null),
});
export type WordCloudPublicState = z.infer<typeof WordCloudPublicStateSchema>;

export const WordCloudHostStateSchema = WordCloudPublicStateSchema.extend({
  participants: z.array(
    z.object({
      id: z.string(),
      displayName: z.string(),
      joinedAt: z.number(),
      responsesCount: z.number().int().min(0),
    }),
  ),
  allTerms: z.array(WordCloudTermSchema),
  pendingResponses: z.array(WordCloudResponseRecordSchema),
  recentResponses: z.array(WordCloudResponseRecordSchema),
});
export type WordCloudHostState = z.infer<typeof WordCloudHostStateSchema>;

export const WordCloudDashboardMetricsSchema = z.object({
  totalActivities: z.number().int().min(0),
  publishedActivities: z.number().int().min(0),
  draftActivities: z.number().int().min(0),
  archivedActivities: z.number().int().min(0),
  activeSessions: z.number().int().min(0),
  completedSessions: z.number().int().min(0),
  totalResponses: z.number().int().min(0),
  totalParticipations: z.number().int().min(0),
});
export type WordCloudDashboardMetrics = z.infer<
  typeof WordCloudDashboardMetricsSchema
>;

export const WordCloudSessionSummarySchema = z.object({
  sessionId: z.string(),
  activityId: z.string(),
  activityTitle: z.string(),
  joinCode: z.string(),
  status: WordCloudSessionStatusSchema,
  participantCount: z.number().int().min(0),
  totalResponses: z.number().int().min(0),
  uniqueTermsCount: z.number().int().min(0),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type WordCloudSessionSummary = z.infer<
  typeof WordCloudSessionSummarySchema
>;

export const WordCloudAnalyticsSchema = z.object({
  sessionId: z.string(),
  activityId: z.string(),
  activityTitle: z.string(),
  joinCode: z.string(),
  status: WordCloudSessionStatusSchema,
  totalParticipants: z.number().int().min(0),
  totalResponses: z.number().int().min(0),
  approvedResponses: z.number().int().min(0),
  pendingResponses: z.number().int().min(0),
  rejectedResponses: z.number().int().min(0),
  uniqueTermsCount: z.number().int().min(0),
  averageResponsesPerParticipant: z.number().min(0),
  topTerm: WordCloudTermSchema.nullable(),
  terms: z.array(WordCloudTermSchema),
});
export type WordCloudAnalytics = z.infer<typeof WordCloudAnalyticsSchema>;

export const WordCloudEvents = {
  sessionUpdated: "wordcloud:session:updated",
  participantJoined: "wordcloud:participant:joined",
  questionChanged: "wordcloud:question:changed",
  collectionOpened: "wordcloud:collection:opened",
  collectionPaused: "wordcloud:collection:paused",
  collectionResumed: "wordcloud:collection:resumed",
  collectionClosed: "wordcloud:collection:closed",
  responseAccepted: "wordcloud:response:accepted",
  termUpdated: "wordcloud:term:updated",
  termsMerged: "wordcloud:terms:merged",
  moderationUpdated: "wordcloud:moderation:updated",
  resultsRevealed: "wordcloud:results:revealed",
  resultsHidden: "wordcloud:results:hidden",
  sessionFinished: "wordcloud:session:finished",
} as const;
