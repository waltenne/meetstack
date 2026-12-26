# MeetStack Roadmap

Este é o roadmap oficial e único do MeetStack. Os estados distinguem o que está publicado, homologado localmente, em desenvolvimento, planejado ou bloqueado. Funcionalidades planejadas não são apresentadas como disponíveis.

Ciclo 2, Fase 2A — [Arquitetura de testes e CI/CD](testing-ci-optimization/README.md) em validação.
Programa **Frontend Engineering 2.0** — [Wave 0 Discovery, Assessment & Baseline](frontend-engineering-2.0/00-execution-plan.md) ([Roadmap Waves 1–7](frontend-engineering-2.0/14-frontend-engineering-roadmap.md) · [Visual Identity Preservation Policy](../design/visual-identity-preservation-policy.md)).

## Status atual

| Ciclo                                  | Estado                                | Referência                                            |
| :------------------------------------- | :------------------------------------ | :---------------------------------------------------- |
| `v0.1.0` — Live Engagement             | Publicado (tag `v0.1.0`)              | [Changelog](../../CHANGELOG.md)                       |
| `v0.1.1` — Dependency fixes            | Publicado (tag `v0.1.1`)              | [Changelog](../../CHANGELOG.md)                       |
| `v0.1.2` — Toolchain/governança        | Publicado (tag `v0.1.2`)              | [Changelog](../../CHANGELOG.md)                       |
| `v0.2.0` — Foundation & Hardening      | Publicado (tag `v0.2.0`)              | [Release notes](../releases/v0.2.0/RELEASE_NOTES.md)  |
| `v0.2.1`–`v0.2.9` — Hardening          | Publicado (tags `v0.2.1` a `v0.2.9`)  | [Releases](../releases/README.md)                     |
| `v0.2.10` — Tag órfã                   | Tag criada (CI `Format check` falhou) | [Release v0.3.0 Assessment](release-v0.3.0/README.md) |
| Branch `feat/v0.3.0-release-candidate` | Candidato `v0.3.0` em homologação     | [Release v0.3.0 Assessment](release-v0.3.0/README.md) |
| Camada 2+ — Event OS                   | Parcialmente iniciado / planejado     | Este roadmap                                          |

## Implementado

### `v0.1.x` — Live Engagement Foundation (publicado)

- **Live Presentations**: decks nativos, Slidev, PDF/PPTX, embeds externos, palco offline, controle remoto com notas privadas, Q&A, enquetes, reações e links.
- **Live Raffle (Live Draw)**: sorteios com CSPRNG no servidor, revelação diferida, entrada por QR Code e histórico de rodadas.
- **Live Quiz**: cronômetro autoritativo no servidor, pontuação, ranking ao vivo e pódio cinematográfico 3D.
- **Word Cloud**: coleta em tempo real, normalização Unicode, moderação, fusão de termos e layout dinâmico.
- **Mascot Racer**: corridas gamificadas em Three.js/Canvas 2D, mascotes nativos e personalizados, temas e seleção autoritativa de vencedores.
- **MeetStack Core**: Module Manager, Feature Flags, Settings 2.0, i18n `pt-BR`/`en` e infraestrutura local-first híbrida (PostgreSQL 16, Redis 7, RustFS/S3, Cloudflare Tunnel opcional).
- **Event CRM (Beta)**: módulo `crm` incluído, desativado por padrão via Feature Flag / Module Manager.

### `v0.2.x` — Segurança e estabilidade (publicado)

- **IAM e RBAC dinâmico**: usuários, autenticação por usuário ou e-mail, sessões via cookie, CSRF, perfis de sistema e personalizados, Permission Registry, bootstrap do primeiro administrador e recuperação local de administrador.
- **Persistência e recuperação**: `AtomicJsonStore`, Recovery Bundle v2.0.0 coordenado (PostgreSQL, objetos S3/RustFS e 7 stores JSON), verificação de backup, restore e migração de estado local.
- **Segurança e resiliência**: rate limiting, validação de `TRUST_PROXY`, hardening de containers, migrações Drizzle `0009`–`0012`, campanhas R1–R6.
- **Settings e experiência**: Settings Registry, preferências pessoais, Feature Flags e Module Manager.
- **Documentation Portal**: guias públicos em PT-BR/EN em `docs/published/`.
- **`v0.2.1`–`v0.2.5`**: correções de bugs, catálogo de idioma `es`, CSRF no CRM, endurecimento dos sockets realtime, isolamento do runtime Slidev e carregamento sob demanda dos módulos web.

### Branch `feat/settings-admin-3.0` (implementado no worktree, não publicado)

- **Appearance 3.0 / Theme Studio**: seis famílias de tema (variantes light/dark), 15 cores de destaque estáveis, densidade de interface, precedência pessoal > workspace > sistema, preview e persistência.
- **Admin Center 4.0**: identidade visual institucional, gestão de usuários, perfis/RBAC e matriz de permissões, Module Manager 3.0, infraestrutura, dados/recuperação e auditoria.
- **User Quick Settings** e preferências pessoais no workspace.
- **Documentation Portal 2.1**: catálogo e busca gerados a partir de `docs/published/`, navegação bilíngue e assets de documentação.

Esses itens não fazem parte de uma release publicada até que o candidato seja validado e publicado pelo runbook oficial.

## Em desenvolvimento

- **Integração nativa Slidev (`v0.3.0` Beta candidate):** implementada e certificada funcionalmente e em segurança na branch `feat/v0.3.0-release-candidate` (E2E Campaigns A & B 131/131 PASS, Gitleaks/Trivy PASS, LOW-01 e HIGH-01 corrigidos). Aguardando drill operacional completo de Fresh Install/Upgrade e autorização do mantenedor para merge/publicação. [Release v0.3.0 Assessment](release-v0.3.0/README.md).

- **Fechamento do `v0.2.x`**: reserva R-A (CVE da imagem opcional `cloudflared`, corrigida na `2026.12.2`) aguardando aceite do mantenedor; reserva R-B (fixture pré-IAM) resolvida com os testes de integração PostgreSQL/S3 rodando no CI; limitações conhecidas das `v0.2.3` e `v0.2.4`.
- **Event CRM Beta**: evolução incremental do módulo existente; continua desativado por padrão.

## Planejado

| Ciclo    | Fase                     | Escopo                               |
| :------- | :----------------------- | :----------------------------------- |
| `v0.3.x` | Maturidade da plataforma | UX, arquitetura e pequenas evoluções |
| `v0.4.x` | Relationship Management  | CRM e comunidades                    |
| `v0.5.x` | Event Management         | Eventos, agenda e palestrantes       |
| `v0.6.x` | Event Operations         | Credenciamento e participantes       |
| `v0.7.x` | Integrations & Ecosystem | Integrações e extensibilidade        |
| `v0.8.x` | Operations & ERP         | Gestão operacional e financeira      |
| `v0.9.x` | Production Consolidation | Consolidação de toda a plataforma    |
| `v1.0.0` | MeetStack Stable         | Community & Event Operating System   |

Itens transversais ainda não homologados:

- **Validação de capacidade para 500 participantes (500-VU)**: o limite validado é de 100 participantes no soak R5.
- **Relatórios pós-evento e exportações adicionais**.

## Critérios de aceite para novas entregas

- Escopo alinhado a um módulo isolado em `modules/<tool-id>` ou a um pacote compartilhado.
- Contrato Zod e manifesto válidos quando houver novo módulo.
- Documentação canônica atualizada (PT-BR e EN quando aplicável), ADR registrado para decisões arquiteturais e `CHANGELOG.md` atualizado.
- Portões aplicáveis aprovados: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `make orchestration-test`, `pnpm build` e `pnpm test:e2e`; validações documentais quando houver mudança em documentação, i18n ou workflows.
