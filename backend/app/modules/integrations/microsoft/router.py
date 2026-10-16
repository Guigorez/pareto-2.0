"""Microsoft Integration Router.

FastAPI endpoints for Microsoft Graph OAuth 2.0 authorization,
calendar synchronization, and Microsoft Teams meetings.
"""

from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.config import settings
from app.core.database import get_async_session
from app.core.dependencies import get_current_user
from app.modules.audit.service import record_audit_event
from app.modules.integrations.microsoft.models import MicrosoftIntegration
from app.modules.integrations.microsoft.schemas import (
    CreateTeamsMeetingRequest,
    CreateTeamsMeetingResponse,
    MicrosoftStatusResponse,
    MicrosoftSyncResponse,
)
from app.modules.integrations.microsoft.service import microsoft_service

router = APIRouter(prefix="/integrations/microsoft", tags=["Integrations - Microsoft"])


@router.get("/authorize")
async def get_microsoft_auth_url(
    request: Request,
    user: dict = Depends(get_current_user),
):
    """Return the Microsoft Entra OAuth 2.0 authorization URL."""
    company_id = request.state.company["id"]
    email = user.get("email")
    auth_url = microsoft_service.get_authorization_url(company_id=company_id, user_email=email)
    return {"url": auth_url}


@router.get("/callback")
async def microsoft_oauth_callback(
    request: Request,
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
    error_description: Optional[str] = None,
    db: AsyncSession = Depends(get_async_session),
):
    """Handle Microsoft OAuth 2.0 callback, exchange code for tokens, and redirect to frontend."""
    frontend_base = settings.FRONTEND_URL.rstrip("/")
    redirect_target = f"{frontend_base}/tarefas/calendario"

    if error:
        return RedirectResponse(
            url=f"{redirect_target}?error={error}&error_description={error_description or ''}"
        )

    if not code or not state:
        return RedirectResponse(url=f"{redirect_target}?error=missing_code_or_state")

    try:
        company_id = int(state)
        await microsoft_service.exchange_code_for_tokens(db=db, company_id=company_id, code=code)
        
        # Trigger an initial calendar sync right after connecting (next 30 days)
        now = datetime.now(timezone.utc)
        await microsoft_service.sync_calendar_events(
            db=db,
            company_id=company_id,
            start_date=now - timedelta(days=7),
            end_date=now + timedelta(days=35),
        )
        record_audit_event(
            db,
            company_id=company_id,
            action="integration.microsoft_connected",
            entity_type="microsoft_integration",
            entity_label_snapshot="Microsoft 365",
            metadata={"initial_sync": True, "provider": "microsoft"},
            actor_type="integration",
            source_client="microsoft_oauth",
            request_id=getattr(request.state, "request_id", None),
            deployment_sha=getattr(request.state, "deployment_sha", None),
        )
        return RedirectResponse(url=f"{redirect_target}?sync=success&provider=microsoft")
    except Exception as exc:
        return RedirectResponse(url=f"{redirect_target}?error=auth_failed&detail={str(exc)}")


@router.get("/status", response_model=MicrosoftStatusResponse)
async def get_microsoft_status(
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Return whether Microsoft 365 is connected and last sync timestamp."""
    company_id = request.state.company["id"]
    stmt = select(MicrosoftIntegration).where(
        MicrosoftIntegration.company_id == company_id,
        MicrosoftIntegration.is_active == True,
    )
    result = await db.execute(stmt)
    integration = result.scalars().first()

    auth_url = microsoft_service.get_authorization_url(company_id=company_id)

    if not integration:
        return MicrosoftStatusResponse(
            connected=False,
            auth_url=auth_url,
        )

    return MicrosoftStatusResponse(
        connected=True,
        email=integration.user_email,
        tenant_id=integration.tenant_id,
        last_synced_at=integration.last_synced_at,
        auth_url=auth_url,
    )


@router.post("/sync", response_model=MicrosoftSyncResponse)
async def sync_microsoft_calendar(
    request: Request,
    days_back: int = Query(default=7, ge=0, le=60),
    days_forward: int = Query(default=35, ge=1, le=90),
    db: AsyncSession = Depends(get_async_session),
):
    """Force an on-demand sync with Microsoft Graph calendar."""
    company_id = request.state.company["id"]
    now = datetime.now(timezone.utc)
    start_dt = now - timedelta(days=days_back)
    end_dt = now + timedelta(days=days_forward)

    try:
        count = await microsoft_service.sync_calendar_events(
            db=db,
            company_id=company_id,
            start_date=start_dt,
            end_date=end_dt,
            commit=False,
        )
        record_audit_event(
            db,
            company_id=company_id,
            action="integration.microsoft_calendar_synced",
            entity_type="microsoft_integration",
            entity_label_snapshot="Microsoft 365",
            changes={
                "events_synced": count,
                "start_date": start_dt,
                "end_date": end_dt,
            },
            actor_type="integration",
            source_client="microsoft_graph",
            request_id=getattr(request.state, "request_id", None),
            deployment_sha=getattr(request.state, "deployment_sha", None),
        )
        return MicrosoftSyncResponse(
            success=True,
            message=f"{count} eventos e reuniões do Microsoft Teams/Outlook sincronizados com sucesso.",
            events_synced=count,
            synced_at=now,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/create-meeting", response_model=CreateTeamsMeetingResponse)
async def create_microsoft_teams_meeting(
    request: Request,
    payload: CreateTeamsMeetingRequest,
    db: AsyncSession = Depends(get_async_session),
):
    """Create an official online Microsoft Teams meeting and persist to calendar."""
    company_id = request.state.company["id"]
    try:
        meeting = await microsoft_service.create_teams_meeting(
            db=db,
            company_id=company_id,
            subject=payload.subject,
            start_time=payload.start_time,
            end_time=payload.end_time,
            description=payload.description,
            commit=False,
        )
        record_audit_event(
            db,
            company_id=company_id,
            action="integration.microsoft_teams_meeting_created",
            entity_type="calendar_event",
            entity_id=meeting.get("id"),
            entity_label_snapshot=payload.subject,
            changes={
                "start_time": payload.start_time,
                "end_time": payload.end_time,
                "platform": "microsoft_teams",
            },
            actor_type="integration",
            source_client="microsoft_graph",
            request_id=getattr(request.state, "request_id", None),
            deployment_sha=getattr(request.state, "deployment_sha", None),
        )
        return CreateTeamsMeetingResponse(**meeting)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
