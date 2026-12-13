import logging
from datetime import datetime, timedelta, timezone
from typing import List
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
)
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.api.deps import get_current_user_id, get_db
from app.core.config import settings
from app.core.encryption import encryption_service
from app.db.models import (
    AIProviderKey,
    ExtractedItem,
    Project,
    ProjectStatus,
    VoiceStatus,
    VoiceTranscript,
)
from app.schemas.voice import (
    VoiceExtractRequest,
    VoiceTranscribeRequest,
    VoiceTranscriptResponse,
    VoiceUploadResponse,
    VoiceUploadUrlRequest,
)
from app.services.ai_service import load_user_provider_keys, load_user_provider_models
from app.services.voice_service import voice_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/voice", tags=["Voice"])

_CONTENT_TYPE_EXTENSIONS = {
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/wave": ".wav",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/x-mp3": ".mp3",
    "audio/ogg": ".ogg",
    "audio/webm": ".webm",
    "audio/mp4": ".m4a",
    "audio/m4a": ".m4a",
    "audio/x-m4a": ".m4a",
}


def _content_type_extension(content_type: str) -> str:
    normalized = (content_type or "").split(";")[0].strip().lower()
    return _CONTENT_TYPE_EXTENSIONS.get(normalized, ".webm")


def _validate_audio_content_type(content_type: str) -> None:
    normalized = (content_type or "").split(";")[0].strip().lower()
    if normalized not in settings.allowed_audio_types_list:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Invalid file type. Allowed: "
                + ", ".join(settings.allowed_audio_types_list)
            ),
        )


def _check_size(size: int) -> None:
    if size <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Empty audio file",
        )
    if size > settings.max_upload_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File too large. Maximum size is {settings.MAX_UPLOAD_SIZE_MB}MB",
        )


def _create_upload_token(transcript_id: UUID, user_id: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=settings.VOICE_UPLOAD_URL_EXPIRE_MINUTES
    )
    return jwt.encode(
        {
            "sub": str(transcript_id),
            "uid": str(user_id),
            "type": "voice_upload",
            "exp": expire,
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )


def _verify_upload_token(token: str, transcript_id: UUID) -> str:
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Upload link is invalid or has expired",
        )

    if payload.get("type") != "voice_upload" or payload.get("sub") != str(
        transcript_id
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Upload link is invalid",
        )

    user_id = payload.get("uid")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Upload link is invalid",
        )
    return user_id


def _public_base_url(request: Request) -> str:
    if settings.PUBLIC_API_URL:
        return settings.PUBLIC_API_URL.rstrip("/")
    return str(request.base_url).rstrip("/")


def _response(transcript: VoiceTranscript) -> VoiceTranscriptResponse:
    return VoiceTranscriptResponse(
        id=transcript.id,
        project_id=transcript.project_id,
        user_id=transcript.user_id,
        audio_url=transcript.audio_url,
        transcript=transcript.transcript or "",
        corrected_transcript=transcript.corrected_transcript,
        status=transcript.status,
        duration_seconds=transcript.duration_seconds,
        created_at=transcript.created_at,
    )


def _owned_project(db: Session, project_id: UUID, user_id: str) -> Project:
    project = (
        db.query(Project)
        .filter(Project.id == project_id, Project.user_id == UUID(user_id))
        .first()
    )
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )
    return project


@router.post("/upload", response_model=VoiceTranscriptResponse)
async def upload_audio(
    project_id: UUID = Form(...),
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Upload an audio file directly (authenticated multipart form)."""
    _owned_project(db, project_id, user_id)
    _validate_audio_content_type(file.content_type or "")

    audio_data = await file.read()
    _check_size(len(audio_data))

    key = voice_service.new_storage_key(user_id, file.filename or "audio.webm")
    await voice_service.save_audio(
        key, audio_data, file.content_type or "audio/webm"
    )

    transcript = VoiceTranscript(
        project_id=project_id,
        user_id=UUID(user_id),
        audio_url=key,
        transcript="",
        status=VoiceStatus.PROCESSING,
    )
    db.add(transcript)
    db.commit()
    db.refresh(transcript)

    return _response(transcript)


@router.post("/upload-url", response_model=VoiceUploadResponse)
async def create_upload_url(
    data: VoiceUploadUrlRequest,
    request: Request,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Create a short-lived, signed upload slot for an audio file.

    The browser can PUT the bytes without an Authorization header, which keeps
    large uploads simple while still binding the slot to this user and
    expiring it automatically.
    """
    _owned_project(db, data.project_id, user_id)

    transcript = VoiceTranscript(
        project_id=data.project_id,
        user_id=UUID(user_id),
        audio_url=None,
        transcript="",
        status=VoiceStatus.PROCESSING,
    )
    db.add(transcript)
    db.commit()
    db.refresh(transcript)

    token = _create_upload_token(transcript.id, user_id)
    upload_url = (
        f"{_public_base_url(request)}/api/v1/voice/upload/{transcript.id}"
        f"?token={token}"
    )

    return VoiceUploadResponse(
        transcript_id=transcript.id,
        upload_url=upload_url,
        expires_in=settings.VOICE_UPLOAD_URL_EXPIRE_MINUTES * 60,
    )


@router.put("/upload/{transcript_id}")
async def upload_audio_to_slot(
    transcript_id: UUID,
    request: Request,
    token: str = Query(...),
    db: Session = Depends(get_db),
):
    """Receive audio bytes for a signed upload slot."""
    user_id = _verify_upload_token(token, transcript_id)

    transcript = (
        db.query(VoiceTranscript)
        .filter(
            VoiceTranscript.id == transcript_id,
            VoiceTranscript.user_id == UUID(user_id),
        )
        .first()
    )
    if not transcript:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Upload slot not found",
        )

    if transcript.audio_url:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This upload slot has already been used",
        )

    content_type = (request.headers.get("content-type") or "audio/webm").split(";")[0]
    _validate_audio_content_type(content_type)

    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit():
        _check_size(int(content_length))

    audio_data = await request.body()
    _check_size(len(audio_data))

    extension = _content_type_extension(content_type)
    key = voice_service.new_storage_key(user_id, f"audio{extension}")
    await voice_service.save_audio(key, audio_data, content_type)

    transcript.audio_url = key
    db.commit()

    return {"status": "uploaded", "transcript_id": str(transcript.id)}


@router.post("/transcribe", response_model=VoiceTranscriptResponse)
async def transcribe_audio(
    data: VoiceTranscribeRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Transcribe uploaded audio using the user's or server's Whisper key."""
    transcript = (
        db.query(VoiceTranscript)
        .filter(
            VoiceTranscript.id == data.transcript_id,
            VoiceTranscript.user_id == UUID(user_id),
        )
        .first()
    )
    if not transcript:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transcript not found",
        )
    if not transcript.audio_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No audio file uploaded",
        )

    provider = "groq"
    api_key = settings.GROQ_API_KEY
    if not api_key:
        saved = (
            db.query(AIProviderKey)
            .filter(
                AIProviderKey.user_id == UUID(user_id),
                AIProviderKey.provider == "groq",
            )
            .first()
        )
        if saved:
            api_key = encryption_service.decrypt(saved.encrypted_key)

    if not api_key:
        provider = "openai"
        api_key = settings.OPENAI_API_KEY
        if not api_key:
            saved = (
                db.query(AIProviderKey)
                .filter(
                    AIProviderKey.user_id == UUID(user_id),
                    AIProviderKey.provider == "openai",
                )
                .first()
            )
            if saved:
                api_key = encryption_service.decrypt(saved.encrypted_key)

    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Automatic transcription is not configured. Add a Groq or "
                "OpenAI API key in Settings, or paste the transcript manually."
            ),
        )

    try:
        transcript_text = await voice_service.transcribe_audio(
            transcript.audio_url, provider=provider, api_key=api_key
        )
    except Exception:
        logger.exception(
            "voice_transcription_failed transcript_id=%s", transcript.id
        )
        transcript.status = VoiceStatus.PROCESSING
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Transcription failed. Check the API key or try again.",
        )

    transcript.transcript = transcript_text
    transcript.status = VoiceStatus.READY
    db.commit()
    db.refresh(transcript)

    return _response(transcript)


@router.patch("/{transcript_id}/correct", response_model=VoiceTranscriptResponse)
async def correct_transcript(
    transcript_id: UUID,
    corrected_text: str = Form(...),
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Update a transcript with user corrections."""
    transcript = (
        db.query(VoiceTranscript)
        .filter(
            VoiceTranscript.id == transcript_id,
            VoiceTranscript.user_id == UUID(user_id),
        )
        .first()
    )
    if not transcript:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transcript not found",
        )

    text = corrected_text.strip()
    if not text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Corrected transcript cannot be empty",
        )

    transcript.corrected_transcript = text
    transcript.status = VoiceStatus.CORRECTED
    db.commit()
    db.refresh(transcript)

    return _response(transcript)


@router.post("/extract", response_model=dict)
async def extract_from_voice(
    data: VoiceExtractRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Extract requirements from a corrected transcript."""
    transcript = (
        db.query(VoiceTranscript)
        .filter(
            VoiceTranscript.id == data.transcript_id,
            VoiceTranscript.user_id == UUID(user_id),
        )
        .first()
    )
    if not transcript:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transcript not found",
        )

    text = transcript.corrected_transcript or transcript.transcript
    if not text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No transcript available",
        )

    result = await voice_service.extract_from_transcript(
        text,
        transcript.project_id,
        UUID(user_id),
        user_keys=load_user_provider_keys(db, user_id),
        user_models=load_user_provider_models(db, user_id),
    )

    # Extraction can take a few seconds. The transcript or project may have
    # been deleted while the AI/local extraction was running; refresh before
    # writing so a stale ORM object cannot raise StaleDataError (HTTP 500).
    db.rollback()
    transcript = (
        db.query(VoiceTranscript)
        .filter(
            VoiceTranscript.id == data.transcript_id,
            VoiceTranscript.user_id == UUID(user_id),
        )
        .first()
    )
    if not transcript:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The transcript was deleted while requirements were being extracted.",
        )
    project = db.query(Project).filter(Project.id == transcript.project_id).first()
    if not project:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The project was deleted while requirements were being extracted.",
        )

    existing = {
        (item.category.value if hasattr(item.category, "value") else str(item.category),
         item.content.strip().lower())
        for item in db.query(ExtractedItem)
        .filter(ExtractedItem.project_id == transcript.project_id)
        .all()
    }

    for item in result.get("items", []):
        content = str(item.get("content", "")).strip()
        category = item.get("category", "feature")
        if not content or (category, content.lower()) in existing:
            continue
        existing.add((category, content.lower()))
        db.add(
            ExtractedItem(
                project_id=transcript.project_id,
                category=category,
                label=item.get("label", "missing"),
                content=content,
                source_quote=item.get("source_quote"),
                source_type="voice_transcript",
                position=item.get("position", 0),
            )
        )

    project.status = ProjectStatus.REVIEW

    transcript.status = VoiceStatus.EXTRACTED
    db.commit()

    return result


@router.get("/{project_id}", response_model=List[VoiceTranscriptResponse])
async def list_voice_transcripts(
    project_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """List voice transcripts for a project."""
    _owned_project(db, project_id, user_id)

    transcripts = (
        db.query(VoiceTranscript)
        .filter(VoiceTranscript.project_id == project_id)
        .order_by(VoiceTranscript.created_at.desc())
        .all()
    )
    return [_response(t) for t in transcripts]


@router.delete("/{transcript_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_voice_transcript(
    transcript_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Delete a transcript and its stored audio file."""
    transcript = (
        db.query(VoiceTranscript)
        .filter(
            VoiceTranscript.id == transcript_id,
            VoiceTranscript.user_id == UUID(user_id),
        )
        .first()
    )
    if not transcript:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transcript not found",
        )

    key = transcript.audio_url
    db.delete(transcript)
    db.commit()

    await voice_service.delete_audio(key)
    return None
