# Changelog

All notable changes to MeetStack are documented in this file following Semantic Versioning.

## [0.1.2] - 2026-12-09 — TypeScript 6, Node.js 26 Active LTS & Governance Hardening

### Changed

- **Node.js 26 Active LTS Migration (#20):** Upgraded `apps/api/Dockerfile` and `apps/web/Dockerfile` to `node:26-alpine` with pinned `pnpm@10.34.9` (replacing removed `corepack`), updated `@types/node` to `26.6.11`, aligned all CI/Security/Release/Demo workflows to `node-version: 26`, and added `.nvmrc` and `engines` policy.
- **Frontend & Compiler Migration (#19):** Upgraded `lucide-react` to `1.88.0` across all UI consumers and migrated the monorepo compiler to `typescript` `6.0.3`, replacing `node:crypto` `randomUUID` calls in shared packages (`@meetstack/realtime`, `@meetstack/module-crm`) with `globalThis.crypto.randomUUID()`.
- **Dependabot & CI/CD Governance (#17, #21):** Upgraded GitHub Actions (`actions/setup-node` v7.2.0, `docker/build-push-action` v7.4.0, `aquasecurity/trivy-action` 0.36.0, `github/codeql-action` v4.39.5), enforced 100% SHA pinning across all 5 workflows, hardened `detect-changes` fast-path and Trivy SARIF upload, and configured grouped `github-actions` updates and Node LTS constraints in `.github/dependabot.yml`.

## [0.1.1] - 2026-12-09 — Dependency Consolidation & Security Remediation

### Fixed

- **Production & Development Dependencies (#18):** Consolidated 13 production dependency updates (`ioredis`, `@fastify/helmet`, `i18next`, `tailwind-merge`, `@aws-sdk/*`, `@radix-ui/*`, `mermaid`) and 7 development dependency updates (`@playwright/test`, `eslint`, `prettier`, `typescript-eslint`, `@types/react`, `autoprefixer`, `postcss`), removing the obsolete `@ts-expect-error` in `PresentationCreateModal.tsx`.
- **Security Hardening:** Unified `vitest` to `^4.1.12` across all workspace projects and applied upper-bounded `pnpm.overrides` (`ws`, `engine.io`, `cross-spawn`, `minimatch`), reducing full-repo audit findings from 10 to 1 (**0 CRITICAL, 0 HIGH, 0 LOW**, and **0 production vulnerabilities**).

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
