"""Microsoft Integration Models.

SQLModel ORM models for persisting Microsoft Graph OAuth tokens and sync metadata.
"""

from datetime import datetime
from typing import ClassVar, Optional
from sqlmodel import Field, SQLModel
from app.core.time import utcnow


class MicrosoftIntegration(SQLModel, table=True):
    """Microsoft 365 / Entra ID OAuth integration for Calendar & Teams."""
    __tablename__: ClassVar[str] = "microsoft_integrations"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    user_email: Optional[str] = Field(default=None, max_length=255)
    tenant_id: str = Field(max_length=100)
    
    access_token: str = Field(sa_column_kwargs={"nullable": False})
    refresh_token: Optional[str] = Field(default=None)
    token_expires_at: datetime
    
    scopes: Optional[str] = Field(default=None)
    is_active: bool = Field(default=True)
    last_synced_at: Optional[datetime] = Field(default=None)
    
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)
