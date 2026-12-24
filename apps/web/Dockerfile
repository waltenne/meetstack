# syntax=docker/dockerfile:1

# -------------------------------------------------------------
# Stage 1: Build
# -------------------------------------------------------------
FROM node:26-alpine AS builder

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

WORKDIR /app

RUN npm install -g pnpm@10.34.9

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json tsconfig.base.json ./
COPY packages ./packages
COPY modules ./modules
COPY docs/published ./docs/published
COPY docs/releases/releases-manifest.json ./docs/releases/releases-manifest.json
COPY scripts/build-docs-index.mjs ./scripts/build-docs-index.mjs
COPY apps/web ./apps/web

ARG MEETSTACK_BUILD_VERSION=""
ENV MEETSTACK_BUILD_VERSION=${MEETSTACK_BUILD_VERSION}

# Reuse downloaded dependencies across builds
RUN --mount=type=cache,id=meetstack-web-pnpm,target=/pnpm/store,sharing=locked \
    pnpm install --frozen-lockfile --store-dir=/pnpm/store

# Build and validate SPA artifacts
RUN pnpm exec turbo run build --filter=@meetstack/web... && \
    test -s /app/apps/web/dist/index.html

# Strip production source maps by default (override with STRIP_SOURCEMAPS=false for debugging)
ARG STRIP_SOURCEMAPS=true

RUN if [ "$STRIP_SOURCEMAPS" = "true" ]; then \
      find /app/apps/web/dist -type f \
        \( -name '*.js.map' -o -name '*.mjs.map' -o -name '*.css.map' \) \
        -delete; \
    fi

# -------------------------------------------------------------
# Stage 2: Minimal Runtime (Nginx Alpine Slim, non-root)
# -------------------------------------------------------------
FROM nginxinc/nginx-unprivileged:alpine-slim AS runner

USER root

ARG MEETSTACK_BUILD_VERSION=""
LABEL org.opencontainers.image.version="${MEETSTACK_BUILD_VERSION}"

RUN apk upgrade --no-cache && \
    rm -rf /usr/share/nginx/html/*

# Copy custom Nginx configuration
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf

# Copy only production artifacts
COPY --from=builder --chown=nginx:nginx \
    /app/apps/web/dist/ /usr/share/nginx/html/

USER nginx

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8080/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
