# Wave 7 — Event Core & Unified Audience Hub: Technical Specification

**Baseline**: MeetStack `v0.5.1` (`2c4cea3`)  
**Scope**: Hybrid Lean (Alternative 3) — Minimal `Event` entity, Engagement Channels, Optional Session Binding, and Unified Audience Hub (`/e/:eventSlug`).

## 1. Architectural Invariants

- **Standalone preservation**: No existing module (`live-presentations`, `live-quiz`, `word-cloud`, `live-raffle`, `mascot-racer`) requires an `Event` to operate.
- **Zero circular dependencies**: Event Core lives in `@meetstack/contracts` and `@meetstack/core`. Modules do not import Event Core; Event Core references sessions only by `(moduleType, sessionCode)`.
- **Public/Private boundary**: Public Hub projections NEVER include `hostToken`, `remoteToken`, admin credentials, or private speaker notes.
- **Local-First**: Full in-memory fallback (`InMemoryEventRepository`) alongside durable PostgreSQL persistence (`PostgresEventRepository`).

## 2. Data Model (PR 1)

- `events`: `id`, `slug` (unique, URL-safe), `name`, `description`, `branding` (JSONB), `starts_at`, `ends_at`, `status` (`draft | scheduled | live | ended | archived`), `public_settings` (JSONB), `created_at`, `updated_at`.
- `event_channels`: `id`, `event_id` (FK), `slug` (unique per event; default `"main-stage"` auto-created), `name`, `is_default`, `active_binding_id` (nullable), `revision` (integer, optimistic concurrency), `created_at`, `updated_at`.
- `event_session_bindings`: `id`, `event_id` (FK), `channel_id` (FK), `module_type` (`live-presentations | live-quiz | word-cloud | live-raffle | mascot-racer`), `session_code`, `title`, `is_public`, `created_at`.

## 3. Lifecycle Transitions

- `draft` → `scheduled`, `live`, `archived`
- `scheduled` → `live`, `ended`, `archived`
- `live` → `ended`
- `ended` → `archived`
- `archived` → _(terminal)_

## 4. Optimistic Concurrency

- Switching or clearing `active_binding_id` on a channel increments `channel.revision` atomically. When `expectedRevision` is supplied and mismatches, `EventConflictError` (HTTP 409 in PR 2) is thrown to prevent silent overwrites by concurrent stage operators.

## 5. Incremental Delivery Plan

- **PR 1 (this PR)**: `@meetstack/contracts` Event schemas, Drizzle schema & migration `0015_wave7_event_core.sql`, `InMemoryEventRepository`, `PostgresEventRepository`, `EventService`, unit & integration tests.
- **PR 2**: Admin & public Event HTTP APIs, RBAC guards, session binding endpoints, active activity switching, security & concurrency tests.
- **PR 3**: Minimal Event Management UI reusing Design System & `ConfigurationDialog 2.0`, single QR share modal.
- **PR 4**: Mobile-first Unified Audience Hub (`/e/:eventSlug`) reusing Wave 6 `@meetstack/realtime` lifecycle + full E2E (`PW_WORKERS=2`).
