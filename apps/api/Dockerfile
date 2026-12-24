# syntax=docker/dockerfile:1

# -------------------------------------------------------------
# Stage 1: Build and production deployment
# -------------------------------------------------------------
FROM node:26-alpine AS builder

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

WORKDIR /app

RUN npm install -g pnpm@10.34.9

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json tsconfig.base.json ./
COPY packages ./packages
COPY modules ./modules
COPY apps/api ./apps/api

RUN --mount=type=cache,id=pnpm,target=/pnpm/store,sharing=locked \
    pnpm install --frozen-lockfile --store-dir=/pnpm/store

RUN pnpm exec turbo run build --filter=@meetstack/api...

RUN --mount=type=cache,id=pnpm,target=/pnpm/store,sharing=locked \
    pnpm --store-dir=/pnpm/store --filter=@meetstack/api --prod --legacy deploy /app/deploy && \
    test -s /app/deploy/dist/index.js && \
    rm -rf /app/deploy/src \
           /app/deploy/test \
           /app/deploy/Dockerfile \
           /app/deploy/tsconfig.json \
           /app/deploy/node_modules/.pnpm/mermaid@* \
           /app/deploy/node_modules/.pnpm/@mermaid-js+* \
           /app/deploy/node_modules/.pnpm/cytoscape* \
           /app/deploy/node_modules/.pnpm/elkjs@* \
           /app/deploy/node_modules/.pnpm/katex@* \
           /app/deploy/node_modules/.pnpm/three@* \
           /app/deploy/node_modules/.pnpm/@react-three+* \
           /app/deploy/node_modules/.pnpm/framer-motion@* \
           /app/deploy/node_modules/.pnpm/motion-dom@* \
           /app/deploy/node_modules/.pnpm/motion-utils@* \
           /app/deploy/node_modules/.pnpm/lucide-react@* \
           /app/deploy/node_modules/.pnpm/react@* \
           /app/deploy/node_modules/.pnpm/react-dom@* \
           /app/deploy/node_modules/.pnpm/typescript@* \
           /app/deploy/node_modules/.pnpm/@types+* \
           /app/deploy/node_modules/.pnpm/es-toolkit@* \
           /app/deploy/node_modules/.pnpm/lodash-es@* && \
    find /app/deploy/node_modules -type f \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.mts' -o -name '*.d.cts' \) -delete

# -------------------------------------------------------------
# Stage 2: Minimal production runtime
# -------------------------------------------------------------
FROM node:26-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3001 \
    HOST=0.0.0.0

# Presentation conversion only by default.
# Use libreoffice for the full suite.
ARG LIBREOFFICE_PACKAGE=libreoffice-impress
ARG MEETSTACK_BUILD_VERSION=""
ENV MEETSTACK_BUILD_VERSION=${MEETSTACK_BUILD_VERSION}
LABEL org.opencontainers.image.version="${MEETSTACK_BUILD_VERSION}"

# Preserve existing utilities for PPTX/PDF conversion and healthchecks,
# while stripping non-runtime GUI help/gallery/man/doc files and npm/corepack.
RUN apk upgrade --no-cache && \
    apk add --no-cache \
        curl \
        poppler-utils \
        unzip \
        util-linux \
        font-dejavu \
        ca-certificates \
        "$LIBREOFFICE_PACKAGE" \
        libreoffice-writer && \
    HOME=/tmp soffice --headless --version && \
    rm -rf /usr/local/lib/node_modules/npm \
           /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm \
           /usr/local/bin/npx \
           /usr/local/bin/corepack \
           /usr/share/doc \
           /usr/share/man \
           /usr/share/info

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 -G nodejs nodejs

COPY --from=builder --chown=nodejs:nodejs /app/deploy/ ./

RUN mkdir -p /app/feature-state && \
    chown nodejs:nodejs /app/feature-state

USER nodejs

EXPOSE 3001

HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3001/health || exit 1

CMD ["node", "dist/index.js"]
