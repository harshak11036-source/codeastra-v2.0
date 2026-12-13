import os
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session
from sqlalchemy.pool import NullPool, QueuePool

from app.core.config import settings
from app.db.models import Base

# Serverless platforms create many short-lived processes/instances. A normal
# per-process pool would exhaust Supabase connections, so use NullPool there.
_SERVERLESS = bool(
    os.getenv("VERCEL")
    or os.getenv("AWS_LAMBDA_FUNCTION_NAME")
    or os.getenv("SERVERLESS")
)

# SQLite doesn't support connect_timeout or pool settings
_is_sqlite = settings.DATABASE_URL.startswith("sqlite")

if _is_sqlite:
    _engine_options = {
        "pool_pre_ping": True,
        "echo": settings.DEBUG,
        "connect_args": {"check_same_thread": False},
        "poolclass": NullPool,
    }
else:
    _engine_options = {
        "pool_pre_ping": True,
        "echo": settings.DEBUG,
        "connect_args": {"connect_timeout": 10},
    }
    if _SERVERLESS:
        _engine_options["poolclass"] = NullPool
    else:
        _engine_options.update(
            poolclass=QueuePool,
            pool_size=settings.DATABASE_POOL_SIZE,
            max_overflow=settings.DATABASE_MAX_OVERFLOW,
            pool_recycle=1800,
            pool_timeout=30,
        )

engine = create_engine(settings.DATABASE_URL, **_engine_options)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Session:
    """Dependency for getting DB session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create tables directly (development convenience, not a migration)."""
    Base.metadata.create_all(bind=engine)


def run_migrations() -> None:
    """Apply Alembic migrations to the configured database.

    Intended for a single deploy/release step, not for every serverless
    invocation. Set RUN_MIGRATIONS=true on a normal container host, or run
    ``alembic upgrade head`` from the backend directory before deploying.
    """
    from alembic import command
    from alembic.config import Config

    backend_root = Path(__file__).resolve().parents[2]
    alembic_config = Config(str(backend_root / "alembic.ini"))
    alembic_config.set_main_option(
        "script_location", str(backend_root / "alembic")
    )
    # Alembic's ConfigParser treats % specially; escape it for passwords.
    alembic_config.set_main_option(
        "sqlalchemy.url", settings.DATABASE_URL.replace("%", "%%")
    )

    # Serialize migrations across concurrently starting instances.
    lock_key = 0x62726965  # "brie"
    is_postgres = settings.DATABASE_URL.startswith(("postgresql://", "postgresql+"))
    lock_connection = engine.connect() if is_postgres else None
    try:
        if lock_connection is not None:
            lock_connection.execute(
                text("SELECT pg_advisory_lock(:key)"), {"key": lock_key}
            )
        command.upgrade(alembic_config, "head")
    finally:
        if lock_connection is not None:
            try:
                lock_connection.execute(
                    text("SELECT pg_advisory_unlock(:key)"), {"key": lock_key}
                )
            finally:
                lock_connection.close()


def dispose_db() -> None:
    engine.dispose()


def drop_db() -> None:
    """Drop all database tables (use with caution!)."""
    Base.metadata.drop_all(bind=engine)
