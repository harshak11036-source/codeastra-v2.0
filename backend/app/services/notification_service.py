"""Shared helper for writing cross-role notifications.

Every workflow that touches two roles (meeting requests, task updates, admin
actions) calls these helpers so the other party sees the change in their
notification feed without a page refresh (dashboards poll ``/notifications``).
"""
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.db.models import Notification, NotificationRecipientKind, Profile, UserRole


def notify(
    db: Session,
    recipient_kind: NotificationRecipientKind,
    recipient_id: UUID,
    title: str,
    message: str,
    link: Optional[str] = None,
) -> Notification:
    """Create a notification for one recipient (committed by the caller)."""
    notification = Notification(
        recipient_kind=recipient_kind,
        recipient_id=recipient_id,
        title=title,
        message=message,
        link=link,
        is_read=False,
    )
    db.add(notification)
    return notification


def notify_profile(
    db: Session,
    profile_id: UUID,
    title: str,
    message: str,
    link: Optional[str] = None,
) -> Notification:
    return notify(db, NotificationRecipientKind.PROFILE, profile_id, title, message, link)


def notify_developer(
    db: Session,
    developer_id: UUID,
    title: str,
    message: str,
    link: Optional[str] = None,
) -> Notification:
    return notify(db, NotificationRecipientKind.DEVELOPER, developer_id, title, message, link)


def notify_admins(db: Session, title: str, message: str, link: Optional[str] = None) -> None:
    """Fan a notification out to every admin/owner profile."""
    admins = db.query(Profile).filter(Profile.role == UserRole.ADMIN).all()
    for admin in admins:
        notify_profile(db, admin.id, title, message, link)
