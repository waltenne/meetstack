# MeetStack Documentation

Índice da documentação oficial do **MeetStack**. A documentação pública do produto é publicada pelo Documentation Portal a partir de `docs/published/` (PT-BR e EN). Documentos internos de engenharia e evidências históricas ficam fora do catálogo público.

## Primeiros passos

- [README (English)](../README.md) · [README (Português)](../README.pt-BR.md)
- [Visão geral](published/pt-BR/overview.md) · [Overview (EN)](published/en/overview.md)
- [Instalação e quickstart](published/pt-BR/quickstart-installation.md)
- [Primeiro evento e papéis](published/pt-BR/first-event-and-roles.md)
- [Capacidade e limitações](published/pt-BR/capacity-and-limitations.md)

## Guias de uso

- [Live Presentations](published/pt-BR/live-presentations.md)
- [Live Draw (Live Raffle)](published/pt-BR/live-raffle.md)
- [Live Quiz](published/pt-BR/live-quiz.md)
- [Word Cloud](published/pt-BR/word-cloud.md)
- [Mascot Racer](published/pt-BR/mascot-racer.md)
- [Event CRM (Beta)](published/pt-BR/crm-guide.md)

## Administração

- [Configurações, Módulos e Temas (Settings 3.0 / Appearance 3.0 / Admin Center 4.0)](published/pt-BR/settings-modules-themes.md)
- [Workspace IAM e RBAC](published/pt-BR/workspace-iam-rbac.md)
- [Política de Segurança](../SECURITY.md)

## Operação e infraestrutura

- [Deploy — Rede e Docker Compose](published/pt-BR/deployment-docker-network.md)
- [Persistência, Backup e Recuperação](published/pt-BR/persistence-backup-recovery.md)
- [Upgrade, Rollback e Troubleshooting](published/pt-BR/upgrade-rollback-troubleshooting.md)
- [Variáveis de ambiente de infraestrutura](../infra/.env.example)
- [Docker Compose base](../infra/docker-compose.yml)
- [Makefile](../Makefile)

## Desenvolvimento e arquitetura

- [Developer Guide](published/pt-BR/developer-guide.md)
- [Arquitetura — visão geral](architecture/overview.md)
- [Arquitetura — realtime](architecture/realtime.md)
- [Arquitetura — segurança de sessão](architecture/session-security.md)
- [Arquitetura — contratos de módulo](architecture/module-contract.md)
- [Arquitetura — importação de apresentações](architecture/presentation-import.md)
- [Arquitetura — adaptadores de backend híbrido](architecture/hybrid-backend-adapters.md)
- [Arquitetura — API de live presentations](architecture/live-presentations-api.md)
- [Arquitetura — API de live raffle](architecture/live-raffle-api.md)
- [Arquitetura — storage](architecture/storage-api.md)
- [Arquitetura — persistência, cache e URLs públicas](architecture/persistence-cache-public-urls.md)
- [Arquitetura — module settings](architecture/module-settings.md)
- [ADRs](decisions/001-monorepo-modular-architecture.md)
- [Brand guidelines](design/brand-guidelines.md)
- [Visual Identity Preservation Policy](design/visual-identity-preservation-policy.md)
- [Pipeline de demonstração](demo-pipeline.md)
- [Pipeline do explainer](explainer-pipeline.md)

## Agentes de IA e engenharia

- [AGENTS.md](../AGENTS.md) — instruções do projeto
- [Workflow de agentes](engineering/agentic-workflow/README.md)
- [Contexto do projeto](engineering/agentic-workflow/project-context.md)
- [Validação e manutenção](engineering/agentic-workflow/validation-and-maintenance.md)
- [Evidências de Appearance 3.0](engineering/appearance-3.0-evidence.md)
- [Consolidação do repositório 1.0](engineering/repository-consolidation-1.0.md)
- [CI/CD — arquitetura](engineering/ci-cd/02-ci-cd-architecture.md)
- [CI/CD — política de versionamento](engineering/ci-cd/03-release-versioning-policy.md)
- [CI/CD — segurança e quality gates](engineering/ci-cd/04-security-quality-gates.md)
- [CI/CD — governança de repositório](engineering/ci-cd/05-repository-governance.md)
- [CI/CD — runbook de release](engineering/ci-cd/06-release-runbook.md)
- Relatórios históricos de homologação de CI/CD (`docs/engineering/ci-cd/00`, `01`, `07`, `08`) permanecem como registro datado da `v0.1.0`.

## Releases e roadmap

- [Índice de releases](releases/README.md)
- [Release notes v0.2.0](published/pt-BR/release-notes-v0.2.0.md)
- [Release notes v0.1.0](published/pt-BR/release-notes-v0.1.0.md)
- [Changelog](../CHANGELOG.md)
- [Manifesto de releases](releases/releases-manifest.json)
- [Estado de reconciliação de PRs](releases/release-state.json)
- [Runbook de release e documentação automatizada](engineering/ci-cd/06-release-runbook.md)
- [Roadmap oficial](roadmap/README.md)

## Governança, contribuição e arquivo

- [Contribuição e Governança](../CONTRIBUTING.md)
- [Código de Conduta](../CODE_OF_CONDUCT.md)
- [Documentação em inglês](published/en/overview.md)
- [Arquivo histórico](archive/README.md)

## Validação local da documentação

```bash
pnpm docs:index
pnpm release:docs:validate
node scripts/validate-docs.mjs
node scripts/validate-i18n.mjs
node scripts/validate-readme-parity.mjs
node scripts/agents/validate-workflow.mjs
```

Ao alterar um guia publicado, atualize as versões PT-BR e EN, regenere o índice e valide os links.
