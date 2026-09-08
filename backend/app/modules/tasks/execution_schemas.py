"""Typed schemas for task operational resource links and execution context."""

from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

from app.modules.tasks.focus_schemas import TaskContextChecklistItem


class TaskResourceLinkCreate(BaseModel):
    """Payload to attach an operational resource to a task."""

    resource_type: str = Field(min_length=1, max_length=64)  # financial_period, financial_posting
    resource_id: Optional[str] = Field(default=None, max_length=128)
    parameters: Dict[str, Any] = Field(default_factory=dict)
    purpose: str = Field(default="verification", max_length=64)


class TaskResourceLinkResponse(BaseModel):
    """Persisted operational resource link."""

    id: int
    task_id: int
    company_id: int
    resource_type: str
    resource_id: Optional[str] = None
    parameters: Dict[str, Any] = Field(default_factory=dict)
    purpose: str
    created_by: str
    created_at: datetime
    updated_at: datetime


class ExecutionFinding(BaseModel):
    """A deterministic verification result against linked operational data."""

    code: str
    severity: Literal["info", "warning", "critical"]
    status: Literal["confirmed", "suspect", "insufficient_info"]
    title: str
    message: str
    resource_type: str
    resource_id: Optional[str] = None
    deep_link: Optional[str] = None
    suggested_action: Optional[str] = None


class OperationalFactSummary(BaseModel):
    """Aggregate factual snapshot from an authorized domain adapter."""

    resource_type: str
    queried_at: datetime
    fingerprint: str
    metrics: Dict[str, Any] = Field(default_factory=dict)
    summary_text: str
    access_granted: bool = True
    error: Optional[str] = None


class ExecutionAction(BaseModel):
    """A concrete executable or blocked action in the execution panel."""

    code: str
    title: str
    is_executable: bool
    blocked_reason: Optional[str] = None
    navigation_url: Optional[str] = None
    parameters: Optional[Dict[str, Any]] = None


class ExecutionProposal(BaseModel):
    """A deterministic, reviewable proposal derived from execution findings."""

    id: str
    task_id: int
    finding_code: str
    action_type: Literal["create_subtask", "add_checklist_item", "draft_message"]
    title: str
    description: str
    payload: Dict[str, Any] = Field(default_factory=dict)
    status: Literal["pending", "applied", "dismissed"] = "pending"


class ApplyProposalRequest(BaseModel):
    """Request payload to accept and apply an execution proposal."""

    proposal_id: Optional[str] = None
    parameters: Optional[Dict[str, Any]] = None


class ApplyProposalResponse(BaseModel):
    """Result of applying an execution proposal."""

    success: bool
    proposal_id: str
    created_task_id: Optional[int] = None
    created_checklist_id: Optional[int] = None
    message: str


class TaskEvidenceState(BaseModel):
    """Tripartite evidence state separating user, system and supervisor."""

    user_evidence: Dict[str, Any] = Field(default_factory=dict)
    system_observation: Dict[str, Any] = Field(default_factory=dict)
    review_status: Dict[str, Any] = Field(default_factory=dict)


class TaskExecutionContextResponse(BaseModel):
    """Complete execution context for human and assisted task fulfillment."""

    context_version: str = "4.0-pilot"
    generated_at: datetime
    task_id: int
    task_version: int
    company_id: int
    objective: str
    resource_links: List[TaskResourceLinkResponse] = Field(default_factory=list)
    operational_facts: List[OperationalFactSummary] = Field(default_factory=list)
    findings: List[ExecutionFinding] = Field(default_factory=list)
    proposals: List[ExecutionProposal] = Field(default_factory=list)
    pending_summary: Dict[str, int] = Field(default_factory=dict)
    next_action: Optional[ExecutionAction] = None
    checklist: List[TaskContextChecklistItem] = Field(default_factory=list)
    evidence_state: TaskEvidenceState
    is_stale: bool = False

