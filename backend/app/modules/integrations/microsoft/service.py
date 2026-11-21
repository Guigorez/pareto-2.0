"""Microsoft Graph Integration Service.

Handles OAuth 2.0 token life-cycle, calendar event synchronization,
and online Microsoft Teams meeting creation.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
import httpx
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.config import settings
from app.modules.integrations.microsoft.models import MicrosoftIntegration
from app.modules.tasks.models import CalendarEvent


GRAPH_BASE_URL = "https://graph.microsoft.com/v1.0"
SCOPES = [
    "openid",
    "profile",
    "email",
    "offline_access",
    "Calendars.ReadWrite",
    "OnlineMeetings.ReadWrite",
    "User.Read",
]


class MicrosoftGraphService:
    """Service to interact with Microsoft Entra ID and Graph API."""

    def __init__(self):
        self.client_id = settings.MICROSOFT_CLIENT_ID
        self.client_secret = settings.MICROSOFT_CLIENT_SECRET
        self.tenant_id = settings.MICROSOFT_TENANT_ID or "common"
        self.redirect_uri = settings.MICROSOFT_REDIRECT_URI

    def get_authorization_url(self, company_id: int, user_email: Optional[str] = None) -> str:
        """Generate Microsoft Entra OAuth 2.0 authorize URL."""
        tenant = self.tenant_id if self.tenant_id else "common"
        base = f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize"
        
        params = {
            "client_id": self.client_id,
            "response_type": "code",
            "redirect_uri": self.redirect_uri,
            "response_mode": "query",
            "scope": " ".join(SCOPES),
            "state": str(company_id),
            "prompt": "select_account",
        }
        if user_email:
            params["login_hint"] = user_email
            
        req = httpx.Request("GET", base, params=params)
        return str(req.url)

    async def exchange_code_for_tokens(
        self, db: AsyncSession, company_id: int, code: str
    ) -> MicrosoftIntegration:
        """Exchange authorization code for access and refresh tokens and persist them."""
        tenant = self.tenant_id if self.tenant_id else "common"
        token_url = f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"

        data = {
            "client_id": self.client_id,
            "client_secret": self.client_secret,
            "code": code,
            "redirect_uri": self.redirect_uri,
            "grant_type": "authorization_code",
            "scope": " ".join(SCOPES),
        }

        from app.core.http_client import get_http_client

        client = get_http_client()
        resp = await client.post(token_url, data=data, timeout=20.0)
        if resp.status_code != 200:
            raise ValueError(f"Falha na autenticação Microsoft: {resp.text}")
        
        token_data = resp.json()
        access_token = token_data["access_token"]
        refresh_token = token_data.get("refresh_token")
        expires_in = token_data.get("expires_in", 3600)
        token_expires_at = datetime.now(timezone.utc) + timedelta(seconds=expires_in - 120)

        # Retrieve user profile email from Graph API
        profile_resp = await client.get(
            f"{GRAPH_BASE_URL}/me",
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=20.0,
        )
        email = None
        if profile_resp.status_code == 200:
            profile_data = profile_resp.json()
            email = profile_data.get("mail") or profile_data.get("userPrincipalName")

        # Find existing or create new integration record
        stmt = select(MicrosoftIntegration).where(
            MicrosoftIntegration.company_id == company_id
        )
        result = await db.execute(stmt)
        integration = result.scalars().first()

        if not integration:
            integration = MicrosoftIntegration(
                company_id=company_id,
                tenant_id=self.tenant_id,
                user_email=email,
                access_token=access_token,
                refresh_token=refresh_token,
                token_expires_at=token_expires_at,
                scopes=" ".join(SCOPES),
                is_active=True,
            )
            db.add(integration)
        else:
            integration.access_token = access_token
            if refresh_token:
                integration.refresh_token = refresh_token
            integration.token_expires_at = token_expires_at
            if email:
                integration.user_email = email
            integration.is_active = True
            integration.updated_at = datetime.now(timezone.utc)

        await db.commit()
        await db.refresh(integration)
        return integration

    async def get_valid_access_token(self, db: AsyncSession, company_id: int) -> str:
        """Return a valid access token, automatically refreshing if expired or expiring soon."""
        stmt = select(MicrosoftIntegration).where(
            MicrosoftIntegration.company_id == company_id,
            MicrosoftIntegration.is_active == True,
        )
        result = await db.execute(stmt)
        integration = result.scalars().first()

        if not integration:
            raise ValueError("Integração com Microsoft não configurada ou inativa.")

        now_utc = datetime.now(timezone.utc)
        # Refresh if expires in less than 5 minutes
        expires_at = integration.token_expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)

        if expires_at <= now_utc + timedelta(minutes=5):
            if not integration.refresh_token:
                raise ValueError("Refresh token não disponível. Reconecte a conta da Microsoft.")
            
            tenant = self.tenant_id if self.tenant_id else "common"
            token_url = f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"
            data = {
                "client_id": self.client_id,
                "client_secret": self.client_secret,
                "refresh_token": integration.refresh_token,
                "grant_type": "refresh_token",
                "scope": " ".join(SCOPES),
            }

            from app.core.http_client import get_http_client

            client = get_http_client()
            resp = await client.post(token_url, data=data, timeout=20.0)
            if resp.status_code != 200:
                integration.is_active = False
                await db.commit()
                raise ValueError(f"Falha ao renovar token da Microsoft: {resp.text}")
            
            token_data = resp.json()
            integration.access_token = token_data["access_token"]
            if "refresh_token" in token_data:
                integration.refresh_token = token_data["refresh_token"]
            expires_in = token_data.get("expires_in", 3600)
            integration.token_expires_at = now_utc + timedelta(seconds=expires_in - 120)
            integration.updated_at = now_utc
            await db.commit()

        return integration.access_token

    async def sync_calendar_events(
        self,
        db: AsyncSession,
        company_id: int,
        start_date: datetime,
        end_date: datetime,
        commit: bool = True,
    ) -> int:
        """Fetch all Outlook / Teams meetings from Microsoft Graph and persist in calendar_events."""
        token = await self.get_valid_access_token(db, company_id)

        # Graph calendarView requires ISO 8601 strings
        start_iso = start_date.strftime("%Y-%m-%dT00:00:00Z")
        end_iso = end_date.strftime("%Y-%m-%dT23:59:59Z")

        url = f"{GRAPH_BASE_URL}/me/calendarView"
        params = {
            "startDateTime": start_iso,
            "endDateTime": end_iso,
            "$top": "250",
            "$select": "id,subject,bodyPreview,start,end,isAllDay,onlineMeeting,isCancelled,location,webLink",
        }

        from app.core.http_client import get_http_client

        client = get_http_client()
        resp = await client.get(
            url,
            params=params,
            headers={"Authorization": f"Bearer {token}", "Prefer": 'outlook.timezone="America/Sao_Paulo"'},
            timeout=30.0,
        )
        if resp.status_code != 200:
            raise ValueError(f"Erro ao buscar reuniões do Microsoft Graph: {resp.text}")
        
        data = resp.json()
        events_data = data.get("value", [])

        synced_count = 0
        now = datetime.now(timezone.utc)

        for item in events_data:
            # Skip cancelled events if desired or mark them
            if item.get("isCancelled"):
                continue

            external_id = item["id"]
            subject = item.get("subject") or "(Sem título)"
            body_preview = item.get("bodyPreview") or ""
            
            # Start and End parsed
            start_str = item.get("start", {}).get("dateTime")
            end_str = item.get("end", {}).get("dateTime")
            if not start_str or not end_str:
                continue

            try:
                start_dt = datetime.fromisoformat(start_str.replace("Z", "+00:00"))
                end_dt = datetime.fromisoformat(end_str.replace("Z", "+00:00"))
            except Exception:
                continue

            # Online meeting join URL
            online_meeting = item.get("onlineMeeting") or {}
            meet_url = online_meeting.get("joinUrl") or item.get("webLink")
            platform = "microsoft_teams" if meet_url and "teams" in meet_url.lower() else "none"

            # Check if event exists by external_id
            stmt = select(CalendarEvent).where(
                CalendarEvent.company_id == company_id,
                CalendarEvent.external_id == external_id,
            )
            res = await db.execute(stmt)
            existing_event = res.scalars().first()

            if existing_event:
                existing_event.title = subject
                existing_event.description = body_preview
                existing_event.start_date = start_dt
                existing_event.end_date = end_dt
                existing_event.meet_url = meet_url
                existing_event.platform = platform
                existing_event.event_type = "meeting"
                existing_event.updated_at = now
            else:
                new_event = CalendarEvent(
                    company_id=company_id,
                    title=subject,
                    description=body_preview,
                    start_date=start_dt,
                    end_date=end_dt,
                    event_type="meeting",
                    meet_url=meet_url,
                    platform=platform,
                    external_id=external_id,
                    created_at=now,
                    updated_at=now,
                )
                db.add(new_event)

            synced_count += 1

        # Update last_synced_at on integration
        stmt_integ = select(MicrosoftIntegration).where(MicrosoftIntegration.company_id == company_id)
        res_integ = await db.execute(stmt_integ)
        integ = res_integ.scalars().first()
        if integ:
            integ.last_synced_at = now

        if commit:
            await db.commit()
        return synced_count

    async def create_teams_meeting(
        self,
        db: AsyncSession,
        company_id: int,
        subject: str,
        start_time: datetime,
        end_time: datetime,
        description: Optional[str] = None,
        commit: bool = True,
    ) -> Dict[str, Any]:
        """Create an online Microsoft Teams meeting via Graph API and persist in calendar."""
        token = await self.get_valid_access_token(db, company_id)

        start_iso = start_time.strftime("%Y-%m-%dT%H:%M:%SZ")
        end_iso = end_time.strftime("%Y-%m-%dT%H:%M:%SZ")

        payload = {
            "startDateTime": start_iso,
            "endDateTime": end_iso,
            "subject": subject,
        }

        from app.core.http_client import get_http_client

        client = get_http_client()
        resp = await client.post(
            f"{GRAPH_BASE_URL}/me/onlineMeetings",
            json=payload,
            headers={"Authorization": f"Bearer {token}"},
            timeout=25.0,
        )
        if resp.status_code not in (200, 201):
            raise ValueError(f"Erro ao criar reunião no Teams: {resp.text}")
        
        result = resp.json()
        join_url = result.get("joinWebUrl") or ""
        meeting_id = result.get("id") or ""

        # Persist event in calendar
        now = datetime.now(timezone.utc)
        event = CalendarEvent(
            company_id=company_id,
            title=subject,
            description=description,
            start_date=start_time,
            end_date=end_time,
            event_type="meeting",
            meet_url=join_url,
            platform="microsoft_teams",
            external_id=f"teams:{meeting_id}",
            created_at=now,
            updated_at=now,
        )
        db.add(event)
        await db.flush()
        if commit:
            await db.commit()
            await db.refresh(event)

        return {
            "id": str(event.id),
            "subject": subject,
            "join_url": join_url,
            "start_time": start_time,
            "end_time": end_time,
        }


microsoft_service = MicrosoftGraphService()
