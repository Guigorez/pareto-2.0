"""Persistence models for organization context and capability-based access.

The Better Auth ``user`` table remains the identity source. These models only
store the company's organizational relationships and the time-bounded
responsibilities that can be used by the authorization and task engines.
"""

from datetime import datetime
from typing import ClassVar, Optional

from sqlalchemy import Column, DateTime, ForeignKey, Integer, Text, UniqueConstraint
from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class OrganizationFunction(SQLModel, table=True):
    """Descriptive professional function; it does not grant access by itself."""

    __tablename__: ClassVar[str] = "organization_functions"
    __table_args__ = (
        UniqueConstraint("company_id", "slug", name="uq_org_function_company_slug"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    slug: str = Field(max_length=80, index=True)
    name: str = Field(max_length=120)
    description: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    is_active: bool = Field(default=True, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class AccessCapability(SQLModel, table=True):
    """Atomic action that the backend can authorize."""

    __tablename__: ClassVar[str] = "access_capabilities"

    id: Optional[int] = Field(default=None, primary_key=True)
    key: str = Field(max_length=120, index=True, unique=True)
    resource: str = Field(max_length=80, index=True)
    action: str = Field(max_length=40, index=True)
    description: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    is_sensitive: bool = Field(default=False, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class AccessRole(SQLModel, table=True):
    """Company-scoped reusable bundle of capabilities."""

    __tablename__: ClassVar[str] = "access_roles"
    __table_args__ = (
        UniqueConstraint("company_id", "slug", name="uq_access_role_company_slug"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    slug: str = Field(max_length=80, index=True)
    name: str = Field(max_length=120)
    description: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    default_scope: str = Field(default="company", max_length=16, index=True)
    is_system: bool = Field(default=False, index=True)
    is_active: bool = Field(default=True, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class AccessRoleCapability(SQLModel, table=True):
    """Many-to-many composition between access roles and capabilities."""

    __tablename__: ClassVar[str] = "access_role_capabilities"
    __table_args__ = (
        UniqueConstraint("role_id", "capability_id", name="uq_access_role_capability"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    role_id: int = Field(
        sa_column=Column(Integer, ForeignKey("access_roles.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    capability_id: int = Field(
        sa_column=Column(Integer, ForeignKey("access_capabilities.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    created_at: datetime = Field(default_factory=utcnow)


class OrganizationTeamMembership(SQLModel, table=True):
    """Company-scoped membership with a team role and optional validity dates."""

    __tablename__: ClassVar[str] = "organization_team_memberships"
    __table_args__ = (
        UniqueConstraint(
            "company_id",
            "team_id",
            "user_id",
            name="uq_org_team_membership_company_team_user",
        ),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    team_id: int = Field(foreign_key="teams.id", index=True)
    user_id: str = Field(max_length=64, index=True)
    membership_role: str = Field(default="member", max_length=32, index=True)
    # Authority is scoped to this team membership. ``membership_role`` remains
    # as a compatibility field for the old member/lead/backup UI.
    authority_level: str = Field(default="execution", max_length=24, index=True)
    is_active: bool = Field(default=True, index=True)
    starts_at: Optional[datetime] = Field(default=None, index=True)
    ends_at: Optional[datetime] = Field(default=None, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class UserFunctionAssignment(SQLModel, table=True):
    """Descriptive professional function assigned to a Better Auth user."""

    __tablename__: ClassVar[str] = "user_function_assignments"
    __table_args__ = (
        UniqueConstraint(
            "company_id",
            "user_id",
            "function_id",
            name="uq_user_function_assignment_company_user_function",
        ),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    user_id: str = Field(max_length=64, index=True)
    function_id: int = Field(foreign_key="organization_functions.id", index=True)
    is_primary: bool = Field(default=False, index=True)
    is_active: bool = Field(default=True, index=True)
    starts_at: Optional[datetime] = Field(default=None, index=True)
    ends_at: Optional[datetime] = Field(default=None, index=True)
    assigned_by: Optional[str] = Field(default=None, max_length=64, index=True)
    reason: Optional[str] = Field(default=None, max_length=500)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class OperationalResponsibility(SQLModel, table=True):
    """Small unit of work that can be assigned or covered independently."""

    __tablename__: ClassVar[str] = "operational_responsibilities"
    __table_args__ = (
        UniqueConstraint("company_id", "slug", name="uq_operational_responsibility_company_slug"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    function_id: Optional[int] = Field(default=None, foreign_key="organization_functions.id", index=True)
    team_id: Optional[int] = Field(default=None, foreign_key="teams.id", index=True)
    slug: str = Field(max_length=100, index=True)
    name: str = Field(max_length=160)
    description: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    default_scope: str = Field(default="team", max_length=16, index=True)
    is_sensitive: bool = Field(default=False, index=True)
    is_active: bool = Field(default=True, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class ResponsibilityCapability(SQLModel, table=True):
    """Capabilities required to perform an operational responsibility."""

    __tablename__: ClassVar[str] = "responsibility_capabilities"
    __table_args__ = (
        UniqueConstraint("responsibility_id", "capability_id", name="uq_responsibility_capability"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    responsibility_id: int = Field(
        sa_column=Column(Integer, ForeignKey("operational_responsibilities.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    capability_id: int = Field(
        sa_column=Column(Integer, ForeignKey("access_capabilities.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    created_at: datetime = Field(default_factory=utcnow)


class UserAccessRoleAssignment(SQLModel, table=True):
    """Assignment of a company role to a Better Auth user."""

    __tablename__: ClassVar[str] = "user_access_role_assignments"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    user_id: str = Field(max_length=64, index=True)
    role_id: int = Field(foreign_key="access_roles.id", index=True)
    is_active: bool = Field(default=True, index=True)
    starts_at: Optional[datetime] = Field(default=None, index=True)
    ends_at: Optional[datetime] = Field(default=None, index=True)
    granted_by: Optional[str] = Field(default=None, max_length=64, index=True)
    reason: Optional[str] = Field(default=None, max_length=500)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class UserResponsibilityAssignment(SQLModel, table=True):
    """Permanent or time-bounded assignment of a responsibility to a person."""

    __tablename__: ClassVar[str] = "user_responsibility_assignments"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    user_id: str = Field(max_length=64, index=True)
    responsibility_id: int = Field(foreign_key="operational_responsibilities.id", index=True)
    assignment_kind: str = Field(default="permanent", max_length=16, index=True)
    is_active: bool = Field(default=True, index=True)
    starts_at: Optional[datetime] = Field(default=None, index=True)
    ends_at: Optional[datetime] = Field(default=None, index=True)
    granted_by: Optional[str] = Field(default=None, max_length=64, index=True)
    reason: Optional[str] = Field(default=None, max_length=500)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class CoveragePlan(SQLModel, table=True):
    """A reviewed absence/coverage period."""

    __tablename__: ClassVar[str] = "coverage_plans"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    absent_user_id: str = Field(max_length=64, index=True)
    starts_at: datetime = Field(index=True)
    ends_at: datetime = Field(index=True)
    status: str = Field(default="draft", max_length=16, index=True)
    reason: Optional[str] = Field(default=None, max_length=500)
    created_by: str = Field(max_length=64, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class CoverageAssignment(SQLModel, table=True):
    """One responsibility distributed to one person within a coverage plan."""

    __tablename__: ClassVar[str] = "coverage_assignments"
    __table_args__ = (
        UniqueConstraint(
            "coverage_plan_id",
            "responsibility_id",
            "target_user_id",
            name="uq_coverage_plan_responsibility_target",
        ),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    coverage_plan_id: int = Field(
        sa_column=Column(Integer, ForeignKey("coverage_plans.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    responsibility_id: int = Field(foreign_key="operational_responsibilities.id", index=True)
    source_user_id: str = Field(max_length=64, index=True)
    target_user_id: str = Field(max_length=64, index=True)
    mode: str = Field(default="share", max_length=16, index=True)
    created_at: datetime = Field(default_factory=utcnow)


class OrganizationAuditEvent(SQLModel, table=True):
    """Immutable audit record for access and organizational changes."""

    __tablename__: ClassVar[str] = "organization_audit_events"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    actor_user_id: str = Field(max_length=64, index=True)
    subject_user_id: Optional[str] = Field(default=None, max_length=64, index=True)
    event_type: str = Field(max_length=64, index=True)
    resource_type: Optional[str] = Field(default=None, max_length=64, index=True)
    resource_id: Optional[str] = Field(default=None, max_length=64, index=True)
    reason: Optional[str] = Field(default=None, max_length=500)
    before_state: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    after_state: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    created_at: datetime = Field(default_factory=utcnow, index=True)
