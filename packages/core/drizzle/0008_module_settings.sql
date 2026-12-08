CREATE TABLE IF NOT EXISTS "module_settings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "module_key" text NOT NULL,
  "scope_type" text DEFAULT 'GLOBAL' NOT NULL,
  "scope_id" text DEFAULT 'global' NOT NULL,
  "schema_version" integer NOT NULL,
  "settings" jsonb NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "updated_by" text NOT NULL,
  "reason" text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "module_settings_scope_unique" ON "module_settings" ("module_key", "scope_type", "scope_id");
CREATE INDEX IF NOT EXISTS "module_settings_module_idx" ON "module_settings" ("module_key");
CREATE TABLE IF NOT EXISTS "module_settings_audit_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "module_key" text NOT NULL,
  "scope_type" text NOT NULL,
  "scope_id" text NOT NULL,
  "previous_state" jsonb,
  "new_state" jsonb NOT NULL,
  "actor_id" text NOT NULL,
  "actor_role" text NOT NULL,
  "reason" text NOT NULL,
  "correlation_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "module_settings_audit_module_idx" ON "module_settings_audit_events" ("module_key", "created_at");
