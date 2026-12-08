CREATE TABLE IF NOT EXISTS "feature_configurations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "feature_key" text NOT NULL,
  "scope_type" text DEFAULT 'GLOBAL' NOT NULL,
  "scope_id" text DEFAULT 'global' NOT NULL,
  "availability_mode" text NOT NULL,
  "lifecycle_status" text,
  "maintenance_message" text,
  "kill_switch_active" boolean DEFAULT false NOT NULL,
  "disable_policy" text DEFAULT 'graceful' NOT NULL,
  "allowed_roles" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "allowed_user_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "internal_testers" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "blocked_operations" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "rollout_percentage" integer DEFAULT 100 NOT NULL,
  "updated_by" text DEFAULT 'system' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "reason" text
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "feature_configurations_scope_unique" ON "feature_configurations" USING btree ("feature_key","scope_type","scope_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "feature_configurations_key_idx" ON "feature_configurations" USING btree ("feature_key");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "feature_access_targets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "feature_key" text NOT NULL,
  "target_type" text NOT NULL,
  "target_id" text NOT NULL,
  "effect" text DEFAULT 'allow' NOT NULL,
  "created_by" text DEFAULT 'system' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "feature_access_targets_unique" ON "feature_access_targets" USING btree ("feature_key","target_type","target_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "feature_audit_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "feature_key" text NOT NULL,
  "scope_type" text NOT NULL,
  "scope_id" text NOT NULL,
  "action" text NOT NULL,
  "actor_id" text NOT NULL,
  "actor_role" text DEFAULT 'admin' NOT NULL,
  "previous_state" jsonb,
  "new_state" jsonb NOT NULL,
  "reason" text,
  "environment" text DEFAULT 'development' NOT NULL,
  "active_sessions_at_change" integer DEFAULT 0 NOT NULL,
  "disable_policy" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "feature_audit_events_key_idx" ON "feature_audit_events" USING btree ("feature_key","created_at");
