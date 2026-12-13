import logging
import uuid
from pathlib import Path
from typing import Optional

import aiofiles
import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

_ALLOWED_AUDIO_EXTENSIONS = {
    ".wav",
    ".mp3",
    ".mpeg",
    ".ogg",
    ".webm",
    ".m4a",
    ".mp4",
}


class StorageService:
    """Audio storage backed by Supabase Storage or local disk.

    Supabase Storage is used when SUPABASE_URL and
    SUPABASE_SERVICE_ROLE_KEY are configured; otherwise files are written to
    UPLOAD_STORAGE_PATH. Keys are relative paths like
    ``<user-id>/<uuid>.webm`` and are safe to persist in the database.
    """

    def __init__(self) -> None:
        self.storage_path = Path(settings.UPLOAD_STORAGE_PATH)
        self.supabase_url = (settings.SUPABASE_URL or "").rstrip("/")
        self.supabase_key = settings.SUPABASE_SERVICE_ROLE_KEY or ""
        self.bucket = settings.SUPABASE_STORAGE_BUCKET
        self.use_supabase = (
            settings.UPLOAD_STORAGE_BACKEND == "supabase"
            and settings.supabase_storage_enabled
        )
        self._bucket_checked = False

        if not self.use_supabase:
            self.storage_path.mkdir(parents=True, exist_ok=True)

    def new_key(self, user_id: str, filename: str) -> str:
        """Generate a collision-resistant storage key for an audio file."""
        extension = Path(filename or "").suffix.lower()
        if extension not in _ALLOWED_AUDIO_EXTENSIONS:
            extension = ".webm"
        return f"{user_id}/{uuid.uuid4()}{extension}"

    def _local_path(self, key: str) -> Path:
        root = self.storage_path.resolve()
        candidate = (root / key).resolve()
        if candidate != root and root not in candidate.parents:
            raise ValueError("Invalid storage key")
        return candidate

    def _headers(self, content_type: Optional[str] = None) -> dict:
        headers = {
            "apikey": self.supabase_key,
            "Authorization": f"Bearer {self.supabase_key}",
        }
        if content_type:
            headers["Content-Type"] = content_type
        return headers

    async def _ensure_bucket(self) -> None:
        if self._bucket_checked:
            return

        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{self.supabase_url}/storage/v1/bucket",
                headers=self._headers("application/json"),
                json={
                    "id": self.bucket,
                    "name": self.bucket,
                    "public": False,
                },
            )

        # 400/409 means the bucket already exists.
        if response.status_code not in (200, 201, 400, 409):
            response.raise_for_status()
        self._bucket_checked = True

    def _object_url(self, key: str) -> str:
        return f"{self.supabase_url}/storage/v1/object/{self.bucket}/{key}"

    async def save(
        self,
        key: str,
        data: bytes,
        content_type: str = "application/octet-stream",
    ) -> None:
        if self.use_supabase:
            await self._ensure_bucket()
            headers = self._headers(content_type)
            headers["x-upsert"] = "true"

            async with httpx.AsyncClient(timeout=60) as client:
                response = await client.post(
                    self._object_url(key), headers=headers, content=data
                )
                if response.status_code == 404:
                    # A stale/missing bucket cache is the usual cause; retry once.
                    self._bucket_checked = False
                    await self._ensure_bucket()
                    response = await client.post(
                        self._object_url(key), headers=headers, content=data
                    )
                response.raise_for_status()
            return

        path = self._local_path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        async with aiofiles.open(path, "wb") as file:
            await file.write(data)

    async def read(self, key: str) -> bytes:
        if self.use_supabase:
            async with httpx.AsyncClient(timeout=60) as client:
                response = await client.get(
                    self._object_url(key), headers=self._headers()
                )
                response.raise_for_status()
                return response.content

        path = self._local_path(key)
        if not path.exists():
            raise FileNotFoundError(f"Audio file not found: {key}")
        async with aiofiles.open(path, "rb") as file:
            return await file.read()

    async def delete(self, key: Optional[str]) -> None:
        if not key:
            return

        if self.use_supabase:
            try:
                async with httpx.AsyncClient(timeout=30) as client:
                    response = await client.delete(
                        self._object_url(key), headers=self._headers()
                    )
                if response.status_code not in (200, 204, 404):
                    response.raise_for_status()
            except Exception as exc:  # pragma: no cover - remote cleanup is best effort
                logger.warning("supabase_delete_failed key=%s error=%s", key, exc)
            return

        try:
            self._local_path(key).unlink(missing_ok=True)
        except Exception as exc:  # pragma: no cover - local cleanup is best effort
            logger.warning("local_delete_failed key=%s error=%s", key, exc)


storage_service = StorageService()
