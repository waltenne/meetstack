# 05 — Governança do Repositório

## 1. Templates e Automação Versionados no Repositório

| Artefato         | Caminho                                      | Objetivo                                                                                                               |
| ---------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Template de PR   | `.github/PULL_REQUEST_TEMPLATE.md`           | Orienta Conventional Commits no título (para Squash Merge + SemVer), escopo, quality gates, paridade i18n e segurança. |
| Bug Report       | `.github/ISSUE_TEMPLATE/bug_report.yml`      | Coleta estruturada de módulo afetado, passos de reprodução, versão/SHA e logs.                                         |
| Feature Request  | `.github/ISSUE_TEMPLATE/feature_request.yml` | Coleta de problema, proposta, camada alvo (Layer 1–4) e aderência Local-First.                                         |
| Config de Issues | `.github/ISSUE_TEMPLATE/config.yml`          | Desabilita issues em branco e direciona vulnerabilidades para reporte privado (Security Advisories).                   |
| Dependabot       | `.github/dependabot.yml`                     | Atualizações semanais agrupadas para `npm` (pnpm), `github-actions` e `docker` (`apps/api`, `apps/web`).               |

## 2. Avaliação de `CODEOWNERS`

**Decisão:** Não criar `.github/CODEOWNERS` nesta entrega.

- **Motivo:** Não há lista formal de handles GitHub/equipes confirmada para atribuição de ownership; inventar responsáveis violaria a política de governança e poderia bloquear PRs indevidamente.
- **Ação administrativa recomendada:** Quando a equipe/mantenedores oficiais estiverem definidos no GitHub, criar `.github/CODEOWNERS` cobrindo `.github/`, `scripts/release-semver.mjs`, `packages/core/` e `SECURITY.md`.

## 3. Alinhamento Conventional Commits + PR Title + merges

- O job `Semantic PR Title (SemVer)` em `.github/workflows/ci.yml` exige título de PR em Conventional Commits; o job `release-preview` analisa os commits originais do PR via API e publica a estimativa no Job Summary.
- Squash, merge commit e rebase são suportados: a classificação usa os commits originais do PR recuperados pela API e resolve o SHA integrado na `main` (merge commit, evento `merged` ou commit associado), sem depender apenas do título ou do formato de merge.
- A preparação de release é automática e o PR de sincronização documental usa o fluxo normal de branch/PR, compatível com o Ruleset da `main` (o mantenedor mantém aprovação/merge; o workflow não usa bypass, force push ou permissões administrativas).

## 4. Configurações que Exigem Intervenção Administrativa no GitHub

As configurações abaixo **não podem ser aplicadas via arquivo Git** e devem ser configuradas manualmente por um administrador em **Settings** do repositório no GitHub (não declaradas como aplicadas até verificação direta no repositório remoto):

1. **Settings → General → Pull Requests:**
   - Habilitar **Allow squash merging** (e configurar _Default commit message_ como _Pull request title and description_ ou _Pull request title_).
   - Desabilitar _merge commits_ e _rebase merging_ (ou manter apenas Squash Merge na `main`).
   - Habilitar **Automatically delete head branches**.
2. **Settings → Rules → Rulesets (ou Branches → Branch protection rules) para `main`:**
   - **Restrict deletions** e **Block force pushes**.
   - **Require a pull request before merging** (mínimo 1 aprovação quando houver múltiplos mantenedores; _Dismiss stale PR approvals when new commits are pushed_).
   - **Require status checks to pass before merging** (e **Require branches to be up to date**):
     - `Semantic PR Title (SemVer)`
     - `Release Preview (PR Commits, SemVer & Conventional Commits)`
     - `Quality & Infrastructure Gates / Format, Lint, Docs, i18n, Typecheck, Tests & Build`
     - `Quality & Infrastructure Gates / Docker Compose, Image Build & Smoke Tests`
     - `Secret Scanning (Gitleaks)`
     - `SAST (CodeQL JavaScript/TypeScript)`
     - `Dependency Audit (Production High/Critical)` _(após remediar `ws`/`engine.io`)_
     - `Container Image Scan (Trivy)`
3. **Settings → Actions → General → Workflow permissions:**
   - Definir padrão como **Read repository contents and packages permissions** (os workflows já solicitam `write` apenas nos jobs estritamente necessários).
4. **Settings → Code security and analysis:**
   - Habilitar **Dependency graph**, **Dependabot alerts**, **Dependabot security updates**, **Secret scanning** e **Push protection**.
