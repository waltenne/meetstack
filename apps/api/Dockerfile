# -------------------------------------------------------------
# Stage 1: Build stage
# -------------------------------------------------------------
FROM node:26-alpine AS builder

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@10.34.9

WORKDIR /app

# Copy dependency specifications
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json tsconfig.base.json ./
COPY packages ./packages
COPY modules ./modules
COPY apps/api ./apps/api

# Install workspace dependencies with cache mount
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# Build API application and all its workspace dependencies, then create standalone prod deploy
RUN pnpm exec turbo run build --filter=@meetstack/api... && \
    pnpm --filter=@meetstack/api --prod --legacy deploy /app/deploy

# -------------------------------------------------------------
# Stage 2: Runtime stage
# -------------------------------------------------------------
FROM node:26-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001
ENV HOST=0.0.0.0

# Install runtime utilities, health check and document conversion dependencies,
# and remove unused global npm/corepack packages to minimize attack surface
RUN apk upgrade --no-cache && \
    apk add --no-cache curl poppler-utils unzip util-linux font-dejavu ca-certificates libreoffice && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

# Create unprivileged runtime user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 -G nodejs nodejs

# Copy standalone production bundle from builder
COPY --from=builder --chown=nodejs:nodejs /app/deploy ./

USER nodejs

EXPOSE 3001

HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3001/health || exit 1

CMD ["node", "dist/index.js"]
