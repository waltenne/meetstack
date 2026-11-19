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
} from "drizzle-orm/pg-core";
import { RaffleStateSchema, SessionStatusSchema } from "@meetstack/contracts";
import type {
  PresentationDeck,
  PresentationSessionState,
} from "@meetstack/contracts";

export const sessionStatus = pgEnum(
  "session_status",
  SessionStatusSchema.options,
);
export const raffleState = pgEnum("raffle_state", RaffleStateSchema.options);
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
