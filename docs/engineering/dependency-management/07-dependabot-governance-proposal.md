# 07 — Dependabot & CI/CD Governance Proposal

- **Data da Auditoria:** 2026-12-09
- **Autores:** OpenCode (`Bit` — `opencode/hy4-flash-free`, `FREE_ONLY`) + Antigravity (`#a578`)
- **Escopo:** Auditoria completa sem implementação (propostas para aprovação e aplicação controlada na Fase 5).

---

## 1. Diagnóstico Atual de Governança

### 1.1. `.github/dependabot.yml`

1. **Falta de agrupamento em `github-actions`:** Sem grupo para `github/codeql-action/*`, o Dependabot abriu PRs separados (`#5` para `init` e `#8` para `analyze`), causando falha garantida por version mismatch e deixando `upload-sarif` preso na v3.
2. **Saturação de `open-pull-requests-limit`:** O limite `5` em `github-actions` e `npm` saturou a fila (`5/5` em ambos), impedindo o Dependabot de abrir PRs para `codeql-action/upload-sarif`, `actions/checkout`, `actions/upload-artifact`, `docker/setup-buildx-action` e `pnpm/action-setup` (todos emitindo warning de depreciação Node 20).
3. **Labels inexistentes no repositório:** `.github/dependabot.yml` referencia `dependencies`, `security`, `ci`, `docker`, mas **nenhuma dessas 4 labels existe** no repositório GitHub (apenas as 10 labels padrão existem). Resultado: todos os 12 PRs do Dependabot foram abertos sem nenhuma label (`labels: []`).
4. **Falta de agrupamento e política LTS para Docker:** `/apps/api` e `/apps/web` estão em entradas separadas sem controle de linha LTS ou sincronização com `@types/node` / CI `node-version`, gerando PRs fragmentados (`#3`, `#6`, `#13`) que quebram isoladamente.

### 1.2. Pinagem por SHA nos 5 Workflows

| Workflow                              | Total de Actions | Pinadas por SHA (40 hex) |                                           Tags Mutáveis (Não Pinadas)                                           |   Conformidade   |
| ------------------------------------- | :--------------: | :----------------------: | :-------------------------------------------------------------------------------------------------------------: | :--------------: |
| `.github/workflows/ci.yml`            |        1         |            1             |                                                        0                                                        |      **OK**      |
| `.github/workflows/ci-reusable.yml`   |        9         |            9             |                                                        0                                                        |      **OK**      |
| `.github/workflows/security.yml`      |        14        |            14            |                                                        0                                                        |      **OK**      |
| `.github/workflows/release.yml`       |        4         |            4             |                                                        0                                                        |      **OK**      |
| `.github/workflows/demo-showcase.yml` |        4         |          **0**           | **4** (`checkout@v4`, `pnpm/action-setup@v4`, `setup-node@v4`, `upload-artifact@v4`) + sem bloco `permissions:` | **NÃO CONFORME** |

> **Total:** 28 de 32 referências `uses:` estão pinadas por SHA. A documentação em `docs/engineering/ci-cd/04-security-quality-gates.md` afirma "100% SHA pinning", o que diverge do estado real de `demo-showcase.yml`. Além disso, nos PRs `#5` e `#8`, o Dependabot atualizou o SHA para `v4.39.5`, mas preservou o comentário `# v3` obsoleto ao lado do SHA.

### 1.3. Permissões, Segredos e Segurança para PRs do Dependabot

- **Princípio do menor privilégio bem aplicado nos workflows:** `permissions: contents: read` no topo de `ci.yml`, `ci-reusable.yml`, `security.yml` e `release.yml`, elevando apenas `pull-requests: read` (semantic-pr), `security-events: write` (CodeQL/Trivy) e `contents: write` (publish-release somente em `refs/heads/main`).
- **Comportamento de segredos em PRs do Dependabot:** PRs abertos pelo Dependabot recebem `GITHUB_TOKEN` em modo restrito e **não** têm acesso a Actions Secrets normais (apenas Dependabot Secrets). Atualmente todos os checks de CI/Security usam apenas `GITHUB_TOKEN` + credenciais efêmeras hardcoded para testes locais (`ci_ephemeral_*`), o que funciona corretamente, mas **exige atenção** caso segredos externos sejam adicionados no futuro.
- **Lacunas críticas na configuração do repositório:**
  1. **Dependabot Security Alerts desabilitados** (`gh api .../dependabot/alerts` retornou `HTTP 403: Dependabot alerts are disabled for this repository`).
  2. **Ruleset `main` (`id: 29057067`) sem `required_status_checks`:** exige 1 aprovação manual, mas **não exige** que os checks `MeetStack CI` / `MeetStack Security` estejam verdes para liberar o merge.
  3. **Gate `dependency-audit` cobre apenas `--prod`:** as 10 vulnerabilidades em `devDependencies` (3 CRITICAL, 2 HIGH) passam despercebidas no CI.

### 1.4. Impacto no Processo Automatizado de Release (`scripts/release-semver.mjs`)

- **Classificação SemVer (`detectBumpFromCommits`):** Commits `chore(deps):`, `chore(ci):` e `chore(docker):` (sem `!` e sem `BREAKING CHANGE:`) retornam `null` em `detectBumpFromCommits` e **não disparam** release automático em `main` (`should_release=false`).
- **Classificação Fast-Path (`docs_only` em `ci-reusable.yml` e `security.yml`):** A regex `! echo "$PR_TITLE" | grep -Eq '^chore\((deps|docker|release|ci)\)'` garante que PRs do Dependabot **nunca** entrem no fast-path `docs_only`, forçando a suíte completa de CI e Security. **Fragilidade detectada pelo OpenCode:** arquivos `.github/**` não estão listados em `TOUCHES_RUNTIME`; devido ao operador `||` (`DOCS_PATHS_ONLY=true || LIGHTWEIGHT_COMMIT=true`), um PR alterando workflows com título `chore:` (sem escopo) ou `chore(actions):` poderia ativar `docs_only=true` e pular CodeQL, Trivy, `dependency-audit`, lint, typecheck, testes e build.
- **Ponto de atenção:** Se um commit de migração (ex.: Node 26 ou correção de vulnerabilidade) for mesclado com `fix(...)` ou `chore(deps)!:`, `release.yml` disparará automaticamente um release `v0.1.1` ou `v0.2.0` na `main`. Isso deve ser deliberado e coordenado na Fase 5.

---

## 2. Propostas de Melhoria (Sem Implementação na Fase 0)

|    #     | Área                                       | Proposta Concreta                                                                                                                                                                                                                                                                                       | Benefício                                                                            |
| :------: | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **G-01** | **Labels do Repositório**                  | Criar as labels `dependencies`, `security`, `ci`, `docker` no GitHub                                                                                                                                                                                                                                    | Restaura triagem e filtragem automática configurada no `dependabot.yml`              |
| **G-02** | **Agrupamento `github-actions`**           | Adicionar grupos em `.github/dependabot.yml`: `codeql-action` (`patterns: ["github/codeql-action*"]`), `docker-actions` (`patterns: ["docker/*"]`) e `github-core-actions` (`actions/*`, `pnpm/*`)                                                                                                      | Elimina falhas de mismatch do CodeQL e reduz saturação do `open-pull-requests-limit` |
| **G-03** | **Pinagem SHA Universal**                  | Pinar por commit SHA completo (40 hex) todas as 4 actions em `.github/workflows/demo-showcase.yml` + atualizar comentários `# vX.Y.Z`                                                                                                                                                                   | Fecha lacuna de supply-chain e garante consistência 100% nos 5 workflows             |
| **G-04** | **Política Node.js LTS & `engines`**       | Declarar `"engines": { "node": ">=26.0.0 <27.0.0", "pnpm": ">=10.34.9 <11.0.0" }` no `package.json` raiz, adicionar `.nvmrc` e configurar `ignore` no Dependabot para majors não-LTS (linhas ímpares de Node)                                                                                           | Elimina drift entre máquina local, CI e Dockerfiles                                  |
| **G-05** | **Ruleset `main` com Required Checks**     | Adicionar regra `required_status_checks` no ruleset `main` exigindo `Semantic PR Title (SemVer)`, `Format, Lint, Docs, i18n, Typecheck, Tests & Build`, `Docker Compose, Image Build & Smoke Tests`, `Dependency Audit`, `Secret Scanning (Gitleaks)`, `SAST (CodeQL)` e `Container Image Scan (Trivy)` | Impede merge acidental de PRs vermelhos mesmo com aprovação manual                   |
| **G-06** | **Dependabot Alerts & Auditoria Dev**      | Habilitar **Dependabot Security Alerts** no GitHub e adicionar step informativo/bloqueante de `pnpm audit --audit-level=critical` (incluindo `devDependencies`) em `security.yml`                                                                                                                       | Dá visibilidade contínua a CVEs críticos em ferramentas de build/teste               |
| **G-07** | **Step `upload-sarif` condicional**        | Em `security.yml:227`, condicionar `upload-sarif` à existência do arquivo `trivy-${{ matrix.target }}.sarif` (`hashFiles(...) != ''` ou `if: success()                                                                                                                                                  |                                                                                      | failure()` com check de arquivo) | Evita erro secundário enganoso (`Path does not exist`) quando o `docker build` falha antes do Trivy |
| **G-08** | **Overrides com Limite Superior**          | Restringir `pnpm.overrides` de `>=8.23.0` / `>=6.6.13` para `>=8.23.0 <9.0.0` / `>=6.6.13 <7.0.0`                                                                                                                                                                                                       | Evita salto acidental de major em futuras regenerações de lockfile                   |
| **G-09** | **Endurecimento do Fast-Path `docs_only`** | Incluir `.github/**` em `TOUCHES_RUNTIME`, remover o `\|\|` que permite título sobrescrever `DOCS_PATHS_ONLY=false`, e adicionar `permissions: contents: read` em `demo-showcase.yml`                                                                                                                   | Impede bypass acidental de CodeQL/Trivy/CI em alterações de workflow                 |
