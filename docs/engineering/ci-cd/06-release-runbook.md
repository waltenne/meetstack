# 06 — Runbook Operacional de Release

## 1. Fluxo Padrão de Release (Automático via Merge na `main`)

1. **Preparar branch de trabalho / release** (ex.: `release/v0.1.0` ou `feat/...`):
   - Verificar localmente:
     ```bash
     pnpm format:check
     pnpm lint
     node scripts/validate-docs.mjs
     node scripts/validate-i18n.mjs
     pnpm typecheck
     pnpm test
     make orchestration-test
     pnpm build
     ```
   - Conferir `package.json` (`"version"`) e `CHANGELOG.md` (`## [X.Y.Z]`).
   - Fazer dry-run do cálculo SemVer (não cria tag nem altera estado):
     ```bash
     node scripts/release-semver.mjs
     ```
2. **Abrir PR/MR contra `main`** com título em Conventional Commits (ex.: `feat: release v0.1.0 live engagement foundation`).
3. **Aguardar todos os status checks obrigatórios ficarem verdes** (`MeetStack CI` e `MeetStack Security`).
4. **Executar Squash Merge na `main`**.
5. **Acompanhar o workflow `Release` (`.github/workflows/release.yml`):**
   - `verify-branch` confirma `refs/heads/main`.
   - `ci-gate` revalida todos os quality gates no `GITHUB_SHA` exato do merge.
   - `publish-release` executa `scripts/release-semver.mjs`, valida que `HEAD === GITHUB_SHA` e cria a tag `vX.Y.Z` + GitHub Release.

## 2. Release Manual (`workflow_dispatch`)

Use apenas em caso de recuperação operacional ou promoção explícita (ex.: promoção de `0.x` para `1.0.0`):

1. No GitHub, acesse **Actions → Release → Run workflow**.
2. Selecione obrigatoriamente a branch **`main`** (qualquer outra branch falha imediatamente em `verify-branch`).
3. Opcionalmente informe `version` (`X.Y.Z` estritamente maior que a última tag estável).
4. O workflow executa **os mesmos quality gates obrigatórios** (`ci-gate`) antes de publicar.

## 3. Recuperação de Falhas Parciais e Idempotência

- **Falha no `ci-gate`:** nenhuma tag ou release é criada. Corrija via novo PR para `main`.
- **Reexecução sobre commit já publicado:** `scripts/release-semver.mjs` e o passo de criação de release detectam que a tag já aponta para o mesmo `GITHUB_SHA` e encerram com sucesso (`idempotent=true`) sem duplicar nem falhar.
- **Tag criada sem GitHub Release (falha parcial rara):** como `gh release create` cria tag e release atomicamente via API do GitHub, se uma tag órfã existir no mesmo `GITHUB_SHA`, crie a release manualmente com `gh release create vX.Y.Z --target <SHA> --notes-file ...` após confirmar integridade do SHA.
- **Rollback de release:** **nunca** apague ou mova uma tag pública já consumida (`git push --force`). Publique uma nova versão patch (`vX.Y.(Z+1)`) com `revert:` / `fix:`.
