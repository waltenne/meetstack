ALTER TABLE "raffle_sessions" ADD COLUMN "host_token_hash" text;--> statement-breakpoint
ALTER TABLE "raffle_sessions" ADD COLUMN "registrations_open" boolean DEFAULT true NOT NULL;