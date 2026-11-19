# 13. Local-First Hybrid Infrastructure & Independent Connection Modes

Date: 2026-11-19
Status: Accepted

## Context

MeetStack is designed for events, conferences, workshops, and meetups where network reliability varies dramatically. In previous phases, we implemented PostgreSQL with Drizzle ORM, Redis for ephemeral caching, and Cloudflare Tunnel for optional public URL resolution.

To achieve true operational resilience and zero cloud friction out-of-the-box, MeetStack requires a **Local-First** infrastructure topology where:

1. All core services (relational database, cache, object storage) execute locally via Docker without external dependencies.
2. Any service can independently point to external managed providers (Neon, Supabase, Upstash, Redis Cloud, AWS S3, Cloudflare R2, Backblaze B2) without changing frontend or API code.
3. Docker Compose profiles enable granular activation of only the required local containers.
4. Data volumes remain persistent across container restarts, and no destructive operation occurs without explicit operator confirmation.

---

## Decision

We establish the **Local-First Hybrid Infrastructure** architecture for MeetStack with the following specifications:

### 1. Independent Connection Modes

The environment configuration introduces three independent mode switches plus the tunnel switch:

```dotenv
DATABASE_MODE=local    # 'local' | 'external'
REDIS_MODE=local       # 'local' | 'external'
STORAGE_MODE=local     # 'local' | 'external'
TUNNEL_MODE=off        # 'off' | 'auto' | 'quick' | 'named'
```

- Each mode operates orthogonally:
  - `local + local + local`: completely self-contained offline environment on developer or venue hardware.
  - `external + local + local`: e.g. Neon cloud database for central reporting with local Redis and RustFS for low-latency stage performance.
  - `local + external + external`: e.g. local PostgreSQL with Upstash Redis and Cloudflare R2 object storage.
  - `external + external + external`: full cloud deployment.
- **No Automatic Migration:** Switching between `local` and `external` does not trigger automatic data migration. Automatic migration across disparate topologies risks silent data divergence and data loss.

---

### 2. Service Definitions & Pinned Versions

| Service            | Local Implementation | Image & Version                    |           Default Local Port           | Persistent Volume            |
| :----------------- | :------------------- | :--------------------------------- | :------------------------------------: | :--------------------------- |
| **Relational DB**  | PostgreSQL 16        | `postgres:16-alpine`               | `127.0.0.1:5434` (ext) / `5432` (int)  | `meetstack_postgres_data`    |
| **Cache & State**  | Redis 7              | `redis:7-alpine`                   |            `127.0.0.1:6379`            | `meetstack_redis_data`       |
| **Object Storage** | RustFS 1.0.6         | `rustfs/rustfs:1.0.6`              | `127.0.0.1:9000` (S3) / `9001` (Admin) | `meetstack_rustfs_data`      |
| **API Backend**    | Fastify 5 Node       | Multi-stage Docker                 |      `3002` (ext) / `3001` (int)       | Stateless                    |
| **Web Frontend**   | React / Vite / Nginx | Multi-stage Docker                 |       `3000` (ext) / `80` (int)        | Stateless                    |
| **Tunnel**         | Cloudflared          | `cloudflare/cloudflared:2026.10.2` |                  N/A                   | Stateless (Optional profile) |

- **Strict RustFS Pinned Version:** We pin `rustfs/rustfs:1.0.6` (not `latest`) to prevent unexpected upstream breaking changes in production and local environments.
- **Single-Node Mode:** RustFS runs in single-node mode (`/usr/bin/rustfs server /data`) designated for local development and standalone venue operation without multi-node clustering overhead.

---

### 3. Docker Compose Profile Orchestration

Docker Compose utilizes native service profiles to spin up only the containers needed:

```yaml
services:
  postgres:
    profiles: [local-db]
    ports: ["127.0.0.1:${POSTGRES_PORT:-5434}:5432"]
    ...

  redis:
    profiles: [local-redis]
    ports: ["127.0.0.1:${REDIS_PORT:-6379}:6379"]
    ...

  rustfs:
    profiles: [local-storage]
    ports:
      - "127.0.0.1:${S3_PORT:-9000}:9000"
      - "127.0.0.1:${RUSTFS_CONSOLE_PORT:-9001}:9001"
    ...

  api:
    depends_on:
      postgres: { condition: service_healthy, required: false }
      redis: { condition: service_healthy, required: false }
      rustfs: { condition: service_healthy, required: false }
    ...
```

- **Non-blocking `depends_on` (`required: false`):** When `DATABASE_MODE=external`, `meetstack-postgres` is not started, and Compose does not wait for it or fail.
- **Makefile Dynamic Profile Resolution:** `make docker-up` inspects `DATABASE_MODE`, `REDIS_MODE`, and `STORAGE_MODE`, appending the appropriate `--profile` flags automatically.

---

### 4. S3 Object Storage & URL Security Strategy

#### Dual Endpoint Strategy (Internal vs Public)

- **Internal S3 Endpoint (`S3_ENDPOINT`):** Used strictly by backend services inside the Docker bridge network (e.g. `http://rustfs:9000`).
- **Public Client Endpoint (`S3_PUBLIC_ENDPOINT`):** Used when generating signed URLs or public links accessible from participant mobile devices on local Wi-Fi or internet (e.g. `http://192.168.1.100:9000` or Cloudflare R2 public bucket domain).
- **Presigned URLs:** Generated with cryptographic AWS SigV4 signatures bound to the accessible client endpoint with strict expiration TTLs (default 300s).

#### Security Boundaries

1. **Local Ports Binding:** PostgreSQL (`5434`), Redis (`6379`), and RustFS Admin (`9001`) are bound exclusively to `127.0.0.1` on the host, never to `0.0.0.0`.
2. **Tunnel Isolation:** Cloudflare Tunnel proxies solely `http://web:80`. The RustFS admin console (`:9001`) is **never exposed** through the Cloudflare Tunnel.

---

### 5. Redis Strict Mode & Distributed Guarantees

In `packages/core/src/cache/redis.ts`, the cache adapter supports a `strictMode` flag:

- When operating in local development without Redis, safe read operations fall back to memory.
- For critical distributed operations (such as rate limiting in `CriticalRateLimiter` or draw locking), if Redis fails or is unavailable in strict mode, the operation **fails closed** (`RedisUnavailableError`) rather than silently granting uncoordinated access.

---

### 6. Persistence, Backup, and Disaster Recovery Strategy

Docker named volumes persist data across container restarts and updates. However, volumes do not replace disciplined backups:

1. **Relational Database (PostgreSQL):**
   - Local: Automated or manual `pg_dump -Fc` snapshots.
   - External: Automated point-in-time recovery (PITR) provided by managed hosts (Neon / Supabase / AWS).
2. **Ephemeral State (Redis):**
   - Configured with Append-Only File (`--appendonly yes`) and memory cap (`--maxmemory 256mb --maxmemory-policy volatile-lru`).
3. **Object Storage (RustFS / S3):**
   - Local: Stored in `meetstack_rustfs_data`.
   - Backup: Synchronized using S3 sync utilities (`aws s3 sync` or `rclone`) to offsite storage.
4. **Volume Protection:**
   - `make docker-down` never removes volumes.
   - Destruction requires `make docker-clean-volumes` with interactive typed confirmation (`digite 'sim'`).

---

## Consequences & Verification

- **Zero Cloud Friction:** MeetStack starts instantly on any machine with Docker installed (`make docker-up`).
- **Enterprise Ready:** Seamlessly transitions to AWS, Cloudflare, Neon, and Upstash without code rewrites.
- **Fully Verified:**
  - Automated integration test `test/storage.test.ts` validates RustFS upload, download, SHA256 integrity, presigned URLs, and bucket lifecycle.
  - Automated integration test `test/tls-integration.test.ts` validates verified TLS connections and untrusted certificate rejection.
  - Automated test `apps/api/test/hybrid-infrastructure.test.ts` validates configuration matrix combinations.
