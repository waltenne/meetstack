---
id: quickstart-installation
title: "Quickstart — Instalação Rápida"
description: "Primeiros passos para executar o MeetStack na sua máquina ou servidor."
category: getting-started
order: 2
locale: pt-BR
slug: quickstart-installation
keywords: ["quickstart-installation", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/quickstart-installation.md
visibility: public
---

# Quickstart — Instalação Rápida

Primeiros passos para executar o MeetStack na sua máquina ou servidor.

## Requisitos mínimos

- **Docker** e **Docker Compose** v2.20+ (stack self-hosted recomendada)
- Ou **Node.js** `>=24.0.0 <27.0.0` e **pnpm** `>=10.34.9 <11.0.0` para desenvolvimento local
- **Git**

## Opção A: Docker Compose (Recomendado)

1. Clone o repositório:

   ```bash
   git clone https://github.com/waltenne/meetstack.git
   cd meetstack
   ```

2. Crie o arquivo de ambiente da infraestrutura:

   ```bash
   cp infra/.env.example infra/.env
   ```

3. Revise `infra/.env` (opcional para os padrões local-first):

   - `DATABASE_MODE` — `local` (container PostgreSQL) ou `external`
   - `REDIS_MODE` — `local` (container Redis) ou `external`
   - `STORAGE_MODE` — `off`, `local` (container RustFS) ou `external` (S3-compatível)
   - `TUNNEL_MODE` — `off`, `auto`, `quick` (padrão do template) ou `named`
   - `API_PORT` — porta do host mapeada para o container da API (padrão `3002`)
   - `WEB_PORT` — porta do host mapeada para o container Web (padrão `3000`)
   - `MEETSTACK_BOOTSTRAP_TOKEN` — token opcional exigido no bootstrap do primeiro administrador; defina em instâncias expostas
   - `PUBLIC_URL` — URL pública canônica usada em QR Codes com túnel ou proxy reverso

4. Suba os serviços (e aplique as migrations do banco em um volume PostgreSQL limpo):

   ```bash
   make docker-up
   make db-migrate
   ```

5. Verifique o status e execute os smoke checks:

   ```bash
   make infra-status
   make docker-smoke
   ```

6. Acesse a aplicação:
   - **Interface Web**: `http://localhost:3000`
   - **API** (mapeamento do host): `http://localhost:3002` (`/health`)

O Cloudflare Tunnel opcional é controlado por `TUNNEL_MODE`; nunca exponha PostgreSQL, Redis ou RustFS diretamente à internet.

## Opção B: Desenvolvimento Local

1. Instale as dependências:

   ```bash
   pnpm install
   ```

2. Inicie os servidores de desenvolvimento da API e Web:

   ```bash
   pnpm dev
   ```

   Ou execute individualmente:

   ```bash
   pnpm --filter @meetstack/api dev
   pnpm --filter @meetstack/web dev
   ```

3. Acesse:
   - **Interface Web**: `http://localhost:5173`
   - **API**: `http://localhost:3001`

O desenvolvimento local funciona com fallbacks em memória quando serviços externos não estão configurados. Overrides opcionais usam as variáveis de ambiente documentadas em `.env.example`.

## Primeiro acesso

Em uma instalação nova, abra `http://localhost:3000` e conclua o **Assistente de Configuração Inicial** para criar o primeiro administrador:

- Nome, e-mail, usuário opcional e senha (mínimo de 12 caracteres)
- `MEETSTACK_BOOTSTRAP_TOKEN` quando configurado/exigido pela instância
- Nenhum administrador, token de host, sessão de organizador ou código de sessão é criado automaticamente

Consulte [Workspace IAM e RBAC](?doc=workspace-iam-rbac) para login, perfis, permissões e recuperação local de administrador.

## Modos de infraestrutura

| Variável        | Valores aceitos                 | Efeito                                                       |
| :-------------- | :------------------------------ | :----------------------------------------------------------- |
| `DATABASE_MODE` | `local`, `external`             | Container PostgreSQL 16 local ou PostgreSQL externo          |
| `REDIS_MODE`    | `local`, `external`             | Container Redis 7 local ou Redis externo                     |
| `STORAGE_MODE`  | `off`, `local`, `external`      | Sem object storage, RustFS local ou S3 externo               |
| `TUNNEL_MODE`   | `off`, `auto`, `quick`, `named` | Somente local, automático, Cloudflare quick ou túnel nomeado |
