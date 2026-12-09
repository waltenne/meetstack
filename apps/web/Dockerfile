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
COPY docs/published ./docs/published
COPY apps/web ./apps/web

# Install all workspace dependencies
RUN pnpm install --frozen-lockfile

# Build Web application and all its workspace dependencies
RUN pnpm exec turbo run build --filter=@meetstack/web...

# -------------------------------------------------------------
# Stage 2: Runtime stage (Nginx Alpine)
# -------------------------------------------------------------
FROM nginx:alpine AS runner

RUN apk upgrade --no-cache

# Copy custom Nginx configuration
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf

# Copy built SPA artifacts
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:80/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
