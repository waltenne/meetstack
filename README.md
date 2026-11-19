# MeetStack — Event Operating System (Event OS)

[![CI](https://github.com/codeinloop/meetstack/actions/workflows/ci.yml/badge.svg)](https://github.com/codeinloop/meetstack/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![pnpm](https://img.shields.io/badge/pnpm-10.34.9-orange.svg)](https://pnpm.io/)
[![Turborepo](https://img.shields.io/badge/turborepo-2.x-red.svg)](https://turbo.build/repo)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue.svg)](https://www.typescriptlang.org/)

O **MeetStack** é uma plataforma web concebida como uma caixa de ferramentas para organizadores de eventos, meetups, workshops, comunidades e conferências de tecnologia.

---

## 1. Visão de Longo Prazo e Escopo Atual

A visão de longo prazo do MeetStack é se consolidar como um **Event Operating System (Event OS)** estruturado em 4 grandes domínios:

| Domínio              | Descrição                                                                 | Status Atual                |
| -------------------- | ------------------------------------------------------------------------- | --------------------------- |
| **Live Engagement**  | Apresentações interativas, sorteios, quizzes e engajamento da plateia     | **Fase 0 (Ativo)**          |
| **ERP de Eventos**   | Orçamento, compras, fornecedores, contratos, equipe e tarefas             | _Futuro (Não implementado)_ |
| **CRM de Eventos**   | Gestão de relacionamento com patrocinadores, palestrantes e participantes | _Futuro (Não implementado)_ |
| **Event Management** | Programação, inscrições, portaria, credenciamento e salas                 | _Futuro (Não implementado)_ |

> [!IMPORTANT]
> **Fase 0 — Fundação Arquitetural**: Esta etapa foca exclusivamente na arquitetura modular, monorepo, contratos tipados de sessão/realtime, catálogo de ferramentas e nas cascas funcionais (_shells_) de duas ferramentas inaugurais:
>
> 1. **Live Presentations** (apresentações interativas com telão resiliente offline e controle remoto).
> 2. **Live Raffle** (sorteios ao vivo com código curto de 6 caracteres e aleatoriedade criptograficamente segura).

---

## 2. Arquitetura Modular

O MeetStack adota uma **arquitetura modular estrita**:

- Cada ferramenta reside em `modules/<tool-id>` com isolamento total de domínio.
- Um módulo **nunca** importa serviços internos ou arquivos de outro módulo.
- A comunicação e compartilhamento ocorrem estritamente via `@meetstack/contracts` e `@meetstack/core`.
- O registro de ferramentas é feito de forma explícita e tipada em build-time via manifestos (`ToolManifest`).

```text
meetstack/
├── apps/
│   ├── web/          # Aplicação Frontend (React + Vite + Tailwind CSS)
│   └── api/          # Servidor Backend (Fastify + TypeScript + Zod)
├── packages/
│   ├── contracts/    # Schemas Zod, tipos de manifestos, sessões e eventos
│   ├── core/         # ModuleRegistry, SessionService, geração de códigos
│   ├── realtime/     # Padronização de canais, salas e envelopes versionados
│   ├── ui/           # Componentes acessíveis e design system unificado
│   └── config/       # Configurações compartilhadas
├── modules/
│   ├── live-presentations/ # Motor de slides, telão offline, remote do speaker
│   └── live-raffle/        # Sorteio com CSRNG, revelação diferida, tela mobile
├── docs/
│   ├── architecture/ # Visão arquitetural, contratos e realtime
│   ├── planning/     # Roadmap incremental e marcos futuros
│   └── decisions/    # Architecture Decision Records (ADRs)
└── e2e/              # Suíte de testes ponta a ponta (Playwright)
```

---

## 3. Stack Tecnológica

- **Monorepo:** `pnpm` Workspaces (v10) + Turborepo + TypeScript strict mode.
- **Frontend:** React 19, Vite, Tailwind CSS, Lucide Icons, Dark Theme por padrão, acessibilidade por teclado e suporte a `prefers-reduced-motion`.
- **Backend:** Node.js LTS (v22/v24), Fastify v5, Zod, arquitetura desacoplada de dados.
- **Persistência e Infra:** Interfaces de persistência desacopladas com fallbacks _in-memory_ para desenvolvimento e testes sem necessidade de Docker/Postgres/Redis locais. Suporte configurável a PostgreSQL remoto e Upstash Redis via variáveis de ambiente.
- **Qualidade & Testes:** Vitest (unitários e integração), Playwright (testes E2E navegáveis no navegador), ESLint (v10), Prettier.

---

## 4. Pré-requisitos e Instalação

### Pré-requisitos

- Node.js `>= 22.0.0`
- pnpm `>= 10.0.0`

### Instalação

```bash
# Clone o repositório e acesse a pasta do projeto
cd meetstack

# Instale todas as dependências do monorepo
pnpm install
```

---

## 5. Comandos de Execução

O MeetStack disponibiliza tanto comandos `pnpm` via Turborepo quanto automação de alto nível via `Makefile`:

### Makefile (Recomendado)

| Alvo                        | Descrição                                                                       |
| --------------------------- | ------------------------------------------------------------------------------- |
| `make help`                 | Exibe a lista completa de comandos disponíveis com descrições                   |
| `make install`              | Instala todas as dependências do monorepo com `pnpm`                            |
| `make dev`                  | Inicia os servidores de desenvolvimento (Web na porta 3000, API na porta 3001)  |
| `make check`                | Executa todos os portões de qualidade (format, lint, typecheck e unit tests)    |
| `make test-integration`     | Executa os testes de integração do Core com PostgreSQL e Redis                  |
| `make test-e2e`             | Executa a suíte de testes E2E com Playwright                                    |
| `make build`                | Gera o build otimizado de produção                                              |
| `make db-generate`          | Gera migrações Drizzle a partir do schema                                       |
| `make db-migrate`           | Aplica migrações versionadas no PostgreSQL                                      |
| `make docker-build`         | Constrói as imagens Docker multi-stage (API e Web)                              |
| `make docker-up`            | Sobe contêineres conforme modos (DATABASE_MODE, REDIS_MODE, STORAGE_MODE)       |
| `make docker-down`          | Encerra todos os contêineres preservando volumes persistentes                   |
| `make docker-clean-volumes` | Remove volumes persistentes (operação destrutiva com confirmação obrigatória)   |
| `make docker-smoke`         | Executa testes de fumaça (curl nos endpoints `/health` e `/`)                   |
| `make infra-status`         | Exibe a matriz de modos, contêineres Docker e volumes persistentes              |
| `make infra-check`          | Verifica conectividade TCP/HTTP ao vivo de banco, cache, storage e web          |
| `make storage-smoke`        | Executa teste de fumaça S3 real com RustFS/S3 (upload, download, SHA256)        |
| `make tunnel-up`            | Inicia o serviço Cloudflare Tunnel sob profile `tunnel`                         |
| `make tunnel-url`           | Exibe a URL pública ativa do túnel ou fallback local                            |
| `make agents-status`        | Exibe a matriz de disponibilidade e tarefas dos 4 agentes cadastrados           |
| `make orchestration-status` | Alias para agents-status                                                        |
| `make agents-list`          | Lista agentes registrados, papéis, prioridades e modelos                        |
| `make agents-check`         | Verifica conectividade em tempo real dos agentes e do gateway FreeLLMAPI        |
| `make agents-recover`       | Reavalia janelas de cooldown e reativa agentes recuperados                      |
| `make opencode-models`      | Lista o catálogo oficial do OpenCode com status de precificação e ferramentas   |
| `make opencode-free-models` | Lista os modelos 100% gratuitos aprovados pela política FREE_ONLY               |
| `make opencode-status`      | Exibe estado atual do OpenCode, modelo ativo e modelos em cooldown              |
| `make opencode-check`       | Executa diagnóstico completo do OpenCode (binário, servidor, cache e políticas) |
| `make opencode-resume`      | Limpa cooldowns e reavalia a capacidade de modelos gratuitos                    |
| `make opencode-suspend`     | Testa a suspensão automática em WAITING_FOR_FREE_CAPACITY                       |
| `make orchestration-test`   | Executa a suíte completa de 36 testes de orquestração e rotação de modelos      |

### Comandos pnpm

| Comando             | Descrição                                                       |
| ------------------- | --------------------------------------------------------------- |
| `pnpm dev`          | Executa o frontend e o backend em paralelo via Turborepo        |
| `pnpm build`        | Gera o build de produção de todos os pacotes e aplicações       |
| `pnpm test`         | Executa todos os testes unitários e de integração com Vitest    |
| `pnpm test:e2e`     | Executa a suíte de testes E2E com Playwright (Chromium)         |
| `pnpm typecheck`    | Executa verificação de tipos TypeScript em modo estrito         |
| `pnpm lint`         | Analisa conformidade de código com ESLint                       |
| `pnpm format:check` | Verifica conformidade de formatação com Prettier                |
| `pnpm format`       | Aplica formatação automática com Prettier                       |
| `pnpm check:all`    | Pipeline completo de validação: typecheck + lint + test + build |

---

## 6. Infraestrutura Híbrida Local-First (Persistência, Cache e Storage)

O MeetStack adota uma estratégia **Local-First**, na qual todos os serviços executam localmente via Docker sem necessidade de recursos externos, mas suportando conexão independente e configurável com provedores em nuvem:

- **Modos Independentes:** `DATABASE_MODE` (`local` | `external`), `REDIS_MODE` (`local` | `external`), `STORAGE_MODE` (`off` | `local` | `external`) e `TUNNEL_MODE` (`off` | `auto` | `quick` | `named`).
  - Padrões sem configuração: `DATABASE_MODE=local`, `REDIS_MODE=local`, `STORAGE_MODE=off` e `TUNNEL_MODE=off`. Com `STORAGE_MODE=off` nenhum bucket ou credencial S3 é exigido e o endpoint `/health` reporta `storage: "off"`; `local` e `external` passam a validar bucket, endpoint e o par de credenciais.
- **PostgreSQL 16 + Drizzle ORM:** Fonte da verdade para dados duráveis (`sessions`, `presentations`, `raffle_sessions`, `participants`, `draw_history`, `audit_logs`).
  - Sorteios com consistência transacional atômica (`db.transaction`) e locks pessimistas (`FOR UPDATE`).
  - Suporte externo com TLS verificado obrigatório para Neon, Supabase e AWS RDS.
- **Redis 7 + Strict Mode:** Cache transitório de alta velocidade, presença em tempo real (`meetstack:presence:*`) e rate limiting atômico via Lua (`meetstack:rate:*`).
  - `REDIS_STRICT_MODE`: Bloqueia fallbacks em memória para operações críticas que exijam garantias distribuídas.
  - Suporte a conexões seguras com Upstash e Redis Cloud via TLS TCP (`rediss://`).
- **Object Storage S3-Compatible (RustFS 1.0.6 Local / AWS S3 / R2 / B2):**
  - Instância local single-node via `rustfs/rustfs:1.0.6` com volume persistente `meetstack_rustfs_data`.
  - Diferenciação entre endpoint interno (`S3_ENDPOINT`) e endpoint público do cliente (`S3_PUBLIC_ENDPOINT`) para emissão de URLs assinadas seguras.
  - Console administrativo do RustFS protegido e nunca exposto ao Cloudflare Tunnel público.

---

## 7. Cloudflare Tunnel e URLs Públicas

- **PublicUrlResolver:** Resolve URLs sanitizadas para os participantes (`${publicBaseUrl}/session/${sessionCode}`).
- **Modos de Túnel:**
  - `auto`: Prioriza `PUBLIC_URL`, senão `TUNNEL_URL`, senão lança erro explícito.
  - `quick`: Requer `TUNNEL_URL` dinâmico do Cloudflare Quick Tunnel.
  - `named`: Utiliza domínio configurado via `TUNNEL_TOKEN`.
  - `off`: Opera estritamente com `PUBLIC_URL` HTTPS pré-definida.
- **QR Code Seguro:** Geração em PNG DataURL ou SVG via biblioteca `qrcode`. Hosts internos (`localhost`, `127.0.0.1`, IPs privados) e tokens administrativos são estritamente rejeitados e nunca vazam para o participante.

---

## 8. Coordenação Multiagente via Facade (4 Agentes)

O desenvolvimento do MeetStack segue um fluxo coordenado entre quatro agentes de IA via Facade:

- **Antigravity (#a5 — `Strut` | Prioridade 1):** Orquestrador geral, frontend React, UX, Docker, docker-compose, Makefile e validações E2E.
- **Codex (#a4 — `Nickel` | Prioridade 2):** Engenharia de persistência PostgreSQL, Drizzle ORM, adaptadores de Redis e consistência transacional.
- **Claude Code (#a8 — `Rover` | Prioridade 3):** Arquitetura, ADRs, revisão independente de código e qualidade (configurado com `freellm-fallback` e esforço `medium`).
- **OpenCode (#a10 — `Bit` | Prioridade 4):** Documentação, testes unitários, refatorações pontuais e componentes auxiliares. Opera sob a política estrita **FREE_ONLY** (custo $0.00), com rotação dinâmica entre modelos gratuitos (`FreeModelScheduler`) e suspensão automática em `WAITING_FOR_FREE_CAPACITY`.
- Diretrizes permanentes registradas em [AGENTS.md](AGENTS.md), [docs/decisions/008-facade-multiagent-coordination-model.md](docs/decisions/008-facade-multiagent-coordination-model.md), [docs/decisions/010-three-agent-orchestration-and-availability-fallback.md](docs/decisions/010-three-agent-orchestration-and-availability-fallback.md) e [docs/decisions/011-opencode-free-model-rotation-and-fallback.md](docs/decisions/011-opencode-free-model-rotation-and-fallback.md).

---

## 9. Endpoints Principais da API

Com a API iniciada (`pnpm --filter @meetstack/api dev` ou `pnpm dev`):

- **Healthcheck:** `GET http://localhost:3001/health`
  - Retorna sempre `200 OK`, com `service`, `version`, `uptime`, `timestamp` e o estado de cada dependência em `database`, `redis` e `storage`.
  - Cada dependência reporta `healthy`, `unavailable`, `in-memory` (fallback local) ou `off` (storage desabilitado). Se qualquer uma estiver `unavailable`, o campo `status` vira `degraded`; caso contrário, permanece `ok`. Detalhes de provedor, hosts e credenciais não são expostos.
- **Catálogo de Ferramentas:** `GET http://localhost:3001/api/tools`
  - Lista todas as ferramentas ativas registradas no `ModuleRegistry`.
- **Detalhes da Ferramenta:** `GET http://localhost:3001/api/tools/:id`
  - Retorna manifesto e rotas de uma ferramenta específica (`live-presentations`, `live-raffle`).
- **Criação de Sessão:** `POST http://localhost:3001/api/sessions`
  - Cria sessão vinculada a uma ferramenta e gera código alfanumérico único de 6 caracteres.
- **Consulta de Sessão Pública:** `GET http://localhost:3001/api/sessions/:code`
  - Permite aos participantes consultarem o status público da sessão.

### Rotas do Live Presentations

- **Decks:** `GET /api/presentations/decks/:id`, `POST /api/presentations/decks`
- **Sessões ao Vivo:** `POST /api/presentations/sessions` (inicia sessão com deck)
- **Estado Público da Apresentação:** `GET /api/presentations/sessions/:code/public`
- **Estado Administrativo (Host):** `GET /api/presentations/sessions/:code/admin` (requer `Bearer <Host Token>`)
- **Navegação de Slides/Passos:** `POST /api/presentations/sessions/:code/navigate`
- **Modo Blackout:** `POST /api/presentations/sessions/:code/blackout`
- **Cronômetro:** `POST /api/presentations/sessions/:code/timer`
- **Liberação de Links:** `POST /api/presentations/sessions/:code/links`
- **Reações ao Vivo:** `POST /api/presentations/sessions/:code/reactions` (bateladas de emojis 🔥, 👏, ❤️, 🚀, 💡, 🎉)

---

## 10. Live Presentations — Operação no Palco e Resiliência Offline

O módulo Live Presentations traz 4 interfaces integradas:

1. **Gerenciador de Decks (`/tools/live-presentations`):** Editor de slides com markdown, visual types (`markdown`, `code`, `quote`, `split`, `image`), notas de orador teleprompter e deck demo MeetStack de 5 slides.
2. **Telão do Palco (`/stage/:code`):** Canvas 16:9 de alta definição, revelação progressiva de tópicos, animações flutuantes de reações, QR Code de entrada e modo **Offline-First**. Se a internet cair, a apresentação continua 100% navegável localmente:
   - `→` / `Espaço`: Avança passo ou slide
   - `←` / `Backspace`: Recua passo ou slide
   - `B`: Alterna tela preta (Blackout)
   - `F`: Alterna tela cheia (Fullscreen)
3. **Controle Remoto do Orador (`/remote/:code?token=...`):** Teleprompter móvel com notas de orador em destaque, cronômetro de ritmo (pacing) e botões de avanço no polegar.
4. **Plateia Interativa (`/session/:code`):** Acesso mobile via QR Code com reações ao vivo e acesso imediato a links liberados pelo palestrante, com isolamento absoluto de notas privadas.

---

## 7. Como Adicionar uma Nova Ferramenta

Consulte o guia completo em [docs/architecture/module-contract.md](docs/architecture/module-contract.md). O processo requer apenas:

1. Criar `modules/<tool-id>/` com a estrutura limpa (`domain`, `application`, `infrastructure`, `presentation`).
2. Declarar `manifest.ts` estendendo `ToolManifest` de `@meetstack/contracts`.
3. Implementar a casca visual e componentes usando `@meetstack/ui`.
4. Registrar o manifesto no catálogo do Core.
5. Adicionar testes unitários e de integração correspondentes.

---

## 8. Licenças e Condições de Uso

Este projeto adota desenvolvimento limpo (_clean room design_), com arquitetura, código e identidade visual próprios. Referências conceituais como Talk in Loop (AGPLv3) e PorteraTech (proprietário) foram analisadas exclusivamente como especificação de requisitos e lições aprendidas, sem cópia de código-fonte.
