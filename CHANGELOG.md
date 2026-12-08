# Changelog

All notable changes to MeetStack are documented in this file following Semantic Versioning.

## [0.1.0] - 2026-12-08 — Live Engagement Foundation

### Added

- **Live Presentations (`@meetstack/module-live-presentations`)**: Native, Slidev, and imported (PDF/PPTX/Google Slides/Canva) decks, offline-capable Stage View, Audience View, Remote Control with private speaker notes, Live Q&A, polls, reactions, links, and reconnect recovery.
- **Live Draw (`@meetstack/module-live-raffle`)**: CSPRNG (`node:crypto.randomInt`) draws, deferred reveal, local QR join, and round history.
- **Live Quiz (`@meetstack/module-live-interactions`)**: Competitive quizzes, authoritative server timers, speed/fixed scoring, live leaderboard, and 3D cinematic podium.
- **Word Cloud (`@meetstack/module-live-interactions`)**: Real-time normalization, moderation, and 4 visualizations (Classic, Bubble, Animated Bar, Ranking).
- **Mascot Racer (`@meetstack/module-mascot-racer`)**: Gamified race draws powered by Three.js with 6 themes, custom PNG/WebP mascots, peloton scaling (5–500 participants), and authoritative winner selection.
- **Module Management & Feature Flags**: Runtime availability modes (`ENABLED`, `INTERNAL`, `MAINTENANCE`, `DISABLED`), workspace overrides, kill switch, audit history, and rollback.
- **Settings Experience 2.0**: Scoped User/Workspace/System/Runtime settings, light/dark/system themes, density, accessibility, i18n (`pt-BR`/`en`), Infrastructure Center, and Audit log.
- **Local-First Hybrid Infrastructure**: Independent `DATABASE_MODE`, `REDIS_MODE`, `STORAGE_MODE`, and `TUNNEL_MODE` profiles with PostgreSQL 16 (Drizzle ORM), Redis 7, RustFS (S3-compatible), Cloudflare Tunnel, and automated backup/verify/restore scripts.
- **Event CRM (`@meetstack/module-crm`)**: Beta module included behind feature flag (`DISABLED` by default in `v0.1.0`).
