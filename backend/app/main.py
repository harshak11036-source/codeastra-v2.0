from contextlib import asynccontextmanager

import structlog
from fastapi import Depends, FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api.v1 import (
    admin,
    ai_providers,
    auth,
    chat,
    checklist,
    consultations,
    contact,
    developer_portal,
    developers,
    domain,
    estimator,
    export,
    extraction,
    feedback,
    maintenance,
    notifications,
    projects,
    questions,
    voice,
)
from app.core.config import settings
from app.core.rate_limiter import rate_limit_dependency
from app.db.session import engine, init_db, run_migrations

# Configure structured logging
structlog.configure(
    processors=[
        structlog.stdlib.filter_by_level,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.stdlib.PositionalArgumentsFormatter(),
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        structlog.processors.UnicodeDecoder(),
        structlog.processors.JSONRenderer(),
    ],
    context_class=dict,
    logger_factory=structlog.stdlib.LoggerFactory(),
    wrapper_class=structlog.stdlib.BoundLogger,
    cache_logger_on_first_use=True,
)

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("starting_up", app_name=settings.APP_NAME, env=settings.APP_ENV)

    if settings.RUN_MIGRATIONS:
        logger.info("running_database_migrations")
        run_migrations()
    elif settings.AUTO_CREATE_TABLES:
        logger.info("creating_database_tables")
        init_db()
    else:
        logger.info("database_schema_management_skipped")

    logger.info(
        "storage_configured",
        backend="supabase" if settings.supabase_storage_enabled else "local",
    )

    yield
    logger.info("shutting_down", app_name=settings.APP_NAME)


app = FastAPI(
    title=settings.APP_NAME,
    description="AI-Powered Client Requirement Analysis & Project Planning Platform",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None,
    dependencies=[Depends(rate_limit_dependency)],
)

# CORS. FRONTEND_URL is a comma-separated allowlist so production and Vercel
# preview deployments can both be permitted. CORS_ORIGIN_REGEX can cover
# dynamic preview hostnames.
frontend_origins = [
    origin.strip() for origin in settings.FRONTEND_URL.split(",") if origin.strip()
]
# Localhost origins are a development convenience only. Production must use
# the HTTPS origins listed in FRONTEND_URL / CORS_ORIGIN_REGEX.
dev_origins = (
    ["http://localhost:5173", "http://127.0.0.1:5173"]
    if not settings.is_production
    else []
)
allowed_origins = list(dict.fromkeys(frontend_origins + dev_origins))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    max_age=600,
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Permissions-Policy", "camera=(), geolocation=(), microphone=(self)"
    )
    if settings.is_production:
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=63072000; includeSubDomains"
        )
    return response


# API Routes
app.include_router(auth.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(developer_portal.router, prefix="/api/v1")
app.include_router(projects.router, prefix="/api/v1")
app.include_router(extraction.router, prefix="/api/v1")
app.include_router(questions.router, prefix="/api/v1")
app.include_router(checklist.router, prefix="/api/v1")
app.include_router(developers.router, prefix="/api/v1")
app.include_router(consultations.router, prefix="/api/v1")
app.include_router(ai_providers.router, prefix="/api/v1")
app.include_router(voice.router, prefix="/api/v1")
app.include_router(notifications.router, prefix="/api/v1")
app.include_router(estimator.router, prefix="/api/v1")
app.include_router(feedback.router, prefix="/api/v1")
app.include_router(chat.router, prefix="/api/v1")
app.include_router(maintenance.router, prefix="/api/v1")
app.include_router(export.router, prefix="/api/v1")
app.include_router(domain.router, prefix="/api/v1")
app.include_router(contact.router, prefix="/api/v1")


def _database_healthy() -> bool:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


@app.get("/health/live")
async def liveness_check():
    """Process liveness check; does not touch the database."""
    return {"status": "alive", "app": settings.APP_NAME, "version": "1.0.0"}


@app.get("/health")
@app.get("/health/ready")
async def health_check():
    """Readiness check including database connectivity."""
    if not _database_healthy():
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "unavailable",
                "app": settings.APP_NAME,
                "database": "unreachable",
            },
        )
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "version": "1.0.0",
        "database": "ok",
    }


@app.get("/")
async def root():
    payload = {"message": "Welcome to BriefReady API", "health": "/health"}
    if settings.DEBUG:
        payload["docs"] = "/docs"
    return payload


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.DEBUG,
    )
