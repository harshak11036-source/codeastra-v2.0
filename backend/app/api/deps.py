from typing import Generator, Optional
from uuid import UUID
from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import get_current_user, get_current_user_optional
from app.db.session import SessionLocal, get_db


async def get_current_user_id(user = Depends(get_current_user)) -> str:
    return str(user.id)


async def get_optional_user_id(user = Depends(get_current_user_optional)) -> Optional[str]:
    return str(user.id) if user else None


class ProjectAccess:
    """Dependency to verify project ownership."""

    def __init__(self, project_id: str):
        self.project_id = project_id

    async def __call__(
        self,
        user_id: str = Depends(get_current_user_id),
        db: Session = Depends(get_db),
    ):
        from app.db.models import Project
        project = db.query(Project).filter(
            Project.id == self.project_id,
            Project.user_id == UUID(user_id)
        ).first()
        if not project:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Project not found"
            )
        return project