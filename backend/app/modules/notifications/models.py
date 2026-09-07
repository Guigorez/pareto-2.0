"""
Notification Models
===================
In-app notifications stored in SQLite.
"""

from datetime import datetime
from typing import Optional

from sqlmodel import Field, SQLModel

from app.core.time import utcnow

class Notification(SQLModel, table=True):
    __tablename__ = "notifications"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    title: str = Field(description="Short notification title")
    message: str = Field(description="Notification body")
    type: str = Field(default="info", description="info | success | warning | error")
    entity_type: Optional[str] = Field(default=None, description="operation | order | task")
    entity_id: Optional[int] = Field(default=None, description="ID of the related entity")
    url: Optional[str] = Field(default=None, description="Link to navigate on click")
    user_id: Optional[str] = Field(default=None, index=True, description="Target user ID from BetterAuth/Clerk (NULL for company broadcast)")
    is_read: bool = Field(default=False)
    created_at: datetime = Field(default_factory=utcnow)
