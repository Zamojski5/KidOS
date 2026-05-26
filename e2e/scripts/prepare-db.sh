#!/usr/bin/env bash
set -euo pipefail

db_user="${E2E_DB_USER:-kidback}"
db_name="${E2E_DB_NAME:-kidback_e2e}"
compose_file="${E2E_COMPOSE_FILE:-Kidback/docker-compose.yml}"
compose_project="${E2E_COMPOSE_PROJECT_NAME:-kidos_e2e}"
postgres_port="${E2E_POSTGRES_PORT:-15432}"
redis_port="${E2E_REDIS_PORT:-16379}"
minio_port="${E2E_MINIO_PORT:-19000}"
minio_console_port="${E2E_MINIO_CONSOLE_PORT:-19001}"

compose() {
  POSTGRES_PORT="$postgres_port" \
    REDIS_PORT="$redis_port" \
    MINIO_PORT="$minio_port" \
    MINIO_CONSOLE_PORT="$minio_console_port" \
    docker compose -p "$compose_project" -f "$compose_file" "$@"
}

wait_for_container_cmd() {
  local service="$1"
  local description="$2"
  shift 2

  local deadline
  deadline=$((SECONDS + 120))
  until compose exec -T "$service" "$@" >/dev/null 2>&1; do
    if [ "$SECONDS" -ge "$deadline" ]; then
      echo "Timed out waiting for ${description}" >&2
      return 1
    fi
    sleep 2
  done
  echo "${description} is ready"
}

wait_for_tcp() {
  local host="$1"
  local port="$2"
  local description="$3"

  python3 - "$host" "$port" "$description" <<'PY'
import socket
import sys
import time

host, port, description = sys.argv[1], int(sys.argv[2]), sys.argv[3]
deadline = time.time() + 120
while True:
    try:
        with socket.create_connection((host, port), timeout=2):
            print(f"{description} is reachable at {host}:{port}")
            raise SystemExit(0)
    except OSError as exc:
        if time.time() > deadline:
            raise SystemExit(f"Timed out waiting for {description}: {exc}") from exc
        time.sleep(2)
PY
}

compose up -d postgres redis minio

wait_for_container_cmd postgres "postgres" pg_isready -U "$db_user"
wait_for_container_cmd redis "redis" redis-cli ping
wait_for_tcp "${E2E_MINIO_HOST:-127.0.0.1}" "$minio_port" "minio"

compose exec -T postgres dropdb --if-exists --force -U "$db_user" "$db_name"
compose exec -T postgres createdb -U "$db_user" "$db_name"
