"""API schemas for organization and capability management."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


AccessScope = Literal["own", "team", "company", "global"]
AssignmentKind = Literal["permanent", "temporary"]
CoverageMode = Literal["share", "replace", "read_only"]
AuthorityLevel = Literal["execution", "supervision", "management", "director"]


class OrganizationFunctionCreate(BaseModel):
    slug: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9][a-z0-9_-]*$")
    name: str = Field(min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=2000)


class OrganizationFunctionUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=2000)
    is_active: Optional[bool] = None


class OrganizationFunctionResponse(OrganizationFunctionCreate):
    id: int
    company_id: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class FunctionAssignmentCreate(BaseModel):
    function_id: int
    is_primary: bool = False
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    reason: Optional[str] = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_window(self):
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("ends_at deve ser posterior a starts_at")
        return self


class FunctionAssignmentResponse(BaseModel):
    id: int
    company_id: int
    user_id: str
    function_id: int
    is_primary: bool
    is_active: bool
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    assigned_by: Optional[str] = None
    reason: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TeamMembershipCreate(BaseModel):
    team_id: int
    membership_role: str = Field(default="member", min_length=2, max_length=32)
    authority_level: AuthorityLevel = "execution"
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    reason: Optional[str] = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_window(self):
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("ends_at deve ser posterior a starts_at")
        return self


class TeamMembershipResponse(BaseModel):
    id: int
    company_id: int
    team_id: int
    user_id: str
    membership_role: str
    authority_level: AuthorityLevel
    is_active: bool
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CapabilityResponse(BaseModel):
    id: int
    key: str
    resource: str
    action: str
    description: Optional[str] = None
    is_sensitive: bool
    implemented: bool

    model_config = ConfigDict(from_attributes=True)


class AccessRoleCreate(BaseModel):
    slug: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9][a-z0-9_-]*$")
    name: str = Field(min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=2000)
    default_scope: AccessScope = "company"
    capability_ids: list[int] = Field(default_factory=list)


class AccessRoleUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=2000)
    default_scope: Optional[AccessScope] = None
    is_active: Optional[bool] = None
    capability_ids: Optional[list[int]] = None


class AccessRoleResponse(BaseModel):
    id: int
    company_id: int
    slug: str
    name: str
    description: Optional[str] = None
    default_scope: str
    is_system: bool
    is_active: bool
    capability_ids: list[int] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ResponsibilityCreate(BaseModel):
    slug: str = Field(min_length=2, max_length=100, pattern=r"^[a-z0-9][a-z0-9_-]*$")
    name: str = Field(min_length=2, max_length=160)
    description: Optional[str] = Field(default=None, max_length=2000)
    function_id: Optional[int] = None
    team_id: Optional[int] = None
    default_scope: AccessScope = "team"
    is_sensitive: bool = False
    capability_ids: list[int] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_scope(self):
        if self.default_scope == "team" and self.team_id is None:
            raise ValueError("Responsabilidades com escopo de equipe exigem team_id")
        return self


class ResponsibilityUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    description: Optional[str] = Field(default=None, max_length=2000)
    function_id: Optional[int] = None
    team_id: Optional[int] = None
    default_scope: Optional[AccessScope] = None
    is_sensitive: Optional[bool] = None
    is_active: Optional[bool] = None
    capability_ids: Optional[list[int]] = None

    @model_validator(mode="after")
    def validate_scope(self):
        if self.default_scope == "team" and self.team_id is None:
            raise ValueError("Ao definir escopo de equipe, informe team_id")
        return self


class ResponsibilityResponse(BaseModel):
    id: int
    company_id: int
    function_id: Optional[int] = None
    team_id: Optional[int] = None
    slug: str
    name: str
    description: Optional[str] = None
    default_scope: str
    is_sensitive: bool
    is_active: bool
    capability_ids: list[int] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RoleAssignmentCreate(BaseModel):
    role_id: int
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    reason: Optional[str] = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_window(self):
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("ends_at deve ser posterior a starts_at")
        return self


class ResponsibilityAssignmentCreate(BaseModel):
    responsibility_id: int
    assignment_kind: AssignmentKind = "permanent"
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    reason: Optional[str] = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_window(self):
        if self.ends_at and self.starts_at and self.ends_at <= self.starts_at:
            raise ValueError("ends_at deve ser posterior a starts_at")
        if self.assignment_kind == "temporary" and not self.ends_at:
            raise ValueError("Atribuição temporária exige ends_at")
        return self


class CoverageAssignmentInput(BaseModel):
    responsibility_id: int
    target_user_id: str = Field(min_length=1, max_length=64)
    mode: CoverageMode = "share"


class CoverageCreate(BaseModel):
    absent_user_id: str = Field(min_length=1, max_length=64)
    starts_at: datetime
    ends_at: datetime
    reason: Optional[str] = Field(default=None, max_length=500)
    assignments: list[CoverageAssignmentInput] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_coverage(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("ends_at deve ser posterior a starts_at")
        if any(item.target_user_id == self.absent_user_id for item in self.assignments):
            raise ValueError("A pessoa ausente não pode ser sua própria cobertura")
        return self


class CoverageResponse(BaseModel):
    id: int
    company_id: int
    absent_user_id: str
    starts_at: datetime
    ends_at: datetime
    status: str
    reason: Optional[str] = None
    created_by: str
    assignments: list[CoverageAssignmentInput] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AccessGrantResponse(BaseModel):
    capability: str
    scope: str
    source_type: str
    source_id: Optional[str] = None
    source_name: Optional[str] = None
    team_id: Optional[str] = None


class EffectiveAccessResponse(BaseModel):
    user_id: str
    company_id: int
    team_ids: list[str]
    capabilities: list[str]
    grants: list[AccessGrantResponse]
    evaluated_at: datetime


class ResponsibilityAssignmentResponse(BaseModel):
    id: int
    company_id: int
    user_id: str
    responsibility_id: int
    assignment_kind: str
    is_active: bool
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    granted_by: Optional[str] = None
    reason: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class OrganizationOverviewResponse(BaseModel):
    team_memberships: list[TeamMembershipResponse]
    function_assignments: list[FunctionAssignmentResponse]
    responsibility_assignments: list[ResponsibilityAssignmentResponse]
