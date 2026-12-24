---
id: quickstart-installation
title: "Quickstart — Quick Installation"
description: "First steps to run MeetStack on your machine or server."
category: getting-started
order: 2
locale: en
slug: quickstart-installation
keywords: ["quickstart-installation", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/en/quickstart-installation.md
visibility: public
---

# Quickstart — Quick Installation

First steps to run MeetStack on your machine or server.

## Minimum Requirements

- **Docker** and **Docker Compose** v2.20+ (recommended self-hosted stack)
- Or **Node.js** `>=24.0.0 <27.0.0` and **pnpm** `>=10.34.9 <11.0.0` for local development
- **Git**

## Option A: Docker Compose (Recommended)

1. Clone the repository:

   ```bash
   git clone https://github.com/waltenne/meetstack.git
   cd meetstack
   ```

2. Create the infrastructure environment file:

   ```bash
   cp infra/.env.example infra/.env
   ```

3. Review `infra/.env` (optional for local-first defaults):

   - `DATABASE_MODE` — `local` (PostgreSQL container) or `external`
   - `REDIS_MODE` — `local` (Redis container) or `external`
   - `STORAGE_MODE` — `off`, `local` (RustFS container) or `external` (S3-compatible)
   - `TUNNEL_MODE` — `off`, `auto`, `quick` (default in template) or `named`
   - `API_PORT` — host port mapped to the API container (default `3002`)
   - `WEB_PORT` — host port mapped to the Web container (default `3000`)
   - `MEETSTACK_BOOTSTRAP_TOKEN` — optional token required during first-admin bootstrap; set it for exposed instances
   - `PUBLIC_URL` — canonical public URL used in QR Codes when using a tunnel or reverse proxy

4. Start the services (and apply database migrations on a fresh PostgreSQL volume):

   ```bash
   make docker-up
   make db-migrate
   ```

5. Inspect status and run smoke checks:

   ```bash
   make infra-status
   make docker-smoke
   ```

6. Access the application:
   - **Web Interface**: `http://localhost:3000`
   - **API** (host mapping): `http://localhost:3002` (`/health`)

The optional Cloudflare Tunnel is toggled with `TUNNEL_MODE`; never expose PostgreSQL, Redis, or RustFS directly to the internet.

## Option B: Local Development

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Start the API and Web development servers:

   ```bash
   pnpm dev
   ```

   Or run individually:

   ```bash
   pnpm --filter @meetstack/api dev
   pnpm --filter @meetstack/web dev
   ```

3. Access:
   - **Web Interface**: `http://localhost:5173`
   - **API**: `http://localhost:3001`

Local development works with in-memory fallbacks when external services are not configured. Optional overrides use the environment variables documented in `.env.example`.

## First Access

On a fresh installation, open `http://localhost:3000` and complete the **Initial Setup Wizard** to create the first administrator:

- Name, e-mail, optional username, and password (minimum 12 characters)
- `MEETSTACK_BOOTSTRAP_TOKEN` when configured/required by the instance
- No default administrator, host token, organizer session, or session code is created automatically

See [Workspace IAM and RBAC](?doc=workspace-iam-rbac) for login, roles, permissions, and local administrator recovery.

## Infrastructure Modes

| Variable        | Accepted values                 | Effect                                                   |
| :-------------- | :------------------------------ | :------------------------------------------------------- |
| `DATABASE_MODE` | `local`, `external`             | Local PostgreSQL 16 container or external PostgreSQL     |
| `REDIS_MODE`    | `local`, `external`             | Local Redis 7 container or external Redis                |
| `STORAGE_MODE`  | `off`, `local`, `external`      | No object storage, local RustFS, or external S3          |
| `TUNNEL_MODE`   | `off`, `auto`, `quick`, `named` | Local-only, automatic, Cloudflare quick, or named tunnel |
