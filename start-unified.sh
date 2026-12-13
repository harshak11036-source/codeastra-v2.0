#!/usr/bin/env bash
# BriefReady unified startup - single entry point at http://localhost:3000
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

COMPOSE_FILE="docker-compose.unified.yml"
BASE_URL="http://localhost:3000"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; BLUE='\033[0;34m'; RED='\033[0;31m'; NC='\033[0m'
log()     { echo -e "${BLUE}[INFO]${NC} $1"; }
success() { echo -e "${GREEN}[OK]${NC} $1"; }
warn()    { echo -e "${YELLOW}[WARN]${NC} $1"; }
error()   { echo -e "${RED}[ERROR]${NC} $1"; }

ensure_env() {
    if [ ! -f .env ]; then
        warn ".env not found - creating it from .env.example"
        cp .env.example .env
        warn "Edit .env (SECRET_KEY, ENCRYPTION_KEY, optional AI keys) and run again."
        exit 1
    fi
}

wait_for_health() {
    local url="$1" attempts="${2:-90}"
    log "Waiting for $url ..."
    for _ in $(seq 1 "$attempts"); do
        if curl -fsS "$url" >/dev/null 2>&1; then
            success "Ready: $url"
            return 0
        fi
        sleep 2
    done
    error "Timed out waiting for $url"
    docker compose -f "$COMPOSE_FILE" logs --tail 40 backend || true
    return 1
}

cmd_dev() {
    ensure_env
    log "Starting development stack (hot reload)..."
    docker compose -f "$COMPOSE_FILE" --profile dev up -d --build
    wait_for_health "$BASE_URL/health"
    echo ""
    success "BriefReady is running: $BASE_URL"
    echo "   API docs: $BASE_URL/docs"
}

cmd_prod() {
    ensure_env
    log "Starting production stack..."
    docker compose -f "$COMPOSE_FILE" --profile prod up -d --build
    wait_for_health "$BASE_URL/health"
    echo ""
    success "BriefReady is running: $BASE_URL"
}

cmd_stop() {
    docker compose -f "$COMPOSE_FILE" --profile dev --profile prod down
    success "Containers stopped"
}

cmd_clean() {
    docker compose -f "$COMPOSE_FILE" --profile dev --profile prod down -v --remove-orphans
    success "Containers, networks and volumes removed"
}

cmd_reset() {
    read -r -p "Delete ALL containers and volumes? (yes/no): " confirm
    [ "$confirm" = "yes" ] && cmd_clean || log "Cancelled"
}

cmd_logs() {
    docker compose -f "$COMPOSE_FILE" --profile dev logs -f "${1:-}"
}

cmd_status() {
    docker compose -f "$COMPOSE_FILE" --profile dev --profile prod ps
    echo ""
    for url in "$BASE_URL" "$BASE_URL/health" "$BASE_URL/docs"; do
        if curl -fsS "$url" >/dev/null 2>&1; then
            success "$url healthy"
        else
            error "$url unreachable"
        fi
    done
}

cmd_test() {
    ensure_env
    log "Backend tests..."
    docker compose -f "$COMPOSE_FILE" --profile dev run --rm -T backend pytest -v
    log "Frontend typecheck..."
    docker compose -f "$COMPOSE_FILE" --profile dev run --rm -T frontend npx tsc --noEmit
    success "Tests complete"
}

cmd_build() {
    docker compose -f "$COMPOSE_FILE" --profile "${1:-dev}" build
    success "Build complete"
}

cmd_db_migrate() {
    ensure_env
    docker compose -f "$COMPOSE_FILE" --profile dev run --rm -T backend \
        python -c "from app.db.session import init_db; init_db(); print('Schema ready')"
    success "Database schema ready"
}

cmd_db_seed() {
    ensure_env
    docker compose -f "$COMPOSE_FILE" --profile dev run --rm -T backend python -c "
from app.db.session import SessionLocal
from app.db.models import Developer
db = SessionLocal()
if db.query(Developer).count() == 0:
    db.add(Developer(full_name='Demo Developer', email='dev@briefready.local', hourly_rate_inr=1500, skills=['React', 'FastAPI', 'PostgreSQL']))
    db.commit()
print('Seed complete')
"
    success "Seed complete"
}

cmd_shell() {
    docker compose -f "$COMPOSE_FILE" --profile dev exec "${1:-backend}" /bin/sh
}

cmd_help() {
    cat <<EOF
BriefReady unified stack

Usage: ./start-unified.sh <command> [options]

Commands:
  dev             Start development stack (hot reload)   [default]
  prod            Start production stack
  test            Run backend tests and frontend typecheck
  stop            Stop containers
  clean           Stop and remove containers + volumes
  reset           Full reset (asks for confirmation)
  logs [service]  Follow logs
  status          Container status + health checks
  build [dev|prod] Build images
  db:migrate      Create database schema manually
  db:seed         Load sample developer data
  shell [service] Open a shell (default: backend)
  help            Show this help

Everything is served through http://localhost:3000
EOF
}

case "${1:-dev}" in
    dev)        cmd_dev ;;
    prod)       cmd_prod ;;
    test)       cmd_test ;;
    stop)       cmd_stop ;;
    clean)      cmd_clean ;;
    reset)      cmd_reset ;;
    logs)       cmd_logs "${2:-}" ;;
    status)     cmd_status ;;
    build)      cmd_build "${2:-dev}" ;;
    db:migrate) cmd_db_migrate ;;
    db:seed)    cmd_db_seed ;;
    shell)      cmd_shell "${2:-backend}" ;;
    help|*)     cmd_help ;;
esac
