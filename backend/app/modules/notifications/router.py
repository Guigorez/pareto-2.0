"""
Notifications Router
====================
GET  /api/v1/notifications          → list all (unread first)
POST /api/v1/notifications          → create one (used internally/by hooks)
PATCH /api/v1/notifications/{id}/read → mark as read
DELETE /api/v1/notifications/read-all → mark all as read
"""

from typing import Optional

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.notifications.models import Notification

router = APIRouter()


class NotificationCreate(BaseModel):
    title: str
    message: str
    type: str = "info"
    entity_type: Optional[str] = None
    entity_id: Optional[int] = None
    url: Optional[str] = None
    user_id: Optional[str] = None


@router.get("")
async def list_notifications(
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Return notifications for the current user and company broadcast, unread first."""
    user = getattr(request.state, "user", None)
    user_id = str(user.get("id")) if user and user.get("id") else None

    filters = [Notification.company_id == request.state.company["id"]]
    if user_id:
        filters.append(or_(Notification.user_id == user_id, Notification.user_id.is_(None)))
    else:
        filters.append(Notification.user_id.is_(None))

    stmt = select(Notification).where(*filters).order_by(
        Notification.is_read.asc(),       # unread first
        Notification.created_at.desc()    # newest first
    ).limit(50)
    result = await db.execute(stmt)
    notifications = result.scalars().all()
    return {
        "notifications": [n.model_dump(exclude={"company_id"}) for n in notifications],
        "unread_count": sum(1 for n in notifications if not n.is_read),
    }


@router.post("")
async def create_notification(
    body: NotificationCreate,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Create a notification (called by internal hooks)."""
    notif = Notification(company_id=request.state.company["id"], **body.model_dump())
    db.add(notif)
    await db.commit()
    await db.refresh(notif)
    return notif.model_dump(exclude={"company_id"})


@router.patch("/{notification_id}/read")
async def mark_read(
    notification_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Mark a single notification as read for the user or company."""
    user = getattr(request.state, "user", None)
    user_id = str(user.get("id")) if user and user.get("id") else None

    filters = [
        Notification.id == notification_id,
        Notification.company_id == request.state.company["id"],
    ]
    if user_id:
        filters.append(or_(Notification.user_id == user_id, Notification.user_id.is_(None)))
    else:
        filters.append(Notification.user_id.is_(None))

    stmt = (
        update(Notification)
        .where(*filters)
        .values(is_read=True)
    )
    await db.execute(stmt)
    await db.commit()
    return {"ok": True}


@router.delete("/read-all")
async def mark_all_read(
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Mark all notifications as read for current user and company broadcast."""
    user = getattr(request.state, "user", None)
    user_id = str(user.get("id")) if user and user.get("id") else None

    filters = [Notification.company_id == request.state.company["id"]]
    if user_id:
        filters.append(or_(Notification.user_id == user_id, Notification.user_id.is_(None)))
    else:
        filters.append(Notification.user_id.is_(None))

    stmt = update(Notification).where(*filters).values(is_read=True)
    await db.execute(stmt)
    await db.commit()
    return {"ok": True}
