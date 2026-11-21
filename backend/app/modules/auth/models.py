from datetime import datetime
from typing import Optional

from sqlalchemy import Column, DateTime
from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class Team(SQLModel, table=True):
    __tablename__ = "teams"

    id: Optional[int] = Field(default=None, primary_key=True)
    name: str = Field(index=True, unique=True, nullable=False)
    description: Optional[str] = None
    created_at: datetime = Field(default_factory=utcnow, sa_column=Column(DateTime, default=utcnow))


class TeamMember(SQLModel, table=True):
    __tablename__ = "team_members"

    id: Optional[int] = Field(default=None, primary_key=True)
    team_id: int = Field(foreign_key="teams.id", nullable=False, index=True)
    user_id: str = Field(nullable=False)  # String because user IDs are UUIDs from Better Auth


class TeamCompany(SQLModel, table=True):
    """
    Mapping table linking Teams to Companies.
    Stored in the 'public' schema.
    """
    __tablename__ = "team_companies"

    team_id: int = Field(primary_key=True, foreign_key="teams.id")
    company_id: int = Field(primary_key=True, foreign_key="companies.id", index=True)
    role: str = Field(default="user")
