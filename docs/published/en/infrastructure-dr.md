# Infrastructure & Recovery

**Status:** Available (`v0.1.0`)

## Local-First Hybrid Stack

MeetStack runs locally via Docker Compose with independent infrastructure modes (`DATABASE_MODE`, `REDIS_MODE`, `STORAGE_MODE`, `TUNNEL_MODE`):

- **meetstack-web** (port `3000`): static frontend served by Nginx with reverse proxy for `/api` and `/socket.io`.
- **meetstack-api** (port `3002`): Fastify API and WebSocket server.
- **meetstack-postgres** (port `5434`): PostgreSQL 16 database with Drizzle ORM migrations (`local` or `external` with verified TLS).
- **meetstack-redis** (port `6379`): Redis 7 pub/sub, rate limiting, and ephemeral real-time state (`local` or `external`).
- **meetstack-rustfs** (ports `9000-9001`): S3-compatible object storage for imported files, rendered slides, and custom mascots (`local` or `external` S3/R2/B2).
- **Cloudflare Tunnel** (optional `tunnel` profile): exposes the web entry point via HTTPS without opening administrative database/storage ports.

## Backup & Recovery

- **Stage Wi-Fi drop**: the presentation stage pre-caches slides locally so navigation and timer continue without network access.
- **Reconnection**: on reload or reconnect, clients recover server-confirmed state via REST snapshot and Socket.IO.
- **Automated Backup & Drills**:
  - `make backup` — creates a cryptographic backup of PostgreSQL and Object Storage.
  - `make backup-verify` — verifies archive integrity and SHA-256 checksums.
  - `make restore-test` — runs a non-destructive restore drill into an isolated database.
