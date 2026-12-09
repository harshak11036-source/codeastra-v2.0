#!/usr/bin/env bash
#
# BriefReady — single-host launcher
#
# Serves the built React frontend AND the FastAPI backend from ONE host
# (http://localhost:8000). The frontend talks to the API on the same origin
# via /api, so no CORS or proxy configuration is needed at runtime.
#
# Usage:
#   ./start.sh            # build frontend if needed, then serve on :8000
#   ./start.sh --rebuild  # force a fresh frontend build first
#   PORT=9000 ./start.sh  # serve on a different port
#
set -euo pipefail
cd "$(dirname "$0")"

PORT="${PORT:-8000}"
REBUILD="${1:-}"

# ---------------------------------------------------------------------------
# 1. Ensure the frontend build exists (FastAPI serves frontend/dist)
# ---------------------------------------------------------------------------
if [ "$REBUILD" = "--rebuild" ] || [ ! -d frontend/dist ]; then
  echo "==> Building frontend (frontend/dist)..."
  ( cd frontend && npm install --silent && npm run build )
else
  echo "==> Using existing frontend build (frontend/dist)"
fi

# ---------------------------------------------------------------------------
# 2. Free the port if something is already bound to it
# ---------------------------------------------------------------------------
if command -v lsof >/dev/null 2>&1 && lsof -tiTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "==> Port $PORT is in use; stopping existing listener..."
  lsof -tiTCP:"$PORT" -sTCP:LISTEN | xargs kill 2>/dev/null || true
  sleep 1
fi

# ---------------------------------------------------------------------------
# 3. Start the backend (which also serves the frontend)
# ---------------------------------------------------------------------------
echo "==> Starting BriefReady on http://localhost:$PORT"
cd backend
exec venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
