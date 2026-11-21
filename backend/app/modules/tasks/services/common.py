"""Modular task service layer split from app.modules.tasks.service."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta
from typing import Any, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.modules.organization.authorization import EffectiveAccess
from app.modules.organization.models import OperationalResponsibility
from app.modules.tasks.models import (
    Task,
)
from app.modules.tasks.workflow_models import ApprovalRequest

logger = logging.getLogger(__name__)

# These values include the legacy intake states still present in production.
# New callers should use the transition helpers below instead of assigning a
# raw string directly to ``Task.status``.
TASK_STATUSES = frozenset({
    "backlog",
    "inbox",
    "planned",
    "todo",
    "in_progress",
    "waiting_third_party",
    "review",
    "blocked",
    "done",
    "canceled",
})


class TaskVersionConflict(ValueError):
    """Raised when a client attempts to mutate an outdated task snapshot."""


class TaskWorkflowConflict(ValueError):
    """Raised when a task cannot be changed in its current workflow state."""


def validate_task_transition(current_status: str, next_status: str) -> None:
    """Validate a task state transition while preserving legacy states.

    This is intentionally kept independent from authorization. The access
    resolver answers *who* may act; this helper answers whether the requested
    transition is valid for the current lifecycle state.
    """

    if next_status not in TASK_STATUSES:
        raise ValueError(f"Estado de tarefa inválido: {next_status}.")
    if current_status not in TASK_STATUSES:
        raise ValueError(f"Estado atual de tarefa inválido: {current_status}.")
    if current_status == next_status:
        return

    allowed: dict[str, set[str]] = {
        "backlog": {"inbox", "planned", "todo", "in_progress", "waiting_third_party", "blocked", "canceled"},
        "inbox": {"backlog", "planned", "todo", "in_progress", "waiting_third_party", "blocked", "canceled"},
        "planned": {"backlog", "inbox", "todo", "in_progress", "waiting_third_party", "blocked", "canceled"},
        "todo": {"backlog", "planned", "in_progress", "waiting_third_party", "review", "done", "blocked", "canceled"},
        "in_progress": {"todo", "waiting_third_party", "review", "done", "blocked", "canceled"},
        "waiting_third_party": {"todo", "in_progress", "review", "done", "blocked", "canceled"},
        "review": {"todo", "in_progress", "waiting_third_party", "done", "blocked", "canceled"},
        "blocked": {"todo", "in_progress", "waiting_third_party", "review", "canceled"},
        "done": {"todo", "in_progress", "waiting_third_party", "review", "canceled"},
        "canceled": {"backlog", "todo"},
    }
    if next_status not in allowed[current_status]:
        raise ValueError(
            f"Transição de tarefa inválida: {current_status} → {next_status}."
        )


def _approval_snapshot(task: Task, operational_snapshot: Optional[dict] = None) -> str:
    """Capture the business fields and operational evaluation evaluated by a reviewer."""

    payload = {
        "task_id": task.id,
        "title": task.title,
        "description": task.description,
        "status": task.status,
        "priority": task.priority,
        "start_date": task.start_date.isoformat() if task.start_date else None,
        "due_date": task.due_date.isoformat() if task.due_date else None,
        "project": task.project,
        "visibility_scope": task.visibility_scope,
        "owner_id": task.owner_id,
        "team_id": task.team_id,
        "responsibility_id": task.responsibility_id,
        "tags": deserialize_json_field(task.tags, []),
        "assignees": deserialize_json_field(task.assignees, []),
        "subtasks": deserialize_json_field(task.subtasks, []),
    }
    if operational_snapshot:
        payload["operational_evaluation"] = operational_snapshot
        payload["operational_fingerprint"] = operational_snapshot.get("operational_fingerprint", "")
    return serialize_json_field(payload) or "{}"


async def _get_approval_request(
    db: AsyncSession,
    task: Task,
    *,
    state: Optional[str] = None,
) -> Optional[ApprovalRequest]:
    """Return the newest approval request for a task and company."""

    predicates = [
        ApprovalRequest.company_id == task.company_id,
        ApprovalRequest.task_id == task.id,
    ]
    if state:
        predicates.append(ApprovalRequest.state == state)
    result = await db.execute(
        select(ApprovalRequest)
        .where(*predicates)
        .order_by(ApprovalRequest.created_at.desc(), ApprovalRequest.id.desc())
    )
    return result.scalars().first()

# =============================================================================
# HELPERS FOR JSON SERIALIZATION
# =============================================================================

def serialize_json_field(data) -> Optional[str]:
    """Convert Python object to JSON string for storage."""
    if data is None:
        return None
    if isinstance(data, str):
        return data
    return json.dumps(data, ensure_ascii=False)


def deserialize_json_field(data: Optional[str], default=None):
    """Convert JSON string from storage to Python object."""
    if data is None:
        return default if default is not None else []
    if isinstance(data, (list, dict)):
        return data
    try:
        return json.loads(data)
    except (json.JSONDecodeError, TypeError):
        return default if default is not None else []


def _organization_task_allows(
    organization_access: Optional[EffectiveAccess],
    task: Optional[Task],
    capability: str,
    *,
    actor_id: Optional[str] = None,
) -> bool:
    """Evaluate an explicit task capability without weakening privacy."""

    if organization_access is None:
        return False
    if task is None:
        return organization_access.allows(capability, target_scope="company")

    scope = task.visibility_scope
    if scope in {"personal", "private"}:
        if not actor_id or task.owner_id != actor_id:
            return False
        target_scope = "own"
        target_owner_id = actor_id
        target_team_id = None
    elif scope == "team":
        target_scope = "team"
        target_owner_id = None
        target_team_id = task.team_id
    else:
        target_scope = "company"
        target_owner_id = None
        target_team_id = None

    if organization_access.allows(
        capability,
        target_scope=target_scope,
        target_team_id=target_team_id,
        target_owner_id=target_owner_id,
    ):
        return True

    # Keep the old view keys readable for legacy grants during migration. New
    # assignments use only create/edit; shared-task visibility is handled by
    # ``can_view_task`` as a product rule.
    if capability == "tasks.view":
        suffix = {"own": "own", "team": "team", "company": "company"}[target_scope]
        return organization_access.allows(
            f"tasks.view_{suffix}",
            target_scope=target_scope,
            target_team_id=target_team_id,
            target_owner_id=target_owner_id,
        )
    return False


def normalize_tags(tags: Optional[list[str]]) -> list[str]:
    """Trim and de-duplicate task labels while preserving their casing."""
    normalized: list[str] = []
    seen: set[str] = set()
    for value in tags or []:
        cleaned = " ".join(str(value).strip().split())
        if not cleaned:
            continue
        key = cleaned.casefold()
        if key in seen:
            continue
        seen.add(key)
        normalized.append(cleaned)
    return normalized


def _can_assign_task_users(
    assignees: Optional[list[Any]],
    *,
    existing_assignees: Optional[list[Any]] = None,
    actor_id: Optional[str],
    actor_role: Optional[str],
    target_team_id: Optional[str] = None,
    organization_access: Optional[EffectiveAccess],
) -> bool:
    """Return whether an actor may assign anyone other than themselves.

    Creating one's own work remains lightweight.  Redistributing work is an
    explicit supervisory capability so a normal execution grant cannot become
    an implicit delegation grant.
    """

    payloads = [
        item.model_dump() if hasattr(item, "model_dump") else item
        for item in [*(existing_assignees or []), *(assignees or [])]
    ]
    assigned_ids = {
        str(payload.get("id"))
        for payload in payloads
        if isinstance(payload, dict) and payload.get("id")
    }
    if not assigned_ids:
        return True
    if actor_role in {"admin", "administrator", "administrador"}:
        return True
    if organization_access:
        if organization_access.allows("tasks.assign", target_scope="company"):
            return True
        if target_team_id and organization_access.allows(
            "tasks.assign",
            target_scope="team",
            target_team_id=str(target_team_id),
        ):
            return True
    return bool(actor_id and assigned_ids <= {str(actor_id)})



def can_view_task(
    task: Task,
    actor_id: Optional[str],
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    actor_is_superuser: bool = False,
    organization_access: Optional[EffectiveAccess] = None,
) -> bool:
    """Return whether an authenticated actor may see a task.

    This check deliberately treats private tasks as private even for an
    administrator.  Company administration and personal content are separate
    concerns; exposing a private task must be an explicit product decision.
    """
    scope = task.visibility_scope

    if scope in {"personal", "private"}:
        return bool(actor_id and actor_id == task.owner_id)

    # Shared company work is visible to every authenticated company member.
    # Permissions decide who may create/edit it; they do not hide the work
    # queue from the people who need to coordinate around it.
    return scope in {"general", "team"}


def _actor_is_assignee(task: Task, actor_id: Optional[str]) -> bool:
    if not actor_id or not task.assignees:
        return False
    try:
        assignees_list = json.loads(task.assignees)
    except (json.JSONDecodeError, TypeError):
        return False
    return any(
        isinstance(assignee, dict) and str(assignee.get("id")) == str(actor_id)
        for assignee in assignees_list
    )



def _can_approve_task(
    task: Task,
    *,
    actor_id: Optional[str],
    actor_role: Optional[str],
    organization_access: Optional[EffectiveAccess],
) -> bool:
    """Check approval power without allowing a private-task escalation."""

    if actor_role in {"admin", "administrator", "administrador"}:
        return True
    if organization_access is not None:
        return _organization_task_allows(
            organization_access,
            task,
            "tasks.approve",
            actor_id=actor_id,
        )
    return actor_role in {"supervisor", "gerente", "manager", "management"}


def _can_supervise_task(
    task: Task,
    *,
    actor_id: Optional[str],
    actor_role: Optional[str],
    organization_access: Optional[EffectiveAccess],
) -> bool:
    """Return whether the actor may see this task in the supervision queue."""

    if actor_role in {"admin", "administrator", "administrador"}:
        return True
    if organization_access is not None:
        return any(
            _organization_task_allows(
                organization_access,
                task,
                capability,
                actor_id=actor_id,
            )
            for capability in ("tasks.assign", "tasks.approve")
        )
    return actor_role in {"supervisor", "gerente", "manager", "management"}



def task_to_response(task: Task) -> dict:
    """Convert a Task model to response dict with deserialized JSON fields."""
    return {
        "id": task.id,
        "title": task.title,
        "board_id": task.board_id,
        "description": task.description,
        "status": task.status,
        "priority": task.priority,
        "approval_state": task.approval_state,
        "approval_requested_by": task.approval_requested_by,
        "approval_requested_at": task.approval_requested_at,
        "approval_decided_by": task.approval_decided_by,
        "approval_decided_at": task.approval_decided_at,
        "approval_reason": task.approval_reason,
        "version": task.version,
        "archived_at": task.archived_at,
        "archived_by": task.archived_by,
        "archive_reason": task.archive_reason,
        "blocked_from_status": task.blocked_from_status,
        "blocked_at": task.blocked_at,
        "blocked_by": task.blocked_by,
        "blocked_reason": task.blocked_reason,
        "start_date": task.start_date,
        "due_date": task.due_date,
        "completed_at": task.completed_at,
        "project": task.project,
        "visibility_scope": task.visibility_scope,
        "owner_id": task.owner_id,
        "team_id": task.team_id,
        "responsibility_id": task.responsibility_id,
        "edit_lock_user_id": task.edit_lock_user_id,
        "edit_lock_at": task.edit_lock_at,
        "tags": deserialize_json_field(task.tags, []),
        "assignees": deserialize_json_field(task.assignees, []),
        "subtasks": deserialize_json_field(task.subtasks, []),
        "created_at": task.created_at,
        "updated_at": task.updated_at,
    }


def _validate_visibility(scope: str, owner_id: Optional[str], team_id: Optional[str]) -> None:
    if scope not in {"general", "team", "personal", "private"}:
        raise ValueError("invalid visibility scope")
    if scope == "team" and not team_id:
        raise ValueError("team_id is required for team scope")
    if scope in {"personal", "private"} and not owner_id:
        raise ValueError("owner_id is required for personal scope")


async def _validate_task_responsibility(
    db: AsyncSession,
    responsibility_id: Optional[int],
    company_id: int,
    team_id: Optional[str],
) -> None:
    """Ensure a task references an active responsibility in its company."""

    if responsibility_id is None:
        return
    result = await db.execute(
        select(OperationalResponsibility).where(
            OperationalResponsibility.id == responsibility_id,
            OperationalResponsibility.company_id == company_id,
            OperationalResponsibility.is_active.is_(True),
        )
    )
    responsibility = result.scalar_one_or_none()
    if responsibility is None:
        raise ValueError("Responsabilidade não encontrada na empresa atual.")
    if responsibility.team_id is not None and str(responsibility.team_id) != str(team_id or ""):
        raise ValueError("A responsabilidade selecionada pertence a outro time.")


def _can_edit_task(
    task: Task,
    actor_id: Optional[str],
    actor_team_id: Optional[str],
    actor_role: Optional[str],
    actor_teams: Optional[List[str]],
    organization_access: Optional[EffectiveAccess] = None,
) -> bool:
    # 1. Personal Scope: SACRED - Only owner can edit
    if task.visibility_scope in {"personal", "private"}:
        return actor_id is not None and actor_id == task.owner_id

    if organization_access is not None:
        # Once the effective-access object exists, a shared task is editable
        # only when the explicit capability covers its company/team scope.
        # Assignee status and a supervisory title do not silently become edit
        # rights.
        return _organization_task_allows(
            organization_access,
            task,
            "tasks.edit",
            actor_id=actor_id,
        )

    # 2. Assignee Cross-Team Rule: If you are assigned, you can edit
    # Parse assignees JSON string to check if actor is in it
    if _actor_is_assignee(task, actor_id):
        return True

    # 3. Supervisor: Global Read-Only
    if actor_role == "supervisor":
        return False

    # 4. Admin: Global Editor (except Personal)
    if actor_role == "admin":
        return True
    
    # 5. General Scope: Admin and Gerente Only
    if task.visibility_scope == "general":
        return actor_role == "gerente"

    # 6. Team Scope: Admin (covered above) OR Team Member (User/Gerente)
    if task.visibility_scope == "team":
        # Check if user belongs to the task's team
        if actor_teams and task.team_id in actor_teams:
            return True
        # Legacy/Fallback: Check if current specific team context matches
        return actor_team_id is not None and actor_team_id == task.team_id

    # Default deny
    return False


def _is_lock_active(task: Task, now: datetime, lock_minutes: int = 15) -> bool:
    if not task.edit_lock_at or not task.edit_lock_user_id:
        return False
    return (now - task.edit_lock_at) < timedelta(minutes=lock_minutes)


# =============================================================================
# CALENDAR EVENT CRUD
# =============================================================================

