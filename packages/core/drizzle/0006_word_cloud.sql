-- Word Cloud / Nuvem de Palavras Schema Migration (Live Engagement 2.2)

CREATE TABLE IF NOT EXISTS "word_cloud_activities" (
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

CREATE INDEX IF NOT EXISTS "wc_activities_workspace_status_idx" ON "word_cloud_activities" ("workspace_id", "status");

CREATE TABLE IF NOT EXISTS "word_cloud_questions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "activity_id" uuid NOT NULL REFERENCES "word_cloud_activities"("id") ON DELETE CASCADE,
  "position" integer DEFAULT 0 NOT NULL,
  "prompt" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "settings" jsonb DEFAULT '{}'::jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS "wc_questions_activity_pos_idx" ON "word_cloud_questions" ("activity_id", "position");

CREATE TABLE IF NOT EXISTS "word_cloud_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "activity_id" uuid NOT NULL REFERENCES "word_cloud_activities"("id") ON DELETE RESTRICT,
  "workspace_id" text DEFAULT 'default' NOT NULL,
  "join_code" char(6) NOT NULL UNIQUE,
  "status" text DEFAULT 'LOBBY' NOT NULL,
  "activity_snapshot" jsonb NOT NULL,
  "current_question_id" text,
  "state_version" integer DEFAULT 1 NOT NULL,
  "host_token_hash" text NOT NULL,
  "started_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "wc_sessions_activity_idx" ON "word_cloud_sessions" ("activity_id");
CREATE INDEX IF NOT EXISTS "wc_sessions_workspace_idx" ON "word_cloud_sessions" ("workspace_id", "status");

CREATE TABLE IF NOT EXISTS "word_cloud_responses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "word_cloud_sessions"("id") ON DELETE CASCADE,
  "question_id" text NOT NULL,
  "participant_id" text NOT NULL,
  "original_text" text NOT NULL,
  "normalized_text" text NOT NULL,
  "moderation_status" text DEFAULT 'approved' NOT NULL,
  "submitted_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "wc_responses_session_q_idx" ON "word_cloud_responses" ("session_id", "question_id");

CREATE TABLE IF NOT EXISTS "word_cloud_terms" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "word_cloud_sessions"("id") ON DELETE CASCADE,
  "question_id" text NOT NULL,
  "normalized_text" text NOT NULL,
  "display_text" text NOT NULL,
  "frequency" integer DEFAULT 0 NOT NULL,
  "moderation_status" text DEFAULT 'approved' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "wc_terms_unique" ON "word_cloud_terms" ("session_id", "question_id", "normalized_text");

CREATE TABLE IF NOT EXISTS "word_cloud_aliases" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scope_id" text NOT NULL,
  "source_term" text NOT NULL,
  "target_term" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "wc_aliases_scope_idx" ON "word_cloud_aliases" ("scope_id");
