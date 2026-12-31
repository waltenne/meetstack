CREATE TABLE IF NOT EXISTS "events" (
  "id" uuid PRIMARY KEY NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "description" text,
  "branding" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "starts_at" timestamp with time zone,
  "ends_at" timestamp with time zone,
  "status" text NOT NULL DEFAULT 'draft',
  "public_settings" jsonb NOT NULL DEFAULT '{"allowChannelSwitching":true}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "event_channels" (
  "id" uuid PRIMARY KEY NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE CASCADE,
  "slug" text NOT NULL,
  "name" text NOT NULL,
  "is_default" boolean NOT NULL DEFAULT false,
  "active_binding_id" uuid,
  "revision" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "event_channels_event_slug_unique" UNIQUE ("event_id", "slug")
);

CREATE TABLE IF NOT EXISTS "event_session_bindings" (
  "id" uuid PRIMARY KEY NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE CASCADE,
  "channel_id" uuid NOT NULL REFERENCES "event_channels"("id") ON DELETE CASCADE,
  "module_type" text NOT NULL,
  "session_code" text NOT NULL,
  "title" text NOT NULL,
  "is_public" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "event_bindings_channel_module_session_unique" UNIQUE ("channel_id", "module_type", "session_code")
);

CREATE INDEX IF NOT EXISTS "idx_events_status" ON "events" ("status");
CREATE INDEX IF NOT EXISTS "idx_event_channels_event_id" ON "event_channels" ("event_id");
CREATE INDEX IF NOT EXISTS "idx_event_bindings_event_channel" ON "event_session_bindings" ("event_id", "channel_id");
