from typing import List
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user_id
from app.db.models import AIProviderKey, Profile, AIProvider
from app.schemas.ai_provider import (
    AIProviderKeyCreate, AIProviderKeyUpdate, AIProviderKeyResponse,
    AIProviderKeyTestRequest, AIProviderKeyTestResponse, AIProviderInfo
)
from app.services.ai_service import ai_service, PROVIDER_INFO
from app.core.encryption import encryption_service

router = APIRouter(prefix="/ai-providers", tags=["AI Providers"])


@router.get("", response_model=List[AIProviderInfo])
async def list_providers():
    """List all supported AI providers."""
    return list(PROVIDER_INFO.values())


@router.get("/keys", response_model=List[AIProviderKeyResponse])
async def list_user_keys(
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """List user's configured AI provider keys."""
    keys = db.query(AIProviderKey).filter(
        AIProviderKey.user_id == UUID(user_id)
    ).all()

    return [
        AIProviderKeyResponse(
            id=key.id,
            user_id=key.user_id,
            provider=key.provider,
            model=key.model,
            masked_key=_mask_key(key.encrypted_key),
            is_default=key.is_default,
            is_valid=bool(key.encrypted_key),
            created_at=key.created_at,
        )
        for key in keys
    ]


@router.post("/keys", response_model=AIProviderKeyResponse, status_code=status.HTTP_201_CREATED)
async def add_provider_key(
    data: AIProviderKeyCreate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Add or update an AI provider API key."""
    # Encrypt the key
    encrypted_key = encryption_service.encrypt(data.api_key)

    # Check if key already exists for this provider
    existing = db.query(AIProviderKey).filter(
        AIProviderKey.user_id == UUID(user_id),
        AIProviderKey.provider == data.provider
    ).first()

    if existing:
        existing.encrypted_key = encrypted_key
        existing.model = data.model
        existing.is_default = data.is_default
        db.commit()
        db.refresh(existing)
        key = existing
    else:
        # If this is the first key or marked as default, unset other defaults
        if data.is_default:
            db.query(AIProviderKey).filter(
                AIProviderKey.user_id == UUID(user_id),
                AIProviderKey.is_default == True
            ).update({"is_default": False})

        key = AIProviderKey(
            user_id=UUID(user_id),
            provider=data.provider,
            encrypted_key=encrypted_key,
            model=data.model,
            is_default=data.is_default,
        )
        db.add(key)
        db.commit()
        db.refresh(key)

    return AIProviderKeyResponse(
        id=key.id,
        user_id=key.user_id,
        provider=key.provider,
        model=key.model,
        masked_key=_mask_key(key.encrypted_key),
        is_default=key.is_default,
        is_valid=True,
        created_at=key.created_at,
    )


@router.patch("/keys/{provider}", response_model=AIProviderKeyResponse)
async def update_provider_key(
    provider: AIProvider,
    data: AIProviderKeyUpdate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Update an AI provider key."""
    key = db.query(AIProviderKey).filter(
        AIProviderKey.user_id == UUID(user_id),
        AIProviderKey.provider == provider
    ).first()

    if not key:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No key found for provider: {provider}"
        )

    if data.api_key:
        key.encrypted_key = encryption_service.encrypt(data.api_key)

    if data.model is not None:
        key.model = data.model

    if data.is_default is not None:
        if data.is_default:
            # Unset other defaults
            db.query(AIProviderKey).filter(
                AIProviderKey.user_id == UUID(user_id),
                AIProviderKey.is_default == True
            ).update({"is_default": False})
        key.is_default = data.is_default

    db.commit()
    db.refresh(key)

    return AIProviderKeyResponse(
        id=key.id,
        user_id=key.user_id,
        provider=key.provider,
        model=key.model,
        masked_key=_mask_key(key.encrypted_key),
        is_default=key.is_default,
        is_valid=bool(key.encrypted_key),
        created_at=key.created_at,
    )


@router.delete("/keys/{provider}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_provider_key(
    provider: AIProvider,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Delete an AI provider key."""
    key = db.query(AIProviderKey).filter(
        AIProviderKey.user_id == UUID(user_id),
        AIProviderKey.provider == provider
    ).first()

    if not key:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No key found for provider: {provider}"
        )

    db.delete(key)
    db.commit()


@router.post("/keys/{provider}/test", response_model=AIProviderKeyTestResponse)
async def test_provider_key(
    provider: AIProvider,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Test a configured provider key."""
    key = db.query(AIProviderKey).filter(
        AIProviderKey.user_id == UUID(user_id),
        AIProviderKey.provider == provider
    ).first()

    if not key:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No key found for provider: {provider}"
        )

    # Decrypt and test
    api_key = encryption_service.decrypt(key.encrypted_key)
    if not api_key:
        return AIProviderKeyTestResponse(
            success=False,
            message="Failed to decrypt stored key",
            models=[]
        )

    success, message, models = await ai_service.test_provider(provider.value, api_key)

    return AIProviderKeyTestResponse(
        success=success,
        message=message,
        models=models,
    )


@router.post("/test", response_model=AIProviderKeyTestResponse)
async def test_provider_key_direct(
    data: AIProviderKeyTestRequest,
):
    """Test a provider key directly (without saving)."""
    success, message, models = await ai_service.test_provider(data.provider, data.api_key)
    return AIProviderKeyTestResponse(
        success=success,
        message=message,
        models=models,
    )


def _mask_key(encrypted_key: str) -> str:
    """Create a masked display version of the key."""
    # Decrypt first to get the actual key for masking
    decrypted = encryption_service.decrypt(encrypted_key)
    if not decrypted:
        return "****"
    if len(decrypted) <= 8:
        return "****"
    return decrypted[:4] + "*" * (len(decrypted) - 8) + decrypted[-4:]