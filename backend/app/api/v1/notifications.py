"""Notification feed for all three roles.

Clients and admins authenticate with profile tokens, developers with developer
tokens (``utype=developer``). The recipient dependency accepts either and
returns the matching (kind, id) pair so each role only ever sees its own feed.
"""
from datetime import datetime
from typing import List, Optional, Tuple
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.security import (
    get_current_developer_optional,
    get_current_user_optional,
    security,
)
from app.db.models import Notification, NotificationRecipientKind

router = APIRouter(prefix="/notifications", tags=["Notifications"])


class NotificationResponse(BaseModel):
    id: str
    title: str
    message: str
    link: Optional[str] = None
    is_read: bool
    created_at: Optional[datetime] = None


async def get_recipient(
    request: Request,
    credentials=Depends(security),
    db: Session = Depends(get_db),
) -> Tuple[NotificationRecipientKind, UUID]:
    user = await get_current_user_optional(request, credentials, db)
    if user:
        return NotificationRecipientKind.PROFILE, user.id
    developer = await get_current_developer_optional(request, credentials, db)
    if developer:
        return NotificationRecipientKind.DEVELOPER, developer.id
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated",
        headers={"WWW-Authenticate": "Bearer"},
    )


def _serialize(notification: Notification) -> NotificationResponse:
    return NotificationResponse(
        id=str(notification.id),
        title=notification.title,
        message=notification.message,
        link=notification.link,
        is_read=bool(notification.is_read),
        created_at=notification.created_at,
    )


@router.get("", response_model=List[NotificationResponse])
async def list_notifications(
    recipient=Depends(get_recipient),
    db: Session = Depends(get_db),
):
    kind, recipient_id = recipient
    notifications = (
        db.query(Notification)
        .filter(
            Notification.recipient_kind == kind,
            Notification.recipient_id == recipient_id,
        )
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    return [_serialize(n) for n in notifications]


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
async def mark_notification_read(
    notification_id: UUID,
    recipient=Depends(get_recipient),
    db: Session = Depends(get_db),
):
    kind, recipient_id = recipient
    notification = (
        db.query(Notification)
        .filter(
            Notification.id == notification_id,
            Notification.recipient_kind == kind,
            Notification.recipient_id == recipient_id,
        )
        .first()
    )
    if not notification:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found"
        )
    notification.is_read = True
    db.commit()
    db.refresh(notification)
    return _serialize(notification)


@router.post("/read-all")
async def mark_all_notifications_read(
    recipient=Depends(get_recipient),
    db: Session = Depends(get_db),
):
    kind, recipient_id = recipient
    updated = (
        db.query(Notification)
        .filter(
            Notification.recipient_kind == kind,
            Notification.recipient_id == recipient_id,
            Notification.is_read.is_(False),
        )
        .update({"is_read": True}, synchronize_session=False)
    )
    db.commit()
    return {"marked_read": updated}
