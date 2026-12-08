# 03 — Política de Versionamento e Releases

## 1. Avaliação: Release Please vs. Implementação Própria (`scripts/release-semver.mjs`)

| Critério                                                           | Release Please                                                | Implementação Própria (`scripts/release-semver.mjs`)                 |
| ------------------------------------------------------------------ | ------------------------------------------------------------- | -------------------------------------------------------------------- |
| Fluxo desejado (`commit → PR → merge main → release direta`)       | Exige um segundo "Release PR" intermediário para cada release | Publica diretamente após merge na `main` (e gate de CI verde)        |
| Dependência de tokens externos / PAT para acionar CI em Release PR | Requer PAT ou GitHub App para que o Release PR dispare CI     | Usa exclusivamente `GITHUB_TOKEN` nativo                             |
| Controle da política `0.x` e validação anti-regressão              | Configurável via JSON, mas acoplado ao ciclo de manifest      | Regras explícitas, auditáveis e cobertas por testes unitários Vitest |
| **Decisão**                                                        | **Descartado para `v0.1.0`**                                  | **Adotado** — menor fricção, zero tokens externos, 100% testado      |

## 2. Regras de Versionamento Semântico (SemVer 2.0.0)

1. **Formato de tag:** `vMAJOR.MINOR.PATCH` (ex.: `v0.1.0`).
2. **Release inicial:** quando não existe nenhuma tag estável `vX.Y.Z`, o motor usa a versão de `package.json` (`0.1.0` → `v0.1.0`).
3. **Política de Breaking Changes na série `0.x`:**
   - Durante a série `0.x`, a API pública ainda está em amadurecimento (SemVer 2.0.0 §4).
   - Commits com `BREAKING CHANGE:` ou `!:` (ex.: `feat!:`) incrementam **MINOR** (`0.1.0` → `0.2.0`), e **nunca** promovem automaticamente para `1.0.0`.
   - A promoção para `1.0.0` ocorre exclusivamente por decisão explícita de mantenedores (atualizando `package.json` para `1.0.0` ou via `workflow_dispatch` na `main`).
4. **A partir da série `1.x` (`major >= 1`):**
   - `BREAKING CHANGE:` ou `!:` → incremento **MAJOR**.
   - `feat:` → incremento **MINOR**.
   - `fix:`, `perf:`, `refactor:`, `revert:` → incremento **PATCH**.
   - `docs:`, `chore:`, `ci:`, `test:`, `style:`, `build:` → não geram release automaticamente.
5. **Proteção com pré-releases:** tags de pré-release (ex.: `v0.2.0-rc.1`) são ignoradas ao calcular a baseline estável, evitando geração de versões malformadas.
6. **Bloqueio de regressão e conflito:**
   - Qualquer versão manual ou `package.json` menor que a última tag estável é rejeitada com código de erro não-zero (`REGRESSIVE_PACKAGE_VERSION` / `REGRESSIVE_EXPLICIT_VERSION`).
   - Qualquer tag existente apontando para outro SHA falha imediatamente (`TAG_ALREADY_EXISTS`).
7. **Idempotência:** reexecuções sobre o mesmo `GITHUB_SHA` já marcado com a tag alvo encerram com sucesso (`should_release=false`, `idempotent=true`) sem erro nem duplicação.
8. **Consistência com `CHANGELOG.md`:** se existir seção `## [X.Y.Z]` no `CHANGELOG.md`, suas notas são usadas na GitHub Release; caso contrário, o GitHub gera automaticamente as notas dos PRs/commits (`--generate-notes`).
