# 03 — Security Baseline

- **Data da Auditoria:** 2026-12-09
- **Ferramentas Executadas:** `pnpm audit --json`, `pnpm audit --prod --json`, `pnpm why ws engine.io socket.io --recursive`, inspeção de `package.json` (`pnpm.overrides`), `gh api repos/waltenne/meetstack/dependabot/alerts` e logs de `MeetStack Security`.

---

## 1. Resumo Executivo de Vulnerabilidades

| Escopo                                                 | Critical | High  | Moderate |  Low  | Info  | Total  |
| ------------------------------------------------------ | :------: | :---: | :------: | :---: | :---: | :----: |
| **Produção (`pnpm audit --prod`)**                     |  **0**   | **0** |  **0**   | **0** | **0** | **0**  |
| **Completo (`pnpm audit` — inclui `devDependencies`)** |  **3**   | **2** |  **4**   | **1** | **0** | **10** |

> **Conclusão Principal:** O runtime de produção (`pnpm audit --prod`) está **limpo (0 vulnerabilidades)**. Entretanto, existem **10 advisories confirmados em `devDependencies`** (incluindo **3 CRITICAL** e **2 HIGH**) que não são detectados pelo gate atual de CI (`pnpm audit --prod --audit-level=high`), criando risco em ambientes de desenvolvimento e runners de CI.

---

## 2. Investigação Específica: `ws` e `engine.io` (Socket.IO)

Conforme exigido no escopo da Fase 0, foi feita verificação factual sem presunções sobre o status atual de `ws` e `engine.io`:

### Evidência de Resolução Atual (`pnpm why ws engine.io socket.io --recursive`)

```text
engine.io@6.6.13
└─┬ socket.io@4.8.4
  └── @meetstack/api@0.1.0 (dependencies)

socket.io@4.8.4
└── @meetstack/api@0.1.0 (dependencies)

ws@8.23.1
├─┬ engine.io@6.6.13
│ └─┬ socket.io@4.8.4
│   └── @meetstack/api@0.1.0 (dependencies)
├─┬ engine.io-client@6.6.8
│ └─┬ socket.io-client@4.8.4
│   ├── @meetstack/api@0.1.0 (devDependencies)
│   ├── @meetstack/module-live-interactions@0.1.0 (dependencies)
│   ├── @meetstack/module-live-presentations@0.1.0 (dependencies)
│   ├── @meetstack/module-live-raffle@0.1.0 (dependencies)
│   └── @meetstack/module-mascot-racer@0.1.0 (dependencies)
└─┬ socket.io-adapter@2.5.8
  └── socket.io@4.8.4 [deduped]
```

### Status Confirmado

| Pacote      | Override em `package.json` | Versão Instalada (Única) | Exposição em Produção                            | Status                                         |
| ----------- | -------------------------- | ------------------------ | ------------------------------------------------ | ---------------------------------------------- |
| `ws`        | `>=8.23.0`                 | **`8.23.1`**             | Server (`@meetstack/api`) e Client (`modules/*`) | **MITIGADO / CORRIGIDO** (0 advisories ativos) |
| `engine.io` | `>=6.6.13`                 | **`6.6.13`**             | Server (`@meetstack/api` via `socket.io@4.8.4`)  | **MITIGADO / CORRIGIDO** (0 advisories ativos) |

- **Ressalva de manutenção:** A mitigação depende atualmente de `pnpm.overrides` no `package.json` raiz. Deve ser preservada durante todas as fases e revalidada após qualquer atualização de lockfile (`PR #10`–`#14`).

---

## 3. Inventário Completo das 10 Vulnerabilidades Confirmadas (`devDependencies`)

|  #  |  Severidade  | Pacote           | Advisory / CVE                            | Faixa Vulnerável         | Versão Corrigida | Caminho Transitivo                                                              | Exposição Real                                                    |
| :-: | :----------: | ---------------- | ----------------------------------------- | ------------------------ | ---------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
|  1  | **CRITICAL** | `tinypool`       | `GHSA-5gmw-xhrv-c9v3` / `CVE-2026-104848` | `<=2.1.0`                | `>=2.1.1`        | `apps/web > vitest > tinypool`                                                  | Dev/CI test runner (Prototype Pollution → RCE em worker options)  |
|  2  | **CRITICAL** | `tinypool`       | `GHSA-85c8-ppgw-ccpr` / `CVE-2026-104849` | `<2.1.2`                 | `>=2.1.2`        | `apps/web > vitest > tinypool`                                                  | Dev/CI test runner (Prototype Pollution → RCE em `run()` options) |
|  3  | **CRITICAL** | `cross-spawn`    | `GHSA-ghv9-86vm-4v8m` / `CVE-2026-137199` | `>=7.0.0 <7.1.0`         | `>=7.1.0`        | `. > eslint > cross-spawn`                                                      | Dev/CI em Windows (Command injection em batch files)              |
|  4  |   **HIGH**   | `cross-spawn`    | `GHSA-m6qr-m48x-3xhh` / `CVE-2026-137198` | `>=7.0.4 <7.1.0`         | `>=7.1.0`        | `. > eslint > cross-spawn`                                                      | Dev/CI em Windows (Argument injection via backslashes)            |
|  5  |   **HIGH**   | `cross-spawn`    | `GHSA-w3gc-668g-rf8f` / `CVE-2026-137197` | `>=7.0.0 <7.1.1`         | `>=7.1.1`        | `. > eslint > cross-spawn`                                                      | Dev/CI em Windows (Command injection)                             |
|  6  | **MODERATE** | `vitest`         | `GHSA-82fw-gwwq-j7x9` / `CVE-2026-84373`  | `>=2.1.0 <4.1.11`        | `>=4.1.11`       | `apps/web > vitest`                                                             | Dev/CI test server (Path Traversal via `@vitest/mocker`)          |
|  7  | **MODERATE** | `@vitest/mocker` | `GHSA-82fw-gwwq-j7x9` / `CVE-2026-84373`  | `>=2.1.0 <4.1.11`        | `>=4.1.11`       | `apps/web > vitest > @vitest/mocker`                                            | Dev/CI test server (Path Traversal)                               |
|  8  | **MODERATE** | `@vitest/mocker` | `GHSA-qxg6-89mg-rqv8` / `CVE-2026-112949` | `>=2.1.0-beta.7 <4.1.12` | `>=4.1.12`       | `apps/web > vitest > @vitest/mocker`                                            | Dev/CI test server (Code injection via manual mock registration)  |
|  9  | **MODERATE** | `esbuild`        | `GHSA-67mh-4wv8-2f99`                     | `<=0.24.2`               | `>=0.25.0`       | `. > drizzle-kit > @esbuild-kit/esm-loader > @esbuild-kit/core-utils > esbuild` | Dev server local (CORS/any-website request to dev server)         |
| 10  |   **LOW**    | `minimatch`      | `GHSA-3924-r96c-gp9w` / `CVE-2026-141514` | `>=11.0.6 <=11.0.9`      | `>=11.0.10`      | `. > eslint > minimatch`                                                        | Dev/CI linter (Cache-key weighting bypass)                        |

---

## 4. Causa Raiz e Plano de Remediação Prioritário (Sem Executar na Fase 0)

1. **Fragmentação de `vitest` no monorepo (5 advisories: 2 CRITICAL + 3 MODERATE):**
   - `package.json` raiz e `apps/api/package.json` estão em `vitest@^4.1.11`, mas **9 workspaces** permanecem em `vitest@^3.0.5` (`apps/web`, `modules/live-presentations`, `modules/live-raffle`, `modules/mascot-racer`, `packages/contracts`, `packages/core`, `packages/realtime`) ou `vitest@^3.2.7` (`modules/crm`, `modules/live-interactions`).
   - **Ação recomendada (Fase 2):** Unificar `vitest` para `^4.1.12` (ou superior) em todos os 11 workspaces. Elimina os 2 CRITICAL de `tinypool` e os 3 MODERATE de `vitest`/`@vitest/mocker`.
2. **`cross-spawn` e `minimatch` via `eslint` (4 advisories: 1 CRITICAL + 2 HIGH + 1 LOW):**
   - **Ação recomendada (Fase 2):** Verificar se o bump de `eslint` (`10.15.0 → 10.16.0` no PR #11) atualiza `cross-spawn >= 7.1.1` e `minimatch >= 11.0.10`; caso contrário, aplicar `pnpm.overrides` temporário e auditado (`cross-spawn: ">=7.1.1"`, `minimatch: ">=11.0.10"`).
3. **`esbuild <= 0.24.2` via `drizzle-kit` (1 advisory MODERATE):**
   - Transitivo profundo via `@esbuild-kit/esm-loader`. Avaliar atualização de `drizzle-kit` na Fase 2; impacto restrito ao CLI local de migrations (não exposto em produção nem em dev server web).
4. **Habilitar Dependabot Security Alerts no GitHub:**
   - API confirmou que **Dependabot alerts estão desabilitados** no repositório (`HTTP 403`). Deve ser habilitado nas configurações de Code Security do repositório.
