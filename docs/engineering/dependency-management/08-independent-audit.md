# 08 — Independent Audit

- **Data da Auditoria:** 2026-12-09
- **Fase Auditada:** Fase 0 — Discovery & Security Baseline (`docs/engineering/dependency-management/00` a `07`)
- **Commit Base Verificado:** `81da747` (`main` sincronizada com `origin/main`)
- **Auditor:** Auditor Independente de Arquitetura & QA (contexto isolado somente leitura)

---

## 1. Escopo, Metodologia e Reatribuição de Agente

### 1.1. Reatribuição Transparente da Tarefa 0.6

Originalmente, a Tarefa 0.6 (Auditoria Independente) estava atribuída ao agente **Claude (`Rover`)** via roteamento `freellm-fallback` (`effort: medium`), conforme registrado em `AGENTS.md §5.1` e `00-discovery-and-baseline.md`. Durante a execução, `Rover` sofreu **timeout (`exit 124`)** no gateway `freellm-fallback`. Seguindo o protocolo de resiliência multiagente, a revisão independente foi reatribuída integralmente a um **auditor independente em contexto isolado somente leitura**, sem histórico de edição prévia sobre os documentos `00`–`07`.

### 1.2. Metodologia de Verificação (Zero Confiança Cega)

Todos os 8 documentos em `docs/engineering/dependency-management/` (`00` a `07`) foram confrontados diretamente com os artefatos brutos do repositório e APIs ao vivo:

- Arquivos locais: `package.json` (raiz e 12 workspaces), `pnpm-lock.yaml`, `tsconfig.base.json` e `tsconfig.json` de todos os pacotes/módulos/apps, `eslint.config.js`, `turbo.json`, `playwright.config.ts`, `docker-compose.yml`, `Makefile`, `apps/api/Dockerfile`, `apps/web/Dockerfile`, `packages/realtime/src/envelope.ts`, `packages/core/src/index.ts`, `modules/live-presentations/src/presentation/PresentationCreateModal.tsx`, `scripts/release-semver.mjs`, `AGENTS.md`, `demo-pipeline/package.json` e os 5 arquivos em `.github/workflows/` + `.github/dependabot.yml`.
- Evidências executadas (somente leitura): `git status -u`, `git diff --stat`, `gh pr list/view/diff/checks`, `gh api` (ruleset `29057067`, `dependabot/alerts`, logs dos jobs falhos `#147861819175`, `#147866003637`, `#147866571143`, `#148264422885`, `#148264414754`), `gh label list`, `pnpm audit --json`, `pnpm audit --prod --json`, `pnpm why`, `pnpm test`, `make orchestration-test`, `make orchestration-status` e `pnpm exec prettier --check "docs/engineering/dependency-management/*.md"`.

---

## 2. Verificação Factual e Consistência entre Documentos

### 2.1. Fatos Independentemente Confirmados

| Afirmação nos Docs `00`–`07`                                                                      | Evidência Bruta Verificada                                                                                                                                                                                                                    |     Status     |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------: |
| Branch `main` em `81da747`, working tree limpa no código-fonte (`00`)                             | `git status -u` mostra apenas os 8 `.md` novos não rastreados; `git diff --stat` vazio                                                                                                                                                        | **CONFIRMADO** |
| 12 PRs abertos do Dependabot (`#3`–`#14`), 6 verdes / 6 vermelhos (`00`, `01`)                    | `gh pr list` e `gh pr checks` confirmam todos os 12 `MERGEABLE / BLOCKED / REVIEW_REQUIRED`, `labels: []`                                                                                                                                     | **CONFIRMADO** |
| Ruleset `main` (`29057067`) sem `required_status_checks`; Dependabot Alerts HTTP 403 (`00`, `07`) | `gh api repos/waltenne/meetstack/rulesets/29057067` (apenas `deletion`, `non_fast_forward`, `pull_request=1`); API de alertas retorna HTTP 403                                                                                                | **CONFIRMADO** |
| Labels do `.github/dependabot.yml` ausentes no GitHub (`07`)                                      | `gh label list` retorna apenas as 10 labels padrão; faltam `dependencies`, `security`, `ci`, `docker`                                                                                                                                         | **CONFIRMADO** |
| Causas raiz de falha em `#3`, `#6`, `#5`, `#8`, `#11`, `#14` (`01`, `02`)                         | Logs reais do CI confirmam: `corepack: not found` (exit 127) em `#3`/`#6`; mismatch CodeQL v3/v4 em `#5`/`#8`; `PresentationCreateModal.tsx(799,23): error TS2578` em `#11`; `packages/realtime/src/envelope.ts(1,28): error TS2591` em `#14` | **CONFIRMADO** |
| PR `#11` corrige `cross-spawn` e `minimatch` no lockfile (`02`)                                   | `gh pr diff 11` sobre `pnpm-lock.yaml` confirma `cross-spawn@7.0.6 → 7.1.2` e `minimatch@11.0.9 → 11.0.10`                                                                                                                                    | **CONFIRMADO** |
| `pnpm audit --prod` = 0; `ws@8.23.1` e `engine.io@6.6.13` via `pnpm.overrides` (`03`)             | `pnpm audit --prod --json` (0/372); `pnpm why` confirma versão única `ws@8.23.1` e `engine.io@6.6.13`                                                                                                                                         | **CONFIRMADO** |
| 10 advisories em `devDependencies` (3C, 2H, 4M, 1L) (`03`)                                        | `pnpm audit --json` lista exatamente os 10 IDs (`tinypool` x2, `cross-spawn` x3, `vitest` x1, `@vitest/mocker` x2, `esbuild` x1, `minimatch` x1)                                                                                              | **CONFIRMADO** |
| `demo-showcase.yml` sem SHA pinning (4 tags `@v4`) e sem `permissions:` (`07`)                    | Leitura direta de `.github/workflows/demo-showcase.yml` (linhas 43, 46, 49, 74) vs 28 actions pinadas nos demais 4 workflows                                                                                                                  | **CONFIRMADO** |
| Contagem de testes unitários e orquestração (`04`)                                                | `turbo-test.log` soma 52 passed / 5 skipped files (356 passed / 27 skipped tests) + `make orchestration-test` 38/38                                                                                                                           | **CONFIRMADO** |

### 2.2. Discrepâncias, Omissões e Imprecisões Detectadas

1. **FALHA ATUAL DE FORMATAÇÃO NOS PRÓPRIOS 8 DOCUMENTOS DA FASE 0 (Achado Grave de Processo):**
   - `04-quality-baseline.md` reportou `pnpm format:check` como `PASS` porque o comando foi executado **antes** da criação dos arquivos `00`–`07`.
   - Executado agora sobre os entregáveis, `pnpm exec prettier --check "docs/engineering/dependency-management/*.md"` **FALHA (exit 1)** em **todos os 8 arquivos** (`00` a `07`). Se forem submetidos ao git sem `pnpm format`, quebrarão o portão obrigatório `Format, Lint, Docs, i18n, Typecheck, Tests & Build` (`AGENTS.md §2`).
2. **Diagnóstico Incompleto do PR `#14` (TypeScript 6.0.3) nos Docs `01`, `02`, `05`:**
   - Os documentos tratam `TS2591` em `packages/realtime/src/envelope.ts` como a quebra conhecida de TS 6. Porém, o log real do job `147866571143` mostra que o Turborepo **abortou em `@meetstack/realtime#build`** após compilar apenas `@meetstack/contracts`.
   - `@meetstack/core`, `@meetstack/ui`, todos os 5 `modules/*`, `@meetstack/api` e `@meetstack/web` **nunca chegaram a ser compilados/typechecked sob TS 6.0.3**. Logo, há superfície de erro não medida (especialmente em `packages/core`, que também não declara `"types"` em `tsconfig.json` e importa `node:crypto`, `node:fs`, `node:net`, `node:tls`, `node:stream`, `node:url`).
3. **Omissão Completa do Subprojeto Isolado `demo-pipeline/` (Docs `00`–`07`):**
   - `demo-pipeline/` possui `package.json` e `pnpm-lock.yaml` próprios (fora de `pnpm-workspace.yaml`), fixados em `react@^18.3.1`, `@types/node@^22.13.4`, `typescript@^5.7.3` e `remotion@^4.0.250`, consumidos pelo workflow `.github/workflows/demo-showcase.yml`.
   - Nenhum dos 8 documentos inventariou `demo-pipeline/` nem apontou que `.github/dependabot.yml` ignora esse diretório.
4. **Brecha Adicional no Fast-Path `docs_only` Omitida em `07` (`G-09`):**
   - O `07` identificou corretamente que `.github/**` cai no ramo `*)` de `ci-reusable.yml` e `security.yml` (`TOUCHES_RUNTIME="false"`), permitindo bypass de CI/Security em PRs `chore: ...` (sem escopo permitido).
   - Entretanto, `G-09` propõe adicionar apenas `.github/**` a `TOUCHES_RUNTIME`, omitindo que **`scripts/**` (exceto `validate-docs`/`validate-readme-parity`), `Makefile`, `playwright.config.ts` e `vitest.config.*`** também caem em `*)` e continuariam expostos ao mesmo bypass pelo operador `|| LIGHTWEIGHT_COMMIT=true`.
5. **Imprecisões Numéricas e Descritivas Menores:**
   - **Workflows com `node-version: 22` (`00`, linha 21):** O doc afirma `"nos 5 workflows"`, porém `ci.yml` não declara `node-version`; apenas **4** workflows a declaram (`ci-reusable.yml`, `demo-showcase.yml`, `security.yml`, `release.yml` — sendo 5 ocorrências textuais ao todo pois `release.yml` declara duas vezes).
   - **Arquivos consumindo `lucide-react` (`01`, `02`, `05`):** Os docs citam `61 arquivos`, porém o código-fonte (`.ts`/`.tsx` fora de `dist/`) contém exatamente **60 arquivos** (`13` web, `1` crm, `21` live-interactions, `8` live-presentations, `4` live-raffle, `3` mascot-racer, `10` ui). Além disso, `01` omite que 5 dos 7 workspaces afetados no PR `#12` já estão em `^1.16.0` (`1.76.0` no lockfile), detalhe corrigido apenas em `02`.
   - **Contagem de workspaces com `vitest` (`03` linha 78 vs `02` linha 38):** `03` menciona `"todos os 11 workspaces"` quando o monorepo possui **12 pacotes + raiz (13 projetos)**: `root` e `apps/api` usam `4.1.12` (`^4.1.11`), `packages/ui` herda `4.1.12` da raiz (sem declarar `vitest`), `@meetstack/config` não possui testes, e **9** workspaces declaram `^3.0.5`/`^3.2.7` (resolvidos em `3.2.7`).
   - **Totais em `04` (linhas 50 e 59):** A conclusão afirma `"12 gates"`, mas a tabela lista **14 linhas** (13 `PASS` e 1 `FINDING`). E a explicação de skipped mistura 5 arquivos totalmente skipped no total do monorepo com 7 arquivos em `@meetstack/core` (5 parcialmente skipped + 2 totalmente skipped).

---

## 3. Contestação Independente da Matriz de Riscos (`05-risk-assessment.md`)

### 3.1. Lacuna Crítica: `pnpm test:e2e` Não Executado na Fase 0 (Risco Omitido)

- `AGENTS.md §2` define `pnpm test:e2e` (Portão #7, Playwright Chromium) como obrigatório, e `e2e/` contém **25 specs** (20 ativas no `playwright.config.ts`). Nenhum workflow do GitHub Actions (`ci-reusable.yml`, `security.yml`) executa `pnpm test:e2e` — o CI testa apenas endpoints `/health` via `curl`.
- Não executar `pnpm test:e2e` na Fase 0 impede comprovar que os 20 testes E2E passam atualmente no commit `81da747`. Tratar isso apenas como nota de rodapé em `04` **subestima o risco operacional**: se houver falha E2E pré-existente na `main`, ela será atribuída erroneamente aos PRs `#10`/`#11`/`#12` na Fase 2/3. Deve constar como risco explícito (**`ALTO`** para regressão silenciosa de UI/fluxos) e gate pré-Fase 2.

### 3.2. Contestação de `R-04`: `packages/realtime/src/envelope.ts` (`node:crypto`) vs `AGENTS.md §1.2`

- **Fato:** `packages/realtime/src/envelope.ts:1` importa `import { randomUUID } from "node:crypto";`. O pacote `@meetstack/realtime` exporta apenas `.` (sem `./server`) e consta nas `dependencies` de `modules/live-presentations` e `modules/live-raffle` (que também têm entrada de cliente).
- **Verificação no bundle real:** Grep em `apps/web/src/`, `packages/ui/src/`, `modules/*/src/presentation/`, `modules/*/src/index.ts` e no artefato compilado `apps/web/dist/assets/` confirma que **nem `apps/web` nem qualquer componente de frontend importa `@meetstack/realtime`** (o pacote só é importado hoje por `packages/realtime/test/realtime.test.ts`!). Portanto, não há vazamento ativo para o navegador no build atual — o risco imediato de quebra em runtime browser é **nulo hoje**, mas a dívida arquitetural é real.
- **Achado Oculto Mais Grave que o `R-04` Ignorou:** O pacote **`@meetstack/core`** (`packages/core/src/index.ts`) viola `AGENTS.md §1.2` de forma muito mais ampla: seu entrypoint padrão `.` reexporta `session-service.ts`, `orchestration/`, `features/` e `settings/`, que importam **`node:crypto` e `node:fs`**, apesar de o pacote já possuir `./server`.
- **Contraponto à mitigação proposta:** Em `packages/realtime/src/envelope.ts`, adicionar `"types": ["node"]` no `tsconfig.json` para silenciar `TS2591` **institucionalizaria um import Node-only em um pacote compartilhado browser/server**. A correção correta é usar **`globalThis.crypto.randomUUID()`** (suportado nativamente no Node 22+ e em todos os browsers modernos, removendo `node:crypto`), ou segregar `./server`. E conforme visto na Seção 2.2, o risco de esforço/quebra do PR `#14` está **subestimado** por falta de validação completa dos 11 pacotes restantes sob TS 6.

### 3.3. Contestação de `R-03` e `R-06`: Node 26 Active LTS vs Node 24 LTS

- Em dezembro/2026, Node 26 é **Active LTS** recente (~6 semanas, desde 28/10/2026; EOL 30/04/2029), Node 24 está em Maintenance LTS (EOL 30/04/2028) e Node 22 entra em EOL em **30/04/2027** (~4,5 meses).
- **Contestação:** A recomendação de ir direto para Node 26 na Fase 4 é estrategicamente defensável (evita migrar duas vezes em 16 meses), **mas a matriz `05` subestima o risco de compatibilidade em runtime de `R-03`/`R-06`**:
  - A suíte local foi validada em **Node `v24.15.0`** e o CI roda em **Node `v22.23.5`**. **Nenhum teste do MeetStack foi executado sob Node 26 até o momento.**
  - Além da remoção do `corepack` (`corepack: not found`), `apps/api/Dockerfile` usa `node:26-alpine` (nova base Alpine/musl/OpenSSL + `libreoffice` + `poppler-utils` + `pnpm --prod --legacy deploy`), e `apps/api/Dockerfile:40` ainda tenta remover `/usr/local/bin/corepack` (inócuo no `rm -rf`, mas legado).
  - Substituir `corepack enable` por `npm install -g pnpm@10.34.9` funciona, mas aumenta acoplamento ao registro npm durante o build Docker; exige verificação de integridade ou alternativa via binary oficial pinado.

### 3.4. Contestação de `R-10`: `pnpm.overrides` sem Limite Superior (`>=8.23.0`, `>=6.6.13`)

- **Verificado:** `package.json:42-45` define `ws: ">=8.23.0"` e `engine.io: ">=6.6.13"`; atualmente resolvidos em `ws@8.23.1` e `engine.io@6.6.13` (únicas versões no lockfile, com `socket.io@4.8.4` e `engine.io-client@6.6.8`).
- **Contestação:** Embora o nível `BAIXO` se justifique no snapshot atual, manter `>=` sem teto (`<9.0.0` / `<7.0.0`) é uma **bomba-relógio silenciosa**: caso `ws@9.0.0` ou `engine.io@7.0.0` seja lançado antes de `socket.io` atualizar seus peers, qualquer regeneração de lockfile pelo Dependabot promoverá uma major incompatível dentro de `socket.io@4.8.4` sem erro de compilação TypeScript. A restrição para `>=8.23.0 <9.0.0` e `>=6.6.13 <7.0.0` deve ser **obrigatória na Fase 2** (não opcional).

### 3.5. Avaliação de Subestimações e Superestimações Gerais na Matriz `05`

- **Superestimado em impacto imediato — `R-01` (`CRÍTICO`):** Corretíssimo priorizar a eliminação das 9/10 vulnerabilidades dev na Fase 2, porém o rótulo `CRÍTICO` superestima a explorabilidade prática no ambiente MeetStack (as 3 falhas de `cross-spawn` afetam batch files em **Windows**, enquanto CI e host operam em Linux; `tinypool`/`@vitest/mocker` exigem vetor de injeção em opções de worker/mock no runner de testes). Ainda assim, manter prioridade alta na Fase 2 é recomendável para zerar `CRITICAL`/`HIGH` em `pnpm audit`.
- **Superestimado em probabilidade de quebra de API — `R-07` (`lucide-react`):** Verificação estática contra `lucide-react@1.76.0` (já instalado nos outros 5 workspaces) confirmou **0 ícones ausentes** entre os 97 símbolos importados por `modules/crm` e `modules/live-interactions`, além de o PR `#12` já passar `typecheck`/`build` no CI. O risco remanescente é apenas visual/layout (`strokeWidth`/padding), mitigável via E2E.
- **Subestimado — `R-09` (Supply-chain & Fast-Path CI):** Deixar a correção da brecha de bypass em `detect-changes` e do `demo-showcase.yml` sem `permissions:` para a Fase 5 expõe todas as Fases 1–4 a bypass acidental em PRs de workflow/scripts.

---

## 4. Revisão Crítica das Recomendações por PR e Ordem do Roadmap (`06-execution-roadmap.md`)

A estrutura geral em **5 fases** faz sentido e minimiza conflitos de `pnpm-lock.yaml` e `security.yml`, **mas exige 5 ajustes técnicos obrigatórios** antes da execução:

1. **Fase 1 (`#7`, `#9`, `#4` com fix SHA, `#5`+`#8`+`upload-sarif`):**
   - **Concordo** com mesclar `#7` e `#9` primeiro, corrigir SHA em `demo-showcase.yml` no `#4` e consolidar `#5`+`#8`+`upload-sarif@v4.39.5` (removendo comentários `# v3` obsoletos).
   - **Contraponto / Antecipação Obrigatória:** Trazer da Fase 5 para a **Fase 1** as propostas **`G-07`** (condicionar `upload-sarif` do Trivy à existência do `.sarif` para eliminar falsos erros em builds quebrados) e **`G-09`** (incluir `.github/**`, `scripts/**`, `Makefile`, `playwright.config.ts` em `TOUCHES_RUNTIME` e remover o override `|| LIGHTWEIGHT_COMMIT=true` em `ci-reusable.yml` e `security.yml`), além de adicionar `permissions: contents: read` e pinar todas as 4 actions de `demo-showcase.yml`. Não faz sentido rodar 4 fases de mudanças com brecha aberta nos workflows.
2. **Fase 2 (`#11`, unificação `vitest@^4.1.12`, `#10`):**
   - **Concordo plenamente** com a prioridade de `#11` (correção pontual da linha 799 de `PresentationCreateModal.tsx`, eliminando `cross-spawn`/`minimatch`) antes de `#10`.
   - **Ajustes obrigatórios:** (a) Rodar **`pnpm test:e2e`** na `main` _antes_ da Fase 2 para criar a baseline E2E ausente; (b) na unificação de `vitest` (`3.2.7 → 4.1.12` em 9 workspaces), validar especificamente `modules/mascot-racer/vitest.config.ts` e mocks em `core`/`api`/`modules`; (c) aplicar o teto em **`pnpm.overrides`** (`>=8.23.0 <9.0.0` e `>=6.6.13 <7.0.0`) **junto com `#11`/`#10`**; (d) para `#10`, validar `make storage-smoke` + testes de integração com Postgres/Redis/RustFS ativos (já que `pnpm test` pula esses 27 testes offline).
3. **Fase 3 (`#12` `lucide-react` 1.88.0, `#14` `typescript` 6.0.3):**
   - `#12` é seguro (0 ícones faltantes verificados) e pode seguir antes de `#14`, com conferência visual/E2E.
   - Para `#14`, **rejeito a premissa implícita de que o escopo se resume a ajustar `"types"` em `tsconfig`**. Exige antes uma passagem exploratória com `turbo run typecheck --continue` sob TS 6.0.3 para mapear todos os erros hoje mascarados pelo abort em `@meetstack/realtime`, além de preferir `globalThis.crypto.randomUUID()` em `packages/realtime/src/envelope.ts` em vez de liberar `"types": ["node"]` nesse pacote.
4. **Fase 4 (`#3` + `#6` + `#13` — Node.js 26 Active LTS):**
   - **Concordo 100%** com o agrupamento atômico de `#3` + `#6` + `#13` + workflows + `engines` + `.nvmrc`. Mesclar qualquer um isolado quebra Docker (`corepack: not found`) ou gera drift de tipos.
   - **Condição adicional:** Como toda a suíte até aqui rodou apenas em Node 22/24, a aprovação da Fase 4 deve exigir execução integral de testes unitários, integração, Docker Compose, LibreOffice convert, Socket.IO e Playwright **dentro de Node 26 real**, e avaliar também o impacto em `demo-pipeline/`.
5. **Fase 5 (Governança & Homologação):**
   - Manter criação de labels, ativação do `required_status_checks` no ruleset `main`, habilitação de Dependabot Alerts, ajuste de `dependabot.yml` (incluindo grupos `github-actions`, política LTS e monitoramento ou exclusão consciente de `demo-pipeline/`), e decisão explícita sobre tag `v0.1.1` (lembrando que `scripts/release-semver.mjs` ignora commits `chore(...)`).

---

## 5. Conformidade com Diretrizes Obrigatórias da Fase 0

| Diretriz / Portão                                         | Verificação Independente                                                                                                                             |    Status    |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | :----------: |
| **Somente leitura em código-fonte, workflows e lockfile** | `git diff --stat` vazio; apenas `docs/engineering/dependency-management/00..07.md` criados                                                           | **CONFORME** |
| **Nenhum merge, push ou alteração remota no GitHub**      | Todos os 12 PRs `#3`–`#14` intactos; `HEAD` == `origin/main` (`81da747`)                                                                             | **CONFORME** |
| **Local-First (`AGENTS.md §1.4`)**                        | Suíte completa rodou sem exigir Docker/Postgres/Redis; 27 testes de infra fizeram skip esperado                                                      | **CONFORME** |
| **Separação Browser/Server (`AGENTS.md §1.2`)**           | Nenhum `node:*` encontrado no bundle `apps/web/dist/assets/`; **porém** dívida latente confirmada em `@meetstack/realtime` e `@meetstack/core` (`.`) | **PARCIAL**  |
| **Portões de Validação (`AGENTS.md §2`)**                 | Gates 1–6 passaram antes dos docs; **Gate 3 (`pnpm format:check`) FALHA nos 8 `.md` da Fase 0**; **Gate 7 (`pnpm test:e2e`) NÃO foi executado**      | **PENDENTE** |
| **Orquestração Multiagente (`AGENTS.md §5`)**             | 4 agentes ativos (`4/4 AVAILABLE`), `make orchestration-test` 38/38 PASS, reatribuição transparente após timeout de `Rover`                          | **CONFORME** |

---

## 6. Parecer Independente Final

**Veredito:** **`GO WITH RESERVATIONS`** (Aprovado com Ressalvas para autorizar a Fase 1).

A descoberta técnica, o diagnóstico dos logs reais de CI, o mapeamento de acoplamentos entre os 12 PRs e o sequenciamento macro das Fases 1 a 5 são tecnicamente consistentes e fundamentados em evidência. Não há justificativa para `NO-GO`, pois nenhuma alteração destrutiva foi feita e o plano protege corretamente a estabilidade de `main` e a política `FREE_ONLY`/Local-First. Contudo, a autorização para avançar à execução fica condicionada ao cumprimento objetivo das **5 ressalvas abaixo**:

1. **[Bloqueante antes de commitar a Fase 0]** Executar `pnpm format` sobre todos os arquivos em `docs/engineering/dependency-management/` (incluindo este `08-independent-audit.md`) e revalidar `pnpm format:check` + `node scripts/validate-docs.mjs` com exit code `0`. Registrar em `04-quality-baseline.md` que `pnpm test:e2e` não compôs a execução da Fase 0.
2. **[Bloqueante na Fase 1]** Antecipar da Fase 5 para a Fase 1 o endurecimento do fast-path `docs_only` (`G-09` ampliado para `.github/**`, `scripts/**`, `Makefile`, `playwright.config.ts`, removendo o override por `LIGHTWEIGHT_COMMIT`) e a condicional do `upload-sarif` (`G-07`), além da pinagem SHA e `permissions: contents: read` em `demo-showcase.yml`.
3. **[Bloqueante antes da Fase 2]** Executar `pnpm test:e2e` na `main` atual para estabelecer linha de base E2E comprovada antes de mesclar `#11`/`#10`/`#12`, e restringir `pnpm.overrides` para `ws: ">=8.23.0 <9.0.0"` e `engine.io: ">=6.6.13 <7.0.0"` durante a Fase 2.
4. **[Condição da Fase 3 (`#14`)]** Executar varredura completa com `turbo run typecheck --continue` sob TypeScript 6.0.3 antes do patch final, e preferir `globalThis.crypto.randomUUID()` em `packages/realtime/src/envelope.ts` (além de revisar `@meetstack/core` `.` vs `./server`) para manter estrita conformidade com `AGENTS.md §1.2`.
5. **[Condição da Fase 4 (`#3`+`#6`+`#13`)]** Homologar toda a suíte (unit, integration com Postgres/Redis/RustFS, `make storage-smoke`, LibreOffice convert, Socket.IO e Playwright E2E) executando efetivamente sobre **Node 26 Active LTS**, e definir cobertura/status de `demo-pipeline/` no plano de governança.
