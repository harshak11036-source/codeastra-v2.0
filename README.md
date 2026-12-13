# BriefReady

**AI-Powered Client Requirement Analysis & Project Planning Platform**

Turn vague client requests into clear, actionable briefs with AI-powered extraction, ambiguity detection, client questionnaires, and transparent cost estimation.

## The Problem

Freelancers and small teams receive vague project requests like:

> "Build a modern website quickly. Make it user-friendly and secure. We need it ASAP. Budget is around $5,000."

This lacks page count, features, definitions of "modern"/"user-friendly", a real deadline, security requirements, and a budget breakdown. Developers guess, and scope creep follows.

## The Solution

BriefReady accepts the raw request and returns:

1. **Side-by-side view** - Original request alongside the analysis
2. **Confirmed / Unclear / Missing classification** - Every item cites its exact source quote
3. **Vague term detection** - "modern", "ASAP", "simple" flagged with context
4. **Editable brief & checklist** - Built only from confirmed details
5. **Client questionnaire** - Shareable with inline tech explanations; answers sync back
6. **Dynamic estimator** - Transparent formula, editable inputs, CSV export
7. **Multi-provider AI** - Bring your own keys (OpenAI, Anthropic, Gemini, Groq, Together, NVIDIA)
8. **Voice input** - Record, transcribe, correct, extract with quote verification
9. **Developer matching** - Portfolios, rates, consultation booking
10. **Export** - PDF, DOCX, Markdown, CSV, Excel

## Architecture

```
┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│ React + Vite │─────▶│   FastAPI    │─────▶│  PostgreSQL  │
│  (frontend)  │      │  (backend)   │      │  (database)  │
└──────────────┘      └──────┬───────┘      └──────────────┘
       ▲                     │
       │              ┌──────┴───────┐
       │              ▼              ▼
┌──────┴───────┐  ┌────────────┐  ┌────────────┐
│ Nginx or CDN │  │ AI engines │  │  Supabase  │
│ single entry │  │ 6 providers│  │  Storage   │
└──────────────┘  └────────────┘  └────────────┘
```

With the unified Docker profile everything is served through one URL:
**http://localhost:3000**. Native development uses the Vite dev server on
`http://localhost:5173` and the API on `http://127.0.0.1:8000`.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, TipTap |
| Backend | FastAPI, Python 3.11+ (Docker uses 3.12), Pydantic v2, SQLAlchemy |
| Database | PostgreSQL 16 (local, Supabase, or any managed PostgreSQL) |
| Auth | Local JWT + bcrypt (no third-party auth service) |
| Rate limiting | In-process fixed window (single instance; edge/shared limiter for scale) |
| AI | OpenAI, Anthropic, Google Gemini, Groq, Together AI, NVIDIA NIM |
| Files | Supabase Storage or local disk (voice uploads) |
| Docs | python-docx, WeasyPrint with ReportLab fallback |
| Deploy | Vercel + Supabase + Render/Railway/Fly/VM, or Docker Compose + Nginx |

## Quick Start (Docker)

Prerequisites: Docker Engine + Docker Compose v2.

```bash
cd briefready

# 1. Configure
cp .env.example .env
# Edit .env: set SECRET_KEY and ENCRYPTION_KEY (see below).
# Optionally add AI provider keys; users can also add keys inside the app.

# 2. Start the development stack (hot reload)
docker compose -f docker-compose.unified.yml --profile dev up -d --build

# 3. Open the app
#    App:      http://localhost:3000
#    API docs: http://localhost:3000/docs
#    Health:   http://localhost:3000/health
```

Or use the helper script:

```bash
./start-unified.sh dev
```

Seed the demo login entities (admin, developers, client):

```bash
docker compose -f docker-compose.unified.yml --profile dev exec backend \
  python -m app.db.seed_accounts
```

Demo accounts:

| Role | Email | Password | Scope |
| --- | --- | --- | --- |
| Admin / owner | `admin@briefready.com` | `Admin@1234` | Company-wide console, users, developers, briefs, consultations |
| Developer | `developer@briefready.com` | `Dev@1234` | Assigned tasks, consultations, developer profile |
| Developer | `mani@briefready.com` | `Mani@1234` | Assigned tasks, consultations, developer profile |
| Developer | `giridhar@briefready.com` | `Giridhar@1234` | Assigned tasks, consultations, developer profile |
| Client | `client@briefready.com` | `Client@1234` | Own briefs, voice briefs, chat, consultations, feedback |

### Cross-role demo dataset (client + developer + admin)

A second, fully connected demo dataset seeds one realistic project with
requirements, questions, checklist tasks, meeting requests (one pending, one
confirmed with a meeting link), chat messages, and notifications for all three
roles. It is idempotent — running it again never duplicates data.

```bash
# Docker
docker compose -f docker-compose.unified.yml --profile dev exec backend \
  python -m app.db.seed_demo

# Local (from backend/)
python -m app.db.seed_demo
```

| Role | Email | Password | What you see on first login |
| --- | --- | --- | --- |
| Client | `client@demo.com` | `Demo@1234` | "E-commerce store for Demo Retail" brief, tasks, meetings, notifications |
| Developer | `dev@demo.com` | `Demo@1234` | 3 assigned tasks, pending + confirmed meetings, notifications |
| Admin | `admin@demo.com` | `Demo@1234` | All users/developers/briefs, meeting approvals, task assignment |

Cross-role workflows (all through the shared API/database, dashboards poll
every 15–20 s so no refresh is needed):

- Client books a meeting → developer + admin see it as pending → developer
  accepts/declines/reschedules/adds a Meet or Zoom link → client sees the
  status and link, with a notification.
- Developer updates a task status → client's checklist and admin's brief
  detail update, with notifications.
- Admin approves/rejects meetings, assigns developers to tasks, edits user
  roles or developer profiles → the affected client and developer are
  notified and their views update.

Stop everything:

```bash
docker compose -f docker-compose.unified.yml --profile dev down
```

Generate the required keys:

```bash
# SECRET_KEY
openssl rand -base64 32

# ENCRYPTION_KEY (Fernet)
python3 -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

## Production Mode

```bash
docker compose -f docker-compose.unified.yml --profile prod up -d --build
```

Production uses optimized multi-stage builds, four Uvicorn workers, and static frontend assets served by Nginx. Both modes expose one port (`3000`); PostgreSQL stays on the internal Docker network.

## Local Development Without Docker

### Windows (one command)

Prerequisites: Python 3.11+ and Node.js 18+ on PATH.

Double-click `start-local.cmd`, or run from PowerShell:

```powershell
.\start-local.ps1
```

This opens two windows:

- Backend/API: http://127.0.0.1:8000 (interactive docs at `/docs`)
- Web app: http://localhost:5173

On first run it creates a SQLite database at `backend/test.db` and seeds a
complete demo account:

```
test@briefready.in / password
```

To reset the demo, stop the backend, delete `backend/test.db`, then run the
script again. No PostgreSQL, Docker, or AI API keys are required: AI features
fall back to local/heuristic behaviour when no key is configured. Add provider
keys inside the app under **Settings → AI Providers**.

To start the services separately, run `start-backend.ps1` and
`start-frontend.ps1` in two PowerShell windows.

### Manual (any OS)

```bash
# Backend
cd backend
pip install -r requirements.txt
export DATABASE_URL=sqlite:///./test.db
export SECRET_KEY="replace-with-32-plus-random-characters"
export ENCRYPTION_KEY="replace-with-a-fernet-key"
python test_all_features.py   # first run only: create and seed the database
python -m uvicorn app.main:app --reload --port 8000

# Frontend (second terminal)
cd frontend
npm install
npm run dev
```

Set `DATABASE_URL` to a PostgreSQL URL to use PostgreSQL instead of SQLite.
The Vite dev server proxies `/api` to port 8000.

## Project Structure

```
briefready/
├── frontend/                 # React + Vite + Tailwind
│   ├── src/
│   │   ├── components/       # UI, layout, feature components
│   │   ├── pages/            # Route pages
│   │   ├── hooks/            # Custom hooks
│   │   ├── contexts/         # Auth, theme
│   │   ├── lib/              # API client, constants, utils
│   │   └── types/            # TypeScript types
│   ├── Dockerfile.dev
│   ├── Dockerfile.prod
│   └── nginx.conf
├── backend/                  # FastAPI
│   ├── app/
│   │   ├── api/v1/           # API routes
│   │   ├── core/             # Config, security, encryption
│   │   ├── db/               # Models, session
│   │   ├── schemas/          # Pydantic schemas
│   │   └── services/         # Business logic, AI providers
│   ├── Dockerfile
│   └── Dockerfile.dev
├── nginx/                    # Reverse proxy (single entry point)
│   ├── nginx.conf
│   └── templates/default.conf.template
├── docker-compose.unified.yml
├── docker-compose.yml
├── start-unified.sh
└── verify.sh
```

## Key Features

### Core Workflow
- Paste request → extract requirements
- Confirmed / Unclear / Missing classification with source quotes
- Vague term detection with context explanations
- Editable brief + checklist
- Shareable client questionnaire with tech explanations
- Export: PDF, DOCX, Markdown, CSV, Excel

### Enhancements
- Multiple-choice questions with "type your own"
- Inline tech-term explanations
- Client answers sync to the brief
- Checklist priority ordering
- Constraints listing
- Budget-based feature prioritization
- Reference websites (admin-curated)
- Risk score with formula
- Client acknowledgement sheet

### Declared Improvements
- **Multi-provider AI Keys** - Users bring their own keys; keys are encrypted at rest and testable per provider
- **Voice-to-Project Brief** - Record → transcribe → correct → extract
- **Dynamic Estimator** - Transparent formula, editable inputs, CSV export

### Additional
- Feedback community (vote, comment, moderate)
- Maintenance reminders (recurring, snooze)
- AI chatbot (RAG on project data, cites sources)
- Domain explorer with verified registrar links

## Verification

With the stack running:

```bash
./verify.sh
```

This checks the frontend, health endpoint, API docs, authentication, project creation, and every feature router through `http://localhost:3000`.

## Security

- API keys encrypted at rest with Fernet
- Keys never returned to the frontend or written to logs
- Local JWT auth with bcrypt; legacy hashes upgraded on login
- Token versioning revokes existing sessions after a password change
- Per-IP general and stricter authentication rate limits
- Single-use, expiring signed URLs for audio uploads
- Production startup rejects weak secrets, DEBUG, insecure cookies, and non-HTTPS origins
- Per-user project authorization at the query layer
- Input validation with Pydantic
- No training on user data

## Accessibility

- WCAG 2.1 AA target
- Semantic HTML and ARIA labels
- Keyboard navigation and focus management
- Contrast checked in both light and dark themes

## Testing

```bash
# Backend compile + import check
cd backend
python -m compileall -q app alembic
python -c "from app.main import app; print(len(app.routes))"

# Frontend typecheck + production build
cd frontend
npx tsc --noEmit
npm run build

# Full stack smoke test (unified Docker profile)
./verify.sh
```

CI runs the frontend build, backend compile/import check, and both Docker builds.

## Deployment

### Recommended managed setup

- **Frontend:** Vercel (root `vercel.json`, `VITE_API_URL` points at the API)
- **Database:** Supabase PostgreSQL (pooled connection string with `sslmode=require`)
- **Audio storage:** Supabase Storage (falls back to persistent local disk)
- **Backend:** Render, Railway, Fly.io, or a VM — an always-on container, not a serverless function

See [`docs/DEPLOYMENT_VERCEL_SUPABASE.md`](docs/DEPLOYMENT_VERCEL_SUPABASE.md) for
environment variables, migrations, CORS, health checks, and post-deploy tests.
`backend/Dockerfile` and `render.yaml` are included.

### Self-hosted Docker

BriefReady also runs anywhere Docker runs:

1. Provision a Linux host with Docker + Compose v2.
2. Copy the repository and create `.env` with production secrets.
3. Run `docker compose -f docker-compose.unified.yml --profile prod up -d --build`.
4. Put a TLS-terminating proxy (Caddy, Traefik, or cloud load balancer) in front of port 3000.

Both paths use the same PostgreSQL schema and Alembic migrations. Hosted auth,
RLS, or other platform SDKs are not required.

## Team

| Role | Name |
|------|------|
| Managing Director | G V Adithiyha |
| CEO | Harsha K |

## License

MIT License.
