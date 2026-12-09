<div align="center">
  <p>
    <strong>English</strong> | <a href="README.pt-BR.md">Português do Brasil</a>
  </p>

  <br />

  <img src="docs/assets/branding/generated/logo-128.png" alt="MeetStack official logo" width="96" height="96" />

  <h1>MeetStack</h1>

  <p><strong>Connect people. Create experiences.</strong></p>

  <p>
    The open-source, self-hosted and local-first platform for interactive events, meetups, workshops and presentations.
  </p>

  <p>
    <a href="https://github.com/waltenne/meetstack/actions/workflows/ci.yml"><img src="https://github.com/waltenne/meetstack/actions/workflows/ci.yml/badge.svg" alt="CI Status" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-10b981?style=flat-square" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/TypeScript-5.7-3178c6?style=flat-square" alt="TypeScript" />
    <img src="https://img.shields.io/badge/deploy-Docker_Compose-2496ed?style=flat-square" alt="Docker Compose" />
    <img src="https://img.shields.io/badge/architecture-local--first-0f172a?style=flat-square" alt="Local-First" />
    <img src="https://img.shields.io/badge/self--hosted-open_source-5e9e8d?style=flat-square" alt="Self-Hosted Open Source" />
  </p>

  <p>
    <a href="#features--module-showcase">Features</a> ·
    <a href="#see-meetstack-in-action">Demo</a> ·
    <a href="#quick-start">Quick Start</a> ·
    <a href="#documentation-hub">Documentation</a> ·
    <a href="#module-system--roadmap">Roadmap</a> ·
    <a href="#contributing">Contributing</a>
  </p>
</div>

---

## Meet MeetStack

MeetStack brings presenters, organizers, and audiences together in one cohesive live experience — without vendor lock-in, mandatory cloud accounts, or fragmented event tools.

Watch the official narrated **Product Explainer** in English or Brazilian Portuguese (with original music, sound design, and synchronized `SRT` / `WebVTT` captions):

|                                                                                                                                                                                                                                                                                                            English (`en-US`)                                                                                                                                                                                                                                                                                                             |                                                                                                                                                                                                                                                                                                              Português do Brasil (`pt-BR`)                                                                                                                                                                                                                                                                                                              |
| :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| <a href="docs/assets/explainer/meetstack-explainer-en-US.mp4"><img src="docs/assets/explainer/meetstack-explainer-thumbnail-en-US.webp" alt="MeetStack Product Explainer in English — Connect people. Create experiences." width="100%" /></a><br />**English (`en-US`)** · `1m 14s` · Narrated<br /><sub><a href="docs/assets/explainer/meetstack-explainer-en-US.mp4">Watch MP4</a> · <a href="docs/assets/explainer/meetstack-explainer-en-US-subtitled.mp4">With Subtitles</a> · <a href="docs/assets/explainer/meetstack-explainer-en-US.srt">SRT</a> · <a href="docs/assets/explainer/meetstack-explainer-en-US.vtt">VTT</a></sub> | <a href="docs/assets/explainer/meetstack-explainer-pt-BR.mp4"><img src="docs/assets/explainer/meetstack-explainer-thumbnail-pt-BR.webp" alt="MeetStack Product Explainer in Brazilian Portuguese — Conecte pessoas. Crie experiências." width="100%" /></a><br />**Português (`pt-BR`)** · `1m 20s` · Narrated<br /><sub><a href="docs/assets/explainer/meetstack-explainer-pt-BR.mp4">Watch MP4</a> · <a href="docs/assets/explainer/meetstack-explainer-pt-BR-subtitled.mp4">With Subtitles</a> · <a href="docs/assets/explainer/meetstack-explainer-pt-BR.srt">SRT</a> · <a href="docs/assets/explainer/meetstack-explainer-pt-BR.vtt">VTT</a></sub> |

<sub>Want to customize voices or re-render locally? See the [Bilingual Explainer Pipeline](docs/explainer-pipeline.md) (`make explainer`).</sub>

---

## See MeetStack in Action

Every frame below is captured directly from the live MeetStack interface across synchronized desktop stage and mobile audience views:

<div align="center">
  <img src="docs/assets/demo/meetstack-demo.gif" alt="Animated highlight montage of MeetStack Layer 1 modules: Dashboard, Live Presentations, Live Quiz, Word Cloud, Live Draw, and Mascot Racer" width="100%" />
  <p>
    <sub>
      16-second highlight montage ·
      <a href="docs/assets/demo/meetstack-demo.mp4">Watch Full 70s 1080p Product Showcase (MP4)</a> ·
      <a href="docs/assets/demo/meetstack-preview.webp">Static Preview</a> ·
      <a href="docs/demo-pipeline.md">Reproduce Locally (<code>make demo</code>)</a>
    </sub>
  </p>
</div>

---

## About the Project

Running an engaging meetup, workshop, or conference often means juggling five disconnected tools: one app for slides, another for Q&A, a spreadsheet for giveaways, a paid SaaS plan for quizzes, and fragile workarounds when venue Wi-Fi drops.

**MeetStack** was created to solve that fragmentation. It brings live audience engagement into a single open-source, modular platform that communities and organizers can host themselves — on a venue laptop, a local server, or their own cloud infrastructure. Attendees join instantly from their phones via QR Code with no app installs and no mandatory sign-up.

---

## Why MeetStack?

| Pillar               | What It Means in Practice                                                                                                                                                                                                                                                                |
| :------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Open Source**      | Licensed under the [MIT License](LICENSE). Inspect the code, adapt modules to your event, and contribute improvements back to the community.                                                                                                                                             |
| **Self-Hosted**      | Run the full stack on your own hardware or cloud using Docker Compose — keeping event data under your control.                                                                                                                                                                           |
| **Local-First**      | Designed to operate reliably on local networks and run completely in-memory for development or offline stages (such as cached slide decks). _Features like external embeds (Google Slides/Canva), Cloudflare Tunnel public URLs, and external S3 storage require internet connectivity._ |
| **Real-Time**        | Synchronized HTTP and Socket.IO channels keep the organizer control room, presenter remote, big-screen stage, and audience smartphones in lockstep.                                                                                                                                      |
| **Modular**          | Each tool lives as an isolated domain module (`modules/<tool-id>`) managed at runtime via the Module Manager and feature flags.                                                                                                                                                          |
| **Community-Driven** | Built specifically for meetups, conferences, workshops, classrooms, and developer communities — with bilingual (`en` / `pt-BR`) UI and accessible design.                                                                                                                                |

---

## Features & Module Showcase

MeetStack `v0.1.0` delivers **Layer 1 — Live Engagement**, a complete suite of five interactive stage-and-audience modules backed by MeetStack Core (Settings, Module Manager, Feature Flags, and i18n).

| Module                 | Maturity | Summary                                                                                           | Guide                                           |
| :--------------------- | :------- | :------------------------------------------------------------------------------------------------ | :---------------------------------------------- |
| **Live Presentations** | `Stable` | Offline-resilient stage, presenter remote, Slidev/PDF/PPTX import, Q&A, polls, and live reactions | [Docs](docs/published/en/live-presentations.md) |
| **Live Quiz**          | `Stable` | Authoritative server-timed quizzes, real-time leaderboard, and 3D cinematic podium                | [Docs](docs/published/en/live-interactions.md)  |
| **Word Cloud**         | `Beta`   | Real-time audience word collection, moderation, term merging, and 6 dynamic layouts               | [Docs](docs/published/en/live-interactions.md)  |
| **Live Draw**          | `Stable` | CSPRNG-backed prize draws with QR join, deferred reveal animation, and round history              | [Docs](docs/published/en/live-raffle.md)        |
| **Mascot Racer**       | `Beta`   | Gamified Three.js / Canvas 2D mascot races with 18 native mascots, 6 tracks, and ready check      | [Docs](docs/published/en/mascot-racer.md)       |

### Live Presentations (`Stable`)

Present slides on the big screen while controlling pace, notes, and audience interaction from your phone or laptop.

- **Multi-format decks:** Native Markdown, Slidev bundles (`pnpm slidev:pack`), sandboxed PDF/PPTX import (via LibreOffice + Poppler), and Google Slides / Canva embeds.
- **Offline-resilient stage:** Pre-caches slides locally (`StageView`) so keyboard navigation, blackout mode (`B`), and the stage timer keep working if venue Wi-Fi drops.
- **Private presenter remote:** Dedicated `/remote/:code` view with private speaker notes (strictly isolated from public routes), laser/spotlight tools, and link release controls.
- **Live audience view:** Instant QR Code join (`/session/:code`) for floating emoji reactions, moderated Live Q&A, polls, and on-demand shared links.

<img src="docs/assets/demo/live-presentations.webp" alt="MeetStack Live Presentations stage showing keynote slide, floating audience emoji reactions, open Q&A indicator, and QR code" width="100%" />

<sub>Documentation: [Live Presentations Guide](docs/published/en/live-presentations.md) · [API Contract](docs/architecture/live-presentations-api.md)</sub>

### Live Quiz (`Stable`)

Turn talks and workshops into energetic competitions with authoritative server-side timing and scoring.

- **Quiz Builder & Control Room:** Create, publish, and drive timed multiple-choice questions with configurable scoring and live response tracking.
- **Synchronized Stage & Mobile:** Real-time countdowns, answer distribution charts, and instant leaderboard updates across stage (`/quiz/stage/:code`) and mobile (`/quiz/join/:code`).
- **3D Cinematic Podium:** Powered by Three.js (with automatic 2D fallback) and local-first stage audio to celebrate top finishers.

<img src="docs/assets/demo/live-quiz.webp" alt="MeetStack Live Quiz 3D Cinematic Podium powered by Three.js celebrating the quiz champion" width="100%" />

<sub>Documentation: [Live Interactions Guide](docs/published/en/live-interactions.md) · [Cinematic Podium ADR](docs/decisions/019-cinematic-podium-3d.md)</sub>

### Word Cloud (`Beta`)

Capture audience sentiment, ideas, and feedback in seconds and watch patterns emerge live on stage.

- **Real-time aggregation:** Unicode normalization groups matching responses automatically as attendees submit from `/interactions/wc/:code`.
- **Host moderation & merging:** Approve, hide, or merge similar terms on the fly without interrupting the stage.
- **6 live visualizations:** Switch seamlessly between Classic, Bubbles, Ranking, Bars, Tag Wall, and Treemap layouts.

<img src="docs/assets/demo/word-cloud.webp" alt="MeetStack Word Cloud stage view displaying real-time aggregated audience terms" width="100%" />

<sub>Documentation: [Live Interactions Guide](docs/published/en/live-interactions.md)</sub>

### Live Draw (`Stable`)

Run transparent, memorable giveaways with cryptographically secure winner selection.

- **Auditable CSPRNG randomness:** Server-side selection using `node:crypto.randomInt` with atomic locking and duplicate prevention.
- **Instant QR registration:** Attendees join with a 6-character code or QR scan while names populate the stage wall live.
- **Suspenseful stage reveal:** 5-second countdown roulette, multi-winner support, confetti celebration, and persistent round history.

<img src="docs/assets/demo/live-draw.webp" alt="MeetStack Live Draw stage revealing the randomly selected giveaway winner with confetti" width="100%" />

<sub>Documentation: [Live Raffle Guide](docs/published/en/live-raffle.md) · [API & Protocol](docs/architecture/live-raffle-api.md)</sub>

### Mascot Racer (`Beta`)

Turn prize draws and event breaks into an interactive crowd spectacle where every attendee picks a racer.

- **Rich customization:** 18 native pixel-art mascots, 6 color palettes, 6 themed tracks (`countryside`, `enchanted-forest`, `community-festival`, `cyber-city`, `beach`, `cerrado`), and custom PNG/WebP mascot support.
- **Ready-Check lobby:** Attendees pick their mascot on mobile (`/racer/join/:code`) with timed auto-ready fallback before the host unlocks the start gate.
- **Three.js + Canvas 2D engine:** Hybrid 2.5D renderer with automatic Canvas 2D fallback, animated crowd stands, overtakes, and authoritative server-side finish outcomes.

<img src="docs/assets/demo/mascot-racer.webp" alt="MeetStack Mascot Racer showing 8 animated mascots racing across the Community Festival track" width="100%" />

<sub>Documentation: [Mascot Racer Guide](docs/published/en/mascot-racer.md) · [Renderer ADR](docs/decisions/017-mascot-racer-threejs-r3f.md)</sub>

---

## Use Cases

MeetStack adapts naturally to live gatherings of any size:

- **Tech Communities & Meetups:** Run talks with Live Presentations, gather topic ideas with Word Cloud, and close with a Mascot Racer swag giveaway.
- **Conferences & Summits:** Combine multi-session Live Presentations with moderated Q&A, audience links, and high-energy Live Quiz breaks.
- **Workshops, Trainings & Classrooms:** Check comprehension in real time with Live Quiz and surface participant questions via Word Cloud.
- **Hackathons & Corporate Events:** Keep remote and in-room participants connected using QR Code join and transparent Live Draw rounds.

---

## Gallery — Platform Overview

A unified dark/light workspace brings all Layer 1 modules, settings, and module availability controls under one roof:

|                                                          Dashboard & Tool Catalog                                                          |                                               Product Showcase Overview                                               |
| :----------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------: |
| <img src="docs/assets/demo/dashboard.webp" alt="MeetStack Dashboard and Tool Catalog showing Layer 1 modules in dark mode" width="100%" /> | <img src="docs/assets/demo/meetstack-preview.webp" alt="MeetStack v0.1.0 platform overview thumbnail" width="100%" /> |

---

## Quick Start

### Prerequisites

- **Docker** and **Docker Compose** (recommended for full self-hosted stack)
- Or **Node.js 22+** and **pnpm 10+** for local in-memory development

### Run with Docker Compose

```bash
git clone https://github.com/waltenne/meetstack.git
cd meetstack
cp .env.example .env
make docker-up
```

Once the containers are healthy:

- **Web App:** `http://localhost:3000`
- **API Health:** `http://localhost:3002/health`

Verify live connectivity or stop the stack (preserving persistent volumes):

```bash
make docker-smoke
make docker-down
```

---

## Installation & Configuration

### Local Development (Zero Docker Required)

MeetStack runs, compiles, and passes its test suite without requiring local PostgreSQL, Redis, or S3 containers. When `DATABASE_URL` and `REDIS_URL` are unset, the API automatically uses in-memory fallbacks:

```bash
pnpm install
pnpm dev
```

- **Web Dev Server (Vite):** `http://localhost:5173` (proxies `/api` and `/socket.io` to `http://localhost:3001`)
- **API Server (Fastify):** `http://localhost:3001`

### Hybrid Local-First Infrastructure

Mix local Docker containers with managed external services independently via `Makefile` flags:

```bash
make docker-up                                           # Full local stack (PostgreSQL 16, Redis 7, RustFS S3, API, Web)
make docker-up DATABASE_MODE=external                    # External PostgreSQL, local Redis & RustFS
make docker-up REDIS_MODE=external STORAGE_MODE=external # External Redis & S3 (AWS/R2/B2), local PostgreSQL
make infra-status                                        # Inspect active modes, containers, and volumes
make infra-check                                         # Live TCP/HTTP connectivity check
```

### Public Access (Cloudflare Tunnel) & Backup/DR

- **Cloudflare Tunnel:** Expose local sessions for mobile QR Code join via `TUNNEL_MODE=quick` or `TUNNEL_MODE=named` (`make tunnel-up`, `make tunnel-url`). Never expose PostgreSQL, Redis, or RustFS ports directly to the public internet.
- **Backup & Disaster Recovery:** Create and verify backups with `make backup`, `make backup-verify`, and `make restore-test`.
- **Environment Variables:** Copy `.env.example` to `.env` and never commit secrets. All startup variables are validated with Zod.

See [Infrastructure & DR Guide](docs/published/en/infrastructure-dr.md) and [Hybrid Backend Adapters](docs/architecture/hybrid-backend-adapters.md) for full details.

---

## Architecture

```mermaid
flowchart LR
    O["Organizer / Presenter"] -->|HTTP & Socket.IO| W["Web App (React + Three.js)"]
    S["Stage & Audience (QR)"] -->|HTTP & Socket.IO| W
    W --> A["API Server (Fastify + Socket.IO)"]
    A --> M["Layer 1 Modules\n(Presentations · Quiz · Word Cloud · Draw · Racer)"]
    A --> PG["PostgreSQL 16\n(or In-Memory)"]
    A --> RD["Redis 7\n(or In-Memory)"]
    A --> RS["RustFS / S3\n(Optional Storage)"]
```

### Architectural Principles

- **Strict Domain Isolation:** Modules under `modules/<tool-id>` never import from one another; shared contracts live exclusively in `@meetstack/contracts`, `@meetstack/core`, `@meetstack/realtime`, and `@meetstack/ui`.
- **Clean Layer Separation:** Each module separates `domain/`, `application/`, `infrastructure/`, and `presentation/`, with distinct client (`src/index.ts`) and server (`src/server.ts`) entrypoints.
- **Authoritative Server State:** Quiz timers/scoring, CSPRNG draws, Word Cloud moderation, and Mascot Racer winners are computed strictly on the backend.

Deep dive: [Architecture Overview](docs/published/en/architecture-overview.md) · [Module Contract](docs/architecture/module-contract.md) · [Realtime Architecture](docs/architecture/realtime.md).

---

## Tech Stack

| Layer                                                     | Technologies                                                                                                           |
| :-------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| **Frontend & UI**                                         | React 19, TypeScript 5.7, Vite 6, Tailwind CSS, shadcn/ui (Radix UI), Lucide Icons, `i18next` (`en` / `pt-BR`)         |
| **3D & Stage Graphics**                                   | Three.js, React Three Fiber 9, Canvas 2D fallback, `canvas-confetti`                                                   |
| **Backend & Realtime**                                    | Node.js 22, Fastify 5, Socket.IO 4, Zod 4                                                                              |
| **Data & Infrastructure**                                 | PostgreSQL 16, Drizzle ORM, Redis 7 (`ioredis`), RustFS / S3 (`@aws-sdk/client-s3`), Docker Compose, Cloudflare Tunnel |
| **Testing & Quality**                                     | Vitest, Playwright (Chromium), ESLint 10, Prettier, Turborepo, pnpm 10                                                 |
| **Audiovisual Pipeline** _(isolated in `demo-pipeline/`)_ | Remotion 4, FFmpeg, Playwright Capture Engine, `edge-tts` _(zero impact on runtime dependencies)_                      |

---

## Project Structure

```text
meetstack/
├── apps/
│   ├── api/                # Fastify + Socket.IO backend server
│   └── web/                # React + Vite + Three.js frontend
├── modules/
│   ├── live-presentations/ # Decks, offline stage, remote control, Q&A & reactions
│   ├── live-interactions/  # Live Quiz (3D podium) & Word Cloud (6 visualizations)
│   ├── live-raffle/        # CSPRNG Live Draw engine & stage reveal
│   ├── mascot-racer/       # 2.5D/3D gamified mascot race engine
│   └── crm/                # Layer 2 Event CRM (Beta, disabled by default)
├── packages/
│   ├── contracts/          # Shared Zod schemas, manifests & event contracts
│   ├── core/               # Module registry, feature flags, persistence & settings
│   ├── realtime/           # Socket.IO rooms & typed event envelopes
│   └── ui/                 # Design system components & official MeetStackLogo
├── docs/                   # Bilingual guides, ADRs, architecture & brand assets
├── e2e/                    # Playwright end-to-end test suites
├── scripts/                # Infra checks, backups, doc & i18n validators
└── demo-pipeline/          # Isolated Product Showcase & Bilingual Explainer studio
```

---

## Module System & Roadmap

MeetStack includes a runtime **Module Manager** and **Feature Flag** system (`ENABLED`, `INTERNAL`, `MAINTENANCE`, `DISABLED`) with workspace overrides and audit trails.

| Layer                                 | Scope                                                                                                                                            | Status                                               |
| :------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------- |
| **Layer 1 — Live Engagement**         | Live Presentations (`Stable`), Live Draw (`Stable`), Live Quiz (`Stable`), Word Cloud (`Beta`), Mascot Racer (`Beta`), MeetStack Core (`Stable`) | **Available (`v0.1.0`)**                             |
| **Layer 2 — Relationship Management** | Event CRM (Contacts, Organizations, Sponsorships, Activities)                                                                                    | **Beta** _(disabled by default behind feature flag)_ |
| **Layer 3 — Event Management**        | Agenda, Speakers, Check-in, Ticketing                                                                                                            | **Planned**                                          |
| **Layer 4 — Operations & ERP**        | Billing & Event Operations                                                                                                                       | **Planned**                                          |

See the full [Product Roadmap](ROADMAP.md) and [Changelog](CHANGELOG.md).

---

## Documentation Hub

- **Getting Started:** [Documentation Home](docs/README.md) · [MeetStack Overview](docs/published/en/overview.md) · [Brand Guidelines](docs/design/brand-guidelines.md)
- **User Guides:** [Live Presentations](docs/published/en/live-presentations.md) · [Live Quiz & Word Cloud](docs/published/en/live-interactions.md) · [Live Draw](docs/published/en/live-raffle.md) · [Mascot Racer](docs/published/en/mascot-racer.md) · [Event CRM (Beta)](docs/published/en/crm-guide.md)
- **Technical Architecture:** [Architecture Overview](docs/architecture/overview.md) · [Module Contract](docs/architecture/module-contract.md) · [Realtime Protocol](docs/architecture/realtime.md) · [Session Security](docs/architecture/session-security.md) · [Presentation Import Pipeline](docs/architecture/presentation-import.md) · [ADRs](docs/decisions/001-monorepo-modular-architecture.md)
- **Operations & Deploy:** [Infrastructure & DR](docs/published/en/infrastructure-dr.md) · [Hybrid Backend Adapters](docs/architecture/hybrid-backend-adapters.md) · [Release Runbook](docs/engineering/ci-cd/06-release-runbook.md)
- **Development & Media:** [Product Showcase Pipeline](docs/demo-pipeline.md) · [Bilingual Explainer Pipeline](docs/explainer-pipeline.md) · [CI/CD Architecture](docs/engineering/ci-cd/02-ci-cd-architecture.md)

---

## Development & Quality

Run the official verification gates locally before opening a pull request:

```bash
pnpm typecheck          # Strict TypeScript check across all workspaces
pnpm lint               # ESLint v10 static analysis
pnpm format:check       # Prettier formatting check
pnpm test               # Vitest unit & integration suites
pnpm build              # Full Turborepo production build
pnpm test:e2e           # Playwright E2E suite (Chromium)
make check              # Combined format-check, lint, typecheck & test
```

Automated GitHub Actions workflows enforce code quality, documentation/i18n validation, container smoke tests ([`ci.yml`](.github/workflows/ci.yml)), dependency & secret scanning with CodeQL + Trivy + Gitleaks ([`security.yml`](.github/workflows/security.yml)), SemVer releases ([`release.yml`](.github/workflows/release.yml)), and on-demand showcase generation ([`demo-showcase.yml`](.github/workflows/demo-showcase.yml)).

---

## Contributing

Contributions of all kinds are welcome — code, documentation, translations (`en` / `pt-BR`), accessibility & UX improvements, tests, bug reports, and feature proposals.

1. Read the [Contributing Guide](CONTRIBUTING.md), [Governance](GOVERNANCE.md), and [Code of Conduct](CODE_OF_CONDUCT.md).
2. Open a [Bug Report](.github/ISSUE_TEMPLATE/bug_report.yml) or [Feature Request](.github/ISSUE_TEMPLATE/feature_request.yml) before major changes (new modules require an ADR in `docs/decisions/`).
3. Follow Conventional Commits (`feat(...)`, `fix(...)`, `docs(...)`) and run `make check` before opening your [Pull Request](.github/PULL_REQUEST_TEMPLATE.md).

---

## Security, License & Acknowledgments

- **Security:** Please report vulnerabilities privately following [SECURITY.md](SECURITY.md) — never open public issues for security disclosures.
- **License:** Distributed under the [MIT License](LICENSE).
- **Audio & Brand Attributions:** Original procedural music and SFX are licensed under MIT ([Audio Licenses](demo-pipeline/explainer/AUDIO_LICENSES.md)). Official brand usage is documented in [Brand Guidelines](docs/design/brand-guidelines.md).
- **Acknowledgments:** Thank you to every community organizer, speaker, and open-source contributor helping make live events more human and interactive.

<div align="center">
  <br />
  <p><strong>Built for people. Powered by community.</strong></p>
  <p><sub><strong>English</strong> | <a href="README.pt-BR.md">Português do Brasil</a></sub></p>
</div>
