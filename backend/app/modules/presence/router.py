"""Presence API routes for tracking online users in real-time."""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
import structlog

from app.core.dependencies import get_current_user
from app.core.presence import presence_manager

logger = structlog.get_logger(__name__)
router = APIRouter()


def _resolve_company_context(request: Request) -> tuple[int, str]:
    company = getattr(request.state, "company", None)
    if isinstance(company, dict) and company.get("id"):
        return int(company["id"]), str(company.get("slug") or "")

    slug_header = request.headers.get("x-company-slug") or ""
    return 1, slug_header


class PresenceHeartbeatRequest(BaseModel):
    session_id: str
    status: Optional[str] = "online"
    # Optional metadata from frontend to ensure identity integrity
    name: Optional[str] = None
    nickname: Optional[str] = None
    email: Optional[str] = None
    avatar_base64: Optional[str] = None
    company_slug: Optional[str] = None


class PresenceLeaveRequest(BaseModel):
    session_id: Optional[str] = None


class ActiveUserResponse(BaseModel):
    id: str
    name: str
    nickname: Optional[str] = None
    email: str
    avatar_base64: Optional[str] = None
    status: str
    company_id: Optional[int] = None
    company_slug: Optional[str] = None
    last_seen: str


class PresenceListResponse(BaseModel):
    count: int
    users: List[ActiveUserResponse]


@router.post("/heartbeat", response_model=PresenceListResponse)
async def heartbeat(
    payload: PresenceHeartbeatRequest,
    request: Request,
    user: dict = Depends(get_current_user),
):
    company_id, company_slug = _resolve_company_context(request)
    company_context = getattr(request.state, "company", None)
    has_company_context = isinstance(company_context, dict) and company_context.get("id")
    if payload.company_slug and not has_company_context:
        company_slug = payload.company_slug

    user_id = str(user.get("id") or "")
    if (not user_id or user_id == "dev_user_fixed_id") and payload.email:
        user_id = f"dev_{payload.email}"
    elif not user_id:
        raise HTTPException(status_code=401, detail="Usuário sem identificador válido.")

    # Merge server-known info with any client-supplied metadata
    name = payload.name if payload.name and user.get("name") in ("Usuário", "Desenvolvedor Local", None) else (user.get("name") or payload.name or "Usuário")
    nickname = user.get("nickname") or payload.nickname
    email = user.get("email") or payload.email or ""
    avatar = user.get("image") or user.get("avatar_base64") or payload.avatar_base64

    user_info = {
        "id": user_id,
        "name": name,
        "nickname": nickname,
        "email": email,
        "avatar_base64": avatar,
    }

    active_users = await presence_manager.heartbeat(
        company_id=company_id,
        company_slug=company_slug,
        user_id=user_id,
        session_id=payload.session_id,
        user_info=user_info,
        status=payload.status or "online",
    )

    logger.debug(
        "presence.heartbeat",
        user_id=user_id,
        name=name,
        company_slug=company_slug,
        active_count=len(active_users),
    )

    return PresenceListResponse(
        count=len(active_users),
        users=[ActiveUserResponse(**u) for u in active_users],
    )


@router.get("/active", response_model=PresenceListResponse)
async def get_active_users(
    request: Request,
    user: dict = Depends(get_current_user),
):
    company_id, _ = _resolve_company_context(request)
    active_users = await presence_manager.get_active_users(company_id=company_id)
    return PresenceListResponse(
        count=len(active_users),
        users=[ActiveUserResponse(**u) for u in active_users],
    )


@router.post("/leave")
async def leave_presence(
    payload: PresenceLeaveRequest,
    request: Request,
    user: dict = Depends(get_current_user),
):
    user_id = str(user.get("id") or "")
    if user_id:
        await presence_manager.leave(
            user_id=user_id,
            session_id=payload.session_id,
        )
    return {"ok": True}
