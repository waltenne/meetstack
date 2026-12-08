<div align="center">
  <img src="docs/assets/branding/social/hero-banner.png" alt="MeetStack — O Event Operating System Open Source" width="100%" />

  <h1>MeetStack</h1>
  <p><strong>O Event Operating System Open Source</strong></p>
  <p>Local-first. Self-hosted. Feito para comunidades.</p>

  <p>
    <img src="https://img.shields.io/badge/release-v0.1.0-10b981?style=flat-square" alt="Release v0.1.0" />
    <img src="https://img.shields.io/badge/arquitetura-local--first-0f172a?style=flat-square" alt="Local-First" />
    <img src="https://img.shields.io/badge/deploy-docker--compose-2496ed?style=flat-square" alt="Docker" />
    <img src="https://img.shields.io/badge/PRs-bem--vindos-10b981?style=flat-square" alt="PRs Bem-vindos" />
  </p>

  <p>
    <a href="#quick-start">Instalação Rápida</a> ·
    <a href="docs/README.md">Documentação</a> ·
    <a href="#funcionalidades-v010">Funcionalidades</a> ·
    <a href="#arquitetura">Arquitetura</a> ·
    <a href="#roadmap-do-produto">Roadmap</a> ·
    <a href="CONTRIBUTING.md">Contribuir</a>
  </p>

  <p>
    🇺🇸 <a href="README.md">English</a> · 🇧🇷 <strong>Português (Brasil)</strong>
  </p>
</div>

---

## O que é o MeetStack?

O **MeetStack** é uma plataforma de eventos self-hosted e local-first projetada para tornar meetups, conferências e workshops mais interativos por meio de apresentações ao vivo, quizzes, nuvens de palavras, sorteios e corridas animadas de mascotes.

---

## Funcionalidades (`v0.1.0`)

| Ferramenta             | Descrição                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Live Presentations** | Control Room do apresentador, telão sincronizado, importação Slidev/PDF/PPTX, Q&A, enquetes e visão da plateia. |
| **Live Draw**          | Sorteios auditáveis com aleatoriedade criptográfica (CSPRNG), entrada por QR Code e revelação em tempo real.    |
| **Live Quiz**          | Competições interativas com perguntas cronometradas, pontuação no servidor, ranking ao vivo e pódio 3D.         |
| **Word Cloud**         | Coleta em tempo real, moderação e 4 visualizações dinâmicas por frequência.                                     |
| **Mascot Racer**       | Corridas gamificadas em Three.js / Pixel Art com resultado autoritativo no servidor.                            |
| **MeetStack Core**     | Configurações 2.0, Module Manager, Feature Flags, i18n (`pt-BR`/`en`) e infraestrutura Local-First.             |

---

## Quick Start

```bash
git clone <url-do-repositorio>
cd meetstack
cp .env.example .env
docker compose up -d
```

- **Aplicação Web:** `http://localhost:3000`
- **API Health:** `http://localhost:3002/health`

---

## Arquitetura

```mermaid
flowchart LR
    P["Participantes / Telão"] -->|HTTP / Socket.IO| W["Web (React + Three.js)"]
    W --> A["API (Fastify + Socket.IO)"]
    A --> PG["PostgreSQL 16"]
    A --> RD["Redis 7"]
    A --> RS["RustFS (S3)"]
```

---

## Roadmap do Produto

| Camada      | Escopo                                                                                 | Estado                       |
| ----------- | -------------------------------------------------------------------------------------- | ---------------------------- |
| **Layer 1** | Live Engagement Foundation (Presentations, Draw, Quiz, Word Cloud, Mascot Racer, Core) | Lançado (`v0.1.0`)           |
| **Layer 2** | CRM & Relationship Management                                                          | Beta (Desativado por padrão) |
| **Layer 3** | Event Management                                                                       | Planejado                    |
| **Layer 4** | ERP & Operations                                                                       | Planejado                    |

---

## Documentação e Comunidade

- [Índice da Documentação](docs/README.md)
- [Brand Guidelines](docs/design/brand-guidelines.md)
- [Guia de Contribuição](CONTRIBUTING.md)
- [Código de Conduta](CODE_OF_CONDUCT.md)
- [Governança](GOVERNANCE.md)
- [Política de Segurança](SECURITY.md)
- [Changelog](CHANGELOG.md)
