-- Live Quiz Experience 2.0 Schema Migration
-- Preserves all existing tables and adds Quiz 2.0 entities with referential integrity & workspace isolation

CREATE TYPE "quiz_status" AS ENUM ('draft', 'published', 'archived');

CREATE TYPE "quiz_session_status" AS ENUM (
  'CREATED',
  'LOBBY',
  'QUESTION_READY',
  'QUESTION_ACTIVE',
  'QUESTION_PAUSED',
  'QUESTION_CLOSED',
  'ANSWER_REVEALED',
  'LEADERBOARD',
  'ROUND_TRANSITION',
  'FINISHED',
  'CANCELLED'
);

CREATE TABLE IF NOT EXISTS "quizzes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" text DEFAULT 'default' NOT NULL,
  "title" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "status" "quiz_status" DEFAULT 'draft' NOT NULL,
  "settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "created_by" text DEFAULT 'organizer' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "quizzes_workspace_status_idx" ON "quizzes" ("workspace_id", "status");

CREATE TABLE IF NOT EXISTS "quiz_rounds" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "quiz_id" uuid NOT NULL REFERENCES "quizzes"("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "score_multiplier_bps" integer DEFAULT 100 NOT NULL,
  "settings" jsonb DEFAULT '{}'::jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS "quiz_rounds_quiz_pos_idx" ON "quiz_rounds" ("quiz_id", "position");

CREATE TABLE IF NOT EXISTS "quiz_questions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "quiz_id" uuid NOT NULL REFERENCES "quizzes"("id") ON DELETE CASCADE,
  "round_id" uuid REFERENCES "quiz_rounds"("id") ON DELETE SET NULL,
  "type" text NOT NULL,
  "title" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "image_url" text,
  "position" integer DEFAULT 0 NOT NULL,
  "time_limit_seconds" integer,
  "scoring_mode" text DEFAULT 'time_based' NOT NULL,
  "max_points" integer DEFAULT 1000 NOT NULL,
  "min_points" integer DEFAULT 500 NOT NULL,
  "explanation" text DEFAULT '' NOT NULL,
  "settings" jsonb DEFAULT '{}'::jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS "quiz_questions_quiz_pos_idx" ON "quiz_questions" ("quiz_id", "position");

CREATE TABLE IF NOT EXISTS "quiz_options" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "question_id" uuid NOT NULL REFERENCES "quiz_questions"("id") ON DELETE CASCADE,
  "content" text NOT NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "is_correct" boolean DEFAULT false NOT NULL
);

CREATE INDEX IF NOT EXISTS "quiz_options_question_pos_idx" ON "quiz_options" ("question_id", "position");

CREATE TABLE IF NOT EXISTS "quiz_accepted_answers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "question_id" uuid NOT NULL REFERENCES "quiz_questions"("id") ON DELETE CASCADE,
  "answer" text NOT NULL,
  "normalization_settings" jsonb DEFAULT '{}'::jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS "quiz_accepted_answers_question_idx" ON "quiz_accepted_answers" ("question_id");

CREATE TABLE IF NOT EXISTS "quiz_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "quiz_id" uuid NOT NULL REFERENCES "quizzes"("id") ON DELETE RESTRICT,
  "workspace_id" text DEFAULT 'default' NOT NULL,
  "join_code" char(6) NOT NULL UNIQUE,
  "status" "quiz_session_status" DEFAULT 'CREATED' NOT NULL,
  "quiz_snapshot" jsonb NOT NULL,
  "current_question_id" text,
  "state_version" integer DEFAULT 1 NOT NULL,
  "host_token_hash" text NOT NULL,
  "started_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  "created_by" text DEFAULT 'organizer' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "quiz_sessions_quiz_idx" ON "quiz_sessions" ("quiz_id");
CREATE INDEX IF NOT EXISTS "quiz_sessions_workspace_idx" ON "quiz_sessions" ("workspace_id", "status");

CREATE TABLE IF NOT EXISTS "quiz_participants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "quiz_sessions"("id") ON DELETE CASCADE,
  "display_name" text NOT NULL,
  "token_hash" text NOT NULL,
  "status" text DEFAULT 'connected' NOT NULL,
  "score" integer DEFAULT 0 NOT NULL,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "quiz_participants_session_idx" ON "quiz_participants" ("session_id");

CREATE TABLE IF NOT EXISTS "quiz_session_questions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "quiz_sessions"("id") ON DELETE CASCADE,
  "source_question_id" text NOT NULL,
  "position" integer NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "started_at" timestamp with time zone,
  "deadline_at" timestamp with time zone,
  "closed_at" timestamp with time zone,
  "accumulated_pause_duration_ms" integer DEFAULT 0 NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "quiz_session_questions_unique" ON "quiz_session_questions" ("session_id", "source_question_id");

CREATE TABLE IF NOT EXISTS "quiz_responses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "quiz_sessions"("id") ON DELETE CASCADE,
  "session_question_id" uuid NOT NULL REFERENCES "quiz_session_questions"("id") ON DELETE CASCADE,
  "participant_id" uuid NOT NULL REFERENCES "quiz_participants"("id") ON DELETE CASCADE,
  "response_payload" jsonb NOT NULL,
  "submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "elapsed_time_ms" integer DEFAULT 0 NOT NULL,
  "is_correct" boolean,
  "awarded_points" integer DEFAULT 0 NOT NULL,
  "correction_status" text DEFAULT 'auto' NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "quiz_responses_unique" ON "quiz_responses" ("session_id", "session_question_id", "participant_id");

CREATE TABLE IF NOT EXISTS "quiz_score_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "quiz_sessions"("id") ON DELETE CASCADE,
  "participant_id" uuid NOT NULL REFERENCES "quiz_participants"("id") ON DELETE CASCADE,
  "response_id" uuid REFERENCES "quiz_responses"("id") ON DELETE SET NULL,
  "event_type" text NOT NULL,
  "points_delta" integer NOT NULL,
  "reason" text DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "quiz_score_events_session_participant_idx" ON "quiz_score_events" ("session_id", "participant_id");

CREATE TABLE IF NOT EXISTS "quiz_session_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "quiz_sessions"("id") ON DELETE CASCADE,
  "event_type" text NOT NULL,
  "actor_id" text NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "quiz_session_events_session_idx" ON "quiz_session_events" ("session_id", "created_at");
