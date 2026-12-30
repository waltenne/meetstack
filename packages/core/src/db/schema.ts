import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { RaffleStateSchema, SessionStatusSchema } from "@meetstack/contracts";
import type {
  PresentationDeck,
  PresentationSessionState,
} from "@meetstack/contracts";

export const sessionStatus = pgEnum(
  "session_status",
  SessionStatusSchema.options as [
    (typeof SessionStatusSchema.options)[number],
    ...(typeof SessionStatusSchema.options)[number][],
  ],
);
export const raffleState = pgEnum(
  "raffle_state",
  RaffleStateSchema.options as [
    (typeof RaffleStateSchema.options)[number],
    ...(typeof RaffleStateSchema.options)[number][],
  ],
);
export const participantStatus = pgEnum("participant_status", [
  "active",
  "disqualified",
]);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: char("code", { length: 6 }).notNull().unique(),
    toolId: text("tool_id").notNull(),
    title: text("title"),
    hostName: text("host_name"),
    status: sessionStatus("status").notNull().default("pending"),
    config: jsonb("config").$type<Record<string, unknown>>(),
    version: integer("version").notNull().default(1),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("sessions_code_format", sql`${table.code} ~ '^[A-Z0-9]{6}$'`),
    check("sessions_version_positive", sql`${table.version} >= 0`),
    index("sessions_tool_id_idx").on(table.toolId),
    index("sessions_expires_at_idx").on(table.expiresAt),
  ],
);

export const presentationDecks = pgTable("presentation_decks", {
  id: uuid("id").primaryKey().defaultRandom(),
  deck: jsonb("deck").$type<PresentationDeck>().notNull(),
  hostTokenHash: text("host_token_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const storageFiles = pgTable(
  "storage_files",
  {
    id: uuid("id").primaryKey(),
    tool: text("tool").notNull(),
    sessionCode: char("session_code", { length: 6 })
      .notNull()
      .references(() => sessions.code, { onDelete: "restrict" }),
    ownerTokenHash: text("owner_token_hash").notNull(),
    key: text("key").notNull().unique(),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: char("sha256", { length: 64 }).notNull(),
    status: text("status", { enum: ["uploaded", "deleted"] })
      .notNull()
      .default("uploaded"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("storage_files_session_idx").on(table.sessionCode, table.id),
    check(
      "storage_files_status_valid",
      sql`${table.status} IN ('uploaded', 'deleted')`,
    ),
    check(
      "storage_files_size_valid",
      sql`${table.sizeBytes} > 0 AND ${table.sizeBytes} <= 15728640`,
    ),
    check(
      "storage_files_hash_valid",
      sql`${table.sha256} ~ '^[a-f0-9]{64}$' AND ${table.ownerTokenHash} ~ '^[a-f0-9]{64}$'`,
    ),
  ],
);

export const presentations = pgTable(
  "presentations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .unique()
      .references(() => sessions.id, { onDelete: "cascade" }),
    currentSlideIndex: integer("current_slide_index").notNull().default(0),
    deckId: uuid("deck_id").references(() => presentationDecks.id, {
      onDelete: "restrict",
    }),
    deckSnapshot: jsonb("deck_snapshot").$type<PresentationDeck>(),
    hostTokenHash: text("host_token_hash"),
    state: jsonb("state").$type<PresentationSessionState>(),
    timerStartedAt: timestamp("timer_started_at", { withTimezone: true }),
    totalSlides: integer("total_slides").notNull().default(0),
    isPresenting: boolean("is_presenting").notNull().default(false),
    pacingSettings: jsonb("pacing_settings")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    reactionsCount: integer("reactions_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("presentations_deck_id_idx").on(table.deckId),
    check(
      "presentations_counts_valid",
      sql`${table.currentSlideIndex} >= 0 AND ${table.totalSlides} >= 0 AND ${table.reactionsCount} >= 0 AND (${table.totalSlides} = 0 OR ${table.currentSlideIndex} < ${table.totalSlides})`,
    ),
  ],
);

export const raffleSessions = pgTable(
  "raffle_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .unique()
      .references(() => sessions.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    prizeImageUrl: text("prize_image_url"),
    state: raffleState("state").notNull().default("idle"),
    hostTokenHash: text("host_token_hash"),
    registrationsOpen: boolean("registrations_open").notNull().default(true),
    maxWinnersPerDraw: integer("max_winners_per_draw").notNull().default(1),
    allowRepeatWinners: boolean("allow_repeat_winners")
      .notNull()
      .default(false),
    totalParticipants: integer("total_participants").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "raffle_counts_valid",
      sql`${table.maxWinnersPerDraw} > 0 AND ${table.totalParticipants} >= 0`,
    ),
  ],
);

export const participants = pgTable(
  "participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    raffleSessionId: uuid("raffle_session_id")
      .notNull()
      .references(() => raffleSessions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phoneHash: text("phone_hash"),
    registeredAt: timestamp("registered_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    isWinner: boolean("is_winner").notNull().default(false),
    status: participantStatus("status").notNull().default("active"),
  },
  (table) => [
    uniqueIndex("participants_raffle_name_unique").on(
      table.raffleSessionId,
      sql`lower(btrim(${table.name}))`,
    ),
    uniqueIndex("participants_raffle_phone_unique").on(
      table.raffleSessionId,
      table.phoneHash,
    ),
    check(
      "participants_name_valid",
      sql`length(btrim(${table.name})) BETWEEN 2 AND 100`,
    ),
  ],
);

export const drawHistory = pgTable(
  "draw_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    raffleSessionId: uuid("raffle_session_id")
      .notNull()
      .references(() => raffleSessions.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    winnerParticipantIds: jsonb("winner_participant_ids")
      .$type<string[]>()
      .notNull(),
    drawnAt: timestamp("drawn_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revealAt: timestamp("reveal_at", { withTimezone: true }).notNull(),
    revealedAt: timestamp("revealed_at", { withTimezone: true }),
    randomnessSeed: text("randomness_seed").notNull(),
    isVerified: boolean("is_verified").notNull().default(false),
  },
  (table) => [
    uniqueIndex("draw_history_raffle_round_unique").on(
      table.raffleSessionId,
      table.roundNumber,
    ),
    check("draw_history_round_positive", sql`${table.roundNumber} > 0`),
    check(
      "draw_history_reveal_valid",
      sql`${table.revealAt} >= ${table.drawnAt} AND (${table.revealedAt} IS NULL OR ${table.revealedAt} >= ${table.revealAt})`,
    ),
    check(
      "draw_history_winners_array",
      sql`jsonb_typeof(${table.winnerParticipantIds}) = 'array' AND jsonb_array_length(${table.winnerParticipantIds}) > 0`,
    ),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    actorRole: text("actor_role").notNull(),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    timestamp: timestamp("timestamp", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_logs_session_timestamp_idx").on(
      table.sessionId,
      table.timestamp,
    ),
  ],
);

// ============================================================================
// Live Quiz Experience 2.0 Tables
// ============================================================================

export const quizStatusEnum = pgEnum("quiz_status", [
  "draft",
  "published",
  "archived",
]);

export const quizSessionStatusEnum = pgEnum("quiz_session_status", [
  "CREATED",
  "LOBBY",
  "QUESTION_READY",
  "QUESTION_ACTIVE",
  "QUESTION_PAUSED",
  "QUESTION_CLOSED",
  "ANSWER_REVEALED",
  "LEADERBOARD",
  "ROUND_TRANSITION",
  "FINISHED",
  "CANCELLED",
]);

export const quizzes = pgTable(
  "quizzes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: text("workspace_id").notNull().default("default"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: quizStatusEnum("status").notNull().default("draft"),
    settings: jsonb("settings")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by").notNull().default("organizer"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    index("quizzes_workspace_status_idx").on(table.workspaceId, table.status),
  ],
);

export const quizRounds = pgTable(
  "quiz_rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quizId: uuid("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    position: integer("position").notNull().default(0),
    scoreMultiplier: integer("score_multiplier_bps").notNull().default(100),
    settings: jsonb("settings")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
  },
  (table) => [
    index("quiz_rounds_quiz_pos_idx").on(table.quizId, table.position),
  ],
);

export const quizQuestions = pgTable(
  "quiz_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quizId: uuid("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    roundId: uuid("round_id").references(() => quizRounds.id, {
      onDelete: "set null",
    }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    imageUrl: text("image_url"),
    position: integer("position").notNull().default(0),
    timeLimitSeconds: integer("time_limit_seconds"),
    scoringMode: text("scoring_mode").notNull().default("time_based"),
    maxPoints: integer("max_points").notNull().default(1000),
    minPoints: integer("min_points").notNull().default(500),
    explanation: text("explanation").notNull().default(""),
    settings: jsonb("settings")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
  },
  (table) => [
    index("quiz_questions_quiz_pos_idx").on(table.quizId, table.position),
  ],
);

export const quizOptions = pgTable(
  "quiz_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => quizQuestions.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    position: integer("position").notNull().default(0),
    isCorrect: boolean("is_correct").notNull().default(false),
  },
  (table) => [
    index("quiz_options_question_pos_idx").on(table.questionId, table.position),
  ],
);

export const quizAcceptedAnswers = pgTable(
  "quiz_accepted_answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => quizQuestions.id, { onDelete: "cascade" }),
    answer: text("answer").notNull(),
    normalizationSettings: jsonb("normalization_settings")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
  },
  (table) => [index("quiz_accepted_answers_question_idx").on(table.questionId)],
);

export const quizSessions = pgTable(
  "quiz_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quizId: uuid("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "restrict" }),
    workspaceId: text("workspace_id").notNull().default("default"),
    joinCode: char("join_code", { length: 6 }).notNull().unique(),
    status: quizSessionStatusEnum("status").notNull().default("CREATED"),
    quizSnapshot: jsonb("quiz_snapshot")
      .$type<Record<string, unknown>>()
      .notNull(),
    currentQuestionId: text("current_question_id"),
    stateVersion: integer("state_version").notNull().default(1),
    hostTokenHash: text("host_token_hash").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdBy: text("created_by").notNull().default("organizer"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("quiz_sessions_quiz_idx").on(table.quizId),
    index("quiz_sessions_workspace_idx").on(table.workspaceId, table.status),
  ],
);

export const quizParticipants = pgTable(
  "quiz_participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => quizSessions.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    tokenHash: text("token_hash").notNull(),
    status: text("status").notNull().default("connected"),
    score: integer("score").notNull().default(0),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("quiz_participants_session_idx").on(table.sessionId)],
);

export const quizSessionQuestions = pgTable(
  "quiz_session_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => quizSessions.id, { onDelete: "cascade" }),
    sourceQuestionId: text("source_question_id").notNull(),
    position: integer("position").notNull(),
    status: text("status").notNull().default("pending"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    accumulatedPauseDurationMs: integer("accumulated_pause_duration_ms")
      .notNull()
      .default(0),
  },
  (table) => [
    uniqueIndex("quiz_session_questions_unique").on(
      table.sessionId,
      table.sourceQuestionId,
    ),
  ],
);

export const quizResponses = pgTable(
  "quiz_responses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => quizSessions.id, { onDelete: "cascade" }),
    sessionQuestionId: uuid("session_question_id")
      .notNull()
      .references(() => quizSessionQuestions.id, { onDelete: "cascade" }),
    participantId: uuid("participant_id")
      .notNull()
      .references(() => quizParticipants.id, { onDelete: "cascade" }),
    responsePayload: jsonb("response_payload")
      .$type<Record<string, unknown>>()
      .notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    elapsedTimeMs: integer("elapsed_time_ms").notNull().default(0),
    isCorrect: boolean("is_correct"),
    awardedPoints: integer("awarded_points").notNull().default(0),
    correctionStatus: text("correction_status").notNull().default("auto"),
  },
  (table) => [
    uniqueIndex("quiz_responses_unique").on(
      table.sessionId,
      table.sessionQuestionId,
      table.participantId,
    ),
  ],
);

export const quizScoreEvents = pgTable(
  "quiz_score_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => quizSessions.id, { onDelete: "cascade" }),
    participantId: uuid("participant_id")
      .notNull()
      .references(() => quizParticipants.id, { onDelete: "cascade" }),
    responseId: uuid("response_id").references(() => quizResponses.id, {
      onDelete: "set null",
    }),
    eventType: text("event_type").notNull(),
    pointsDelta: integer("points_delta").notNull(),
    reason: text("reason").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("quiz_score_events_session_participant_idx").on(
      table.sessionId,
      table.participantId,
    ),
  ],
);

export const quizSessionEvents = pgTable(
  "quiz_session_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => quizSessions.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    actorId: text("actor_id").notNull(),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("quiz_session_events_session_idx").on(
      table.sessionId,
      table.createdAt,
    ),
  ],
);

// ============================================================================
// Word Cloud / Nuvem de Palavras Tables (Live Engagement 2.2)
// ============================================================================

export const wordCloudActivities = pgTable(
  "word_cloud_activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: text("workspace_id").notNull().default("default"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: quizStatusEnum("status").notNull().default("draft"),
    settings: jsonb("settings")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by").notNull().default("organizer"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    index("wc_activities_workspace_status_idx").on(
      table.workspaceId,
      table.status,
    ),
  ],
);

export const wordCloudQuestions = pgTable(
  "word_cloud_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    activityId: uuid("activity_id")
      .notNull()
      .references(() => wordCloudActivities.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    prompt: text("prompt").notNull(),
    description: text("description").notNull().default(""),
    settings: jsonb("settings")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
  },
  (table) => [
    index("wc_questions_activity_pos_idx").on(table.activityId, table.position),
  ],
);

export const wordCloudSessions = pgTable(
  "word_cloud_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    activityId: uuid("activity_id")
      .notNull()
      .references(() => wordCloudActivities.id, { onDelete: "restrict" }),
    workspaceId: text("workspace_id").notNull().default("default"),
    joinCode: char("join_code", { length: 6 }).notNull().unique(),
    status: text("status").notNull().default("LOBBY"),
    activitySnapshot: jsonb("activity_snapshot")
      .$type<Record<string, unknown>>()
      .notNull(),
    currentQuestionId: text("current_question_id"),
    stateVersion: integer("state_version").notNull().default(1),
    hostTokenHash: text("host_token_hash").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("wc_sessions_activity_idx").on(table.activityId),
    index("wc_sessions_workspace_idx").on(table.workspaceId, table.status),
  ],
);

export const wordCloudResponses = pgTable(
  "word_cloud_responses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => wordCloudSessions.id, { onDelete: "cascade" }),
    questionId: text("question_id").notNull(),
    participantId: text("participant_id").notNull(),
    originalText: text("original_text").notNull(),
    normalizedText: text("normalized_text").notNull(),
    moderationStatus: text("moderation_status").notNull().default("approved"),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("wc_responses_session_q_idx").on(table.sessionId, table.questionId),
  ],
);

export const wordCloudTerms = pgTable(
  "word_cloud_terms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => wordCloudSessions.id, { onDelete: "cascade" }),
    questionId: text("question_id").notNull(),
    normalizedText: text("normalized_text").notNull(),
    displayText: text("display_text").notNull(),
    frequency: integer("frequency").notNull().default(0),
    moderationStatus: text("moderation_status").notNull().default("approved"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("wc_terms_unique").on(
      table.sessionId,
      table.questionId,
      table.normalizedText,
    ),
  ],
);

export const wordCloudAliases = pgTable(
  "word_cloud_aliases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scopeId: text("scope_id").notNull(),
    sourceTerm: text("source_term").notNull(),
    targetTerm: text("target_term").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("wc_aliases_scope_idx").on(table.scopeId)],
);

export const featureConfigurations = pgTable(
  "feature_configurations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    featureKey: text("feature_key").notNull(),
    scopeType: text("scope_type").notNull().default("GLOBAL"),
    scopeId: text("scope_id").notNull().default("global"),
    availabilityMode: text("availability_mode").notNull(),
    lifecycleStatus: text("lifecycle_status"),
    maintenanceMessage: text("maintenance_message"),
    killSwitchActive: boolean("kill_switch_active").notNull().default(false),
    disablePolicy: text("disable_policy").notNull().default("graceful"),
    allowedRoles: jsonb("allowed_roles")
      .$type<string[]>()
      .notNull()
      .default([]),
    allowedUserIds: jsonb("allowed_user_ids")
      .$type<string[]>()
      .notNull()
      .default([]),
    internalTesters: jsonb("internal_testers")
      .$type<string[]>()
      .notNull()
      .default([]),
    blockedOperations: jsonb("blocked_operations")
      .$type<string[]>()
      .notNull()
      .default([]),
    rolloutPercentage: integer("rollout_percentage").notNull().default(100),
    updatedBy: text("updated_by").notNull().default("system"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    version: integer("version").notNull().default(1),
    reason: text("reason"),
  },
  (table) => [
    uniqueIndex("feature_configurations_scope_unique").on(
      table.featureKey,
      table.scopeType,
      table.scopeId,
    ),
    index("feature_configurations_key_idx").on(table.featureKey),
  ],
);

export const featureAccessTargets = pgTable(
  "feature_access_targets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    featureKey: text("feature_key").notNull(),
    targetType: text("target_type").notNull(), // 'role' | 'user' | 'workspace' | 'tester'
    targetId: text("target_id").notNull(),
    effect: text("effect").notNull().default("allow"), // 'allow' | 'deny'
    createdBy: text("created_by").notNull().default("system"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("feature_access_targets_unique").on(
      table.featureKey,
      table.targetType,
      table.targetId,
    ),
  ],
);

export const featureAuditEvents = pgTable(
  "feature_audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    featureKey: text("feature_key").notNull(),
    scopeType: text("scope_type").notNull(),
    scopeId: text("scope_id").notNull(),
    action: text("action").notNull(),
    actorId: text("actor_id").notNull(),
    actorRole: text("actor_role").notNull().default("admin"),
    previousState: jsonb("previous_state").$type<Record<
      string,
      unknown
    > | null>(),
    newState: jsonb("new_state").$type<Record<string, unknown>>().notNull(),
    reason: text("reason"),
    environment: text("environment").notNull().default("development"),
    activeSessionsAtChange: integer("active_sessions_at_change")
      .notNull()
      .default(0),
    disablePolicy: text("disable_policy"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("feature_audit_events_key_idx").on(table.featureKey, table.createdAt),
  ],
);

export const moduleSettings = pgTable(
  "module_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    moduleKey: text("module_key").notNull(),
    scopeType: text("scope_type").notNull().default("GLOBAL"),
    scopeId: text("scope_id").notNull().default("global"),
    schemaVersion: integer("schema_version").notNull(),
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull(),
    version: integer("version").notNull().default(1),
    updatedBy: text("updated_by").notNull(),
    reason: text("reason").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("module_settings_scope_unique").on(
      table.moduleKey,
      table.scopeType,
      table.scopeId,
    ),
    index("module_settings_module_idx").on(table.moduleKey),
  ],
);

export const moduleSettingsAuditEvents = pgTable(
  "module_settings_audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    moduleKey: text("module_key").notNull(),
    scopeType: text("scope_type").notNull(),
    scopeId: text("scope_id").notNull(),
    previousState: jsonb("previous_state").$type<Record<string, unknown>>(),
    newState: jsonb("new_state").$type<Record<string, unknown>>().notNull(),
    actorId: text("actor_id").notNull(),
    actorRole: text("actor_role").notNull(),
    reason: text("reason").notNull(),
    correlationId: text("correlation_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("module_settings_audit_module_idx").on(
      table.moduleKey,
      table.createdAt,
    ),
  ],
);

// ---------------------------------------------------------------------------
// MeetStack v0.2.x — Fase 1B.2: Identity & Authentication Foundation
// ---------------------------------------------------------------------------

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    username: varchar("username", { length: 32 }).notNull(),
    usernameNormalized: varchar("username_normalized", {
      length: 32,
    }).notNull(),
    email: text("email").notNull(),
    emailNormalized: text("email_normalized").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull().default("viewer"),
    avatarKey: text("avatar_key"),
    status: text("status").notNull().default("active"),
    mustChangePassword: boolean("must_change_password")
      .notNull()
      .default(false),
    passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("users_email_normalized_unique").on(table.emailNormalized),
    uniqueIndex("users_username_normalized_unique").on(
      table.usernameNormalized,
    ),
    check(
      "users_username_format",
      sql`${table.usernameNormalized} ~ '^[a-z0-9][a-z0-9._-]{2,31}$'`,
    ),
    index("users_status_idx").on(table.status),
  ],
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    csrfSecret: text("csrf_secret").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedReason: text("revoked_reason"),
  },
  (table) => [
    uniqueIndex("auth_sessions_token_hash_unique").on(table.tokenHash),
    index("auth_sessions_user_revoked_idx").on(table.userId, table.revokedAt),
    index("auth_sessions_expires_at_idx").on(table.expiresAt),
  ],
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    issuedBy: text("issued_by").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("password_reset_tokens_token_hash_unique").on(table.tokenHash),
    index("password_reset_tokens_user_idx").on(table.userId),
  ],
);

export const iamAuditLogs = pgTable(
  "iam_audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    actorRole: text("actor_role").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    workspaceId: text("workspace_id"),
    ipAddress: text("ip_address"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("iam_audit_logs_created_at_idx").on(table.createdAt),
    index("iam_audit_logs_actor_idx").on(table.actorUserId),
    index("iam_audit_logs_action_idx").on(table.action),
  ],
);

export const systemBootstrap = pgTable("system_bootstrap", {
  id: integer("id").primaryKey(),
  completedAt: timestamp("completed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  initialAdminUserId: uuid("initial_admin_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
});

// ============================================================================
// MeetStack v0.2.x — Fase 1B.3: RBAC & Permissions Data Model
// ============================================================================

export const roles = pgTable(
  "roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    displayName: text("display_name").notNull(),
    description: text("description"),
    isSystem: boolean("is_system").notNull().default(false),
    status: text("status").notNull().default("active"),
    version: integer("version").notNull().default(1),
    icon: text("icon"),
    color: text("color"),
    scopeType: text("scope_type").notNull().default("global"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("roles_slug_lowercase", sql`${table.slug} = lower(${table.slug})`),
    check("roles_status_valid", sql`${table.status} IN ('active', 'disabled')`),
    check("roles_version_valid", sql`${table.version} >= 1`),
    check(
      "roles_scope_type_valid",
      sql`${table.scopeType} IN ('global', 'workspace', 'session')`,
    ),
    index("roles_is_system_idx").on(table.isSystem),
  ],
);

export const permissions = pgTable(
  "permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull().unique(),
    module: text("module").notNull(),
    description: text("description").notNull().default(""),
    isSystem: boolean("is_system").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("permissions_key_lowercase", sql`${table.key} = lower(${table.key})`),
    index("permissions_module_idx").on(table.module),
  ],
);

export const rolePermissions = pgTable(
  "role_permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
    grantedAt: timestamp("granted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    grantedBy: uuid("granted_by").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    uniqueIndex("role_permissions_role_id_permission_id_unique").on(
      table.roleId,
      table.permissionId,
    ),
    index("role_permissions_role_idx").on(table.roleId),
  ],
);

export const userRoles = pgTable(
  "user_roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").notNull().default("global"),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    assignedBy: uuid("assigned_by").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    uniqueIndex("user_roles_user_role_workspace_unique").on(
      table.userId,
      table.roleId,
      table.workspaceId,
    ),
    index("user_roles_user_idx").on(table.userId),
    index("user_roles_role_idx").on(table.roleId),
    index("user_roles_user_workspace_idx").on(table.userId, table.workspaceId),
  ],
);

export const backgroundJobs = pgTable(
  "background_jobs",
  {
    id: uuid("id").primaryKey(),
    type: text("type").notNull(),
    status: text("status", {
      enum: [
        "QUEUED",
        "PROCESSING",
        "COMPLETED",
        "FAILED",
        "CANCEL_REQUESTED",
        "CANCELLED",
      ],
    })
      .notNull()
      .default("QUEUED"),
    ownerId: text("owner_id").notNull(),
    workspaceId: text("workspace_id").notNull().default("default"),
    idempotencyKey: text("idempotency_key"),
    progress: integer("progress"),
    currentStage: text("current_stage"),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    result: jsonb("result").$type<Record<string, unknown> | null>(),
    error: jsonb("error").$type<{
      code: string;
      message: string;
      retryable: boolean;
    } | null>(),
    recoveryInfo: jsonb("recovery_info").$type<{
      interruptedAt?: string;
      recoveredCount: number;
      lastWorkerId?: string;
      reason?: string;
    } | null>(),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    leaseOwner: text("lease_owner"),
    leaseToken: uuid("lease_token"),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
    nextRunAt: timestamp("next_run_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("background_jobs_status_next_run_idx").on(
      table.status,
      table.nextRunAt,
    ),
    index("background_jobs_processing_lease_idx")
      .on(table.status, table.leaseExpiresAt)
      .where(sql`${table.status} IN ('PROCESSING', 'CANCEL_REQUESTED')`),
    index("background_jobs_owner_workspace_idx").on(
      table.ownerId,
      table.workspaceId,
      table.createdAt,
    ),
    index("background_jobs_active_owner_idx")
      .on(table.ownerId, table.workspaceId)
      .where(
        sql`${table.status} IN ('QUEUED', 'PROCESSING', 'CANCEL_REQUESTED')`,
      ),
    uniqueIndex("background_jobs_idempotency_unique")
      .on(table.workspaceId, table.ownerId, table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),
    index("background_jobs_expires_at_idx")
      .on(table.expiresAt)
      .where(sql`${table.expiresAt} IS NOT NULL`),
    check(
      "background_jobs_progress_valid",
      sql`${table.progress} IS NULL OR (${table.progress} >= 0 AND ${table.progress} <= 100)`,
    ),
    check(
      "background_jobs_attempts_valid",
      sql`${table.attempts} >= 0 AND ${table.maxAttempts} > 0`,
    ),
  ],
);

export const conversionCache = pgTable(
  "conversion_cache",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contentHash: char("content_hash", { length: 64 }).notNull(),
    format: text("format").notNull(),
    converterVersion: text("converter_version").notNull(),
    paramsHash: char("params_hash", { length: 64 }).notNull(),
    workspaceId: text("workspace_id").notNull().default("default"),
    ownerId: text("owner_id").notNull(),
    artifactKeys: jsonb("artifact_keys").$type<string[]>().notNull(),
    slideCount: integer("slide_count").notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastAccessedAt: timestamp("last_accessed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("conversion_cache_scope_unique").on(
      table.workspaceId,
      table.ownerId,
      table.contentHash,
      table.format,
      table.converterVersion,
      table.paramsHash,
    ),
    index("conversion_cache_expires_at_idx").on(table.expiresAt),
  ],
);

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description"),
    branding: jsonb("branding")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    status: text("status").notNull().default("draft"),
    publicSettings: jsonb("public_settings")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({ allowChannelSwitching: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("idx_events_status").on(table.status)],
);

export const eventChannels = pgTable(
  "event_channels",
  {
    id: uuid("id").primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    activeBindingId: uuid("active_binding_id"),
    revision: integer("revision").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("event_channels_event_slug_unique").on(
      table.eventId,
      table.slug,
    ),
    index("idx_event_channels_event_id").on(table.eventId),
  ],
);

export const eventSessionBindings = pgTable(
  "event_session_bindings",
  {
    id: uuid("id").primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => eventChannels.id, { onDelete: "cascade" }),
    moduleType: text("module_type").notNull(),
    sessionCode: text("session_code").notNull(),
    title: text("title").notNull(),
    isPublic: boolean("is_public").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("event_bindings_channel_module_session_unique").on(
      table.channelId,
      table.moduleType,
      table.sessionCode,
    ),
    index("idx_event_bindings_event_channel").on(
      table.eventId,
      table.channelId,
    ),
  ],
);
