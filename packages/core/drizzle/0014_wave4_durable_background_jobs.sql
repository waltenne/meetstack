-- Wave 4B: Durable Background Jobs & Conversion Cache (Migration 0014)
-- Idempotent, non-destructive migration for PostgreSQL 16+.

CREATE TABLE IF NOT EXISTS "background_jobs" (
  "id" uuid PRIMARY KEY NOT NULL,
  "type" text NOT NULL,
  "status" text DEFAULT 'QUEUED' NOT NULL,
  "owner_id" text NOT NULL,
  "workspace_id" text DEFAULT 'default' NOT NULL,
  "idempotency_key" text,
  "progress" integer,
  "current_stage" text,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "result" jsonb,
  "error" jsonb,
  "recovery_info" jsonb,
  "attempts" integer DEFAULT 0 NOT NULL,
  "max_attempts" integer DEFAULT 3 NOT NULL,
  "lease_owner" text,
  "lease_token" uuid,
  "lease_expires_at" timestamp with time zone,
  "heartbeat_at" timestamp with time zone,
  "next_run_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "background_jobs_status_valid" CHECK (
    "status" IN ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCEL_REQUESTED', 'CANCELLED')
  ),
  CONSTRAINT "background_jobs_progress_valid" CHECK (
    "progress" IS NULL OR ("progress" >= 0 AND "progress" <= 100)
  ),
  CONSTRAINT "background_jobs_attempts_valid" CHECK (
    "attempts" >= 0 AND "max_attempts" > 0
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "background_jobs_status_next_run_idx"
  ON "background_jobs" USING btree ("status", "next_run_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "background_jobs_processing_lease_idx"
  ON "background_jobs" USING btree ("status", "lease_expires_at")
  WHERE "status" IN ('PROCESSING', 'CANCEL_REQUESTED');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "background_jobs_owner_workspace_idx"
  ON "background_jobs" USING btree ("owner_id", "workspace_id", "created_at" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "background_jobs_active_owner_idx"
  ON "background_jobs" USING btree ("owner_id", "workspace_id")
  WHERE "status" IN ('QUEUED', 'PROCESSING', 'CANCEL_REQUESTED');
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "background_jobs_idempotency_unique"
  ON "background_jobs" USING btree ("workspace_id", "owner_id", "idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "background_jobs_expires_at_idx"
  ON "background_jobs" USING btree ("expires_at")
  WHERE "expires_at" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "conversion_cache" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "content_hash" char(64) NOT NULL,
  "format" text NOT NULL,
  "converter_version" text NOT NULL,
  "params_hash" char(64) NOT NULL,
  "workspace_id" text DEFAULT 'default' NOT NULL,
  "owner_id" text NOT NULL,
  "artifact_keys" jsonb NOT NULL,
  "slide_count" integer NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_accessed_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone,
  CONSTRAINT "conversion_cache_format_valid" CHECK (
    "format" IN ('pdf', 'pptx', 'slidev')
  ),
  CONSTRAINT "conversion_cache_slide_count_valid" CHECK (
    "slide_count" >= 0
  )
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "conversion_cache_scope_unique"
  ON "conversion_cache" USING btree (
    "workspace_id",
    "owner_id",
    "content_hash",
    "format",
    "converter_version",
    "params_hash"
  );
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversion_cache_expires_at_idx"
  ON "conversion_cache" USING btree ("expires_at")
  WHERE "expires_at" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversion_cache_owner_workspace_idx"
  ON "conversion_cache" USING btree ("workspace_id", "owner_id", "last_accessed_at" DESC);
