import io
import logging
from pathlib import Path
from typing import Dict, Optional
from uuid import UUID

from app.core.config import settings
from app.services.extraction_service import extraction_service
from app.services.storage_service import storage_service

logger = logging.getLogger(__name__)


class VoiceService:
    """Voice recording storage, transcription, and requirement extraction."""

    def new_storage_key(self, user_id: str, filename: str) -> str:
        return storage_service.new_key(user_id, filename)

    async def save_audio(self, key: str, audio_data: bytes, content_type: str) -> None:
        await storage_service.save(key, audio_data, content_type=content_type)

    async def delete_audio(self, key: Optional[str]) -> None:
        await storage_service.delete(key)

    async def transcribe_audio(
        self,
        key: str,
        provider: str = "groq",
        api_key: Optional[str] = None,
    ) -> str:
        """Transcribe stored audio using Whisper via Groq or OpenAI."""
        audio_data = await storage_service.read(key)
        extension = Path(key).suffix.lower() or ".webm"

        if provider == "groq":
            return await self._transcribe_groq(audio_data, extension, api_key)
        if provider == "openai":
            return await self._transcribe_openai(audio_data, extension, api_key)
        raise ValueError(f"Unsupported transcription provider: {provider}")

    async def _transcribe_groq(
        self,
        audio_data: bytes,
        extension: str,
        api_key: Optional[str] = None,
    ) -> str:
        """Transcribe using Groq's Whisper API."""
        from groq import AsyncGroq

        api_key = api_key or settings.GROQ_API_KEY
        if not api_key:
            raise ValueError("GROQ_API_KEY is not configured")

        # Transcription is interactive: fail fast so the UI can fall back to
        # browser speech or a manually typed transcript instead of waiting.
        client = AsyncGroq(api_key=api_key, timeout=30.0, max_retries=0)
        audio_file = io.BytesIO(audio_data)
        audio_file.name = f"audio{extension}"

        response = await client.audio.transcriptions.create(
            file=audio_file,
            model="whisper-large-v3-turbo",
            response_format="text",
        )
        return response.strip()

    async def _transcribe_openai(
        self,
        audio_data: bytes,
        extension: str,
        api_key: Optional[str] = None,
    ) -> str:
        """Transcribe using OpenAI's Whisper API."""
        from openai import AsyncOpenAI

        api_key = api_key or settings.OPENAI_API_KEY
        if not api_key:
            raise ValueError("OPENAI_API_KEY is not configured")

        client = AsyncOpenAI(api_key=api_key, timeout=30.0, max_retries=0)
        audio_file = io.BytesIO(audio_data)
        audio_file.name = f"audio{extension}"

        response = await client.audio.transcriptions.create(
            file=audio_file,
            model="whisper-1",
            response_format="text",
        )
        return response.strip()

    async def extract_from_transcript(
        self,
        transcript: str,
        project_id: UUID,
        user_id: UUID,
        user_keys: Optional[Dict[str, str]] = None,
        user_models: Optional[Dict[str, str]] = None,
    ) -> dict:
        """Extract requirements from a corrected transcript."""
        result = await extraction_service.extract_requirements(
            transcript, project_id, user_keys=user_keys, user_models=user_models
        )

        for item in result.items:
            item.source_type = "voice_transcript"

        return {
            "items": [item.model_dump() for item in result.items],
            "vague_terms": [vt.model_dump() for vt in result.vague_terms],
            "original_text": transcript,
        }


voice_service = VoiceService()
