CREATE TABLE "presentation_decks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"deck" jsonb NOT NULL,
	"host_token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "presentations" ADD COLUMN "deck_id" uuid;--> statement-breakpoint
ALTER TABLE "presentations" ADD COLUMN "deck_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "presentations" ADD COLUMN "host_token_hash" text;--> statement-breakpoint
ALTER TABLE "presentations" ADD COLUMN "state" jsonb;--> statement-breakpoint
ALTER TABLE "presentations" ADD COLUMN "timer_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "presentations" ADD CONSTRAINT "presentations_deck_id_presentation_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."presentation_decks"("id") ON DELETE restrict ON UPDATE no action;