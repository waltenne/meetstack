# 01 — Discovery & Baseline

- **Date:** 2026-12-24
- **Host:** Linux x86_64, Docker BuildKit enabled, `node:26-alpine`, `nginxinc/nginx-unprivileged:alpine`
- **Baseline Images (`main` / `v0.3.0`):**

| Image                    | Tag         | Unpacked Size | Role                                                  |
| :----------------------- | :---------- | ------------: | :---------------------------------------------------- |
| `meetstack-api`          | `latest`    |     `2.28 GB` | Fastify API + Slidev/PDF/PPTX conversion              |
| `meetstack-web`          | `latest`    |      `133 MB` | React SPA + Nginx reverse proxy                       |
| `postgres`               | `16-alpine` |      `435 MB` | Local PostgreSQL 16 (`local-db` profile)              |
| `redis`                  | `7-alpine`  |     `58.5 MB` | Local Redis 7 (`local-redis` profile)                 |
| `rustfs/rustfs`          | `1.0.7`     |      `502 MB` | Local S3-compatible storage (`local-storage` profile) |
| `cloudflare/cloudflared` | `2026.12.2` |     `99.4 MB` | Optional tunnel (`tunnel` profile)                    |

## Baseline Layer Breakdown

### `meetstack-api:latest` (`2.28 GB`)

- `node:26-alpine` base: `180 MB`
- `apk add curl poppler-utils unzip util-linux font-dejavu ca-certificates libreoffice-impress`: **`1.06 GB`**
- `COPY /app/deploy/ ./`: **`469 MB`** (`/app/node_modules`: `444.9 MB`, `/app/dist`: `1.0 MB`, `/app/src`: `456 KB`, `/app/test`: `408 KB`)

### `meetstack-web:latest` (`133 MB`)

- `nginxinc/nginx-unprivileged:alpine` base + dynamic modules (`njs`, `geoip`, `xslt`, `image-filter`): `~104 MB`
- `apk upgrade --no-cache`: `15.5 MB`
- `COPY /app/apps/web/dist/ /usr/share/nginx/html/`: `14.0 MB` (`assets/`: `10.2 MB`, `docs/`: `2.9 MB`)

## Live Runtime Footprint (Reference `meetstack-r1`)

- `meetstack-r1-api`: `78.9 MiB` RAM, `0.00%` idle CPU
- `meetstack-r1-web`: `10.61 MiB` RAM, `1.96%` CPU
- `meetstack-r1-postgres`: `26.67 MiB` RAM
- `meetstack-r1-redis`: `3.79 MiB` RAM
- `meetstack-r1-rustfs`: `79.33 MiB` RAM
