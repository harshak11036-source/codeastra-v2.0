from typing import List
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user_id
from app.db.models import Project, ExtractedItem, ProjectStatus
from app.schemas.extraction import (
    ExtractionRequest, ExtractionResponse, ExtractedItemResponse, ExtractedItemUpdate
)
from app.services.extraction_service import extraction_service
from app.services.ai_service import load_user_provider_keys, load_user_provider_models

router = APIRouter(prefix="/extraction", tags=["Extraction"])


@router.post("/analyze", response_model=ExtractionResponse)
async def analyze_request(
    data: ExtractionRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Analyze a raw project request and extract structured requirements."""
    # If project_id provided, verify ownership
    project_id = data.project_id
    if project_id:
        project = db.query(Project).filter(
            Project.id == project_id,
            Project.user_id == UUID(user_id)
        ).first()
        if not project:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Project not found"
            )
        if data.title:
            project.title = data.title.strip() or project.title
            db.commit()
    else:
        # Create a temporary project for analysis
        project = Project(
            user_id=UUID(user_id),
            title=(data.title or "Analysis - " + data.text[:50]).strip(),
            original_request=data.text,
            status=ProjectStatus.DRAFT,
        )
        db.add(project)
        db.commit()
        db.refresh(project)
        project_id = project.id

    # Run extraction with the user's saved provider keys and models (if any).
    result = await extraction_service.extract_requirements(
        data.text,
        project_id,
        user_keys=load_user_provider_keys(db, user_id),
        user_models=load_user_provider_models(db, user_id),
    )

    # Save extracted items to database
    for item_data in result.items:
        item = ExtractedItem(
            project_id=project_id,
            category=item_data.category,
            label=item_data.label,
            content=item_data.content,
            source_quote=item_data.source_quote,
            source_type=item_data.source_type,
            position=item_data.position,
        )
        db.add(item)

    # Update project status
    project = db.query(Project).filter(Project.id == project_id).first()
    if project:
        project.status = ProjectStatus.REVIEW

    db.commit()

    # Return with actual IDs
    saved_items = db.query(ExtractedItem).filter(ExtractedItem.project_id == project_id).all()
    item_responses = [
        ExtractedItemResponse(
            id=item.id,
            project_id=item.project_id,
            category=item.category.value if hasattr(item.category, 'value') else item.category,
            label=item.label.value if hasattr(item.label, 'value') else item.label,
            content=item.content,
            source_quote=item.source_quote,
            source_type=item.source_type.value if hasattr(item.source_type, 'value') else item.source_type,
            position=item.position,
            created_at=item.created_at,
        )
        for item in saved_items
    ]

    return ExtractionResponse(
        project_id=project_id,
        items=item_responses,
        vague_terms=result.vague_terms,
        original_text=data.text,
    )


@router.get("/{project_id}", response_model=ExtractionResponse)
async def get_extraction(
    project_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Get extraction results for a project."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    items = db.query(ExtractedItem).filter(
        ExtractedItem.project_id == project_id
    ).order_by(ExtractedItem.position).all()

    item_responses = [
        ExtractedItemResponse(
            id=item.id,
            project_id=item.project_id,
            category=item.category,
            label=item.label,
            content=item.content,
            source_quote=item.source_quote,
            source_type=item.source_type,
            position=item.position,
            created_at=item.created_at,
        )
        for item in items
    ]

    return ExtractionResponse(
        project_id=project_id,
        items=item_responses,
        vague_terms=[],  # Would need to store these
        original_text=project.original_request,
    )


@router.patch("/{project_id}/items/{item_id}", response_model=ExtractedItemResponse)
async def update_extracted_item(
    project_id: UUID,
    item_id: UUID,
    data: ExtractedItemUpdate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Update an extracted item (e.g., change label after client clarification)."""
    # Verify project ownership
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    item = db.query(ExtractedItem).filter(
        ExtractedItem.id == item_id,
        ExtractedItem.project_id == project_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Item not found"
        )

    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)

    return ExtractedItemResponse(
        id=item.id,
        project_id=item.project_id,
        category=item.category,
        label=item.label,
        content=item.content,
        source_quote=item.source_quote,
        source_type=item.source_type,
        position=item.position,
        created_at=item.created_at,
    )