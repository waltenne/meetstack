# 00 — Repository Discovery & Baseline

- **Data da Auditoria:** 2026-12-09
- **Fase:** Fase 0 — Discovery & Security Baseline (Somente leitura sobre código-fonte)
- **Repositório:** `https://github.com/waltenne/meetstack`
- **Orquestrador:** Antigravity (`#a578` / `Strut`) com delegação para Codex (`Nickel`), OpenCode (`Bit` — `opencode/hy4-flash-free`) e revisão independente por Claude (`Rover`).

---

## 1. Estado do Repositório Local e Remoto

| Item                            | Valor Verificado                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Branch atual**                | `main` (`main...origin/main`)                                                                                        |
| **HEAD local**                  | `81da747` — `docs(readme): integrate official YouTube videos and untrack generated MP4s`                             |
| **HEAD remoto (`origin/main`)** | `81da747` (100% sincronizado, 0 commits ahead / 0 behind)                                                            |
| **Working tree**                | Limpa antes da geração desta documentação (0 arquivos modificados ou não rastreados)                                 |
| **Última tag estável**          | `v0.1.0`                                                                                                             |
| **Versão `package.json` raiz**  | `0.1.0` (`packageManager: pnpm@10.34.9`)                                                                             |
| **Runtime local verificado**    | Node.js `v24.15.0` / pnpm `10.34.9`                                                                                  |
| **Runtime CI / Dockerfiles**    | Node.js `22` (`node:22-alpine` em `apps/api/Dockerfile` e `apps/web/Dockerfile`; `node-version: 22` nos 5 workflows) |
| **Campo `engines` no monorepo** | Ausente em todos os `package.json`                                                                                   |

### Histórico Recente em `main`

```text
81da747 docs(readme): integrate official YouTube videos and untrack generated MP4s
6128472 docs(readme): restructure bilingual README and add automated demo pipeline
af4f5ac Merge pull request #2 from waltenne/release/v0.1.0
```

---

## 2. Governança de Branch e Proteção (`main`)

- **Classic Branch Protection API:** `404 Not Found` (não utilizada).
- **GitHub Ruleset ativo:** `main` (ID `29057067`, enforcement `active`, target `~DEFAULT_BRANCH`):
  - `deletion`: bloqueado.
  - `non_fast_forward`: bloqueado.
  - `pull_request`:
    - `required_approving_review_count`: `1`
    - `dismiss_stale_reviews_on_push`: `false`
    - `require_code_owner_review`: `false`
    - `require_last_push_approval`: `false`
    - `required_review_thread_resolution`: `false`
    - `require_extra_approval_for_unattributed_changes`: `true`
    - `allowed_merge_methods`: `["merge", "squash", "rebase"]`
  - **Achado crítico de governança:** Não há regra `required_status_checks` configurada no ruleset `main`, permitindo merge teórico mesmo com checks de CI/Security falhando caso haja aprovação manual.
- **GitHub Dependabot Alerts API:** `403 Forbidden` — `"Dependabot alerts are disabled for this repository."` (alerta de governança registrado em `07-dependabot-governance-proposal.md`).

---

## 3. Confirmação dos Pull Requests Abertos

Consulta via `gh pr list --state open` confirmou **12 PRs abertos**, todos criados por `app/dependabot` contra `main`:

- **Confirmados (12/12):** `#3`, `#4`, `#5`, `#6`, `#7`, `#8`, `#9`, `#10`, `#11`, `#12`, `#13`, `#14`.
- **Mergeabilidade Git atual:** Todos os 12 reportam `mergeable=MERGEABLE`, `mergeStateStatus=BLOCKED`, `reviewDecision=REVIEW_REQUIRED` (nenhum conflito de merge contra `main` no momento).
- **Status de CI/Security:**
  - **6 PRs com 100% dos checks verdes:** `#4`, `#7`, `#9`, `#10`, `#12`, `#13`.
  - **6 PRs com falhas reais em CI/Security:** `#3`, `#5`, `#6`, `#8`, `#11`, `#14`.

---

## 4. Mapa de Relações, Acoplamentos e Conflitos Potenciais entre PRs

| Grupo / Eixo                                   | PRs Envolvidos                       | Tipo de Relação                       | Impacto no Merge Sequencial                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------- | ------------------------------------ | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CodeQL Action v4**                           | `#5`, `#8` (+ `upload-sarif` sem PR) | **Acoplamento rígido (quebra mútua)** | `#5` atualiza apenas `init` e `#8` apenas `analyze`; ambos falham isoladamente por `version mismatch (3.39.5 vs 4.39.5)`. Ademais, `security.yml:228` mantém `upload-sarif` em v3 (descontinuado em dez/2026). Devem ser agrupados em um único PR cobrindo `init`, `analyze` e `upload-sarif`.                                                                         |
| **Workflow `security.yml`**                    | `#4`, `#5`, `#7`, `#8`, `#9`         | **Contenção de arquivo**              | Todos alteram `.github/workflows/security.yml`. `#4` e `#7` também alteram `ci-reusable.yml`. Exigem rebase sequencial ou agrupamento controlado.                                                                                                                                                                                                                      |
| **Lockfile `pnpm-lock.yaml` & `package.json`** | `#10`, `#11`, `#12`, `#13`, `#14`    | **Conflito inevitável de lockfile**   | Todos modificam `pnpm-lock.yaml` e múltiplos `package.json` do monorepo (`package.json`, `apps/web`, `packages/ui`, `modules/*`). Cada merge exige rebase e regeneração determinística do lockfile.                                                                                                                                                                    |
| **Node.js Runtime 22 → 26**                    | `#3`, `#6`, `#13`                    | **Acoplamento de runtime & tipos**    | `#3` (`apps/api/Dockerfile`) e `#6` (`apps/web/Dockerfile`) falham imediatamente com `corepack: not found` em `node:26-alpine` (exit 127). `#13` (`@types/node` 22 → 26) desalinha tipos do runtime CI/Docker (`Node 22`). Devem seguir política unificada de Node.js LTS (migrar para Node 24 LTS ou resolver remoção do `corepack` antes de qualquer salto para 26). |
| **TypeScript 6 + `@types/react` / ESLint**     | `#11`, `#14`                         | **Acoplamento de compilador/tipos**   | `#11` falha em `PresentationCreateModal.tsx:799` (`TS2578: Unused '@ts-expect-error'`). `#14` (TS 6.0.3) falha em `packages/realtime/src/envelope.ts:1` (`TS2591: Cannot find name 'node:crypto'`) pela mudança de default de `types` no TS 6.                                                                                                                         |

---

## 5. Status da Orquestração Multiagente

Verificação via `make orchestration-status` e `make agents-check`:

| Agente          | Identidade                                     | Status      | Papel na Fase 0                                                                                                   |
| --------------- | ---------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------- |
| **Antigravity** | `#a578` / `Strut`                              | `AVAILABLE` | Orquestração geral, Discovery, Security Baseline, Quality Baseline e consolidação dos entregáveis                 |
| **Codex**       | `Nickel`                                       | `AVAILABLE` | Análise técnica de dependências, runtime Node.js, Dockerfiles e compatibilidade (`#3`, `#6`, `#10`–`#14`)         |
| **Claude**      | `Rover` (`freellm-fallback / medium`)          | `AVAILABLE` | Auditoria independente (`08-independent-audit.md`) e contestação de riscos/recomendações                          |
| **OpenCode**    | `Bit` (`opencode/hy4-flash-free`, `FREE_ONLY`) | `AVAILABLE` | Auditoria de CI/CD, GitHub Actions, `.github/dependabot.yml` e impacto em releases (`#4`, `#5`, `#7`, `#8`, `#9`) |
