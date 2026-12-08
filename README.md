<div align="center">
  <img src="docs/assets/branding/social/hero-banner.png" alt="MeetStack — The Open Source Event Operating System" width="100%" />

  <h1>MeetStack</h1>
  <p><strong>The Open Source Event Operating System</strong></p>
  <p>Local-first. Self-hosted. Built for communities.</p>

  <p>
    <img src="https://img.shields.io/badge/release-v0.1.0-10b981?style=flat-square" alt="Release v0.1.0" />
    <img src="https://img.shields.io/badge/architecture-local--first-0f172a?style=flat-square" alt="Local-First" />
    <img src="https://img.shields.io/badge/deploy-docker--compose-2496ed?style=flat-square" alt="Docker" />
    <img src="https://img.shields.io/badge/PRs-welcome-10b981?style=flat-square" alt="PRs Welcome" />
  </p>

  <p>
    <a href="#quick-start">Quick Start</a> ·
    <a href="docs/README.md">Documentation</a> ·
    <a href="#features-v010">Features</a> ·
    <a href="#architecture">Architecture</a> ·
    <a href="#product-roadmap">Roadmap</a> ·
    <a href="CONTRIBUTING.md">Contributing</a>
  </p>

  <p>
    🇺🇸 <strong>English</strong> · 🇧🇷 <a href="README.pt-BR.md">Português (Brasil)</a>
  </p>
</div>

---

## What is MeetStack?

**MeetStack** is a self-hosted, local-first event platform designed to make meetups, conferences, and workshops more interactive through live presentations, quizzes, word clouds, prize draws, and animated mascot races.

---

## Features (`v0.1.0`)

| Tool                   | Description                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| **Live Presentations** | Presenter control room, synchronized stage view, Slidev/PDF/PPTX import, Q&A, polls, and audience view. |
| **Live Draw**          | Auditable, CSPRNG-backed prize draws with real-time stage reveal and QR join.                           |
| **Live Quiz**          | Interactive competitions with timed questions, server-side scoring, live leaderboard, and 3D podium.    |
| **Word Cloud**         | Real-time response collection, moderation, and 4 dynamic visualizations.                                |
| **Mascot Racer**       | Gamified 3D/Pixel-Art mascot races powered by Three.js with authoritative backend outcomes.             |
| **MeetStack Core**     | Settings 2.0, Module Manager, Feature Flags, i18n (`pt-BR`/`en`), and Local-First infrastructure.       |

---

## Quick Start

```bash
git clone <repository-url>
cd meetstack
cp .env.example .env
docker compose up -d
```

- **Web App:** `http://localhost:3000`
- **API Health:** `http://localhost:3002/health`

---

## Architecture

```mermaid
flowchart LR
    P["Participants / Stage"] -->|HTTP / Socket.IO| W["Web (React + Three.js)"]
    W --> A["API (Fastify + Socket.IO)"]
    A --> PG["PostgreSQL 16"]
    A --> RD["Redis 7"]
    A --> RS["RustFS (S3)"]
```

---

## Product Roadmap

| Layer       | Scope                                                                                  | Status                     |
| ----------- | -------------------------------------------------------------------------------------- | -------------------------- |
| **Layer 1** | Live Engagement Foundation (Presentations, Draw, Quiz, Word Cloud, Mascot Racer, Core) | Released (`v0.1.0`)        |
| **Layer 2** | CRM & Relationship Management                                                          | Beta (Disabled by default) |
| **Layer 3** | Event Management                                                                       | Planned                    |
| **Layer 4** | ERP & Operations                                                                       | Planned                    |

---

## Documentation & Community

- [Documentation Home](docs/README.md)
- [Brand Guidelines](docs/design/brand-guidelines.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Governance](GOVERNANCE.md)
- [Security Policy](SECURITY.md)
- [Changelog](CHANGELOG.md)
