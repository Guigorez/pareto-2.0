from datetime import datetime
from typing import List, Optional

from sqlalchemy import Column, DateTime
from sqlmodel import Field, Relationship, SQLModel


class Role(SQLModel, table=True):
    __tablename__ = "roles"

    id: Optional[int] = Field(default=None, primary_key=True, index=True)
    name: str = Field(index=True, unique=True, nullable=False)
    description: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow, sa_column=Column(DateTime, default=datetime.utcnow))

    permissions: List["RolePermission"] = Relationship(back_populates="role", sa_relationship_kwargs={"cascade": "all, delete-orphan"})


class RolePermission(SQLModel, table=True):
    __tablename__ = "role_permissions"

    id: Optional[int] = Field(default=None, primary_key=True, index=True)
    role_id: int = Field(foreign_key="roles.id", nullable=False)
    resource: str = Field(nullable=False)
    can_view: bool = Field(default=False)
    can_edit: bool = Field(default=False)
    can_delete: bool = Field(default=False)

    role: Optional[Role] = Relationship(back_populates="permissions")

class Team(SQLModel, table=True):
    __tablename__ = "teams"

    id: Optional[int] = Field(default=None, primary_key=True, index=True)
    name: str = Field(index=True, unique=True, nullable=False)
    description: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow, sa_column=Column(DateTime, default=datetime.utcnow))

class TeamMember(SQLModel, table=True):
    __tablename__ = "team_members"

    id: Optional[int] = Field(default=None, primary_key=True, index=True)
    team_id: int = Field(foreign_key="teams.id", nullable=False)
    user_id: str = Field(nullable=False) # String because user IDs are UUIDs from Better Auth


class TeamCompany(SQLModel, table=True):
    """
    Mapping table linking Teams to Companies.
    Stored in the 'public' schema.
    """
    __tablename__ = "team_companies"

    team_id: int = Field(primary_key=True, foreign_key="teams.id")
    company_id: int = Field(primary_key=True, foreign_key="companies.id")
    role: str = Field(default="user")
