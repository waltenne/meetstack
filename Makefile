.DEFAULT_GOAL := help

# ==============================================================================
# MeetStack Event OS — Automation & Orchestration Makefile
# ==============================================================================

SHELL := /bin/bash
.PHONY: local-fast performance help install dev lint format format-check typecheck test test-integration test-e2e build check \
        db-generate db-migrate docker-build docker-up docker-down docker-logs docker-smoke \
        docker-dev docker-prod docker-restart docker-rebuild docker-status docker-logs docker-validate \
        docker-doctor infra-up infra-down infra-restart infra-status infra-check storage-smoke \
        tunnel-up tunnel-down tunnel-restart tunnel-logs tunnel-status tunnel-url \
        agents-status agents-list agents-check agents-recover orchestration-test \
        release-plan release-preview release-dry-run release-validate release-reconcile \
        demo demo-install demo-record demo-render demo-gif demo-screenshots demo-clean \
        explainer explainer-pt explainer-en explainer-voice explainer-audio explainer-render \
        explainer-subtitles explainer-preview explainer-validate explainer-clean \
        backup backup-verify restore restore-verify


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

typecheck-test: ## Run dedicated TypeScript type checking for test suites (Vitest + Playwright)
	@echo -e "$(COLOR_INFO)[MeetStack] Running dedicated test typecheck...$(COLOR_RESET)"
	pnpm typecheck:test:cached

test: ## Run unit tests in all packages and apps
	@echo -e "$(COLOR_INFO)[MeetStack] Running unit tests...$(COLOR_RESET)"
	pnpm test

local-fast: ## Incremental feedback against origin/main including uncommitted changes
	node --test scripts/ci/*.test.mjs
	pnpm exec eslint . --cache --cache-location node_modules/.cache/eslint
	@if git rev-parse --verify --quiet origin/main >/dev/null; then \
		pnpm exec turbo run typecheck test --concurrency=2 --filter='...[origin/main]'; \
	else pnpm exec turbo run typecheck test --concurrency=2; fi

performance: ## Run isolated in-process concurrency and load tests
	python3 -B -m unittest scripts/benchmark/test_benchmark_runner.py
	pnpm exec turbo run build --filter=@meetstack/api...
	pnpm --filter @meetstack/api test test/layer1-hardening-load.test.ts
	pnpm --filter @meetstack/module-live-interactions test test/quiz-v2-load.test.ts

test-integration: ## Require provisioned test services and bypass cached results
	@test -n "$$MEETSTACK_TEST_DATABASE_URL" && test -n "$$MEETSTACK_TEST_REDIS_URL" && test -n "$$MEETSTACK_TEST_S3_ENDPOINT" && test -n "$$MEETSTACK_TEST_S3_ACCESS_KEY_ID" && test -n "$$MEETSTACK_TEST_S3_SECRET_ACCESS_KEY" || { echo "Missing MEETSTACK_TEST database, Redis or S3 configuration"; exit 1; }
	pnpm exec turbo run test --filter=@meetstack/core --filter=@meetstack/api --force

test-e2e: ## Run Playwright end-to-end tests
	@echo -e "$(COLOR_INFO)[MeetStack] Running E2E tests...$(COLOR_RESET)"
	pnpm test:e2e

build: ## Build all packages and applications for production
	@echo -e "$(COLOR_INFO)[MeetStack] Building all packages and apps...$(COLOR_RESET)"
	pnpm build

check: format-check lint typecheck typecheck-test test ## Run complete verification gate (format, lint, typecheck, typecheck-test, test)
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
# Docker Containerization & Local-First Hybrid Infrastructure
# ------------------------------------------------------------------------------

INFRA_DIR := infra
R1_COMPOSE := docker compose --project-name meetstack-r1 --env-file $(INFRA_DIR)/.env.validation -f $(INFRA_DIR)/docker-compose.yml -f $(INFRA_DIR)/docker-compose.validation.yml
COMPOSE_PROJECT := meetstack

COMPOSE := docker compose \
    --project-name $(COMPOSE_PROJECT) \
    --env-file $(INFRA_DIR)/.env \
    -f $(INFRA_DIR)/docker-compose.yml

COMPOSE_DEV := $(COMPOSE) \
    -f $(INFRA_DIR)/docker-compose.dev.yml

COMPOSE_PROD := $(COMPOSE) \
    -f $(INFRA_DIR)/docker-compose.prod.yml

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
	$(COMPOSE) $(COMPOSE_PROFILES) up -d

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
	@curl -sf http://localhost:$(API_PORT)/health/live > /dev/null && echo -e "$(COLOR_SUCCESS)✓ API /health/live is healthy$(COLOR_RESET)" || (echo -e "$(COLOR_DANGER)✗ API /health/live failed$(COLOR_RESET)" && exit 1)
	@curl -sf http://localhost:$(WEB_PORT)/health/live > /dev/null && echo -e "$(COLOR_SUCCESS)✓ Web /health/live is healthy$(COLOR_RESET)" || (echo -e "$(COLOR_DANGER)✗ Web /health/live failed$(COLOR_RESET)" && exit 1)
	@curl -sf http://localhost:$(WEB_PORT)/ > /dev/null && echo -e "$(COLOR_SUCCESS)✓ Web root is responding$(COLOR_RESET)" || (echo -e "$(COLOR_DANGER)✗ Web root failed$(COLOR_RESET)" && exit 1)
	@echo -e "$(COLOR_SUCCESS)[MeetStack] Docker smoke verification complete!$(COLOR_RESET)"

docker-dev: ## Start development environment with extra ports for debugging
	@echo -e "$(COLOR_INFO)[MeetStack] Starting development environment...$(COLOR_RESET)"
	$(COMPOSE_DEV) up -d

docker-prod: ## Start production environment with hardening
	@echo -e "$(COLOR_INFO)[MeetStack] Starting production environment...$(COLOR_RESET)"
	$(COMPOSE_PROD) up -d

docker-restart: ## Restart all Docker services
	@echo -e "$(COLOR_INFO)[MeetStack] Restarting Docker services...$(COLOR_RESET)"
	$(COMPOSE) restart

docker-rebuild: ## Rebuild and restart only the Web and API containers
	@echo -e "$(COLOR_INFO)[MeetStack] Rebuilding Web and API images...$(COLOR_RESET)"
	$(COMPOSE) build api web
	@echo -e "$(COLOR_INFO)[MeetStack] Recreating Web and API containers...$(COLOR_RESET)"
	$(COMPOSE) up -d --no-deps --force-recreate api web

docker-status: ## Display status of running containers
	@echo -e "$(COLOR_INFO)[MeetStack] Docker container status:$(COLOR_RESET)"
	docker compose ps

docker-health: ## Check health of all services
	@echo -e "$(COLOR_INFO)[MeetStack] Checking service health...$(COLOR_RESET)"
	docker compose ps --filter "health=healthy"

docker-validate: ## Validate compose configuration and environment
	@echo -e "$(COLOR_INFO)[MeetStack] Validating Docker configuration...$(COLOR_RESET)"
	@echo "Project: $(COMPOSE_PROJECT)"
	@echo "Infra dir: $(INFRA_DIR)"
	@echo "Profiles: $(COMPOSE_PROFILES)"
	@echo "Env file: $(INFRA_DIR)/.env"
	@docker compose config

docker-doctor: ## Run doctor script to verify infrastructure setup
	@npx tsx scripts/infra-status.ts

infra-status: ## Display local-first infrastructure status and active modes
	@npx tsx scripts/infra-status.ts

infra-check: ## Run live TCP/HTTP connectivity checks
	@npx tsx scripts/infra-check.ts

storage-smoke: ## Run the storage smoke test
	@pnpm exec tsx scripts/storage-smoke.ts

r1-config: ## Render the isolated R1 Compose configuration
	$(R1_COMPOSE) --profile local-db --profile local-redis --profile local-storage config

r1-up: ## Build and start the disposable R1 validation environment
	$(R1_COMPOSE) --profile local-db --profile local-redis --profile local-storage build api web
	$(R1_COMPOSE) --profile local-db --profile local-redis --profile local-storage up -d postgres redis rustfs
	$(R1_COMPOSE) --profile local-db --profile local-redis --profile local-storage up -d api web

r1-down: ## Stop R1 services while preserving disposable volumes
	$(R1_COMPOSE) --profile local-db --profile local-redis --profile local-storage down

r2-up: ## Start the persistent R2 E2E validation environment
	@node scripts/r2-e2e.mjs

r2-up-clean: ## Recreate the clean R2 E2E validation environment
	@node scripts/r2-e2e.mjs --clean

r2-test: ## Run the complete Playwright campaign against the isolated environment
	@node scripts/r2-e2e.mjs --test

r2-test-clean: ## Recreate and run the complete clean R2 E2E campaign
	@node scripts/r2-e2e.mjs --clean --test

r2-smoke: ## Run the isolated R2 Playwright smoke test
	@E2E_EXTERNAL_SERVERS=1 E2E_WEB_PORT=3100 E2E_API_PORT=3102 pnpm exec playwright test e2e/r1-infrastructure-smoke.spec.ts

r2-down: ## Stop R2 services while preserving only validation volumes
	$(R1_COMPOSE) --profile local-db --profile local-redis --profile local-storage down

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
# Semantic Release Lifecycle (PR-based classification & automated documentation)
# ------------------------------------------------------------------------------

MODE ?= auto
DRY_RUN ?= true
APPLY ?= false

release-plan: ## Plan per-PR semantic releases (MODE=auto|reconcile, PRS=38,37)
	@echo -e "$(COLOR_INFO)[MeetStack] Planning releases (MODE=$(MODE))...$(COLOR_RESET)"
	node scripts/release/release-cli.mjs plan --mode "$(MODE)" $(if $(PRS),--prs "$(PRS)",)

release-preview: ## Preview release impact for one PR (PR=<number>)
	@test -n "$(PR)" || (echo "Usage: make release-preview PR=<number>" && exit 1)
	@echo -e "$(COLOR_INFO)[MeetStack] Previewing release impact for PR #$(PR)...$(COLOR_RESET)"
	node scripts/release/release-cli.mjs preview --pr "$(PR)"

release-dry-run: ## Generate release metadata without writing or publishing (MODE=auto|reconcile, PRS=...)
	@echo -e "$(COLOR_INFO)[MeetStack] Running release dry-run (MODE=$(MODE))...$(COLOR_RESET)"
	node scripts/release/release-cli.mjs prepare --dry-run --mode "$(MODE)" $(if $(PRS),--prs "$(PRS)",)

release-validate: ## Validate release docs, manifest, package version, and latest tag
	@echo -e "$(COLOR_INFO)[MeetStack] Validating release metadata...$(COLOR_RESET)"
	node scripts/release/release-cli.mjs validate

release-reconcile: ## Controlled historical/manual PR reconciliation (dry-run by default; APPLY=true publishes)
	@echo -e "$(COLOR_INFO)[MeetStack] Reconciling merged PRs (APPLY=$(APPLY))...$(COLOR_RESET)"
	@if [ "$(APPLY)" = "true" ]; then \
		node scripts/release/release-cli.mjs reconcile --mode reconcile --apply $(if $(PRS),--prs "$(PRS)",); \
	else \
		node scripts/release/release-cli.mjs reconcile --mode reconcile --dry-run $(if $(PRS),--prs "$(PRS)",); \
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

# ------------------------------------------------------------------------------
# Automated Product Showcase & Demo Pipeline (Isolated from Production Runtime)
# ------------------------------------------------------------------------------

MODULE ?= all
LOCALE ?= en
DEMO_FPS ?= 30

demo-install: ## Install isolated audiovisual dependencies inside demo-pipeline/
	@if [ ! -d demo-pipeline/node_modules ]; then \
		echo -e "$(COLOR_INFO)[MeetStack Demo] Installing isolated demo-pipeline dependencies...$(COLOR_RESET)"; \
		cd demo-pipeline && pnpm install --ignore-workspace --config.strict-dep-builds=false --config.ignore-scripts=false; \
	fi

demo-record: demo-install ## Record live product scenes with Playwright (MODULE=all|dashboard|live-presentations|live-quiz|word-cloud|live-draw|mascot-racer, LOCALE=en|pt-BR)
	@echo -e "$(COLOR_INFO)[MeetStack Demo] Recording scenes (MODULE=$(MODULE), LOCALE=$(LOCALE))...$(COLOR_RESET)"
	cd demo-pipeline && pnpm run record -- --module=$(MODULE) --locale=$(LOCALE)

demo-render: demo-install ## Render 1080p MP4 showcase video and preview thumbnail via Remotion (LOCALE=en|pt-BR, DEMO_FPS=30|60)
	@echo -e "$(COLOR_INFO)[MeetStack Demo] Rendering showcase video (LOCALE=$(LOCALE), FPS=$(DEMO_FPS))...$(COLOR_RESET)"
	cd demo-pipeline && pnpm run render -- --locale=$(LOCALE) --fps=$(DEMO_FPS)

demo-gif: demo-install ## Build optimized looping highlight montage GIF for GitHub README
	@echo -e "$(COLOR_INFO)[MeetStack Demo] Building highlight montage GIF...$(COLOR_RESET)"
	cd demo-pipeline && pnpm run gif

demo-screenshots: demo-install ## Convert captured module screenshots to optimized WebP assets (MODULE=all|<id>)
	@echo -e "$(COLOR_INFO)[MeetStack Demo] Optimizing module screenshots (MODULE=$(MODULE))...$(COLOR_RESET)"
	cd demo-pipeline && pnpm run screenshots -- --module=$(MODULE)

demo-clean: ## Clean temporary recordings, Remotion public cache, and demo state
	@echo -e "$(COLOR_INFO)[MeetStack Demo] Cleaning temporary demo pipeline artifacts...$(COLOR_RESET)"
	@if [ -d demo-pipeline/node_modules ]; then \
		cd demo-pipeline && pnpm run clean; \
	else \
		rm -rf demo-pipeline/tmp demo-pipeline/public /tmp/meetstack-demo-state; \
	fi

demo: demo-record demo-screenshots demo-render demo-gif ## Run the full automated product showcase pipeline (record, screenshots, render MP4, build GIF)
	@echo -e "$(COLOR_SUCCESS)[MeetStack Demo] Full showcase pipeline completed!$(COLOR_RESET)"

# ------------------------------------------------------------------------------
# Bilingual Product Explainer & Brand Experience (pt-BR & en-US)
# ------------------------------------------------------------------------------

EXPLAINER_LOCALE ?= all
EXPLAINER_SCENE ?= all
EXPLAINER_PROVIDER ?= edge-tts
EXPLAINER_FPS ?= 30

explainer-venv: ## Ensure isolated Python venv with edge-tts exists inside demo-pipeline/.venv
	@if [ ! -x demo-pipeline/.venv/bin/edge-tts ]; then \
		echo -e "$(COLOR_INFO)[MeetStack Explainer] Bootstrapping isolated edge-tts venv...$(COLOR_RESET)"; \
		python3 -m venv demo-pipeline/.venv && demo-pipeline/.venv/bin/pip install -q edge-tts; \
	fi

explainer-voice: demo-install explainer-venv ## Generate per-scene voice-overs (EXPLAINER_LOCALE=all|pt-BR|en-US, EXPLAINER_SCENE=all|<id>, EXPLAINER_PROVIDER=edge-tts|manual|local-piper|external-openai)
	@echo -e "$(COLOR_INFO)[MeetStack Explainer] Generating voice-over (LOCALE=$(EXPLAINER_LOCALE), SCENE=$(EXPLAINER_SCENE), PROVIDER=$(EXPLAINER_PROVIDER))...$(COLOR_RESET)"
	cd demo-pipeline && pnpm run explainer:voice --locale=$(EXPLAINER_LOCALE) --scene=$(EXPLAINER_SCENE) --provider=$(EXPLAINER_PROVIDER)

explainer-audio: demo-install ## Synthesize original BGM/SFX and master 3-layer audio to -16 LUFS / -1 dBTP
	@echo -e "$(COLOR_INFO)[MeetStack Explainer] Producing and mastering 3-layer audio (LOCALE=$(EXPLAINER_LOCALE))...$(COLOR_RESET)"
	cd demo-pipeline && pnpm run explainer:audio --locale=$(EXPLAINER_LOCALE)

explainer-render: demo-install ## Render 1080p H.264 + AAC 48kHz Explainer MP4 and localized WebP thumbnails
	@echo -e "$(COLOR_INFO)[MeetStack Explainer] Rendering explainer video & thumbnail (LOCALE=$(EXPLAINER_LOCALE), FPS=$(EXPLAINER_FPS))...$(COLOR_RESET)"
	cd demo-pipeline && pnpm run explainer:render --locale=$(EXPLAINER_LOCALE) --fps=$(EXPLAINER_FPS)

explainer-subtitles: demo-install ## Generate synced SRT/VTT captions and subtitled MP4 versions
	@echo -e "$(COLOR_INFO)[MeetStack Explainer] Generating SRT/VTT subtitles and burning subtitled MP4s (LOCALE=$(EXPLAINER_LOCALE))...$(COLOR_RESET)"
	cd demo-pipeline && pnpm run explainer:subtitles --locale=$(EXPLAINER_LOCALE)

explainer-preview: demo-install ## Open Remotion Studio to preview Explainer compositions interactively
	@echo -e "$(COLOR_INFO)[MeetStack Explainer] Launching Remotion Studio...$(COLOR_RESET)"
	cd demo-pipeline && pnpm run studio

explainer-validate: demo-install ## Validate all Explainer MP4s, audio loudness, subtitles, thumbnails, and Showcase preservation
	@echo -e "$(COLOR_INFO)[MeetStack Explainer] Running audiovisual validation checks (LOCALE=$(EXPLAINER_LOCALE))...$(COLOR_RESET)"
	cd demo-pipeline && pnpm run explainer:validate --locale=$(EXPLAINER_LOCALE)

explainer-clean: ## Clean temporary explainer voice/audio/render caches (preserves Product Showcase)
	@echo -e "$(COLOR_INFO)[MeetStack Explainer] Cleaning temporary explainer caches...$(COLOR_RESET)"
	@if [ -d demo-pipeline/node_modules ]; then \
		cd demo-pipeline && pnpm run explainer:clean; \
	else \
		rm -rf demo-pipeline/tmp/explainer demo-pipeline/public/explainer-*; \
	fi

explainer-pt: ## Build complete pt-BR Product Explainer (voice -> audio -> render -> subtitles -> validate)
	$(MAKE) explainer-voice EXPLAINER_LOCALE=pt-BR
	$(MAKE) explainer-audio EXPLAINER_LOCALE=pt-BR
	$(MAKE) explainer-render EXPLAINER_LOCALE=pt-BR EXPLAINER_FPS=$(EXPLAINER_FPS)
	$(MAKE) explainer-subtitles EXPLAINER_LOCALE=pt-BR
	$(MAKE) explainer-validate EXPLAINER_LOCALE=pt-BR

explainer-en: ## Build complete en-US Product Explainer (voice -> audio -> render -> subtitles -> validate)
	$(MAKE) explainer-voice EXPLAINER_LOCALE=en-US
	$(MAKE) explainer-audio EXPLAINER_LOCALE=en-US
	$(MAKE) explainer-render EXPLAINER_LOCALE=en-US EXPLAINER_FPS=$(EXPLAINER_FPS)
	$(MAKE) explainer-subtitles EXPLAINER_LOCALE=en-US
	$(MAKE) explainer-validate EXPLAINER_LOCALE=en-US

explainer: explainer-pt explainer-en ## Build both pt-BR and en-US Product Explainer videos, subtitles, and thumbnails
	@echo -e "$(COLOR_SUCCESS)[MeetStack Explainer] Bilingual Product Explainer pipeline completed!$(COLOR_RESET)"

# ------------------------------------------------------------------------------
# Backup, Verify & Recovery
# ------------------------------------------------------------------------------

backup: ## Create a versioned recovery bundle
	@pnpm exec tsx scripts/backup.ts

backup-verify: ## Verify a recovery bundle
	@pnpm exec tsx scripts/backup-verify.ts

restore: ## Restore a confirmed recovery bundle
	@pnpm exec tsx scripts/restore.ts

restore-verify: ## Restore-test a bundle into an isolated database
	@pnpm exec tsx scripts/restore-test.ts
