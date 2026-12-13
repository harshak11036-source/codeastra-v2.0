#!/usr/bin/env bash
# Quick start: BriefReady on http://localhost:3000 (development mode)
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

if [ ! -f .env ]; then
    cp .env.example .env
    echo "Created .env - edit SECRET_KEY and ENCRYPTION_KEY, then run again."
    exit 1
fi

echo "Starting BriefReady..."
docker compose -f docker-compose.unified.yml --profile dev up -d --build

echo -n "Waiting for the app"
for _ in $(seq 1 90); do
    if curl -fsS http://localhost:3000/health >/dev/null 2>&1; then
        echo ""
        echo "BriefReady is ready: http://localhost:3000"
        exit 0
    fi
    echo -n "."
    sleep 2
done

echo ""
echo "Still starting. Check logs with:"
echo "  docker compose -f docker-compose.unified.yml logs -f backend"
exit 1
