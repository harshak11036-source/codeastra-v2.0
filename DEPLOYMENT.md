# BriefReady - Deployment Guide

This project supports three deployment shapes:

| Shape | Frontend | Backend | Database | Files |
|-------|----------|---------|----------|-------|
| **A. Single-Host Docker** | served by FastAPI | FastAPI | Supabase (or file fallback) | `Dockerfile` (root) |
| **B. Split Hosts** | Vercel | Render / Railway / Fly.io | Supabase | `vercel.json`, `render.yaml`, `railway.json`, `backend/fly.toml` |
| **C. Local Compose** | nginx container | FastAPI container | Supabase (or file fallback) | `docker-compose.yml` / `docker-compose.prod.yml` |

---

## 1. Supabase Setup (all shapes)

1. Create a project at https://supabase.com
2. Open **SQL Editor** and run, in order:
   - `supabase/migrations/20241209000001_initial_schema.sql`
   - `supabase/migrations/20241209000002_feature_gaps.sql`

   The second file adds consultation bookings, the editable document, and the
   reference gallery. It is safe to run on an existing database.
3. Copy from **Project Settings -> API**:
   - `SUPABASE_URL` (Project URL)
   - `SUPABASE_SERVICE_KEY` (service_role key - backend only!)
   - `SUPABASE_ANON_KEY` (anon key)
4. Put them in your `.env`:

```env
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_KEY=eyJ...
SUPABASE_ANON_KEY=eyJ...
```

> If Supabase is **not** configured, the backend automatically falls back to
> file storage (`backend/data/projects.json`). Good for demos, not for
> multi-instance production.

Optional CLI workflow:

```bash
npm i -g supabase
supabase login
supabase link --project-ref <your-ref>
supabase db push            # applies supabase/migrations/*.sql
```

---

## 2. Shape A - Single-Host Docker (simplest)

```bash
cp .env.example .env        # fill in Supabase + optional LLM keys
docker build -t briefready .
docker run -p 8000:8000 --env-file .env briefready
```

Open **http://localhost:8000** - one origin serves the SPA, `/api`, and
`/api/docs` (Swagger).

No `frontend/dist` build step needed manually: the Dockerfile builds it.

---

## 3. Shape B - Split Hosts (Vercel + Render/Railway/Fly)

### 3.1 Backend -> Render

1. Push the repo to GitHub.
2. Render Dashboard -> **New -> Blueprint** -> select the repo
   (`render.yaml` is auto-detected; rootDir is `backend`).
3. Set the secret env vars when prompted:
   `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `LLM_API_KEY` (optional).
4. Deploy. Note the URL, e.g. `https://briefready-api.onrender.com`.
5. Verify: `https://briefready-api.onrender.com/health` -> `{"status":"healthy"}`

### 3.2 Backend -> Railway

1. Railway -> **New Project -> Deploy from GitHub repo**.
2. Railway auto-detects the root `Dockerfile` and `railway.json`
   (single-host image). Set env vars in the service:
   `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_ANON_KEY`, `LLM_API_KEY`.
3. Generate a public domain -> note it.

### 3.3 Backend -> Fly.io

```bash
cd backend
fly launch --no-deploy          # keep the provided fly.toml
fly secrets set SUPABASE_URL=... SUPABASE_SERVICE_KEY=... LLM_API_KEY=...
fly deploy
```

### 3.4 Frontend -> Vercel

1. Push to GitHub, then Vercel -> **Add New -> Project** -> import repo.
2. Set **Root Directory** to `frontend`.
3. Framework preset: **Vite** (auto-detected). Build: `npm run build`,
   output: `dist` - already in `vercel.json`.
4. Add environment variable:
   - `VITE_API_BASE_URL` = `https://<your-backend>/api`
     (e.g. `https://briefready-api.onrender.com/api`)
5. Deploy. The SPA fallback rewrite is in `vercel.json`; deep links like
   `/brief/xxx` work.

> Important: `VITE_API_BASE_URL` is baked in at **build time**. After changing
> it, trigger a redeploy in Vercel.

### 3.5 CORS

The backend allows all origins by default (needed for Vercel preview URLs).
To lock it down, set on the backend host:

```env
CORS_ORIGINS=https://your-app.vercel.app,https://your-domain.com
```

---

## 4. Shape C - Docker Compose

Local/dev:

```bash
docker compose up --build
# frontend http://localhost:3000  |  backend http://localhost:8000
# optional local Postgres: docker compose --profile localdb up -d
```

Production-like:

```bash
cp .env.example .env
docker compose -f docker-compose.prod.yml up --build -d
```

The frontend nginx container proxies `/api/` to `http://backend:8000/api/`
(same-origin, no CORS needed).

---

## 5. Local Build Scripts (no Docker)

```powershell
# Windows
.\build.ps1        # builds frontend/dist + backend/venv
.\start.ps1        # serves app on http://localhost:8000
```

```bash
# Linux / macOS
./build.sh
./start.sh
```

---

## 6. Environment Variables Reference

| Variable | Where | Required | Purpose |
|----------|-------|----------|---------|
| `SUPABASE_URL` | backend | no* | Supabase project URL |
| `SUPABASE_SERVICE_KEY` | backend | no* | Supabase service_role key |
| `SUPABASE_ANON_KEY` | backend | no | Supabase anon key |
| `LLM_API_KEY` | backend | no | OpenAI-compatible key; without it rule-based analysis is used |
| `LLM_API_BASE` | backend | no | default `http://127.0.0.1:3001/v1` |
| `LLM_MODEL` | backend | no | default `gpt-oss-20b` |
| `TAVILY_API_KEY` | backend | no | live reference search; curated fallback without it |
| `CONSULTATION_MEET_URL` | backend | no | fixed Google Meet room (defaults to `https://meet.google.com/new`) |
| `CONSULTATION_ZOOM_URL` | backend | no | fixed Zoom room (defaults to the Zoom start URL) |
| `CORS_ORIGINS` | backend | no | comma-separated allowed origins |
| `PORT` | backend | no | default 8000 (auto-set by Render/Railway/Fly) |
| `VITE_API_BASE_URL` | frontend build | split-host only | full backend URL ending in `/api` |

\* Without Supabase the backend uses file persistence (single instance only).

---

## 7. Post-Deploy Checklist

- [ ] `GET /health` returns healthy on the backend host
- [ ] `GET /api/docs` loads Swagger UI
- [ ] Frontend loads and "Analyze Request" creates a project
- [ ] Project persists after a backend restart (Supabase row exists, or
      `backend/data/projects.json` when using file fallback)
- [ ] Client questionnaire link opens and bulk submit works
- [ ] Click-to-Explain opens definitions in the brief and questionnaire
- [ ] Checklist add/edit/reorder/delete and document save/reset work
- [ ] Reference gallery refreshes (live with Tavily, curated without)
- [ ] Consultation booking returns a join link and calendar link
- [ ] Export works: `.md`, `.csv`, `.docx`, `.xlsx`, `.pdf`
- [ ] `/settings` saves keys locally and `/api/settings/test` responds
- [ ] Deep link (e.g. `/brief/<id>`) loads directly in the browser
