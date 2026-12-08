.DEFAULT_GOAL := help

# ==============================================================================
# MeetStack Event OS — Automation & Orchestration Makefile
# ==============================================================================

SHELL := /bin/bash
.PHONY: help install dev lint format format-check typecheck test test-integration test-e2e build check \
        db-generate db-migrate docker-build docker-up docker-down docker-logs docker-smoke \
        docker-clean-volumes infra-up infra-down infra-restart infra-status infra-check storage-smoke \
        tunnel-up tunnel-down tunnel-restart tunnel-logs tunnel-status tunnel-url \
        agents-status agents-list agents-check agents-recover orchestration-test

# Colors for terminal output
COLOR_RESET   := \033[0m
COLOR_INFO    := \033[36m
COLOR_SUCCESS := \033[32m
COLOR_WARNING := \033[33m
COLOR_DANGER  := \033[31m

help: ## Show this help message
	@echo -e "$(COLOR_INFO)MeetStack — Event Operating System$(COLOR_RESET)"
	@echo -e "Usage: make [target]"
	@echo ""
	@echo "Available targets:"
	@awk 'BEGIN {FS = ":.*?## "} /^[a-zA-Z_-]+:.*?## / {printf "  $(COLOR_SUCCESS)%-18s$(COLOR_RESET) %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# ------------------------------------------------------------------------------
# Development & Quality
# ------------------------------------------------------------------------------

install: ## Install workspace dependencies with pnpm
	@echo -e "$(COLOR_INFO)[MeetStack] Installing dependencies...$(COLOR_RESET)"
	pnpm install

dev: ## Start all development servers (web + api)
	@echo -e "$(COLOR_INFO)[MeetStack] Starting development servers...$(COLOR_RESET)"
	pnpm dev

lint: ## Run ESLint across all workspaces
	@echo -e "$(COLOR_INFO)[MeetStack] Running linter...$(COLOR_RESET)"
	pnpm lint

format: ## Format codebase with Prettier
	@echo -e "$(COLOR_INFO)[MeetStack] Formatting codebase...$(COLOR_RESET)"
	pnpm format

format-check: ## Check code formatting without writing changes
	@echo -e "$(COLOR_INFO)[MeetStack] Checking code formatting...$(COLOR_RESET)"
	pnpm format:check

typecheck: ## Run TypeScript type checking across all workspaces
	@echo -e "$(COLOR_INFO)[MeetStack] Running typecheck...$(COLOR_RESET)"
	pnpm typecheck

test: ## Run unit tests in all packages and apps
	@echo -e "$(COLOR_INFO)[MeetStack] Running unit tests...$(COLOR_RESET)"
	pnpm test

test-integration: ## Run database & cache integration tests
	@echo -e "$(COLOR_INFO)[MeetStack] Running integration tests...$(COLOR_RESET)"
	pnpm --filter @meetstack/core test:integration || pnpm --filter @meetstack/core test

test-e2e: ## Run Playwright end-to-end tests
	@echo -e "$(COLOR_INFO)[MeetStack] Running E2E tests...$(COLOR_RESET)"
	pnpm test:e2e

build: ## Build all packages and applications for production
	@echo -e "$(COLOR_INFO)[MeetStack] Building all packages and apps...$(COLOR_RESET)"
	pnpm build

check: format-check lint typecheck test ## Run complete verification gate (format, lint, typecheck, test)
	@echo -e "$(COLOR_SUCCESS)[MeetStack] All quality gates passed successfully!$(COLOR_RESET)"

# ------------------------------------------------------------------------------
# Database & Migrations
# ------------------------------------------------------------------------------

db-generate: ## Generate Drizzle database migrations from schema
	@echo -e "$(COLOR_INFO)[MeetStack] Generating database migrations...$(COLOR_RESET)"
	pnpm --filter @meetstack/core db:generate

db-migrate: ## Apply pending database migrations to PostgreSQL
	@echo -e "$(COLOR_INFO)[MeetStack] Applying database migrations...$(COLOR_RESET)"
	pnpm --filter @meetstack/core db:migrate

# ------------------------------------------------------------------------------
# Backup, Verification & Disaster Recovery
# ------------------------------------------------------------------------------

backup: ## Create consistent cryptographic backup of PostgreSQL and Object Storage
	@echo -e "$(COLOR_INFO)[MeetStack] Executing automated backup routine...$(COLOR_RESET)"
	pnpm tsx scripts/backup.ts

backup-verify: ## Verify integrity and checksums of latest backup without altering state
	@echo -e "$(COLOR_INFO)[MeetStack] Verifying backup integrity...$(COLOR_RESET)"
	pnpm tsx scripts/backup-verify.ts

restore-test: ## Run non-destructive restore drill into isolated test database
	@echo -e "$(COLOR_INFO)[MeetStack] Running isolated restore test...$(COLOR_RESET)"
	pnpm tsx scripts/restore-test.ts

# ------------------------------------------------------------------------------
# Docker Containerization & Local-First Hybrid Infrastructure
# ------------------------------------------------------------------------------

DATABASE_MODE ?= local
REDIS_MODE ?= local
STORAGE_MODE ?= local
TUNNEL_MODE ?= quick
API_PORT ?= 3002
WEB_PORT ?= 3000
S3_PORT ?= 9000

# Compose profiles based on connection modes
COMPOSE_PROFILES :=
COMPOSE_LOCAL_ENV :=
ifeq ($(DATABASE_MODE),local)
COMPOSE_PROFILES += --profile local-db
endif
ifeq ($(REDIS_MODE),local)
COMPOSE_PROFILES += --profile local-redis
COMPOSE_LOCAL_ENV += REDIS_URL=redis://redis:6379
endif
ifeq ($(STORAGE_MODE),local)
COMPOSE_PROFILES += --profile local-storage
COMPOSE_LOCAL_ENV += S3_ENDPOINT=http://rustfs:9000
endif
ifneq ($(filter quick named,$(TUNNEL_MODE)),)
COMPOSE_PROFILES += --profile tunnel
endif

ALL_LOCAL_PROFILES := --profile local-db --profile local-redis --profile local-storage --profile tunnel

docker-build: ## Build multi-stage Docker images for Web and API
	@echo -e "$(COLOR_INFO)[MeetStack] Building Docker images...$(COLOR_RESET)"
	docker compose build

docker-up: ## Start containers with independent modes (DATABASE_MODE, REDIS_MODE, STORAGE_MODE, TUNNEL_MODE)
	@echo -e "$(COLOR_INFO)[MeetStack] Starting Docker services: DATABASE_MODE=$(DATABASE_MODE), REDIS_MODE=$(REDIS_MODE), STORAGE_MODE=$(STORAGE_MODE), TUNNEL_MODE=$(TUNNEL_MODE)...$(COLOR_RESET)"
	$(COMPOSE_LOCAL_ENV) \
	DATABASE_MODE=$(DATABASE_MODE) \
	REDIS_MODE=$(REDIS_MODE) \
	STORAGE_MODE=$(STORAGE_MODE) \
	TUNNEL_MODE=$(TUNNEL_MODE) \
	API_PORT=$(API_PORT) \
	WEB_PORT=$(WEB_PORT) \
	S3_PORT=$(S3_PORT) \
	docker compose $(COMPOSE_PROFILES) up -d

docker-down: ## Stop running containers without deleting persistent volumes
	@echo -e "$(COLOR_INFO)[MeetStack] Stopping Docker compose services (preserving volumes)...$(COLOR_RESET)"
	docker compose $(ALL_LOCAL_PROFILES) down

infra-up: docker-up ## Alias for docker-up

infra-down: docker-down ## Alias for docker-down

infra-restart: docker-down docker-up ## Restart all Docker services

docker-clean-volumes: ## Remove persistent Docker volumes (destructive operation, requires explicit confirmation)
	@echo -e "$(COLOR_DANGER)[MeetStack] ATENÇÃO: Esta ação removerá os volumes persistentes postgres_data, redis_data e rustfs_data!$(COLOR_RESET)"
	@read -p "Deseja realmente continuar? (digite 'sim' para confirmar): " CONFIRM; \
	if [ "$$CONFIRM" = "sim" ]; then \
		docker compose $(ALL_LOCAL_PROFILES) down -v; \
		echo -e "$(COLOR_SUCCESS)Volumes persistentes removidos com sucesso.$(COLOR_RESET)"; \
	else \
		echo -e "$(COLOR_INFO)Operação cancelada.$(COLOR_RESET)"; \
	fi

docker-logs: ## Follow logs of all running containers
	docker compose logs -f

docker-smoke: ## Perform smoke tests against running API and Web containers
	@echo -e "$(COLOR_INFO)[MeetStack] Running smoke checks...$(COLOR_RESET)"
	@curl -sf http://localhost:$(API_PORT)/health > /dev/null && echo -e "$(COLOR_SUCCESS)✓ API direct /health is healthy$(COLOR_RESET)" || (echo -e "$(COLOR_DANGER)✗ API direct /health failed$(COLOR_RESET)" && exit 1)
	@curl -sf http://localhost:$(WEB_PORT)/health > /dev/null && echo -e "$(COLOR_SUCCESS)✓ Web reverse proxy /health is healthy$(COLOR_RESET)" || (echo -e "$(COLOR_DANGER)✗ Web reverse proxy /health failed$(COLOR_RESET)" && exit 1)
	@curl -sf http://localhost:$(WEB_PORT)/ > /dev/null && echo -e "$(COLOR_SUCCESS)✓ Web root is responding$(COLOR_RESET)" || (echo -e "$(COLOR_DANGER)✗ Web root failed$(COLOR_RESET)" && exit 1)
	@echo -e "$(COLOR_SUCCESS)[MeetStack] Docker smoke verification complete!$(COLOR_RESET)"

infra-status: ## Display hybrid infrastructure status (connection modes, running containers, volumes)
	@npx tsx scripts/infra-status.ts

infra-check: ## Verify live TCP and HTTP connectivity to database, redis, storage, and web
	@npx tsx scripts/infra-check.ts

storage-smoke: ## Run end-to-end S3 Object Storage smoke test (RustFS or external S3)
	@npx tsx scripts/storage-smoke.ts

# ------------------------------------------------------------------------------
# Cloudflare Tunnel Management
# ------------------------------------------------------------------------------

tunnel-up: ## Start Cloudflare Tunnel service
	@echo -e "$(COLOR_INFO)[MeetStack] Starting Cloudflare Tunnel...$(COLOR_RESET)"
	docker compose --profile tunnel up -d tunnel

tunnel-down: ## Stop Cloudflare Tunnel service
	@echo -e "$(COLOR_INFO)[MeetStack] Stopping Cloudflare Tunnel...$(COLOR_RESET)"
	docker compose --profile tunnel stop tunnel

tunnel-restart: ## Restart Cloudflare Tunnel service
	@echo -e "$(COLOR_INFO)[MeetStack] Restarting Cloudflare Tunnel...$(COLOR_RESET)"
	docker compose --profile tunnel restart tunnel

tunnel-logs: ## Follow Cloudflare Tunnel logs
	docker compose --profile tunnel logs -f tunnel

tunnel-status: ## Show Cloudflare Tunnel container status
	docker compose --profile tunnel ps tunnel

tunnel-url: ## Display active Public URL / Tunnel URL
	@echo -e "$(COLOR_INFO)[MeetStack] Public Endpoint Resolution:$(COLOR_RESET)"
	@if [ "$(TUNNEL_MODE)" = "quick" ]; then \
		QUICK_URL=$$(docker compose logs tunnel 2>/dev/null | grep -o 'https://[-a-zA-Z0-9]*\.trycloudflare\.com' | tail -n 1); \
		if [ -n "$$QUICK_URL" ]; then \
			echo -e "$(COLOR_SUCCESS)Discovered Quick Tunnel URL: $$QUICK_URL$(COLOR_RESET)"; \
		else \
			echo -e "$(COLOR_WARNING)Quick Tunnel initializing... check back in a few seconds or run 'make tunnel-logs'$(COLOR_RESET)"; \
		fi; \
	elif [ -n "$$PUBLIC_URL" ]; then \
		echo -e "$(COLOR_SUCCESS)Configured PUBLIC_URL: $$PUBLIC_URL$(COLOR_RESET)"; \
	elif [ -n "$$TUNNEL_URL" ]; then \
		echo -e "$(COLOR_SUCCESS)Configured TUNNEL_URL: $$TUNNEL_URL$(COLOR_RESET)"; \
	else \
		echo -e "$(COLOR_WARNING)Local mode (TUNNEL_MODE=off): No public URL configured$(COLOR_RESET)"; \
	fi

# ------------------------------------------------------------------------------
# Multi-Agent Orchestration & Availability (Antigravity + Codex + Claude + OpenCode)
# ------------------------------------------------------------------------------

agents-status: ## Display availability status of all registered agents (Antigravity, Codex, Claude, OpenCode)
	@npx tsx scripts/agents-orchestrator.ts status

orchestration-status: ## Alias for agents-status
	@npx tsx scripts/agents-orchestrator.ts status

agents-list: ## List registered agents and their configured roles/models
	@npx tsx scripts/agents-orchestrator.ts list

agents-check: ## Verify live connectivity and health across all agents
	@npx tsx scripts/agents-orchestrator.ts check

agents-recover: ## Re-evaluate agent cooldowns and recovery policies
	@npx tsx scripts/agents-orchestrator.ts recover

opencode-models: ## List discovered OpenCode models from catalog with status and pricing
	@npx tsx scripts/agents-orchestrator.ts opencode-models

opencode-free-models: ## List verified eligible free models for OpenCode (FREE_ONLY policy)
	@npx tsx scripts/agents-orchestrator.ts opencode-free-models

opencode-status: ## Show OpenCode orchestration status, active model, and cooldown state
	@npx tsx scripts/agents-orchestrator.ts opencode-status

opencode-check: ## Check OpenCode binary, server health, catalog cache, and policy guards
	@npx tsx scripts/agents-orchestrator.ts opencode-check

opencode-resume: ## Manually clear cooldowns and resume OpenCode free models
	@npx tsx scripts/agents-orchestrator.ts opencode-resume

opencode-suspend: ## Suspend OpenCode models to test WAITING_FOR_FREE_CAPACITY state
	@npx tsx scripts/agents-orchestrator.ts opencode-suspend

orchestration-test: ## Run multi-agent and OpenCode orchestration test scenarios
	@echo -e "$(COLOR_INFO)[MeetStack] Running multi-agent orchestration test scenarios...$(COLOR_RESET)"
	pnpm --filter @meetstack/core test test/orchestration.test.ts test/opencode-orchestration.test.ts
