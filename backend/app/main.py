"""
BriefReady Backend - FastAPI Application
AI-Powered Client Requirement Analysis Platform
"""

from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pathlib import Path
import os
import uuid
import logging

from app.api.routes import api_router
from app.models.project import Project, AnalysisResult, ClientAnswerSubmission
from app.services.brief_service import BriefService

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="BriefReady API",
    description="AI-Powered Client Requirement Analysis Platform",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

# CORS: configurable per environment via CORS_ORIGINS
# (comma-separated). "*" is included so anon frontends (Vercel preview
# URLs, LAN testing) keep working; credentials are echoed per-origin.
_cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://localhost:3000",
    ).split(",")
    if origin.strip()
]
if "*" not in _cors_origins:
    _cors_origins.append("*")

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routes
app.include_router(api_router, prefix="/api")

# Storage: Supabase (PostgreSQL) when configured, otherwise the
# file-backed JSON store. Best effort: failures never block startup.
from app.models.project import projects_db  # noqa: E402
from app.services.repository import init_storage  # noqa: E402
from app.services.supabase_client import is_supabase_configured  # noqa: E402

_loaded_projects = init_storage(projects_db)
if _loaded_projects:
    logger.info("Restored %d project(s) from persistent storage", _loaded_projects)

# Health check endpoint
@app.get("/health")
@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "BriefReady API",
        "storage": "supabase" if is_supabase_configured() else "file",
    }

# ---------------------------------------------------------------------------
# Serve the built frontend (single-host deployment)
# The frontend build lives in frontend/dist (created via `npm run build`).
# When present, FastAPI serves the SPA at "/" and every non-API path falls
# back to index.html so React Router deep links keep working on one host.
# ---------------------------------------------------------------------------
_FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
_FRONTEND_AVAILABLE = _FRONTEND_DIST.is_dir()

if _FRONTEND_AVAILABLE:
    if (_FRONTEND_DIST / "assets").is_dir():
        app.mount(
            "/assets",
            StaticFiles(directory=_FRONTEND_DIST / "assets"),
            name="frontend-assets",
        )

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str = ""):
        """Serve a real file from dist when it exists, otherwise the SPA shell."""
        if full_path:
            candidate = _FRONTEND_DIST / full_path
            if candidate.is_file():
                return FileResponse(candidate)
        return FileResponse(_FRONTEND_DIST / "index.html")
else:

    @app.get("/")
    async def root():
        return {"name": "BriefReady API", "version": "1.0.0"}


# Catch-all error handler for the whole application
@app.exception_handler(Exception)
async def generic_exception_handler(request, exc):
    logger.exception("Unhandled exception: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal server error: {str(exc)}"}
    )

logger.info("BriefReady API initialized")