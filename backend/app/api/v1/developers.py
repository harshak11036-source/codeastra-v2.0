from typing import List
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user_id
from app.db.models import Developer, Developer as DeveloperModel
from app.schemas.developer import (
    DeveloperCreate, DeveloperUpdate, DeveloperResponse, DeveloperMatchRequest, DeveloperMatchResponse
)
from app.services.developer_matching import developer_matching_service

router = APIRouter(prefix="/developers", tags=["Developers"])


@router.get("", response_model=List[DeveloperResponse])
async def list_developers(
    skill_level: str = None,
    is_active: bool = True,
    db: Session = Depends(get_db),
):
    """List all developers (public endpoint for matching)."""
    query = db.query(Developer).filter(Developer.is_active == is_active)

    if skill_level:
        query = query.filter(Developer.skill_level == skill_level)

    developers = query.order_by(Developer.skill_level.desc(), Developer.hourly_rate_inr).all()
    return developers


@router.get("/{developer_id}", response_model=DeveloperResponse)
async def get_developer(
    developer_id: UUID,
    db: Session = Depends(get_db),
):
    """Get a specific developer profile."""
    developer = db.query(Developer).filter(Developer.id == developer_id).first()
    if not developer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Developer not found"
        )
    return developer


@router.post("", response_model=DeveloperResponse, status_code=status.HTTP_201_CREATED)
async def create_developer(
    data: DeveloperCreate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Create a developer profile (admin only in production)."""
    # Check if email exists
    existing = db.query(Developer).filter(Developer.email == data.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Developer with this email already exists"
        )

    developer = Developer(**data.model_dump())
    db.add(developer)
    db.commit()
    db.refresh(developer)
    return developer


@router.patch("/{developer_id}", response_model=DeveloperResponse)
async def update_developer(
    developer_id: UUID,
    data: DeveloperUpdate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Update a developer profile."""
    developer = db.query(Developer).filter(Developer.id == developer_id).first()
    if not developer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Developer not found"
        )

    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(developer, field, value)

    db.commit()
    db.refresh(developer)
    return developer


@router.post("/match", response_model=List[DeveloperMatchResponse])
async def match_developer(
    data: DeveloperMatchRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Find best developer matches for a project."""
    from app.db.models import Project

    project = db.query(Project).filter(
        Project.id == data.project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    matches = developer_matching_service.find_best_match(db, project)
    return matches