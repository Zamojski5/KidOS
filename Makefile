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
	@echo "  make run     Odpal wszystko (backend dev + worker + frontend dev)"
	@echo "               Ctrl+C ubija wszystkie procesy naraz"
	@echo ""
