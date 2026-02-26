"""
Notifications Router
====================
GET  /api/v1/notifications          → list all (unread first)
POST /api/v1/notifications          → create one (used internally/by hooks)
PATCH /api/v1/notifications/{id}/read → mark as read
DELETE /api/v1/notifications/read-all → mark all as read
"""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from app.core.database import get_async_session
from app.modules.notifications.models import Notification

router = APIRouter()


class NotificationCreate(BaseModel):
    title: str
    message: str
    type: str = "info"
    entity_type: Optional[str] = None
    entity_id: Optional[int] = None
    url: Optional[str] = None


@router.get("")
async def list_notifications(db: AsyncSession = Depends(get_async_session)):
    """Return all notifications, unread first, limited to 50."""
    stmt = select(Notification).order_by(
        Notification.is_read.asc(),       # unread first
        Notification.created_at.desc()    # newest first
    ).limit(50)
    result = await db.execute(stmt)
    notifications = result.scalars().all()
    return {"notifications": [n.model_dump() for n in notifications], "unread_count": sum(1 for n in notifications if not n.is_read)}


@router.post("")
async def create_notification(
    body: NotificationCreate,
    db: AsyncSession = Depends(get_async_session),
):
    """Create a notification (called by internal hooks)."""
    notif = Notification(**body.model_dump())
    db.add(notif)
    await db.commit()
    await db.refresh(notif)
    return dict(notif)


@router.patch("/{notification_id}/read")
async def mark_read(
    notification_id: int,
    db: AsyncSession = Depends(get_async_session),
):
    """Mark a single notification as read."""
    stmt = (
        update(Notification)
        .where(Notification.id == notification_id)
        .values(is_read=True)
    )
    await db.execute(stmt)
    await db.commit()
    return {"ok": True}


@router.delete("/read-all")
async def mark_all_read(db: AsyncSession = Depends(get_async_session)):
    """Mark all notifications as read."""
    stmt = update(Notification).values(is_read=True)
    await db.execute(stmt)
    await db.commit()
    return {"ok": True}
