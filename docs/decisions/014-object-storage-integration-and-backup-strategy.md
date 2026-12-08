# 14. Object Storage Integration, Offline Stage Media Caching, and Backup & Disaster Recovery Strategy

Date: 2026-11-19
Status: Accepted

## Context

Following the establishment of the Local-First Hybrid Infrastructure (ADR 013), MeetStack requires deep integration of Object Storage across application modules (Live Presentations and Live Raffle), alongside verifiable backup and recovery procedures for disaster preparedness.

In real-world conference and meetup scenarios:

1. **Network Fragility:** Internet connectivity often degrades or fails during presentations. Presenters need slide images, diagrams, and media to remain fully visible on the stage projector even during total network loss.
2. **Dual-Endpoint Topology:** Internal Docker networks (e.g. `http://rustfs:9000`) cannot be resolved by audience smartphones or stage laptops connected via LAN, Cloudflare Tunnel, or public domains.
3. **Data Loss Prevention & Auditability:** Relational state (PostgreSQL) and media objects (RustFS/S3) must be backed up consistently with cryptographic verification, avoiding accidental data destruction.

---

## Decision

We establish the Object Storage Integration, Offline Media Resiliency, and Backup/Disaster Recovery strategy for MeetStack as follows:

### 1. Object Storage Architecture & Contracts

- **Metadata Authority:** PostgreSQL is the single source of truth for file metadata via the `storage_files` table:
  - `id`: UUID primary key
  - `tool`: Scope identifier (`live-presentations`, `live-raffle`, `general`)
  - `sessionCode`: Optional associated session public code
  - `ownerTokenHash`: SHA-256 hash of the host/admin token for ownership verification
  - `key`: Object path in storage (`${tool}/${sessionCode}/${id}-${filename}`)
  - `filename`: Original file name (sanitized)
  - `contentType`: MIME type
  - `sizeBytes`: File size in bytes (max 15 MiB)
  - `sha256`: Cryptographic digest of the payload
  - `status`: Lifecycle indicator (`uploaded` | `deleted`)
- **Binary Streaming:** Binaries are streamed directly to RustFS (local) or S3-compatible cloud storage (external). No large binaries are stored in PostgreSQL.
- **Safety & Validation:**
  - MIME types restricted to images (`image/png`, `image/jpeg`, `image/webp`, `image/gif`) and documents (`application/pdf`).
  - Magic bytes inspection prevents MIME spoofing.
  - SVG and executable files (`.html`, `.js`, `.exe`, `.sh`) are strictly rejected.
  - Streaming size enforcement terminates uploads exceeding 15 MiB with HTTP 413.

### 2. Dual-Endpoint Resolution & Public Access

- **Internal vs. External Endpoints:**
  - Containers inside the Docker bridge communicate via internal service names (e.g. `http://rustfs:9000`).
  - External clients (browser, mobile devices, LAN, Cloudflare Tunnel) NEVER receive internal Docker hostnames.
- **Proxy and Pre-signed URLs:**
  - Primary access route: `/api/storage/files/:id` serves content transparently through the API reverse proxy with HTTP 206 Byte Range support, ETag, and caching headers.
  - Pre-signed URLs: Generated using `S3_PUBLIC_ENDPOINT` when configured; otherwise falls back to the authenticated API proxy URL.
  - The RustFS administrative web console (port 9001) and S3 root credentials are bound strictly to `127.0.0.1` and never exposed through Cloudflare Tunnel or public routes.

### 3. Live Presentations: Stage Preloading & Offline-First Operation

- **Media Association:** `SlideContent` supports `imageUrl` and `imageFileId`.
- **Eager Preloading:**
  - Upon starting a presentation session, `StageView` parses the deck snapshot and eagerly downloads all slide media into local browser cache (using IndexedDB / Blob URL caching).
- **Offline Stage Continuity:**
  - When connection is severed (`!isConnected`), the stage UI switches to local mode.
  - Slides, timers, markdown content, and cached media continue rendering seamlessly from local memory.
  - Remote controller and stage projector maintain state synchronization upon reconnection.

### 4. Live Raffle: Visual Branding & Prize Media

- `RaffleCreateSchema` and `RafflePublicSnapshotSchema` include optional `prizeImageUrl`.
- Rendered on the stage screen during the countdown and winner reveal.
- Prize images follow the same storage isolation and proxy access rules as presentation media.

### 5. Backup & Disaster Recovery Architecture

#### A. PostgreSQL Relational State

- **Format:** Custom archive format (`pg_dump -Fc`) enabling fast parallel restore and selective table recovery.
- **Verification:** Every dump is verified using `pg_restore --list` to guarantee Table of Contents (TOC) validity.
- **Limitation Notice:** `pg_dump` provides logical point-in-time snapshots and is NOT equivalent to Continuous Archiving / Point-in-Time Recovery (PITR with WAL archiving). For high-transaction enterprise disaster recovery, WAL streaming should be configured alongside base backups.

#### B. Redis Ephemeral State

- Redis holds ephemeral presence, rate limiter token buckets, and distributed locks.
- No durable transactional data depends on Redis persistence (RDB/AOF).
- On recovery or failover, `CriticalRateLimiter` operates in fail-closed mode when `REDIS_STRICT_MODE=true`, preventing silent rate limit bypasses.

#### C. RustFS / S3 Object Storage Archive

- **Manifest Architecture:** Every backup generates a cryptographically sealed manifest (`meetstack_backup_<timestamp>.json`):
  - Database dump file, size, and SHA-256.
  - Compressed storage tarball (`.tar.gz`), size, and SHA-256.
  - Per-object manifest with individual SHA-256 digests.
- **Reconciliation:** Reconciles physical objects against PostgreSQL `storage_files` table to identify orphan files or missing assets.

#### D. Non-Destructive Isolated Restoration Drills

- Restoration tests (`make restore-test`) execute exclusively against an ephemeral isolated database (`meetstack_restore_test`).
- Tests verify table creation, row counts, and metadata consistency before dropping the test database.
- Live database overwrites require explicit confirmation (`CONFIRM_LIVE_RESTORE=sim`), preventing accidental production data loss.

---

## Consequences

### Positive

- Full offline independence for presentations on stage.
- Zero credential or internal network leakage to audience clients.
- Verifiable, automated backup routines accessible via simple `make` commands.
- Transparent migration path from local RustFS to external S3/R2/B2.

### Trade-offs & Limitations

- Binary upload is currently raw binary stream with query parameters (not `multipart/form-data`).
- `pg_dump` backups capture transaction-consistent states at the moment of execution, but do not provide sub-second point-in-time replay (WAL archiving required for enterprise tier).
- Browser storage quota on mobile devices may limit the number of cached high-resolution presentation images.
