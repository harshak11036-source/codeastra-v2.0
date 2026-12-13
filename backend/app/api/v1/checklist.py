from typing import List
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user_id
from app.db.models import Project, ChecklistItem, ChecklistStatus, ExtractedItem
from app.schemas.checklist import (
    ChecklistItemCreate, ChecklistItemUpdate, ChecklistItemResponse, ReorderRequest
)

router = APIRouter(prefix="/checklist", tags=["Checklist"])


@router.post("/{project_id}", response_model=ChecklistItemResponse, status_code=status.HTTP_201_CREATED)
async def create_checklist_item(
    project_id: UUID,
    data: ChecklistItemCreate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Add a checklist item to a project."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    # Verify project_id matches
    if data.project_id != project_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Project ID mismatch"
        )

    item = ChecklistItem(
        project_id=project_id,
        title=data.title,
        description=data.description,
        status=data.status,
        priority=data.priority,
        estimated_hours=data.estimated_hours,
        assigned_dev_id=data.assigned_dev_id,
    )
    db.add(item)
    db.commit()
    db.refresh(item)

    return ChecklistItemResponse(
        id=item.id,
        project_id=item.project_id,
        title=item.title,
        description=item.description,
        status=item.status,
        priority=item.priority,
        estimated_hours=item.estimated_hours,
        assigned_dev_id=item.assigned_dev_id,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


@router.get("/{project_id}", response_model=List[ChecklistItemResponse])
async def get_checklist(
    project_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Get all checklist items for a project."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    items = db.query(ChecklistItem).filter(
        ChecklistItem.project_id == project_id
    ).order_by(ChecklistItem.priority.desc(), ChecklistItem.created_at).all()

    return [
        ChecklistItemResponse(
            id=item.id,
            project_id=item.project_id,
            title=item.title,
            description=item.description,
            status=item.status,
            priority=item.priority,
            estimated_hours=item.estimated_hours,
            assigned_dev_id=item.assigned_dev_id,
            created_at=item.created_at,
            updated_at=item.updated_at,
        )
        for item in items
    ]


@router.patch("/{project_id}/items/{item_id}", response_model=ChecklistItemResponse)
async def update_checklist_item(
    project_id: UUID,
    item_id: UUID,
    data: ChecklistItemUpdate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Update a checklist item."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    item = db.query(ChecklistItem).filter(
        ChecklistItem.id == item_id,
        ChecklistItem.project_id == project_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Checklist item not found"
        )

    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)

    return ChecklistItemResponse(
        id=item.id,
        project_id=item.project_id,
        title=item.title,
        description=item.description,
        status=item.status,
        priority=item.priority,
        estimated_hours=item.estimated_hours,
        assigned_dev_id=item.assigned_dev_id,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


@router.post("/{project_id}/reorder")
async def reorder_checklist(
    project_id: UUID,
    data: ReorderRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Reorder checklist items by priority."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    for order_data in data.item_orders:
        try:
            item_id = UUID(str(order_data.get("id")))
        except (ValueError, TypeError, AttributeError):
            continue
        try:
            priority = int(order_data.get("priority", 0))
        except (ValueError, TypeError):
            priority = 0

        item = db.query(ChecklistItem).filter(
            ChecklistItem.id == item_id,
            ChecklistItem.project_id == project_id
        ).first()

        if item:
            item.priority = priority

    db.commit()
    return {"message": "Checklist reordered successfully"}


@router.post("/{project_id}/generate-from-confirmed")
async def generate_checklist_from_confirmed(
    project_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Auto-generate checklist items from confirmed requirements."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    # Get confirmed deliverables and features
    confirmed_items = db.query(ExtractedItem).filter(
        ExtractedItem.project_id == project_id,
        ExtractedItem.label == "confirmed",
        ExtractedItem.category.in_(["deliverable", "feature"])
    ).all()

    created_items = []
    for i, item in enumerate(confirmed_items):
        checklist_item = ChecklistItem(
            project_id=project_id,
            title=item.content,
            description=f"From confirmed requirement: {item.content}",
            status=ChecklistStatus.PENDING,
            priority=len(confirmed_items) - i,  # Higher priority for first items
        )
        db.add(checklist_item)
        created_items.append(checklist_item)

    db.commit()

    return {
        "message": f"Generated {len(created_items)} checklist items from confirmed requirements",
        "items_created": len(created_items)
    }


@router.delete("/{project_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_checklist_item(
    project_id: UUID,
    item_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Delete a checklist item."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    item = db.query(ChecklistItem).filter(
        ChecklistItem.id == item_id,
        ChecklistItem.project_id == project_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Checklist item not found"
        )

    db.delete(item)
    db.commit()