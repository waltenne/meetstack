# MeetStack project context

This document contains project-specific rules that were previously mixed into the root `AGENTS.md`.

## Architecture

- Each tool under `modules/<tool-id>` is an isolated domain. Modules must not import other modules directly.
- Shared code belongs in `@meetstack/contracts`, `@meetstack/core`, `@meetstack/ui`, or `@meetstack/realtime`.
- Keep `domain`, `application`, `infrastructure`, and `presentation` responsibilities separate.
- Browser bundles must not import Node-only libraries. Use separate server and client entrypoints.
- Phase 0 keeps `live-presentations` and `live-raffle` as tested shells and clean domain engines. Do not add ERP, CRM, or Event Management scope.
- Development and tests must work without mandatory local PostgreSQL or Redis. Use in-memory defaults and optional `DATABASE_URL`/`REDIS_URL` adapters.

## Security

- Validate API inputs and environment configuration with Zod at boundaries.
- Use cryptographically secure randomness for backend session codes and draws.
- Preserve transactional database behavior and row locks where durable concurrency requires it.
- Public URLs and QR codes must not contain administrative secrets or private network hosts.
- Keep the sensitive-data filter active. Sensitive tasks do not go to free external agents.

## Frontend & Visual Identity

- Follow the [Visual Identity Preservation Policy](../../design/visual-identity-preservation-policy.md) and [UI/UX Workflow](../../agents/UI-UX-WORKFLOW.md).
- Frontend Engineering 2.0 evolves the existing UI incrementally (no full redesign), preserving the green identity, logo, minimal Lofi/Cozy aesthetic, Light/Dark modes, Theme Studio, accent customization, `shadcn/ui`, and `Lucide Icons`.

## Live presentations constraints

- `StageView` caches the complete deck under `meetstack_stage_cache_${code}`.
- Slide navigation (`ArrowRight`, `Space`, `PageDown`, `ArrowLeft`, `Backspace`, `PageUp`) and blackout (`B`) work offline.
- The stage timer continues offline. Reconnection must reconcile without abruptly changing the speaker slide.
- Speaker notes belong only to authenticated `RemoteControlView`. Public routes and stage/audience sockets must never include notes or future slide content.
- Audience access uses `/session/:code`, with throttled/batched reactions and presenter-controlled links.

## Required project gates

Run all relevant gates for the task. For Deep Track changes to this workflow, run the full set:

```text
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
make orchestration-test
pnpm build
pnpm test:e2e
```

Docker images are rebuilt and containers recreated only after code gates pass and only when runtime code changed. Run migrations only through the official mechanism. Report health, logs, affected images/containers, and migrations.

## Documentation and language

Visible UI text uses existing i18n. Code uses English identifiers. Documentation may use Portuguese or English, but must preserve exact commands, statuses, paths, and evidence.
