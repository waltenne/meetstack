# 04 — Security & Supply Chain Assessment

- **Non-Root Execution:** Preserved in both images (`uid=1001(nodejs)` in `meetstack-api:opt`, `uid=101(nginx)` in `meetstack-web:opt`).
- **Reduced Attack Surface:**
  - Removed 16+ browser-only/build-only packages (`mermaid`, `three`, `lucide-react`, `typescript`, `react`, `react-dom`, `cytoscape`, `elkjs`, `katex`, `framer-motion`, etc.) from `meetstack-api` (`−361.2 MB` / `−81.2%` of `/app/node_modules`).
  - Removed unused dynamic Nginx modules (`njs`, `geoip`, `xslt`, `image-filter`) from `meetstack-web` via `nginxinc/nginx-unprivileged:alpine-slim`.
  - Defaulted `STRIP_SOURCEMAPS=true` in `apps/web/Dockerfile` (`0` `.map` files in production image).
  - Removed `npm`, `npx`, `corepack`, `/usr/share/doc`, `/usr/share/man`, `/usr/share/info` from `meetstack-api`.
- **Secrets & Build Args:** Zero secrets passed via `ARG` or baked into layers; `.dockerignore` excludes `.env`, `.env.*` (except `.env.example`), `.git`, `backups`, and temporary artifacts.
- **Healthchecks & TLS:** Preserved `curl -f http://localhost:3001/health`, `wget -q --spider http://127.0.0.1:8080/`, and `ca-certificates`.
- **Scanners:** Preserved full compatibility with Gitleaks, Trivy (`CRITICAL,HIGH`), CodeQL, and `pnpm audit --audit-level=high`.
