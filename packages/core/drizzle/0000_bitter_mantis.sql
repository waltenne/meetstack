CREATE TYPE "public"."participant_status" AS ENUM('active', 'disqualified');--> statement-breakpoint
CREATE TYPE "public"."raffle_state" AS ENUM('idle', 'registering', 'drawing', 'revealed', 'completed');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('pending', 'active', 'paused', 'finished');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"action" text NOT NULL,
	"actor_role" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "draw_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"raffle_session_id" uuid NOT NULL,
	"round_number" integer NOT NULL,
	"winner_participant_ids" jsonb NOT NULL,
	"drawn_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reveal_at" timestamp with time zone NOT NULL,
	"revealed_at" timestamp with time zone,
	"randomness_seed" text NOT NULL,
	"is_verified" boolean DEFAULT false NOT NULL,
	CONSTRAINT "draw_history_round_positive" CHECK ("draw_history"."round_number" > 0),
	CONSTRAINT "draw_history_reveal_valid" CHECK ("draw_history"."reveal_at" >= "draw_history"."drawn_at" AND ("draw_history"."revealed_at" IS NULL OR "draw_history"."revealed_at" >= "draw_history"."reveal_at")),
	CONSTRAINT "draw_history_winners_array" CHECK (jsonb_typeof("draw_history"."winner_participant_ids") = 'array' AND jsonb_array_length("draw_history"."winner_participant_ids") > 0)
);
--> statement-breakpoint
CREATE TABLE "participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"raffle_session_id" uuid NOT NULL,
	"name" text NOT NULL,
	"phone_hash" text,
	"registered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_winner" boolean DEFAULT false NOT NULL,
	"status" "participant_status" DEFAULT 'active' NOT NULL,
	CONSTRAINT "participants_name_valid" CHECK (length(btrim("participants"."name")) BETWEEN 2 AND 100)
);
--> statement-breakpoint
CREATE TABLE "presentations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"current_slide_index" integer DEFAULT 0 NOT NULL,
	"total_slides" integer DEFAULT 0 NOT NULL,
	"is_presenting" boolean DEFAULT false NOT NULL,
	"pacing_settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reactions_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "presentations_session_id_unique" UNIQUE("session_id"),
	CONSTRAINT "presentations_counts_valid" CHECK ("presentations"."current_slide_index" >= 0 AND "presentations"."total_slides" >= 0 AND "presentations"."reactions_count" >= 0 AND ("presentations"."total_slides" = 0 OR "presentations"."current_slide_index" < "presentations"."total_slides"))
);
--> statement-breakpoint
CREATE TABLE "raffle_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"title" text NOT NULL,
	"state" "raffle_state" DEFAULT 'idle' NOT NULL,
	"max_winners_per_draw" integer DEFAULT 1 NOT NULL,
	"allow_repeat_winners" boolean DEFAULT false NOT NULL,
	"total_participants" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "raffle_sessions_session_id_unique" UNIQUE("session_id"),
	CONSTRAINT "raffle_counts_valid" CHECK ("raffle_sessions"."max_winners_per_draw" > 0 AND "raffle_sessions"."total_participants" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" char(6) NOT NULL,
	"tool_id" text NOT NULL,
	"title" text,
	"host_name" text,
	"status" "session_status" DEFAULT 'pending' NOT NULL,
	"config" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_code_unique" UNIQUE("code"),
	CONSTRAINT "sessions_code_format" CHECK ("sessions"."code" ~ '^[A-Z0-9]{6}$'),
	CONSTRAINT "sessions_version_positive" CHECK ("sessions"."version" >= 0)
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "draw_history" ADD CONSTRAINT "draw_history_raffle_session_id_raffle_sessions_id_fk" FOREIGN KEY ("raffle_session_id") REFERENCES "public"."raffle_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_raffle_session_id_raffle_sessions_id_fk" FOREIGN KEY ("raffle_session_id") REFERENCES "public"."raffle_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presentations" ADD CONSTRAINT "presentations_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raffle_sessions" ADD CONSTRAINT "raffle_sessions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_session_timestamp_idx" ON "audit_logs" USING btree ("session_id","timestamp");--> statement-breakpoint
CREATE UNIQUE INDEX "draw_history_raffle_round_unique" ON "draw_history" USING btree ("raffle_session_id","round_number");--> statement-breakpoint
CREATE UNIQUE INDEX "participants_raffle_name_unique" ON "participants" USING btree ("raffle_session_id",lower(btrim("name")));--> statement-breakpoint
CREATE UNIQUE INDEX "participants_raffle_phone_unique" ON "participants" USING btree ("raffle_session_id","phone_hash");--> statement-breakpoint
CREATE INDEX "sessions_tool_id_idx" ON "sessions" USING btree ("tool_id");