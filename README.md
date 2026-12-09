# BriefReady

AI-powered client requirement analysis platform that transforms vague client requests into structured, editable project briefs.

## Overview

BriefReady helps freelancers, indie devs, and small agencies save 30-60 minutes per project by automatically:
- Extracting and classifying requirements (Confirmed/Unclear/Missing)
- Detecting vague terms with context-specific explanations
- Generating clarifying questions for clients
- Creating shareable client questionnaires
- Recommending service tiers with budget alignment

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React 18, TypeScript, Vite |
| **UI Library** | Tailwind CSS, shadcn/ui (Radix) |
| **Backend** | Python 3.11+, FastAPI |
| **Database** | Supabase (PostgreSQL) |
| **LLM** | OpenAI-compatible router — FreeLLMAPI free tier (local, `http://127.0.0.1:3001/v1`); rule-based fallback |
| **Export** | python-docx, WeasyPrint |

## Project Structure

```
CodeAstra/
├── frontend/              # React + TypeScript frontend
│   ├── src/
│   │   ├── pages/         # Home, Analyze, Brief, Questionnaire
│   │   ├── components/    # UI components
│   │   ├── lib/           # API client, utilities
│   │   └── types/         # TypeScript interfaces
│   └── ...
├── backend/               # FastAPI backend
│   ├── app/
│   │   ├── api/           # API routes
│   │   ├── models/        # Pydantic schemas
│   │   ├── services/      # Business logic
│   │   └── main.py        # App entry point
│   ├── requirements.txt
│   └── Dockerfile
└── README.md
```

## Quick Start — Single Host

Both the React frontend and the FastAPI backend run from **one link**. The
backend builds the frontend into `frontend/dist` and serves it at `/`, with the
API living on the same origin under `/api` (no CORS or proxy needed at runtime).

```bash
./start.sh
```

Then open **`http://localhost:8000`** — that single link serves:

| Path | What you get |
|------|--------------|
| `/` | The BriefReady React app |
| `/analyze`, `/brief/:id`, `/client/:id` | App routes (SPA deep-link fallback) |
| `/api/...` | The FastAPI backend |
| `/api/docs` | Interactive API docs (Swagger) |

Useful flags:

```bash
./start.sh --rebuild   # force a fresh frontend build before serving
PORT=9000 ./start.sh    # serve on a different port
```

> On the same machine, `http://localhost:8000` is the link. To reach it from
> another device on your network, use the machine's LAN IP, e.g.
> `http://192.168.1.20:8000` (the server already binds `0.0.0.0`).

## Development Setup

Run the two halves separately (hot-reload) if you prefer:

### Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The frontend proxy is configured to forward `/api` requests to the backend.

## Features

### 1. Requirement Extraction
- Parses client requests for structured requirements
- Classifies as Feature, Constraint, Deadline, Responsibility, Budget, or Deliverable
- Provides confidence scores and source citations

### 2. Vague Term Detection
- Detects 25+ common vague terms (fast, modern, simple, etc.)
- Provides interpretations and importance levels
- Links to exact source positions in original text

### 3. Editable Project Brief
- Complete brief display with all extracted information
- Checklist for tracking clarification items
- Version history support

### 4. Client Questionnaire
- Shareable questionnaire (no auth required)
- Multiple question types (text, number, yes/no, multiple-choice)
- Auto-save and sync back to brief

### 5. Service Tier Recommendations
- Three tiers: Starter, Professional, Enterprise
- Features, exclusions, prices, and timelines
- Budget alignment suggestions

### 6. Export & Share
- DOCX, PDF, Markdown, CSV export options
- Professional formatting with all details

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/analyse` | Analyze a client request |
| GET | `/api/projects/{id}` | Get project brief |
| POST | `/api/projects/{id}/answers` | Submit client answer |
| GET | `/api/projects/{id}/export/{format}` | Export brief |

## Roadmap

- [x] Core API endpoints
- [x] Requirement extraction
- [x] Vague term detection
- [x] Client questionnaire
- [x] Service tier recommendations
- [x] Document exports
- [x] Supabase integration (PostgreSQL via supabase-py; file fallback when unconfigured)
- [x] LLM integration (FreeLLMAPI free tier, OpenAI-compatible; rule-based fallback)
- [ ] Real-time updates
- [ ] Authentication & user management

## License

MIT