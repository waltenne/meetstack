# 03 — Optimization Strategy (Phases 2–5)

## Phase 2 — API Image (`apps/api/Dockerfile`)

1. Preserved multi-stage build (`node:26-alpine` builder → `node:26-alpine` non-root `nodejs` runner).
2. Added deterministic post-`pnpm deploy` pruning of browser-only and build-only packages (`mermaid`, `@mermaid-js/*`, `cytoscape*`, `elkjs`, `katex`, `three`, `@react-three/*`, `framer-motion`, `motion-dom`, `lucide-react`, `react`, `react-dom`, `typescript`, `@types/*`, `es-toolkit`, `lodash-es`), plus `/app/src`, `/app/test`, `Dockerfile`, `tsconfig.json`, and `*.map`/`*.d.ts` files.
3. Preserved `libreoffice-impress`, `poppler-utils`, `unzip`, `util-linux`, `font-dejavu`, `ca-certificates`, and `curl` (including LibreOffice UNO directories — verified that deleting `/usr/lib/libreoffice/share/*` breaks headless UNO bootstrap).
4. Removed `/usr/share/doc`, `/usr/share/man`, `/usr/share/info`, `npm`, and `corepack`.

## Phase 3 — Web Image (`apps/web/Dockerfile`)

1. Switched runtime base from `nginxinc/nginx-unprivileged:alpine` to **`nginxinc/nginx-unprivileged:alpine-slim`**, eliminating unused `njs`, `geoip`, `xslt`, and `image-filter` modules while keeping non-root `uid=101(nginx)`, `gzip`, SPA routing, and WebSocket proxy intact.
2. Changed `ARG STRIP_SOURCEMAPS=true` as the production default (`0` `.map` files in `/usr/share/nginx/html`).
3. Preserved all static assets, public docs, and i18n bundles (`13.4 MB` total in `/usr/share/nginx/html`) with zero external CDN dependencies.

## Phase 4 — Build Context & BuildKit (`.dockerignore`)

1. Added `docs/roadmap`, `.vscode`, `.idea`, and `*.tgz` to `.dockerignore`, keeping `docs/published`, `docs/releases/releases-manifest.json`, and `scripts/build-docs-index.mjs` intact for reproducible builds.
2. Preserved BuildKit `--mount=type=cache` for pnpm stores (`5.34 MB` web context, `758 KB` API context, `0.1s` transfer).

## Phase 5 — Infrastructure Footprint

- Preserved all homologated infrastructure images and profiles (`local-db`: `postgres:16-alpine`, `local-redis`: `redis:7-alpine`, `local-storage`: `rustfs/rustfs:1.0.7`, `tunnel`: `cloudflare/cloudflared:2026.12.2`).
- Confirmed compose profiles start only requested services in local, hybrid, dev, prod, and R1/R5 topologies.
