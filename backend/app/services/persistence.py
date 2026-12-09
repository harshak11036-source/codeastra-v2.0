"""
Persistence - file-backed storage so projects survive backend restarts.

Projects live in an in-memory dict (projects_db). On every mutation we
mirror the whole database to backend/data/projects.json (atomic write),
and on startup we load it back. The file is small (a few KB per project)
so writing the full snapshot each time is cheap and always consistent.

Consultations use the same pattern (consultations.json) so the pre-workflow
booking flow works without Supabase too.
"""

import json
import logging
import os
import tempfile
from pathlib import Path
from typing import Any, Dict

logger = logging.getLogger(__name__)

_DATA_DIR = Path(__file__).resolve().parents[2] / "data"
_FILE = _DATA_DIR / "projects.json"
_CONSULTATIONS_FILE = _DATA_DIR / "consultations.json"


def _default(obj: Any) -> Any:
    """JSON encoder for Pydantic models and arbitrary objects."""
    if hasattr(obj, "model_dump"):
        return obj.model_dump(mode="json")
    return str(obj)


def _load(file: Path, label: str) -> Dict[str, dict]:
    try:
        if not file.is_file():
            return {}
        data = json.loads(file.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            return data
        logger.warning("Persisted %s file has unexpected shape; ignoring", label)
    except Exception as exc:
        logger.warning("Failed to load persisted %s: %s", label, exc)
    return {}


def _save(data: Dict[str, dict], file: Path, label: str, prefix: str) -> None:
    """Atomically persist a snapshot to disk (best effort)."""
    try:
        _DATA_DIR.mkdir(parents=True, exist_ok=True)
        snapshot = json.dumps(data, default=_default, indent=2)
        fd, tmp_path = tempfile.mkstemp(dir=_DATA_DIR, prefix=prefix, suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                fh.write(snapshot)
            os.replace(tmp_path, file)
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
    except Exception as exc:
        # Persistence is best-effort; never break the API because of it.
        logger.warning("Failed to persist %s: %s", label, exc)


def load_projects(projects_db: Dict[str, dict]) -> int:
    """Load persisted projects into the in-memory db. Returns count loaded."""
    data = _load(_FILE, "projects")
    if data:
        projects_db.update(data)
    return len(data)


def save_projects(projects_db: Dict[str, dict]) -> None:
    _save(projects_db, _FILE, "projects", "projects-")


def load_consultations(consultations_db: Dict[str, dict]) -> int:
    data = _load(_CONSULTATIONS_FILE, "consultations")
    if data:
        consultations_db.update(data)
    return len(data)


def save_consultations(consultations_db: Dict[str, dict]) -> None:
    _save(consultations_db, _CONSULTATIONS_FILE, "consultations", "consultations-")
