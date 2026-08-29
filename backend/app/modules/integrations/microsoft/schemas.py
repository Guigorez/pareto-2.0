"""Microsoft Integration Schemas.

Pydantic schemas for Microsoft Graph OAuth status, calendar sync, and Teams meetings.
"""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class MicrosoftStatusResponse(BaseModel):
    """Status of the Microsoft 365 / Teams connection."""
    connected: bool
    email: Optional[str] = None
    tenant_id: Optional[str] = None
    last_synced_at: Optional[datetime] = None
    auth_url: Optional[str] = None


class MicrosoftSyncResponse(BaseModel):
    """Result of calendar sync from Microsoft Graph."""
    success: bool
    message: str
    events_synced: int
    synced_at: datetime


class CreateTeamsMeetingRequest(BaseModel):
    """Request payload to generate an online Microsoft Teams meeting."""
    subject: str = Field(..., min_length=1, max_length=255)
    start_time: datetime
    end_time: datetime
    description: Optional[str] = None
    attendees: Optional[List[str]] = Field(default_factory=list)


class CreateTeamsMeetingResponse(BaseModel):
    """Response returned when an online Teams meeting is created."""
    id: str
    subject: str
    join_url: str
    start_time: datetime
    end_time: datetime
