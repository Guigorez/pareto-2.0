"""Request schemas for the shared daily plan and focus mode."""

from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, model_validator

from app.modules.tasks.schemas import TaskResponse


class PlanItemCreate(BaseModel):
    task_id: int
    position: int = Field(default=0, ge=0)
    scheduled_start_at: Optional[datetime] = None
    scheduled_end_at: Optional[datetime] = None

    @model_validator(mode="after")
    def validate_schedule(self):
        if (self.scheduled_start_at is None) != (self.scheduled_end_at is None):
            raise ValueError("Informe início e fim do bloco planejado.")
        if self.scheduled_start_at and self.scheduled_end_at <= self.scheduled_start_at:
            raise ValueError("O fim do bloco deve ser posterior ao início.")
        return self


class PlanItemScheduleUpdate(BaseModel):
    scheduled_start_at: Optional[datetime] = None
    scheduled_end_at: Optional[datetime] = None

    @model_validator(mode="after")
    def validate_schedule(self):
        if (self.scheduled_start_at is None) != (self.scheduled_end_at is None):
            raise ValueError("Informe início e fim do bloco planejado.")
        if self.scheduled_start_at and self.scheduled_end_at <= self.scheduled_start_at:
            raise ValueError("O fim do bloco deve ser posterior ao início.")
        return self


class PlanReorder(BaseModel):
    """Replace positions without allowing the client to change ownership."""

    task_ids: List[int] = Field(default_factory=list, max_length=100)


class QuickCaptureCreate(BaseModel):
    """Create a private task and commit it to the actor's daily plan."""

    title: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None
    priority: str = Field(default="medium", max_length=24)
    due_date: Optional[date] = None
    local_date: Optional[date] = None
    position: int = Field(default=0, ge=0)


class FocusCommand(BaseModel):
    task_id: Optional[int] = None
    source_client: str = Field(default="web", max_length=24)
    reason: Optional[str] = Field(default=None, max_length=24)
    local_date: Optional[date] = None


class BlockCommand(BaseModel):
    reason: str = Field(default="Bloqueio registrado no Modo Foco", min_length=3, max_length=255)
    source_client: str = Field(default="web", max_length=24)


class DailyPlanItemResponse(BaseModel):
    id: int
    task_id: int
    position: int
    commitment_status: str
    source: str
    scheduled_start_at: Optional[datetime] = None
    scheduled_end_at: Optional[datetime] = None
    task: TaskResponse


class FocusCompletionCriterion(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=255)
    completed: bool = False
    required: bool = True


class FocusEvidence(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=255)
    note: Optional[str] = Field(default=None, max_length=2000)
    url: Optional[str] = Field(default=None, max_length=2000)
    created_at: Optional[datetime] = None


class TaskFocusPlanUpdate(BaseModel):
    objective: Optional[str] = Field(default=None, min_length=1, max_length=5000)
    next_action: Optional[str] = Field(default=None, max_length=2000)
    completion_criteria: Optional[List[FocusCompletionCriterion]] = Field(default=None, max_length=50)
    evidence: Optional[List[FocusEvidence]] = Field(default=None, max_length=50)
    source: Optional[Literal["manual", "ai", "imported"]] = None


class TaskFocusPlanResponse(BaseModel):
    id: int
    task_id: int
    objective: str
    next_action: Optional[str] = None
    completion_criteria: List[FocusCompletionCriterion] = Field(default_factory=list)
    evidence: List[FocusEvidence] = Field(default_factory=list)
    source: str
    version: int
    created_by: str
    updated_by: str
    created_at: datetime
    updated_at: datetime


class FocusCopilotSuggestionResponse(BaseModel):
    """An explainable, non-persisted focus plan proposal from the copilot."""

    task_id: int
    objective: str
    next_action: Optional[str] = None
    completion_criteria: List[FocusCompletionCriterion] = Field(default_factory=list)
    evidence: List[FocusEvidence] = Field(default_factory=list)
    rationale: str
    risks: List[str] = Field(default_factory=list, max_length=8)
    provider: str = "gemini"
    model: str = "google/gemini-3.7-flash"


class FocusSessionResponse(BaseModel):
    id: int
    task_id: int
    started_at: datetime
    elapsed_seconds: int
    source_client: str
    task: TaskResponse
    focus_plan: TaskFocusPlanResponse


class FocusStateResponse(BaseModel):
    date: date
    timezone: str
    plan_id: int
    active_session: Optional[FocusSessionResponse] = None
    next_items: List[DailyPlanItemResponse] = Field(default_factory=list)
    completed_items: List[DailyPlanItemResponse] = Field(default_factory=list)
    blocked_items: List[TaskResponse] = Field(default_factory=list)
    server_time: datetime


class TaskActivityResponse(BaseModel):
    id: int
    task_id: int
    actor_id: str
    event_type: str
    source_client: str
    reason: Optional[str] = None
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    payload: Optional[dict] = None
    created_at: datetime


class TaskActivityFeedResponse(TaskActivityResponse):
    """An authorized activity record with its task projection for the feed."""

    task_title: str


class TaskContextAction(BaseModel):
    """One deterministic action the current actor may or may not perform."""

    key: str
    label: str
    allowed: bool
    reason: Optional[str] = None


class TaskContextRisk(BaseModel):
    """A risk flag derived from persisted task state, never from an LLM."""

    code: str
    label: str
    severity: Literal["info", "warning", "critical"]


class TaskContextApproval(BaseModel):
    """Versioned review state exposed without leaking another task scope."""

    state: str
    request_id: Optional[int] = None
    requested_by: Optional[str] = None
    requested_at: Optional[datetime] = None
    submitted_task_version: Optional[int] = None
    latest_decision: Optional[dict] = None
    decisions: List[dict] = Field(default_factory=list)


class TaskContextChecklistItem(BaseModel):
    """Normalized completion criterion included in deterministic context."""

    id: Optional[int] = None
    title: str
    position: int = 0
    required: bool = True
    completed: bool = False
    completed_by: Optional[str] = None
    completed_at: Optional[datetime] = None


class TaskContextDependency(BaseModel):
    """Persisted prerequisite and the state that determines whether it blocks."""

    id: Optional[int] = None
    task_id: int
    depends_on_task_id: int
    dependency_type: str = "blocks"
    title: Optional[str] = None
    status: Optional[str] = None
    is_satisfied: bool = False


class TaskContextResponse(BaseModel):
    """Compact, authorization-aware context shared by web, widget and AI."""

    context_version: str = "3"
    generated_at: datetime
    task: TaskResponse
    task_version: int
    focus_plan: Optional[TaskFocusPlanResponse] = None
    next_action: Optional[str] = None
    subtasks: List[dict] = Field(default_factory=list)
    assignees: List[dict] = Field(default_factory=list)
    responsibility: Optional[dict] = None
    approval: Optional[TaskContextApproval] = None
    checklist: List[TaskContextChecklistItem] = Field(default_factory=list)
    dependencies: List[TaskContextDependency] = Field(default_factory=list)
    risks: List[TaskContextRisk] = Field(default_factory=list)
    missing_context: List[str] = Field(default_factory=list)
    next_actions: List[TaskContextAction] = Field(default_factory=list)
    allowed_actions: List[TaskContextAction] = Field(default_factory=list)
    recent_activity: List[TaskActivityResponse] = Field(default_factory=list)


class UnifiedCalendarEntryResponse(BaseModel):
    """A task or event projected into the shared calendar timeline."""

    id: str
    source: str  # task or event
    kind: Literal["event", "deadline", "planned_block"] = "event"
    title: str
    description: Optional[str] = None
    start_at: datetime
    end_at: datetime
    all_day: bool = False
    task_id: Optional[int] = None
    event_id: Optional[int] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    visibility_scope: Optional[str] = None
    event_type: Optional[str] = None
    color: Optional[str] = None
    meet_url: Optional[str] = None
    platform: Optional[str] = None


class UnifiedCalendarResponse(BaseModel):
    """The canonical calendar projection shared by web and widget clients."""

    start: date
    end: date
    entries: List[UnifiedCalendarEntryResponse] = Field(default_factory=list)
