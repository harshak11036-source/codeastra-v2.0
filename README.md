# BriefReady

AI-powered client requirement analysis platform that transforms vague client requests into structured, editable project briefs.

## Overview

BriefReady helps freelancers, indie devs, and small agencies save 30-60 minutes per project by automatically:
- Extracting and classifying requirements (Confirmed/Unclear/Missing)
- Detecting vague terms with in-context highlighting and Click-to-Explain definitions
- Generating clarifying questions for clients
- Creating shareable client questionnaires
- Fetching relevant reference websites (live search or curated)
- Building an editable delivery checklist and project document
- Booking a Google Meet / Zoom kickoff consultation
- Recommending scope-scaled service tiers with budget alignment
- Exporting PDF, DOCX, XLSX, Markdown, and CSV

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React 18, TypeScript, Vite |
| **UI Library** | Tailwind CSS, shadcn/ui (Radix) |
| **Backend** | Python 3.11+, FastAPI |
| **Database** | Supabase (PostgreSQL) |
| **LLM** | OpenAI-compatible router — FreeLLMAPI free tier (local, `http://127.0.0.1:3001/v1`); rule-based fallback |
| **Search** | Tavily API (optional; curated reference gallery fallback) |
| **Export** | python-docx, WeasyPrint/ReportLab fallback, openpyxl, csv |

## Project Structure

```
CodeAstra/
├── frontend/              # React + TypeScript frontend
│   ├── src/
│   │   ├── pages/         # Home, Analyze, Brief, Questionnaire, Settings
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

### 2. Vague Term Detection & Click-to-Explain
- Detects 25+ common vague terms (fast, modern, simple, etc.)
- Highlights them in context inside the original request
- Provides plain-language definitions, interpretations, and importance levels
- Technical terms in questions are clickable too, so clients never need to leave the page

### 3. Editable Brief, Checklist & Document
- Complete brief display with all extracted information
- Add, edit, reorder, remove, and re-status checklist items
- Rich-text project document generated from the brief, editable in place
- Save/reset the document; exports always use the latest saved version

### 4. Client Questionnaire
- Shareable questionnaire (no auth required)
- Multiple question types (text, number, yes/no, multiple-choice, multi-select)
- MCQ options include a "Type your own answer" field
- Click-to-Explain definitions on questions and hints
- Auto-save and sync back to brief

### 5. Reference Website Gallery
- Fetches live references with a Tavily key
- Falls back to a curated, domain-aware gallery without a key

### 6. Consultation Booking
- Optional Google Meet / Zoom kickoff call before or after scoping
- Instant join link and add-to-calendar URL

### 7. Service Tier Recommendations
- Tier 1 (Highest), Tier 2 (Mid), Tier 3 (Basic)
- Prices, estimated hours, and timelines scale with scope complexity
- Features, exclusions, and budget alignment suggestions

### 8. Export & Share
- PDF, DOCX, XLSX, Markdown, and CSV export options
- Professional formatting with all details, including the edited document

### 9. API Key Settings
- Plug in your own LLM and Tavily search keys
- Keys are stored in the browser only and sent per request as headers
- "Test connection" checks both services without storing secrets server-side

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/analyse` | Analyze a client request |
| GET | `/api/projects` | List recent projects |
| GET | `/api/projects/{id}` | Get project brief |
| PUT | `/api/projects/{id}/analysis` | Save requirement/checklist edits |
| POST | `/api/projects/{id}/checklist` | Add a checklist item |
| PATCH | `/api/projects/{id}/checklist/{itemId}` | Edit/status a checklist item |
| POST | `/api/projects/{id}/checklist/reorder` | Reorder checklist items |
| DELETE | `/api/projects/{id}/checklist/{itemId}` | Remove a checklist item |
| PUT | `/api/projects/{id}/document` | Save the edited project document |
| POST | `/api/projects/{id}/document/reset` | Regenerate the document |
| POST | `/api/projects/{id}/references/refresh` | Refresh the reference gallery |
| POST | `/api/projects/{id}/answers` | Submit client answer |
| POST | `/api/projects/{id}/answers/bulk` | Submit all client answers |
| POST | `/api/projects/{id}/service-tier` | Select a delivery tier |
| GET | `/api/projects/{id}/export/{format}` | Export brief (`pdf`, `docx`, `xlsx`, `md`, `csv`) |
| POST | `/api/consultations` | Book a Meet/Zoom consultation |
| GET | `/api/consultations/{id}` | Read a consultation booking |
| POST | `/api/settings/test` | Validate per-request LLM/search keys |

## Roadmap

- [x] Core API endpoints
- [x] Requirement extraction
- [x] Vague term detection
- [x] Client questionnaire
- [x] Service tier recommendations
- [x] Document exports
- [x] Supabase integration (PostgreSQL via supabase-py; file fallback when unconfigured)
- [x] LLM integration (FreeLLMAPI free tier, OpenAI-compatible; rule-based fallback)
- [x] In-context vague-term highlighting and Click-to-Explain
- [x] Dynamic checklist CRUD and editable project document
- [x] Reference gallery with live search and curated fallback
- [x] Consultation booking with Meet/Zoom and calendar links
- [x] PDF, DOCX, XLSX, Markdown, and CSV exports
- [x] Scope-scaled Tier 1/2/3 pricing and timelines
- [x] Browser-stored API keys with per-request headers
- [ ] Real-time updates
- [ ] Authentication & user management

## License

MIT