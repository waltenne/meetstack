-- Wave 2: Database & Cache Engineering — Evidence-backed performance indexes
-- Idempotent (IF NOT EXISTS) for safe fresh installs and upgrades.
-- Note: Drizzle runs migrations inside a transaction block; for very large
-- external PostgreSQL deployments, operators may pre-create these indexes
-- with CREATE INDEX CONCURRENTLY IF NOT EXISTS before running db:migrate.

CREATE INDEX IF NOT EXISTS "sessions_expires_at_idx" ON "sessions" USING btree ("expires_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "presentations_deck_id_idx" ON "presentations" USING btree ("deck_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_roles_user_workspace_idx" ON "user_roles" USING btree ("user_id", "workspace_id");
