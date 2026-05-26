.PHONY: setup run e2e e2e-ci e2e-db e2e-deps e2e-down e2e-front-build e2e-typecheck help

E2E_DB_USER ?= kidback
E2E_DB_NAME ?= kidback_e2e
E2E_COMPOSE_PROJECT_NAME ?= kidos_e2e
E2E_POSTGRES_PORT ?= 15432
E2E_REDIS_PORT ?= 16379
E2E_MINIO_PORT ?= 19000
E2E_MINIO_CONSOLE_PORT ?= 19001
E2E_DATABASE_URL ?= postgresql+asyncpg://kidback:kidback@localhost:$(E2E_POSTGRES_PORT)/$(E2E_DB_NAME)
E2E_REDIS_URL ?= redis://127.0.0.1:$(E2E_REDIS_PORT)/2
E2E_API_URL ?= http://127.0.0.1:18000/api/v1
E2E_FRONTEND_URL ?= http://127.0.0.1:13000
E2E_STORAGE_ENDPOINT ?= http://127.0.0.1:$(E2E_MINIO_PORT)
E2E_STORAGE_URL ?= http://127.0.0.1:$(E2E_MINIO_PORT)/kidback
E2E_SECRET ?= e2e-local-secret

# ────────────────────────────────────────────────────────────────────────────
# Setup
# ────────────────────────────────────────────────────────────────────────────

setup:
	$(MAKE) -C Kidback setup
	cd Kidfront && npm install

# ────────────────────────────────────────────────────────────────────────────
# Development — single terminal, Ctrl+C kills all
# ────────────────────────────────────────────────────────────────────────────

run:
	$(MAKE) -C Kidback migrate
	$(MAKE) -C Kidback seed
	@bash -c 'trap "kill 0" EXIT; \
	$(MAKE) -C Kidback dev & \
	$(MAKE) -C Kidback worker & \
	(cd Kidfront && npm run dev) & \
	wait'

# ────────────────────────────────────────────────────────────────────────────
# E2E — real backend + real frontend + Playwright
# ────────────────────────────────────────────────────────────────────────────

e2e-deps:
	cd Kidback && uv sync --frozen
	@if [ ! -x Kidfront/node_modules/.bin/playwright ]; then cd Kidfront && npm ci; fi
	cd Kidfront && npx playwright install chromium

e2e-db:
	E2E_COMPOSE_PROJECT_NAME=$(E2E_COMPOSE_PROJECT_NAME) E2E_DB_USER=$(E2E_DB_USER) E2E_DB_NAME=$(E2E_DB_NAME) E2E_POSTGRES_PORT=$(E2E_POSTGRES_PORT) E2E_REDIS_PORT=$(E2E_REDIS_PORT) E2E_MINIO_PORT=$(E2E_MINIO_PORT) E2E_MINIO_CONSOLE_PORT=$(E2E_MINIO_CONSOLE_PORT) ./e2e/scripts/prepare-db.sh
	cd Kidback && DEBUG=true E2E_ENABLED=true E2E_SECRET=$(E2E_SECRET) DATABASE_URL=$(E2E_DATABASE_URL) REDIS_URL=$(E2E_REDIS_URL) STORAGE_ENDPOINT=$(E2E_STORAGE_ENDPOINT) uv run alembic upgrade head

e2e-down:
	POSTGRES_PORT=$(E2E_POSTGRES_PORT) REDIS_PORT=$(E2E_REDIS_PORT) MINIO_PORT=$(E2E_MINIO_PORT) MINIO_CONSOLE_PORT=$(E2E_MINIO_CONSOLE_PORT) docker compose -p $(E2E_COMPOSE_PROJECT_NAME) -f Kidback/docker-compose.yml down -v --remove-orphans

e2e-typecheck:
	NODE_PATH=Kidfront/node_modules Kidfront/node_modules/.bin/tsc -p e2e/tsconfig.json

e2e-front-build:
	cd Kidfront && rm -rf .next && NEXT_PUBLIC_API_URL=$(E2E_API_URL) NEXT_PUBLIC_STORAGE_URL=$(E2E_STORAGE_URL) NEXT_PUBLIC_E2E_ENABLED=true NEXT_PUBLIC_E2E_SECRET=$(E2E_SECRET) npm run build

e2e: e2e-deps e2e-typecheck e2e-front-build
	@set -e; \
	trap '$(MAKE) e2e-down || true' EXIT; \
	$(MAKE) e2e-db; \
	NODE_PATH=Kidfront/node_modules E2E_DATABASE_URL=$(E2E_DATABASE_URL) E2E_REDIS_URL=$(E2E_REDIS_URL) E2E_API_URL=$(E2E_API_URL) E2E_FRONTEND_URL=$(E2E_FRONTEND_URL) E2E_STORAGE_ENDPOINT=$(E2E_STORAGE_ENDPOINT) E2E_STORAGE_URL=$(E2E_STORAGE_URL) E2E_SECRET=$(E2E_SECRET) Kidfront/node_modules/.bin/playwright test --config e2e/playwright.config.ts

e2e-ci: e2e-typecheck e2e-front-build
	NODE_PATH=Kidfront/node_modules E2E_DATABASE_URL=$(E2E_DATABASE_URL) E2E_REDIS_URL=$(E2E_REDIS_URL) E2E_API_URL=$(E2E_API_URL) E2E_FRONTEND_URL=$(E2E_FRONTEND_URL) E2E_STORAGE_ENDPOINT=$(E2E_STORAGE_ENDPOINT) E2E_STORAGE_URL=$(E2E_STORAGE_URL) E2E_SECRET=$(E2E_SECRET) Kidfront/node_modules/.bin/playwright test --config e2e/playwright.config.ts

# ────────────────────────────────────────────────────────────────────────────
# Help
# ────────────────────────────────────────────────────────────────────────────

help:
	@echo ""
	@echo "KidOS — komendy:"
	@echo ""
	@echo "  make setup   Setup obu projektów (Kidback + Kidfront)"
	@echo "  make run     Migracje + seed + backend dev + worker + frontend dev"
	@echo "               Seeduje dev@kiddosy.pl / password123"
	@echo "               Ctrl+C ubija wszystkie procesy naraz"
	@echo "  make e2e     Testy E2E: backend + frontend + Playwright na bazie kidback_e2e"
	@echo "  make e2e-ci  Same testy E2E bez docker compose, gdy CI dostarcza serwisy"
	@echo ""
