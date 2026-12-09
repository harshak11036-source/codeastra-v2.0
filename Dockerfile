# ============================================================
# BriefReady - Single-Host Production Image
# Builds the React frontend and serves it (plus the API)
# from the FastAPI backend on one port.
#
#   docker build -t briefready .
#   docker run -p 8000:8000 --env-file .env briefready
#
# Access the app at http://localhost:8000
# ============================================================

# ---------- Stage 1: build the frontend ----------
FROM node:18-alpine AS frontend-builder

WORKDIR /frontend

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
# Same-origin /api (served by FastAPI) - no URL needed
RUN npm run build

# ---------- Stage 2: backend + frontend ----------
FROM python:3.11-slim

WORKDIR /app

# System dependencies for WeasyPrint (Debian bookworm package names)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpango-1.0-0 \
    libpangoft2-1.0-0 \
    libharfbuzz0b \
    libcairo2 \
    libgdk-pixbuf-2.0-0 \
    libffi-dev \
    shared-mime-info \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/app ./app

# main.py resolves frontend/dist as parents[2]/frontend/dist -> /app/frontend/dist
COPY --from=frontend-builder /frontend/dist ./frontend/dist

RUN useradd -m appuser \
    && mkdir -p /app/data \
    && chown -R appuser:appuser /app
USER appuser

ENV PORT=8000
EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
