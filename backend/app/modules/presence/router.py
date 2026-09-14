"""Presence API routes for tracking online users in real-time."""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from app.core.dependencies import get_current_user
from app.core.presence import presence_manager

router = APIRouter()


def _get_active_company_id(request: Request) -> int:
    company = getattr(request.state, "company", None)
    if not isinstance(company, dict) or company.get("id") is None:
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    return int(company["id"])


class PresenceHeartbeatRequest(BaseModel):
    session_id: str
    status: Optional[str] = "online"


class PresenceLeaveRequest(BaseModel):
    session_id: Optional[str] = None


class ActiveUserResponse(BaseModel):
    id: str
    name: str
    nickname: Optional[str] = None
    email: str
    avatar_base64: Optional[str] = None
    status: str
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
    company_id = _get_active_company_id(request)
    user_id = str(user.get("id") or "")
    if not user_id:
        raise HTTPException(status_code=401, detail="Usuário sem identificador válido.")

    user_info = {
        "id": user_id,
        "name": user.get("name") or "Usuário",
        "nickname": user.get("nickname"),
        "email": user.get("email") or "",
        "avatar_base64": user.get("image") or user.get("avatar_base64"),
    }

    active_users = await presence_manager.heartbeat(
        company_id=company_id,
        user_id=user_id,
        session_id=payload.session_id,
        user_info=user_info,
        status=payload.status or "online",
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
    company_id = _get_active_company_id(request)
    active_users = await presence_manager.get_active_users(company_id)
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
    company_id = _get_active_company_id(request)
    user_id = str(user.get("id") or "")
    if user_id:
        await presence_manager.leave(
            company_id=company_id,
            user_id=user_id,
            session_id=payload.session_id,
        )
    return {"ok": True}
