.PHONY: setup run help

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
	@echo ""
