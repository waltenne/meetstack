# 06 — Regression & Compatibility Verification

- **API Boot & Module Graph (`meetstack-api:opt`):** Verified `node dist/index.js` starts cleanly in `NODE_ENV=production` (`IMPORT_OK`, listening on `0.0.0.0:3001`, zero missing module errors after pruning 361.2 MB of browser-only packages).
- **LibreOffice Headless Runtime (Exit 134 Root-Caused & Fixed):**
  - Confirmed `meetstack-api:latest` (`v0.3.0`) also failed with `com::sun::star::uno::RuntimeException` (exit 134) because Alpine 3.23's `libreoffice-impress` alone lacks UNO components provided by `libreoffice-writer`.
  - Added `libreoffice-writer` + build-time `HOME=/tmp soffice --headless --version` gate in `apps/api/Dockerfile`.
  - Verified as non-root `uid=1001(nodejs)`: `LibreOffice 25.8.7.3 580(Build:3)` (`EXIT=0`), **2 concurrent headless PDF conversions** with isolated `-env:UserInstallation` profiles succeeded (`pdfinfo`: `Pages: 1`, `PDF version: 1.7`, `24028` / `24047` bytes).
- **Dependency & Symlink Audit:** Verified `0` broken top-level symlinks in `/app/node_modules` (`83.7 MB`), and `node dist/index.js` boots cleanly (`IMPORT_OK`).
- **Operational Tooling:** Confirmed `make db-migrate`, `scripts/backup.ts`, `scripts/backup-verify.ts`, and `scripts/restore.ts` execute on the host via `pnpm exec tsx` / `docker exec postgres` and do not depend on `npm`/`corepack` inside the API container.
- **Documentation & Workflow Gates:** `pnpm format:check`, `validate-docs`, `validate-i18n`, `validate-workflow` verified on `perf/docker-image-optimization`.
- **Compatibility Preserved:** Drizzle migrations, PostgreSQL, Redis, RustFS, Socket.IO (100-VU certified), IAM/RBAC, Slidev runtime isolation, PDF/PPTX conversion, and all engagement modules remain unchanged at the application layer.
