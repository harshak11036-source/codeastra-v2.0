#!/usr/bin/env bash
# ============================================================
# BriefReady - Build Script (Linux / macOS)
# Builds the frontend (frontend/dist) and installs backend deps.
#
#   ./build.sh
#
# After building, run ./start.sh to serve everything on :8000
# ============================================================
set -euo pipefail
cd "$(dirname "$0")"

echo "==> Checking prerequisites..."
command -v node >/dev/null 2>&1 || { echo "Error: Node.js 18+ is required"; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "Error: Python 3.11+ is required"; exit 1; }

# ---------- Frontend ----------
echo "==> Building frontend (frontend/dist)..."
(
  cd frontend
  if [ -f package-lock.json ]; then npm ci; else npm install; fi
  npm run build
)

# ---------- Backend ----------
echo "==> Setting up backend virtualenv..."
(
  cd backend
  if [ ! -x venv/bin/python ]; then python3 -m venv venv; fi
  venv/bin/python -m pip install --upgrade pip --quiet
  venv/bin/python -m pip install -r requirements.txt
)

echo ""
echo "Build complete!"
echo "  Frontend build : frontend/dist"
echo "  Backend venv   : backend/venv"
echo ""
echo "Start locally with: ./start.sh"
echo "Or deploy with   : docker compose -f docker-compose.prod.yml up --build -d"
