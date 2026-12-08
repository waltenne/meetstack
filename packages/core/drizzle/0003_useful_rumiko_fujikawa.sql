CREATE TABLE "storage_files" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tool" text NOT NULL,
	"session_code" char(6) NOT NULL,
	"owner_token_hash" text NOT NULL,
	"key" text NOT NULL,
	"filename" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" char(64) NOT NULL,
	"status" text DEFAULT 'uploaded' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "storage_files_key_unique" UNIQUE("key"),
	CONSTRAINT "storage_files_status_valid" CHECK ("storage_files"."status" IN ('uploaded', 'deleted')),
	CONSTRAINT "storage_files_size_valid" CHECK ("storage_files"."size_bytes" > 0 AND "storage_files"."size_bytes" <= 15728640),
	CONSTRAINT "storage_files_hash_valid" CHECK ("storage_files"."sha256" ~ '^[a-f0-9]{64}$' AND "storage_files"."owner_token_hash" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
ALTER TABLE "storage_files" ADD CONSTRAINT "storage_files_session_code_sessions_code_fk" FOREIGN KEY ("session_code") REFERENCES "public"."sessions"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "storage_files_session_idx" ON "storage_files" USING btree ("session_code","id");