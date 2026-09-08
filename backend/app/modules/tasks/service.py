"""
Task and Calendar Event Service
================================
CRUD operations for tasks and calendar events using async SQLAlchemy.
"""

import json
import logging
from datetime import date, datetime, timedelta
from typing import Any, List, Optional, cast

from sqlalchemy import exists, func, or_, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

logger = logging.getLogger(__name__)

from app.core.time import utcnow
from app.modules.organization.authorization import EffectiveAccess
from app.modules.tasks.focus_models import TaskActivity, TaskFocusPlan
from app.modules.organization.models import OperationalResponsibility
from app.modules.tasks.models import (
    BoardColumn,
    CalendarEvent,
    Task,
    TaskAssignee,
    TaskBoard,
    TaskChecklistItem,
    TaskChecklistTemplate,
    TaskChecklistTemplateItem,
    TaskDependency,
    TaskTag,
)
from app.modules.tasks.workflow_models import ApprovalDecision, ApprovalRequest
from app.modules.tasks.schemas import (
    BoardCreate,
    BoardColumnCreate,
    BoardColumnUpdate,
    CalendarEventCreate,
    CalendarEventUpdate,
    TaskCreate,
    TaskChecklistItemCreate,
    TaskChecklistItemUpdate,
    TaskDependencyCreate,
    TaskChecklistTemplateUpsert,
    TaskTagCreate,
    TaskUpdate,
)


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


async def _sync_normalized_assignees(
    db: AsyncSession,
    task_id: int,
    assignees: Optional[list[Any]],
) -> None:
    """Keep the normalized assignment table aligned with the legacy JSON.

    The JSON projection is retained for backwards-compatible responses, but
    all new writes also become queryable rows. Existing rows are backfilled by
    the migration and malformed legacy entries are simply ignored.
    """
    result = await db.execute(select(TaskAssignee).where(TaskAssignee.task_id == task_id))
    for existing in result.scalars().all():
        await db.delete(existing)
    await db.flush()

    seen_ids: set[str] = set()
    for index, assignee in enumerate(assignees or []):
        payload = assignee.model_dump() if hasattr(assignee, "model_dump") else assignee
        if not isinstance(payload, dict) or not payload.get("id"):
            continue
        user_id = str(payload["id"])
        if user_id in seen_ids:
            continue
        seen_ids.add(user_id)
        db.add(TaskAssignee(
            task_id=task_id,
            user_id=user_id,
            role=str(payload.get("role") or ("primary" if index == 0 else "collaborator")),
        ))
    await db.flush()


async def _ensure_supervisor_for_company(
    db: AsyncSession,
    supervisor_id: str,
    company_id: int,
    team_id: Optional[str] = None,
) -> None:
    """Ensure a selected supervisor belongs to the active company.

    Supervisors are regular users with a supervisor/manager role.  The
    membership check deliberately accepts either a direct company membership
    or membership in a team linked to the company, matching the task access
    model used elsewhere in this module.
    """
    result = await db.execute(
        text(
            """
            SELECT u.id
            FROM "user" AS u
            LEFT JOIN roles AS r ON r.id = u.role_id
            LEFT JOIN user_companies AS uc
              ON uc.user_id = u.id AND uc.company_id = :company_id
            WHERE u.id = :user_id
              AND (
                lower(COALESCE(r.name, '')) LIKE '%supervisor%'
                OR lower(COALESCE(r.name, '')) LIKE '%gerente%'
                OR lower(COALESCE(uc.role, '')) LIKE '%supervisor%'
                OR lower(COALESCE(uc.role, '')) LIKE '%gerente%'
                OR EXISTS (
                  SELECT 1
                  FROM organization_team_memberships AS otm
                  WHERE otm.user_id = u.id
                    AND otm.company_id = :company_id
                    AND (CAST(:team_id AS TEXT) IS NULL OR CAST(otm.team_id AS TEXT) = CAST(:team_id AS TEXT))
                    AND otm.is_active = TRUE
                    AND otm.authority_level IN ('supervision', 'management', 'director')
                    AND (otm.starts_at IS NULL OR otm.starts_at <= CURRENT_TIMESTAMP)
                    AND (otm.ends_at IS NULL OR otm.ends_at > CURRENT_TIMESTAMP)
                )
              )
              AND (
                CAST(:team_id AS TEXT) IS NULL
                OR EXISTS (
                  SELECT 1
                  FROM organization_team_memberships AS otm2
                  WHERE otm2.user_id = u.id
                    AND otm2.company_id = :company_id
                    AND CAST(otm2.team_id AS TEXT) = CAST(:team_id AS TEXT)
                    AND otm2.is_active = TRUE
                    AND (otm2.starts_at IS NULL OR otm2.starts_at <= CURRENT_TIMESTAMP)
                    AND (otm2.ends_at IS NULL OR otm2.ends_at > CURRENT_TIMESTAMP)
                )
                OR EXISTS (
                  SELECT 1
                  FROM team_members AS tm2
                  JOIN team_companies AS tc2 ON tc2.team_id = tm2.team_id
                  WHERE tm2.user_id = u.id
                    AND CAST(tm2.team_id AS TEXT) = CAST(:team_id AS TEXT)
                    AND tc2.company_id = :company_id
                )
              )
              AND (
                uc.user_id IS NOT NULL
                OR EXISTS (
                  SELECT 1
                  FROM team_members AS tm
                  JOIN team_companies AS tc ON tc.team_id = tm.team_id
                  WHERE tm.user_id = u.id AND tc.company_id = :company_id
                )
              )
            LIMIT 1
            """
        ),
        {
            "user_id": str(supervisor_id),
            "company_id": company_id,
            "team_id": str(team_id) if team_id else None,
        },
    )
    if result.scalar_one_or_none() is None:
        raise ValueError("Supervisor não encontrado na empresa atual.")


async def _validate_supervisor_assignees(
    db: AsyncSession,
    assignees: Optional[list[Any]],
    company_id: int,
    team_id: Optional[str] = None,
) -> None:
    """Validate every assignee explicitly marked with the supervisor role."""
    for assignee in assignees or []:
        payload = assignee.model_dump() if hasattr(assignee, "model_dump") else assignee
        if not isinstance(payload, dict) or str(payload.get("role") or "").lower() != "supervisor":
            continue
        supervisor_id = payload.get("id")
        if supervisor_id:
            await _ensure_supervisor_for_company(
                db,
                str(supervisor_id),
                company_id,
                team_id=team_id,
            )


async def get_supervisors(
    db: AsyncSession,
    company_id: int,
    team_id: Optional[str] = None,
) -> list[dict[str, Any]]:
    """Return safe, role-filtered supervisor options for task assignment."""
    result = await db.execute(
        text(
            """
            SELECT
              u.id,
              COALESCE(NULLIF(u.name, ''), 'Supervisor') AS name,
              u.image AS avatar,
              'supervisor' AS role
            FROM "user" AS u
            LEFT JOIN roles AS r ON r.id = u.role_id
            LEFT JOIN user_companies AS uc
              ON uc.user_id = u.id AND uc.company_id = :company_id
            WHERE (
              lower(COALESCE(r.name, '')) LIKE '%supervisor%'
              OR lower(COALESCE(r.name, '')) LIKE '%gerente%'
              OR lower(COALESCE(uc.role, '')) LIKE '%supervisor%'
              OR lower(COALESCE(uc.role, '')) LIKE '%gerente%'
              OR EXISTS (
                SELECT 1
                FROM organization_team_memberships AS otm
                WHERE otm.user_id = u.id
                  AND otm.company_id = :company_id
                  AND otm.is_active = TRUE
                  AND otm.authority_level IN ('supervision', 'management', 'director')
                  AND (otm.starts_at IS NULL OR otm.starts_at <= CURRENT_TIMESTAMP)
                  AND (otm.ends_at IS NULL OR otm.ends_at > CURRENT_TIMESTAMP)
              )
            )
            AND (
              CAST(:team_id AS TEXT) IS NULL
              OR EXISTS (
                SELECT 1
                FROM organization_team_memberships AS otm_team
                WHERE otm_team.user_id = u.id
                  AND otm_team.company_id = :company_id
                  AND CAST(otm_team.team_id AS TEXT) = CAST(:team_id AS TEXT)
                  AND otm_team.is_active = TRUE
                  AND otm_team.authority_level IN ('supervision', 'management', 'director')
                  AND (otm_team.starts_at IS NULL OR otm_team.starts_at <= CURRENT_TIMESTAMP)
                  AND (otm_team.ends_at IS NULL OR otm_team.ends_at > CURRENT_TIMESTAMP)
              )
              OR EXISTS (
                SELECT 1
                FROM team_members AS tm_team
                JOIN team_companies AS tc_team ON tc_team.team_id = tm_team.team_id
                WHERE tm_team.user_id = u.id
                  AND CAST(tm_team.team_id AS TEXT) = CAST(:team_id AS TEXT)
                  AND tc_team.company_id = :company_id
              )
            )
            AND (
              uc.user_id IS NOT NULL
              OR EXISTS (
                SELECT 1
                FROM team_members AS tm
                JOIN team_companies AS tc ON tc.team_id = tm.team_id
                WHERE tm.user_id = u.id AND tc.company_id = :company_id
              )
            )
            ORDER BY lower(COALESCE(NULLIF(u.name, ''), 'Supervisor'))
            """
        ),
        {"company_id": company_id, "team_id": str(team_id) if team_id else None},
    )
    return [dict(row._mapping) for row in result.fetchall()]


async def get_task_assignees(
    db: AsyncSession,
    company_id: int,
    team_id: Optional[str] = None,
) -> list[dict[str, Any]]:
    """Return active company users eligible to receive shared work.

    The task editor must not depend on the settings-only members endpoint.
    Candidates are resolved from the same company/team membership tables used
    by task authorization, while the final assignment check remains in the
    create/update service methods.
    """

    result = await db.execute(
        text(
            """
            SELECT DISTINCT
              u.id,
              COALESCE(NULLIF(u.name, ''), NULLIF(u.email, ''), 'Pessoa') AS name,
              u.image AS avatar,
              'collaborator' AS role,
              lower(COALESCE(NULLIF(u.name, ''), NULLIF(u.email, ''), 'Pessoa')) AS sort_key
            FROM "user" AS u
            WHERE (
              EXISTS (
                SELECT 1
                FROM user_companies AS uc
                WHERE uc.user_id = u.id
                  AND uc.company_id = :company_id
              )
              OR EXISTS (
                SELECT 1
                FROM organization_team_memberships AS otm_company
                WHERE otm_company.user_id = u.id
                  AND otm_company.company_id = :company_id
                  AND otm_company.is_active = TRUE
                  AND (otm_company.starts_at IS NULL OR otm_company.starts_at <= CURRENT_TIMESTAMP)
                  AND (otm_company.ends_at IS NULL OR otm_company.ends_at > CURRENT_TIMESTAMP)
              )
              OR EXISTS (
                SELECT 1
                FROM team_members AS tm_company
                JOIN team_companies AS tc ON tc.team_id = tm_company.team_id
                WHERE tm_company.user_id = u.id
                  AND tc.company_id = :company_id
              )
            )
            AND (
              CAST(:team_id AS TEXT) IS NULL
              OR EXISTS (
                SELECT 1
                FROM organization_team_memberships AS otm_team
                WHERE otm_team.user_id = u.id
                  AND otm_team.company_id = :company_id
                  AND CAST(otm_team.team_id AS TEXT) = CAST(:team_id AS TEXT)
                  AND otm_team.is_active = TRUE
                  AND (otm_team.starts_at IS NULL OR otm_team.starts_at <= CURRENT_TIMESTAMP)
                  AND (otm_team.ends_at IS NULL OR otm_team.ends_at > CURRENT_TIMESTAMP)
              )
              OR EXISTS (
                SELECT 1
                FROM team_members AS tm_team
                JOIN team_companies AS tc_team ON tc_team.team_id = tm_team.team_id
                WHERE tm_team.user_id = u.id
                  AND CAST(tm_team.team_id AS TEXT) = CAST(:team_id AS TEXT)
                  AND tc_team.company_id = :company_id
              )
            )
            ORDER BY sort_key
            """
        ),
        {"company_id": company_id, "team_id": str(team_id) if team_id else None},
    )
    return [
        {
            "id": row.id,
            "name": row.name,
            "avatar": row.avatar,
            "role": row.role,
        }
        for row in result.fetchall()
    ]


async def get_task_responsibilities(
    db: AsyncSession,
    company_id: int,
    team_id: Optional[str] = None,
) -> list[dict[str, Any]]:
    """Return active responsibility definitions usable by the task editor."""

    statement = select(OperationalResponsibility).where(
        OperationalResponsibility.company_id == company_id,
        OperationalResponsibility.is_active.is_(True),
    )
    if team_id:
        try:
            team_number = int(team_id)
        except (TypeError, ValueError):
            return []
        statement = statement.where(
            or_(
                OperationalResponsibility.team_id.is_(None),
                OperationalResponsibility.team_id == team_number,
            )
        )
    result = await db.execute(statement.order_by(OperationalResponsibility.name))
    return [
        {
            "id": item.id,
            "name": item.name,
            "description": item.description,
            "team_id": item.team_id,
            "function_id": item.function_id,
        }
        for item in result.scalars().all()
    ]


async def get_task_tags(db: AsyncSession, company_id: int) -> List[TaskTag]:
    """List the active company's label definitions."""
    result = await db.execute(
        select(TaskTag)
        .where(cast(Any, TaskTag.company_id) == company_id)
        .order_by(cast(Any, TaskTag.title))
    )
    return list(result.scalars().all())


async def create_task_tag(
    db: AsyncSession,
    company_id: int,
    tag_data: TaskTagCreate,
    actor_role: Optional[str] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> TaskTag:
    """Create a company label, rejecting case-insensitive duplicates."""
    if organization_access is not None and not organization_access.allows(
        "tasks.tags_manage", target_scope="company"
    ):
        raise PermissionError("Você não tem permissão para gerenciar etiquetas.")
    if organization_access is None and actor_role == "supervisor":
        raise PermissionError("Supervisor cannot create tags")

    title = " ".join(tag_data.title.strip().split())
    if not title:
        raise ValueError("Tag title is required")
    color = tag_data.color.strip().lower()

    existing = await db.execute(
        select(TaskTag).where(
            cast(Any, TaskTag.company_id) == company_id,
            func.lower(cast(Any, TaskTag.title)) == title.casefold(),
        )
    )
    if existing.scalar_one_or_none() is not None:
        raise ValueError("Já existe uma etiqueta com esse título.")

    tag = TaskTag(company_id=company_id, title=title, color=color)
    db.add(tag)
    await db.flush()
    await db.refresh(tag)
    return tag


# =============================================================================
# TASK CRUD
# =============================================================================

async def get_tasks(
    db: AsyncSession,
    company_id: int,
    status: Optional[str] = None,
    due_date: Optional[str] = None,
    scope: Optional[str] = None,
    owner_id: Optional[str] = None,
    team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    actor_id: Optional[str] = None,
    actor_is_superuser: bool = False,
    organization_access: Optional[EffectiveAccess] = None,
) -> List[Task]:
    """Get all tasks, optionally filtered by status or due_date."""
    query = select(Task).where(
        cast(Any, Task.company_id) == company_id,
        cast(Any, Task.archived_at).is_(None),
    ).order_by(cast(Any, Task.created_at).desc())
    
    if status:
        query = query.where(cast(Any, Task.status) == status)
    if due_date:
        query = query.where(cast(Any, Task.due_date) == due_date)

    if scope == "general":
        query = query.where(cast(Any, Task.visibility_scope) == "general")
    elif scope == "team":
        # Team is a filter, not a visibility boundary. Everyone in the
        # company may see non-private work; ``team_id`` only narrows the list.
        query = query.where(cast(Any, Task.visibility_scope) == "team")
        if team_id:
            query = query.where(cast(Any, Task.team_id) == team_id)
    elif scope in {"personal", "private"} and owner_id:
        query = query.where(
            cast(Any, Task.visibility_scope).in_(["personal", "private"]),
            cast(Any, Task.owner_id) == owner_id,
        )
    elif scope is None:
        # The default list contains all shared work. Private/personal tasks
        # remain restricted to their owner and are added below.
        visibility_clauses = [
            cast(Any, Task.visibility_scope).in_(["general", "team"]),
        ]
        if owner_id:
            visibility_clauses.append(
                cast(Any, Task.visibility_scope).in_(["personal", "private"])
                & (cast(Any, Task.owner_id) == owner_id)
            )
        query = query.where(or_(*visibility_clauses))

    if scope in {"personal", "private"}:
        # Personal scope requires user ID and prevents seeing others' tasks
        if owner_id:
             query = query.where(
                cast(Any, Task.visibility_scope).in_(["personal", "private"]),
                cast(Any, Task.owner_id) == owner_id,
            )
        else:
             # Should not happen via API due to schema validation, but safe fallback
             return []
    
    result = await db.execute(query)
    tasks = list(result.scalars().all())
    if organization_access:
        tasks = [
            task
            for task in tasks
            if can_view_task(
                task,
                actor_id=actor_id,
                actor_role=actor_role,
                actor_teams=actor_teams,
                actor_is_superuser=actor_is_superuser,
                organization_access=organization_access,
            )
        ]
    return tasks


async def get_task_by_id(
    db: AsyncSession,
    task_id: int,
    company_id: int,
    *,
    include_archived: bool = False,
) -> Optional[Task]:
    """Get a task by ID, hiding archived work unless explicitly requested."""
    predicates = [
        cast(Any, Task.id) == task_id,
        cast(Any, Task.company_id) == company_id,
    ]
    if not include_archived:
        predicates.append(cast(Any, Task.archived_at).is_(None))
    result = await db.execute(select(Task).where(
        *predicates,
    ))
    return result.scalar_one_or_none()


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


async def create_task(
    db: AsyncSession,
    company_id: int,
    task_data: TaskCreate,
    actor_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> Task:
    """Create a new task."""
    validate_task_transition(task_data.status, task_data.status)
    owner_id = task_data.owner_id
    if task_data.visibility_scope in {"personal", "private"} and not owner_id and actor_id:
        # The session is authoritative; clients should not need to know the
        # internal user id to create a private task for themselves.
        owner_id = actor_id

    _validate_visibility(task_data.visibility_scope, owner_id, task_data.team_id)
    await _validate_task_responsibility(
        db,
        task_data.responsibility_id,
        company_id,
        task_data.team_id,
    )

    if organization_access is not None:
        target_scope = "own" if task_data.visibility_scope in {"personal", "private"} else (
            "team" if task_data.visibility_scope == "team" else "company"
        )
        if not organization_access.allows(
            "tasks.create",
            target_scope=target_scope,
            target_team_id=task_data.team_id,
            target_owner_id=owner_id,
        ):
            raise PermissionError("Você não tem permissão para criar esta tarefa.")
    elif actor_role == "supervisor":
        raise PermissionError("Supervisor cannot create tasks")

    if not _can_assign_task_users(
        task_data.assignees,
        actor_id=actor_id,
        actor_role=actor_role,
        target_team_id=task_data.team_id,
        organization_access=organization_access,
    ):
        raise PermissionError("Você não tem permissão para atribuir esta tarefa a outra pessoa.")

    if task_data.visibility_scope in {"personal", "private"} and actor_id and owner_id != actor_id:
        raise PermissionError("Cannot create personal task for another user")

    if actor_role != "admin" and task_data.visibility_scope not in {"personal", "private"}:
        if task_data.team_id and actor_teams and task_data.team_id not in actor_teams:
            can_create_for_team = bool(
                organization_access
                and organization_access.allows(
                    "tasks.create",
                    target_scope="team",
                    target_team_id=task_data.team_id,
                )
            )
            if not can_create_for_team:
                raise PermissionError("Cannot create task outside your teams")
    if task_data.board_id is not None:
        await _get_board_for_company(db, task_data.board_id, company_id)
    await _validate_supervisor_assignees(
        db,
        task_data.assignees,
        company_id,
        team_id=task_data.team_id,
    )
    # Serialize JSON fields to strings
    task = Task(
        company_id=company_id,
        title=task_data.title,
        board_id=task_data.board_id,
        description=task_data.description,
        status=task_data.status,
        priority=task_data.priority,
        start_date=task_data.start_date,
        due_date=task_data.due_date,
        project=task_data.project,
        visibility_scope=task_data.visibility_scope,
        owner_id=owner_id,
        team_id=task_data.team_id,
        responsibility_id=task_data.responsibility_id,
        requires_evidence=task_data.requires_evidence,
        waiting_third_party_since=utcnow() if task_data.status == "waiting_third_party" else None,
        waiting_third_party_entity=task_data.waiting_third_party_entity,
        evidence_text=task_data.evidence_text,
        evidence_url=task_data.evidence_url,
        evidence_protocol=task_data.evidence_protocol,
        tags=serialize_json_field(normalize_tags(task_data.tags)),
        assignees=serialize_json_field([a.model_dump() for a in (task_data.assignees or [])]),
        subtasks=serialize_json_field([s.model_dump() for s in (task_data.subtasks or [])]),
    )
    db.add(task)
    await db.flush()
    if task.id is not None:
        checklist_template_id = await _seed_initial_checklist(
            db,
            task,
            task_data.subtasks or [],
        )
        await _sync_normalized_assignees(db, task.id, task_data.assignees)
        if actor_id:
            db.add(TaskActivity(
                company_id=company_id,
                task_id=task.id,
                actor_id=actor_id,
                event_type="task_created",
                source_client="web",
                to_status=task.status,
                payload=(
                    serialize_json_field({"checklist_template_id": checklist_template_id})
                    if checklist_template_id
                    else None
                ),
            ))
    await db.refresh(task)
    return task


async def update_task(
    db: AsyncSession,
    task_id: int,
    company_id: int,
    task_data: TaskUpdate,
    actor_id: Optional[str] = None,
    actor_team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> Optional[Task]:
    """Update an existing task."""
    task = await get_task_by_id(db, task_id, company_id)
    if not task:
        return None

    if not _can_edit_task(task, actor_id, actor_team_id, actor_role, actor_teams, organization_access):
        raise PermissionError("Not allowed to edit this task")

    update_data = task_data.model_dump(exclude_unset=True)
    expected_version = update_data.pop("expected_version", None)
    if expected_version is not None:
        # Re-read under a row lock when the caller supplies a snapshot. This
        # closes the check-then-write race on PostgreSQL; SQLite serializes the
        # surrounding transaction and still receives the same version check.
        locked_result = await db.execute(
            select(Task)
            .where(
                Task.id == task_id,
                Task.company_id == company_id,
                Task.archived_at.is_(None),
            )
            .with_for_update()
        )
        task = locked_result.scalar_one_or_none()
        if not task:
            return None
        if not _can_edit_task(task, actor_id, actor_team_id, actor_role, actor_teams, organization_access):
            raise PermissionError("Not allowed to edit this task")
    if expected_version is not None and task.version != expected_version:
        raise TaskVersionConflict(
            f"A tarefa foi alterada por outra pessoa. Versão atual: {task.version}."
        )
    business_updates = set(update_data) - {"edit_lock_user_id", "edit_lock_at"}
    if task.approval_state == "pending" and business_updates:
        raise TaskWorkflowConflict(
            "A tarefa está em revisão. Aguarde a decisão ou solicite alterações."
        )

    now = utcnow()
    if _is_lock_active(task, now) and (actor_id is None or task.edit_lock_user_id != actor_id):
        raise RuntimeError("Task is locked by another user")

    old_assignees = deserialize_json_field(task.assignees, [])
    if "assignees" in update_data and not _can_assign_task_users(
        update_data.get("assignees"),
        existing_assignees=old_assignees,
        actor_id=actor_id,
        actor_role=actor_role,
        target_team_id=task.team_id,
        organization_access=organization_access,
    ):
        raise PermissionError("Você não tem permissão para redistribuir esta tarefa.")

    if "board_id" in update_data and update_data["board_id"] is not None:
        await _get_board_for_company(db, update_data["board_id"], company_id)
    
    # Track if status is changing to/from done
    old_status = task.status
    old_priority = task.priority
    old_scope = task.visibility_scope
    old_owner_id = task.owner_id
    old_team_id = task.team_id
    old_responsibility_id = task.responsibility_id
    new_status = update_data.get('status', old_status)
    if "status" in update_data:
        validate_task_transition(old_status, new_status)
    if new_status == "done" and old_status != "done":
        await assert_task_completion_ready(db, company_id, task_id)
    next_team_id = update_data.get("team_id", old_team_id)
    next_responsibility_id = update_data.get("responsibility_id", old_responsibility_id)
    await _validate_task_responsibility(
        db,
        next_responsibility_id,
        company_id,
        next_team_id,
    )
    
    # Update simple fields
    for field in ['title', 'board_id', 'description', 'status', 'priority', 'start_date', 'due_date', 'project', 'visibility_scope', 'owner_id', 'team_id', 'responsibility_id', 'requires_evidence', 'waiting_third_party_since', 'waiting_third_party_entity', 'evidence_text', 'evidence_url', 'evidence_protocol']:
        if field in update_data:
            setattr(task, field, update_data[field])

    if new_status == "waiting_third_party" and old_status != "waiting_third_party":
        task.waiting_third_party_since = now
        task.requires_evidence = True
    elif old_status == "waiting_third_party" and new_status != "waiting_third_party":
        task.waiting_third_party_since = None

    if new_status == "blocked" and old_status != "blocked":
        task.blocked_from_status = old_status
        task.blocked_at = now
        task.blocked_by = actor_id
        task.blocked_reason = "Bloqueio registrado pela alteração de estado."
    elif old_status == "blocked" and new_status != "blocked":
        task.blocked_from_status = None
        task.blocked_at = None
        task.blocked_by = None
        task.blocked_reason = None

    if 'visibility_scope' in update_data or 'owner_id' in update_data or 'team_id' in update_data:
        _validate_visibility(task.visibility_scope, task.owner_id, task.team_id)
    
    # Handle completed_at: set when done, clear when restored
    if new_status == 'done' and old_status != 'done':
        task.completed_at = utcnow()
    elif new_status != 'done' and old_status == 'done':
        task.completed_at = None
    
    # Handle JSON fields
    if 'tags' in update_data and update_data['tags'] is not None:
        task.tags = serialize_json_field(normalize_tags(update_data['tags']))
    if 'assignees' in update_data and update_data['assignees'] is not None:
        assignees = update_data.get("assignees")
        await _validate_supervisor_assignees(
            db,
            assignees,
            company_id,
            team_id=task.team_id,
        )
        task.assignees = serialize_json_field([
            a.model_dump() if hasattr(a, "model_dump") else a for a in (assignees or [])
        ])
        if task.id is not None:
            await _sync_normalized_assignees(db, task.id, assignees)
    if 'subtasks' in update_data and update_data['subtasks'] is not None:
        subtasks = update_data.get("subtasks")
        task.subtasks = serialize_json_field([
            s.model_dump() if hasattr(s, "model_dump") else s for s in (subtasks or [])
        ])

    if actor_id and task.id is not None and new_status != old_status:
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task.id,
            actor_id=actor_id,
            event_type="task_status_changed",
            source_client="web",
            from_status=old_status,
            to_status=new_status,
        ))

    if actor_id and task.id is not None and "priority" in update_data and task.priority != old_priority:
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task.id,
            actor_id=actor_id,
            event_type="task_priority_changed",
            source_client="web",
            payload=serialize_json_field({"from": old_priority, "to": task.priority}),
        ))

    if actor_id and task.id is not None and any(
        field in update_data and getattr(task, field) != old_value
        for field, old_value in (
            ("visibility_scope", old_scope),
            ("owner_id", old_owner_id),
            ("team_id", old_team_id),
        )
    ):
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task.id,
            actor_id=actor_id,
            event_type="task_ownership_changed",
            source_client="web",
            payload=serialize_json_field({
                "from": {"scope": old_scope, "owner_id": old_owner_id, "team_id": old_team_id},
                "to": {"scope": task.visibility_scope, "owner_id": task.owner_id, "team_id": task.team_id},
            }),
        ))

    if actor_id and task.id is not None and "responsibility_id" in update_data and task.responsibility_id != old_responsibility_id:
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task.id,
            actor_id=actor_id,
            event_type="task_responsibility_changed",
            source_client="web",
            payload=serialize_json_field({"from": old_responsibility_id, "to": task.responsibility_id}),
        ))

    if actor_id and task.id is not None and "assignees" in update_data:
        new_assignees = deserialize_json_field(task.assignees, [])
        old_ids = sorted(str(item.get("id")) for item in old_assignees if isinstance(item, dict) and item.get("id"))
        new_ids = sorted(str(item.get("id")) for item in new_assignees if isinstance(item, dict) and item.get("id"))
        if old_ids != new_ids:
            db.add(TaskActivity(
                company_id=company_id,
                task_id=task.id,
                actor_id=actor_id,
                event_type="task_assignees_changed",
                source_client="web",
                payload=serialize_json_field({"from": old_ids, "to": new_ids}),
            ))
    
    if actor_id is not None:
        task.edit_lock_user_id = actor_id
        task.edit_lock_at = now
    task.updated_at = now
    # Edit-lock metadata is coordination state, not a new business snapshot;
    # changing it must not invalidate an approval request or another client
    # editing the same task content.
    if business_updates:
        task.version += 1
    await db.flush()
    await db.refresh(task)
    return task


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


async def get_supervision_queue(
    db: AsyncSession,
    company_id: int,
    *,
    actor_id: Optional[str],
    actor_role: Optional[str],
    organization_access: Optional[EffectiveAccess],
) -> list[Task]:
    """Return actionable supervision items within the actor's authority.

    The queue is intentionally derived from shared tasks instead of creating a
    second workflow store. A task is actionable when it is pending approval,
    blocked, unassigned or past its due date. Private tasks never enter this
    query, and team-authority grants are checked per task before returning it.
    """

    result = await db.execute(
        select(Task)
        .where(
            cast(Any, Task.company_id) == company_id,
            cast(Any, Task.visibility_scope).in_(["general", "team"]),
        )
        .order_by(cast(Any, Task.due_date), cast(Any, Task.created_at).desc())
    )
    today = utcnow().date()
    queue: list[Task] = []
    for task in result.scalars().all():
        if not _can_supervise_task(
            task,
            actor_id=actor_id,
            actor_role=actor_role,
            organization_access=organization_access,
        ):
            continue
        assignees = deserialize_json_field(task.assignees, [])
        has_assignee = any(
            isinstance(assignee, dict) and assignee.get("id")
            for assignee in assignees
        )
        actionable = (
            task.approval_state == "pending"
            or task.status == "blocked"
            or not has_assignee
            or bool(task.due_date and task.due_date < today)
        )
        if actionable:
            queue.append(task)

    def queue_sort_key(task: Task) -> tuple[int, date, str]:
        assignees = deserialize_json_field(task.assignees, [])
        has_assignee = any(
            isinstance(assignee, dict) and assignee.get("id")
            for assignee in assignees
        )
        if task.approval_state == "pending":
            urgency = 0
        elif task.status == "blocked":
            urgency = 1
        elif not has_assignee:
            urgency = 2
        elif task.due_date and task.due_date < today:
            urgency = 3
        else:
            urgency = 4
        return urgency, task.due_date or date.max, task.title.casefold()

    return sorted(queue, key=queue_sort_key)


def _task_assignee_ids(task: Task) -> set[str]:
    """Return normalized assignee IDs from the compatibility projection."""

    return {
        str(item.get("id"))
        for item in deserialize_json_field(task.assignees, [])
        if isinstance(item, dict) and item.get("id")
    }


def _task_assignment_reason(task: Task, today: date) -> str | None:
    """Explain why a shared task needs supervisory redistribution attention."""

    reasons: list[str] = []
    if not _task_assignee_ids(task):
        reasons.append("Sem responsável")
    if task.due_date and task.due_date < today and task.status not in {"done", "canceled"}:
        reasons.append("Atrasada")
    return " e ".join(reasons) if reasons else None


async def get_redistribution_suggestions(
    db: AsyncSession,
    company_id: int,
    *,
    actor_id: str,
    actor_role: Optional[str],
    organization_access: Optional[EffectiveAccess],
    task_id: Optional[int] = None,
    team_id: Optional[str] = None,
    limit: int = 50,
) -> list[dict[str, Any]]:
    """Suggest eligible assignees for unowned or overdue shared work.

    This function is deliberately read-only. It scores the current active
    workload and returns candidates; the existing task update endpoint remains
    the only place where a supervisor can actually redistribute work.
    """

    is_admin = actor_role in {"admin", "administrator", "administrador"}
    if not is_admin and organization_access is None:
        return []

    candidate_result = await db.execute(
        text(
            """
            SELECT DISTINCT
                u.id,
                COALESCE(NULLIF(u.name, ''), 'Usuário') AS name,
                u.image AS avatar
            FROM "user" AS u
            JOIN user_companies AS uc ON uc.user_id = u.id
            WHERE uc.company_id = :company_id
              AND (
                CAST(:team_id AS TEXT) IS NULL
                OR EXISTS (
                    SELECT 1
                    FROM organization_team_memberships AS otm
                    WHERE otm.user_id = u.id
                      AND otm.company_id = :company_id
                      AND CAST(otm.team_id AS TEXT) = CAST(:team_id AS TEXT)
                      AND otm.is_active = TRUE
                      AND (otm.starts_at IS NULL OR otm.starts_at <= CURRENT_TIMESTAMP)
                      AND (otm.ends_at IS NULL OR otm.ends_at > CURRENT_TIMESTAMP)
                )
                OR EXISTS (
                    SELECT 1
                    FROM team_members AS tm
                    JOIN team_companies AS tc ON tc.team_id = tm.team_id
                    WHERE tm.user_id = u.id
                      AND CAST(tm.team_id AS TEXT) = CAST(:team_id AS TEXT)
                      AND tc.company_id = :company_id
                )
              )
            ORDER BY name
            """
        ),
        {"company_id": company_id, "team_id": str(team_id) if team_id else None},
    )
    candidates = {
        str(row.id): {
            "user_id": str(row.id),
            "name": row.name,
            "avatar": row.avatar,
            "active_tasks": 0,
            "overdue_tasks": 0,
            "due_soon_tasks": 0,
        }
        for row in candidate_result.fetchall()
    }
    if not candidates:
        return []

    active_result = await db.execute(
        select(Task).where(
            cast(Any, Task.company_id) == company_id,
            cast(Any, Task.archived_at).is_(None),
            cast(Any, Task.status).notin_(["done", "canceled"]),
        )
    )
    active_tasks = list(active_result.scalars().all())
    today = utcnow().date()
    due_soon_limit = today + timedelta(days=3)
    for task in active_tasks:
        for assignee_id in _task_assignee_ids(task):
            workload = candidates.get(assignee_id)
            if workload is None:
                continue
            workload["active_tasks"] += 1
            if task.due_date and task.due_date < today:
                workload["overdue_tasks"] += 1
            elif task.due_date and task.due_date <= due_soon_limit:
                workload["due_soon_tasks"] += 1

    for workload in candidates.values():
        workload["workload_score"] = (
            workload["active_tasks"]
            + workload["overdue_tasks"] * 2
            + workload["due_soon_tasks"]
        )

    actionable_tasks = [
        task
        for task in active_tasks
        if (task_id is None or task.id == task_id)
        and (team_id is None or str(task.team_id) == str(team_id))
        and task.visibility_scope in {"general", "team"}
        and (
            is_admin
            or _organization_task_allows(
                organization_access,
                task,
                "tasks.assign",
                actor_id=actor_id,
            )
        )
        and _task_assignment_reason(task, today)
    ]
    actionable_tasks.sort(
        key=lambda task: (
            0 if task.due_date and task.due_date < today else 1,
            task.due_date or date.max,
            task.title.casefold(),
        )
    )

    generated_at = utcnow()
    suggestions: list[dict[str, Any]] = []
    for task in actionable_tasks[: max(1, min(limit, 100))]:
        assigned_ids = _task_assignee_ids(task)
        ranked = sorted(
            (
                workload
                for user_id, workload in candidates.items()
                if user_id not in assigned_ids
            ),
            key=lambda workload: (
                workload["workload_score"],
                workload["active_tasks"],
                workload["overdue_tasks"],
                workload["name"].casefold(),
            ),
        )
        suggestions.append(
            {
                "task_id": task.id,
                "task_title": task.title,
                "team_id": task.team_id,
                "reason": _task_assignment_reason(task, today) or "Revisão manual",
                "candidates": ranked[:3],
                "generated_at": generated_at,
            }
        )
    return suggestions


async def _record_autonomous_task_activity(
    db: AsyncSession,
    *,
    company_id: int,
    task_id: int,
    actor_id: str,
    event_type: str,
    payload: Optional[str] = None,
    source_client: str = "web",
) -> bool:
    """Record an audit event in an independent session so it survives a business transaction rollback."""
    bind = getattr(db, "bind", None)
    if bind is None:
        try:
            bind = db.get_bind()
        except Exception:
            bind = None

    if bind is None:
        logger.error(
            "Falha de auditoria autônoma: bind de banco de dados não disponível para a tarefa %s (evento=%s, empresa=%s)",
            task_id, event_type, company_id,
        )
        return False

    try:
        async with AsyncSession(bind=bind, expire_on_commit=False) as audit_session:
            audit_session.add(TaskActivity(
                company_id=company_id,
                task_id=task_id,
                actor_id=actor_id,
                event_type=event_type,
                source_client=source_client,
                payload=payload,
                created_at=utcnow(),
            ))
            await audit_session.commit()
            return True
    except Exception as exc:
        logger.error(
            "Falha ao persistir auditoria autônoma para a tarefa %s (evento=%s, empresa=%s): %s",
            task_id, event_type, company_id, exc.__class__.__name__,
        )
        return False


async def submit_task_for_review(
    db: AsyncSession,
    task_id: int,
    company_id: int,
    *,
    actor_id: Optional[str],
    actor_team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    actor_is_superuser: bool = False,
    organization_access: Optional[EffectiveAccess] = None,
) -> Optional[Task]:
    """Move a task into supervisory review without changing its Kanban lane."""

    task = await get_task_by_id(db, task_id, company_id)
    if not task:
        return None
    if not _can_edit_task(
        task,
        actor_id,
        actor_team_id,
        actor_role,
        actor_teams,
        organization_access,
    ):
        raise PermissionError("Você não tem permissão para enviar esta tarefa à revisão.")
    if task.approval_state in {"pending", "approved"}:
        raise ValueError("A tarefa já está aguardando ou possui uma aprovação ativa.")

    now = utcnow()
    submitted_task_version = task.version + 1
    task.approval_state = "pending"
    task.approval_requested_by = actor_id
    task.approval_requested_at = now
    task.approval_decided_by = None
    task.approval_decided_at = None
    task.approval_reason = None
    task.updated_at = now
    task.version = submitted_task_version

    actor_dict = {
        "id": actor_id,
        "role": actor_role or "member",
        "team_ids": actor_teams or [],
        "is_superuser": bool(actor_is_superuser),
        "organization_access": organization_access,
    }
    from app.modules.tasks.resource_service import capture_task_operational_snapshot
    operational_snapshot = await capture_task_operational_snapshot(
        db, company_id, actor_dict, task.id
    )
    if operational_snapshot and operational_snapshot.get("links_count", 0) == 0:
        operational_snapshot = None

    request = ApprovalRequest(
        company_id=company_id,
        task_id=task.id,
        submitted_task_version=submitted_task_version,
        state="pending",
        requested_by=actor_id,
        requested_at=now,
        snapshot=_approval_snapshot(task, operational_snapshot=operational_snapshot),
        created_at=now,
        updated_at=now,
    )
    db.add(request)
    await db.flush()
    if actor_id and task.id is not None:
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task.id,
            actor_id=actor_id,
            event_type="task_review_requested",
            source_client="web",
            payload=serialize_json_field({
                "request_id": request.id,
                "task_version": submitted_task_version,
            }),
        ))
    await db.flush()
    await db.refresh(task)
    return task


async def decide_task_approval(
    db: AsyncSession,
    task_id: int,
    company_id: int,
    decision: str,
    reason: Optional[str],
    *,
    actor_id: Optional[str],
    actor_role: Optional[str] = None,
    actor_is_superuser: bool = False,
    organization_access: Optional[EffectiveAccess] = None,
) -> Optional[Task]:
    """Apply an explicit supervisory decision to a pending task review."""

    task = await get_task_by_id(db, task_id, company_id)
    if not task:
        return None
    if not _can_approve_task(
        task,
        actor_id=actor_id,
        actor_role=actor_role,
        organization_access=organization_access,
    ):
        raise PermissionError("Você não tem permissão para decidir esta revisão.")

    request_state = "approved" if decision == "reopen" else "pending"
    approval_request = await _get_approval_request(db, task, state=request_state)
    if approval_request is None and request_state == "pending" and task.approval_state == "pending":
        # Preserve compatibility with tasks created before normalized approval
        # records existed. New submissions always create this row explicitly.
        approval_request = ApprovalRequest(
            company_id=company_id,
            task_id=task.id,
            submitted_task_version=task.version,
            state="pending",
            requested_by=task.approval_requested_by,
            requested_at=task.approval_requested_at or utcnow(),
            snapshot=_approval_snapshot(task),
        )
        db.add(approval_request)
        await db.flush()
    if approval_request is None:
        raise ValueError("Não foi encontrado um pedido de aprovação compatível.")
    if actor_id and approval_request.requested_by == actor_id:
        raise PermissionError("A pessoa que enviou a entrega não pode aprová-la.")
    if request_state == "pending" and task.version != approval_request.submitted_task_version:
        raise TaskVersionConflict(
            "A entrega mudou depois de ser enviada para revisão. Envie uma nova versão."
        )

    clean_reason = " ".join((reason or "").strip().split()) or None
    if decision == "reopen":
        if task.approval_state != "approved":
            raise ValueError("Somente uma tarefa aprovada pode ser reaberta.")
        next_state = "reopened"
        event_type = "task_reopened"
    elif decision in {"approve", "changes_requested"}:
        if task.approval_state != "pending":
            raise ValueError("A tarefa não está aguardando uma decisão.")
        if decision == "changes_requested" and len(clean_reason or "") < 3:
            raise ValueError("Informe o motivo dos ajustes solicitados.")

        if decision == "approve":
            from app.modules.tasks.resource_service import capture_task_operational_snapshot
            reviewer_actor = {
                "id": actor_id,
                "role": actor_role or "member",
                "team_ids": [],
                "is_superuser": bool(actor_is_superuser),
                "organization_access": organization_access,
            }
            current_operational = await capture_task_operational_snapshot(
                db, company_id, reviewer_actor, task.id
            )
            snapshot_data = deserialize_json_field(approval_request.snapshot, {})
            snapshot_operational = snapshot_data.get("operational_evaluation")
            snapshot_fingerprint = snapshot_data.get("operational_fingerprint") or (
                snapshot_operational.get("operational_fingerprint") if isinstance(snapshot_operational, dict) else None
            )

            has_operational_resources = (
                current_operational.get("links_count", 0) > 0
                or snapshot_operational is not None
            )

            if has_operational_resources:
                if not snapshot_fingerprint:
                    raise TaskWorkflowConflict(
                        "A solicitação de revisão possui vínculos operacionais que não foram verificados no momento do envio. Reenvie para revisão antes de aprovar."
                    )
                if current_operational.get("access_error"):
                    raise TaskWorkflowConflict(
                        f"Não foi possível revalidar os dados operacionais: {current_operational['access_error']}. "
                        "A aprovação requer acesso válido aos recursos vinculados."
                    )
                # Check for partial evaluation (S03)
                facts = current_operational.get("facts", [])
                if any(isinstance(f, dict) and f.get("metrics", {}).get("is_partial") for f in facts):
                    raise TaskWorkflowConflict(
                        "A conferência operacional está parcial devido ao volume exceder o limite de 1.000 lançamentos. Estreite o período para conferência integral antes de aprovar."
                    )
                if current_operational.get("operational_fingerprint") != snapshot_fingerprint:
                    try:
                        await _record_autonomous_task_activity(
                            db,
                            company_id=company_id,
                            task_id=task.id,
                            actor_id=actor_id or "system",
                            event_type="approval_blocked_data_stale",
                            source_client="web",
                            payload=serialize_json_field({
                                "request_id": approval_request.id,
                                "submitted_fingerprint": snapshot_fingerprint,
                                "current_fingerprint": current_operational.get("operational_fingerprint"),
                            }),
                        )
                    except Exception as audit_err:
                        logger.error(
                            "Falha ao acionar auditoria autônoma na recusa de aprovação (tarefa=%s): %s",
                            task.id, audit_err.__class__.__name__,
                        )
                    raise TaskWorkflowConflict(
                        "Os dados operacionais vinculados foram alterados após o envio para revisão. É necessária uma nova conferência antes da aprovação."
                    )

        next_state = "approved" if decision == "approve" else "changes_requested"
        event_type = "task_approved" if decision == "approve" else "task_changes_requested"
    else:
        raise ValueError("Decisão de aprovação inválida.")

    now = utcnow()
    task.approval_state = next_state
    task.approval_decided_by = actor_id
    task.approval_decided_at = now
    task.approval_reason = clean_reason
    task.updated_at = now
    task.version += 1
    approval_request.state = next_state
    approval_request.closed_at = now
    approval_request.updated_at = now
    db.add(ApprovalDecision(
        company_id=company_id,
        task_id=task.id,
        request_id=approval_request.id,
        decision=decision,
        decided_by=actor_id,
        reason=clean_reason,
        evaluated_task_version=task.version,
        snapshot=approval_request.snapshot,
    ))
    if actor_id and task.id is not None:
        # TaskActivity keeps a compact indexed reason while the full text is
        # retained on the task's approval projection.
        activity_reason = clean_reason[:255] if clean_reason else None
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task.id,
            actor_id=actor_id,
            event_type=event_type,
            source_client="web",
            reason=activity_reason,
            payload=serialize_json_field({
                "decision": decision,
                "state": next_state,
                "request_id": approval_request.id,
                "task_version": task.version,
            }),
        ))
    await db.flush()
    await db.refresh(task)
    return task


async def delete_task(
    db: AsyncSession,
    task_id: int,
    company_id: int,
    actor_id: Optional[str] = None,
    actor_team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> bool:
    """Archive a task while retaining its operational history.

    The route keeps its historical name for API compatibility, but normal
    deletion is now recoverable. A future administrative purge can be added
    as a separate, explicitly privileged operation.
    """
    task = await get_task_by_id(db, task_id, company_id)
    if not task:
        return False
    if not _can_edit_task(task, actor_id, actor_team_id, actor_role, actor_teams, organization_access):
        raise PermissionError("Not allowed to delete this task")

    now = utcnow()
    if _is_lock_active(task, now) and (actor_id is None or task.edit_lock_user_id != actor_id):
        raise RuntimeError("Task is locked by another user")

    task.archived_at = now
    task.archived_by = actor_id
    task.archive_reason = "Tarefa arquivada pelo usuário."
    task.updated_at = now
    task.version += 1
    await db.flush()
    return True


async def restore_task(
    db: AsyncSession,
    task_id: int,
    company_id: int,
    actor_id: Optional[str] = None,
    actor_team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> Optional[Task]:
    """Restore an archived task without losing its archive history."""
    task = await get_task_by_id(db, task_id, company_id, include_archived=True)
    if not task or task.archived_at is None:
        return None
    if not _can_edit_task(task, actor_id, actor_team_id, actor_role, actor_teams, organization_access):
        raise PermissionError("Not allowed to restore this task")

    now = utcnow()
    if _is_lock_active(task, now) and (actor_id is None or task.edit_lock_user_id != actor_id):
        raise RuntimeError("Task is locked by another user")

    task.archived_at = None
    task.archived_by = None
    task.archive_reason = None
    task.updated_at = now
    task.version += 1
    if actor_id and task.id is not None:
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task.id,
            actor_id=actor_id,
            event_type="task_restored",
            source_client="web",
        ))
    await db.flush()
    await db.refresh(task)
    return task


async def _lock_task_for_mutation(
    db: AsyncSession,
    task_id: int,
    company_id: int,
    *,
    expected_version: Optional[int] = None,
) -> Optional[Task]:
    """Load a live task under a row lock and enforce an optional snapshot."""

    result = await db.execute(
        select(Task)
        .where(
            Task.id == task_id,
            Task.company_id == company_id,
            Task.archived_at.is_(None),
        )
        .with_for_update()
    )
    task = result.scalar_one_or_none()
    if task is None:
        return None
    if expected_version is not None and task.version != expected_version:
        raise TaskVersionConflict(
            f"A tarefa foi alterada por outra pessoa. Versão atual: {task.version}."
        )
    return task


async def get_active_checklist_template(
    db: AsyncSession,
    company_id: int,
    responsibility_id: Optional[int],
) -> Optional[TaskChecklistTemplate]:
    """Resolve the active checklist template for a responsibility."""

    if responsibility_id is None:
        return None
    try:
        result = await db.execute(
            select(TaskChecklistTemplate).where(
                TaskChecklistTemplate.company_id == company_id,
                TaskChecklistTemplate.responsibility_id == responsibility_id,
                TaskChecklistTemplate.is_active.is_(True),
            )
        )
    except OperationalError as exc:
        # Existing installations can be upgraded independently of the task
        # workflow migration. Do not make task creation fail in that window.
        if "task_checklist_templates" not in str(exc).lower():
            raise
        return None
    return result.scalar_one_or_none()


async def _seed_initial_checklist(
    db: AsyncSession,
    task: Task,
    explicit_subtasks: list[Any],
) -> Optional[int]:
    """Copy a template (or explicit subtasks) into independent task items."""

    if task.id is None:
        return None
    try:
        template = None
        if not explicit_subtasks:
            template = await get_active_checklist_template(
                db,
                task.company_id,
                task.responsibility_id,
            )
        if template is not None:
            result = await db.execute(
                select(TaskChecklistTemplateItem)
                .where(TaskChecklistTemplateItem.template_id == template.id)
                .order_by(TaskChecklistTemplateItem.position, TaskChecklistTemplateItem.id)
            )
            source_items = list(result.scalars().all())
        else:
            source_items = [
                {
                    "title": getattr(item, "title", None),
                    "position": index,
                    "required": True,
                    "completed": bool(getattr(item, "completed", False)),
                }
                for index, item in enumerate(explicit_subtasks)
            ]
        if not source_items:
            return None
        now = utcnow()
        for source in source_items:
            title = source.title if isinstance(source, TaskChecklistTemplateItem) else source.get("title")
            title = " ".join(str(title or "").split())
            if not title:
                continue
            position = source.position if isinstance(source, TaskChecklistTemplateItem) else source["position"]
            required = source.required if isinstance(source, TaskChecklistTemplateItem) else source["required"]
            completed = False if isinstance(source, TaskChecklistTemplateItem) else bool(source.get("completed", False))
            db.add(TaskChecklistItem(
                company_id=task.company_id,
                task_id=task.id,
                title=title,
                position=position,
                required=bool(required),
                completed=completed,
                created_at=now,
                updated_at=now,
            ))
        await db.flush()
        await _sync_legacy_subtasks_from_checklist(db, task)
        await db.flush()
        return template.id if template is not None else 0
    except OperationalError as exc:
        if "task_checklist" not in str(exc).lower():
            raise
        return None


async def get_task_checklist(
    db: AsyncSession,
    company_id: int,
    task_id: int,
) -> Optional[list[TaskChecklistItem]]:
    """Return normalized checklist items for a task, or ``None`` if absent."""

    task = await get_task_by_id(db, task_id, company_id)
    if task is None:
        return None
    result = await db.execute(
        select(TaskChecklistItem)
        .where(
            TaskChecklistItem.company_id == company_id,
            TaskChecklistItem.task_id == task_id,
        )
        .order_by(TaskChecklistItem.position, TaskChecklistItem.id)
    )
    return list(result.scalars().all())


async def _sync_legacy_subtasks_from_checklist(
    db: AsyncSession,
    task: Task,
) -> None:
    """Keep the JSON projection readable by clients that predate the table."""

    result = await db.execute(
        select(TaskChecklistItem)
        .where(
            TaskChecklistItem.company_id == task.company_id,
            TaskChecklistItem.task_id == task.id,
        )
        .order_by(TaskChecklistItem.position, TaskChecklistItem.id)
    )
    task.subtasks = serialize_json_field([
        {
            "id": str(item.id),
            "title": item.title,
            "completed": item.completed,
        }
        for item in result.scalars().all()
    ])


async def create_task_checklist_item(
    db: AsyncSession,
    company_id: int,
    task_id: int,
    item_data: TaskChecklistItemCreate,
    *,
    actor_id: Optional[str],
    actor_team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> Optional[TaskChecklistItem]:
    """Add a normalized criterion and advance the task aggregate version."""

    task = await _lock_task_for_mutation(
        db,
        task_id,
        company_id,
        expected_version=item_data.expected_version,
    )
    if task is None:
        return None
    if not _can_edit_task(task, actor_id, actor_team_id, actor_role, actor_teams, organization_access):
        raise PermissionError("Você não pode alterar o checklist desta tarefa.")
    if task.approval_state == "pending":
        raise TaskWorkflowConflict("A tarefa está em revisão e não pode ser alterada.")

    title = " ".join(item_data.title.split())
    if not title:
        raise ValueError("O item do checklist não pode ficar vazio.")
    position = item_data.position
    if position is None:
        max_result = await db.execute(
            select(func.max(TaskChecklistItem.position)).where(
                TaskChecklistItem.company_id == company_id,
                TaskChecklistItem.task_id == task_id,
            )
        )
        current_max = max_result.scalar_one_or_none()
        position = (int(current_max) + 1) if current_max is not None else 0

    now = utcnow()
    item = TaskChecklistItem(
        company_id=company_id,
        task_id=task_id,
        title=title,
        position=position,
        required=item_data.required,
        created_at=now,
        updated_at=now,
    )
    db.add(item)
    task.version += 1
    task.updated_at = now
    if actor_id:
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task_id,
            actor_id=actor_id,
            event_type="task_checklist_item_added",
            source_client="web",
            payload=serialize_json_field({"title": title, "item_position": position}),
        ))
    await db.flush()
    await _sync_legacy_subtasks_from_checklist(db, task)
    await db.flush()
    await db.refresh(item)
    return item


async def update_task_checklist_item(
    db: AsyncSession,
    company_id: int,
    task_id: int,
    item_id: int,
    item_data: TaskChecklistItemUpdate,
    *,
    actor_id: Optional[str],
    actor_team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> Optional[TaskChecklistItem]:
    """Edit/complete a criterion with the same task-level optimistic lock."""

    expected_version = item_data.expected_version
    task = await _lock_task_for_mutation(
        db,
        task_id,
        company_id,
        expected_version=expected_version,
    )
    if task is None:
        return None
    if not _can_edit_task(task, actor_id, actor_team_id, actor_role, actor_teams, organization_access):
        raise PermissionError("Você não pode alterar o checklist desta tarefa.")
    if task.approval_state == "pending":
        raise TaskWorkflowConflict("A tarefa está em revisão e não pode ser alterada.")
    result = await db.execute(
        select(TaskChecklistItem).where(
            TaskChecklistItem.id == item_id,
            TaskChecklistItem.company_id == company_id,
            TaskChecklistItem.task_id == task_id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        return None

    changes = item_data.model_dump(exclude_unset=True)
    changes.pop("expected_version", None)
    if "title" in changes:
        title = " ".join(str(changes["title"] or "").split())
        if not title:
            raise ValueError("O item do checklist não pode ficar vazio.")
        item.title = title
    for field in ("position", "required"):
        if field in changes:
            setattr(item, field, changes[field])
    if "completed" in changes:
        item.completed = bool(changes["completed"])
        item.completed_by = actor_id if item.completed else None
        item.completed_at = utcnow() if item.completed else None
    now = utcnow()
    item.updated_at = now
    task.version += 1
    task.updated_at = now
    if actor_id:
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task_id,
            actor_id=actor_id,
            event_type="task_checklist_item_updated",
            source_client="web",
            payload=serialize_json_field({"item_id": item_id, "changes": changes}),
        ))
    await db.flush()
    await _sync_legacy_subtasks_from_checklist(db, task)
    await db.flush()
    await db.refresh(item)
    return item


async def delete_task_checklist_item(
    db: AsyncSession,
    company_id: int,
    task_id: int,
    item_id: int,
    *,
    expected_version: Optional[int] = None,
    actor_id: Optional[str],
    actor_team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> bool:
    """Remove a criterion while keeping the task history intact."""

    task = await _lock_task_for_mutation(
        db,
        task_id,
        company_id,
        expected_version=expected_version,
    )
    if task is None:
        return False
    if not _can_edit_task(task, actor_id, actor_team_id, actor_role, actor_teams, organization_access):
        raise PermissionError("Você não pode alterar o checklist desta tarefa.")
    if task.approval_state == "pending":
        raise TaskWorkflowConflict("A tarefa está em revisão e não pode ser alterada.")
    result = await db.execute(
        select(TaskChecklistItem).where(
            TaskChecklistItem.id == item_id,
            TaskChecklistItem.company_id == company_id,
            TaskChecklistItem.task_id == task_id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        return False
    await db.delete(item)
    task.version += 1
    task.updated_at = utcnow()
    if actor_id:
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task_id,
            actor_id=actor_id,
            event_type="task_checklist_item_removed",
            source_client="web",
            payload=serialize_json_field({"item_id": item_id}),
        ))
    await db.flush()
    await _sync_legacy_subtasks_from_checklist(db, task)
    await db.flush()
    return True


async def _dependency_cycle_exists(
    db: AsyncSession,
    company_id: int,
    *,
    task_id: int,
    depends_on_task_id: int,
) -> bool:
    """Check whether adding ``task -> prerequisite`` would create a cycle."""

    result = await db.execute(
        select(TaskDependency.task_id, TaskDependency.depends_on_task_id).where(
            TaskDependency.company_id == company_id,
        )
    )
    graph: dict[int, set[int]] = {}
    for source, target in result.all():
        graph.setdefault(int(source), set()).add(int(target))
    pending = [depends_on_task_id]
    visited: set[int] = set()
    while pending:
        current = pending.pop()
        if current == task_id:
            return True
        if current in visited:
            continue
        visited.add(current)
        pending.extend(graph.get(current, ()))
    return False


async def get_task_dependencies(
    db: AsyncSession,
    company_id: int,
    task_id: int,
) -> Optional[list[tuple[TaskDependency, Task]]]:
    """Return prerequisites together with their current task state."""

    task = await get_task_by_id(db, task_id, company_id)
    if task is None:
        return None
    result = await db.execute(
        select(TaskDependency, Task)
        .join(Task, Task.id == TaskDependency.depends_on_task_id)
        .where(
            TaskDependency.company_id == company_id,
            TaskDependency.task_id == task_id,
            Task.company_id == company_id,
            Task.archived_at.is_(None),
        )
        .order_by(TaskDependency.created_at, TaskDependency.id)
    )
    return list(result.all())


async def create_task_dependency(
    db: AsyncSession,
    company_id: int,
    task_id: int,
    dependency_data: TaskDependencyCreate,
    *,
    actor_id: Optional[str],
    actor_team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> Optional[TaskDependency]:
    """Add a prerequisite relationship after validating scope and cycles."""

    task = await _lock_task_for_mutation(
        db,
        task_id,
        company_id,
        expected_version=dependency_data.expected_version,
    )
    if task is None:
        return None
    if not _can_edit_task(task, actor_id, actor_team_id, actor_role, actor_teams, organization_access):
        raise PermissionError("Você não pode alterar as dependências desta tarefa.")
    if task.approval_state == "pending":
        raise TaskWorkflowConflict("A tarefa está em revisão e não pode ser alterada.")
    if task_id == dependency_data.depends_on_task_id:
        raise ValueError("Uma tarefa não pode depender de si mesma.")
    prerequisite = await get_task_by_id(db, dependency_data.depends_on_task_id, company_id)
    if prerequisite is None:
        raise ValueError("A tarefa predecessora não foi encontrada.")
    if not can_view_task(
        prerequisite,
        actor_id=actor_id,
        actor_role=actor_role,
        actor_teams=actor_teams,
        actor_is_superuser=actor_role in {"admin", "administrator", "administrador"},
        organization_access=organization_access,
    ):
        raise ValueError("A tarefa predecessora não foi encontrada.")
    if await _dependency_cycle_exists(
        db,
        company_id,
        task_id=task_id,
        depends_on_task_id=dependency_data.depends_on_task_id,
    ):
        raise ValueError("A dependência criaria um ciclo entre tarefas.")
    result = await db.execute(
        select(TaskDependency).where(
            TaskDependency.company_id == company_id,
            TaskDependency.task_id == task_id,
            TaskDependency.depends_on_task_id == dependency_data.depends_on_task_id,
        )
    )
    existing = result.scalar_one_or_none()
    if existing is not None:
        return existing
    now = utcnow()
    dependency = TaskDependency(
        company_id=company_id,
        task_id=task_id,
        depends_on_task_id=dependency_data.depends_on_task_id,
        dependency_type=dependency_data.dependency_type,
        created_by=actor_id,
        created_at=now,
    )
    db.add(dependency)
    task.version += 1
    task.updated_at = now
    if actor_id:
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task_id,
            actor_id=actor_id,
            event_type="task_dependency_added",
            source_client="web",
            payload=serialize_json_field({"depends_on_task_id": prerequisite.id}),
        ))
    await db.flush()
    await db.refresh(dependency)
    return dependency


async def delete_task_dependency(
    db: AsyncSession,
    company_id: int,
    task_id: int,
    dependency_id: int,
    *,
    expected_version: Optional[int] = None,
    actor_id: Optional[str],
    actor_team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> bool:
    """Remove a prerequisite relationship."""

    task = await _lock_task_for_mutation(
        db,
        task_id,
        company_id,
        expected_version=expected_version,
    )
    if task is None:
        return False
    if not _can_edit_task(task, actor_id, actor_team_id, actor_role, actor_teams, organization_access):
        raise PermissionError("Você não pode alterar as dependências desta tarefa.")
    if task.approval_state == "pending":
        raise TaskWorkflowConflict("A tarefa está em revisão e não pode ser alterada.")
    result = await db.execute(
        select(TaskDependency).where(
            TaskDependency.id == dependency_id,
            TaskDependency.company_id == company_id,
            TaskDependency.task_id == task_id,
        )
    )
    dependency = result.scalar_one_or_none()
    if dependency is None:
        return False
    await db.delete(dependency)
    task.version += 1
    task.updated_at = utcnow()
    if actor_id:
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task_id,
            actor_id=actor_id,
            event_type="task_dependency_removed",
            source_client="web",
            payload=serialize_json_field({"dependency_id": dependency_id}),
        ))
    await db.flush()
    return True


async def ensure_task_criteria_normalized(
    db: AsyncSession,
    company_id: int,
    task: Task,
) -> None:
    """Ensure legacy JSON completion criteria and subtasks are normalized to TaskChecklistItem.

    Idempotent: merges missing items without duplicating, reconciling mandatory requirements
    and preserving known authorship/completion status. Handles distinct IDs with identical
    titles without dropping criteria. Never treats a database error as a successful migration.
    """
    try:
        existing_result = await db.execute(
            select(TaskChecklistItem)
            .where(
                TaskChecklistItem.company_id == company_id,
                TaskChecklistItem.task_id == task.id,
            )
            .order_by(TaskChecklistItem.position, TaskChecklistItem.id)
        )
        existing_items = list(existing_result.scalars().all())
    except OperationalError as exc:
        if "task_checklist_items" in str(exc).lower():
            return
        raise

    matched_existing_ids: set[int] = set()
    next_position = max((item.position for item in existing_items), default=-1) + 1
    items_to_add: list[TaskChecklistItem] = []
    now = utcnow()

    def find_unmatched_existing(crit_raw_id: Any, title: str) -> Optional[TaskChecklistItem]:
        if crit_raw_id is not None:
            try:
                int_id = int(crit_raw_id)
                for it in existing_items:
                    if it.id is not None and it.id == int_id and it.id not in matched_existing_ids:
                        return it
            except (ValueError, TypeError):
                pass
        for it in existing_items:
            if it not in items_to_add and it.id not in matched_existing_ids and it.title.strip().casefold() == title.casefold():
                return it
        return None

    # 1. Inspect TaskFocusPlan completion criteria
    try:
        plan_result = await db.execute(
            select(TaskFocusPlan).where(
                TaskFocusPlan.company_id == company_id,
                TaskFocusPlan.task_id == task.id,
            )
        )
        plan = plan_result.scalars().first()
        if plan and plan.completion_criteria and plan.completion_criteria != "[]":
            legacy_criteria = deserialize_json_field(plan.completion_criteria, [])
            if isinstance(legacy_criteria, list):
                for crit in legacy_criteria:
                    if not isinstance(crit, dict):
                        continue
                    title = " ".join(str(crit.get("title") or "").split())
                    if not title:
                        continue
                    required = bool(crit.get("required", True))
                    completed = bool(crit.get("completed", False))
                    completed_by = str(crit.get("completed_by")) if crit.get("completed_by") else None
                    completed_at = None
                    if crit.get("completed_at"):
                        try:
                            completed_at = datetime.fromisoformat(str(crit["completed_at"]))
                        except (ValueError, TypeError):
                            completed_at = None
                    if completed and not completed_at:
                        completed_at = now

                    matched_item = find_unmatched_existing(crit.get("id"), title)
                    if matched_item is not None:
                        if matched_item.id is not None:
                            matched_existing_ids.add(matched_item.id)
                        changed = False
                        # Reconcile required: mandatory status must never be lost
                        if required and not matched_item.required:
                            matched_item.required = True
                            changed = True
                        # Conservative treatment for completion: if legacy required item is pending, it must not be prematurely marked done
                        if required and not completed and matched_item.completed:
                            matched_item.completed = False
                            matched_item.completed_by = None
                            matched_item.completed_at = None
                            changed = True
                        elif completed and not matched_item.completed:
                            matched_item.completed = True
                            if completed_by:
                                matched_item.completed_by = completed_by
                            if completed_at:
                                matched_item.completed_at = completed_at
                            changed = True
                        # Preserve known historical authorship and timestamps without fabricating
                        if not matched_item.completed_by and completed_by:
                            matched_item.completed_by = completed_by
                            changed = True
                        if not matched_item.completed_at and completed_at:
                            matched_item.completed_at = completed_at
                            changed = True
                        if changed:
                            matched_item.updated_at = now
                            db.add(matched_item)
                    else:
                        new_item = TaskChecklistItem(
                            company_id=company_id,
                            task_id=task.id,
                            title=title,
                            position=next_position,
                            required=required,
                            completed=completed,
                            completed_by=completed_by,
                            completed_at=completed_at,
                            created_at=now,
                            updated_at=now,
                        )
                        items_to_add.append(new_item)
                        existing_items.append(new_item)
                        next_position += 1
            # Mark legacy JSON criteria as migrated so renamed or deleted items are not resurrected
            plan.completion_criteria = "[]"
            plan.updated_at = now
            db.add(plan)
    except OperationalError as exc:
        if "task_focus_plans" not in str(exc).lower():
            raise

    # 2. Inspect legacy subtasks on Task
    legacy_subtasks = deserialize_json_field(task.subtasks, []) if getattr(task, "subtasks", None) else []
    if isinstance(legacy_subtasks, list) and legacy_subtasks:
        for subtask in legacy_subtasks:
            if not isinstance(subtask, dict):
                continue
            title = " ".join(str(subtask.get("title") or "").split())
            if not title:
                continue
            completed = bool(subtask.get("completed", False))
            completed_by = str(subtask.get("completed_by")) if subtask.get("completed_by") else None
            completed_at = None
            if completed:
                completed_at = now

            matched_item = find_unmatched_existing(subtask.get("id"), title)
            if matched_item is not None:
                if matched_item.id is not None:
                    matched_existing_ids.add(matched_item.id)
                changed = False
                if not matched_item.required:
                    matched_item.required = True
                    changed = True
                if not completed and matched_item.completed:
                    matched_item.completed = False
                    matched_item.completed_by = None
                    matched_item.completed_at = None
                    changed = True
                elif completed and not matched_item.completed:
                    matched_item.completed = True
                    if completed_by:
                        matched_item.completed_by = completed_by
                    if completed_at:
                        matched_item.completed_at = completed_at
                    changed = True
                if not matched_item.completed_by and completed_by:
                    matched_item.completed_by = completed_by
                    changed = True
                if not matched_item.completed_at and completed_at:
                    matched_item.completed_at = completed_at
                    changed = True
                if changed:
                    matched_item.updated_at = now
                    db.add(matched_item)
            else:
                new_item = TaskChecklistItem(
                    company_id=company_id,
                    task_id=task.id,
                    title=title,
                    position=next_position,
                    required=True,
                    completed=completed,
                    completed_by=completed_by,
                    completed_at=completed_at,
                    created_at=now,
                    updated_at=now,
                )
                items_to_add.append(new_item)
                existing_items.append(new_item)
                next_position += 1
        # Clear legacy subtasks once migrated
        task.subtasks = "[]"
        task.updated_at = now
        db.add(task)

    if items_to_add:
        for item in items_to_add:
            db.add(item)
    await db.flush()


async def assert_task_completion_ready(
    db: AsyncSession,
    company_id: int,
    task_id: int,
) -> None:
    """Enforce persisted checklist, evidence and prerequisite gates for completion."""
    task = await get_task_by_id(db, task_id, company_id)
    if not task:
        return
    await ensure_task_criteria_normalized(db, company_id, task)
    if task.requires_evidence:
        has_evidence = bool(
            (task.evidence_text and task.evidence_text.strip())
            or (task.evidence_url and task.evidence_url.strip())
            or (task.evidence_protocol and task.evidence_protocol.strip())
        )
        if not has_evidence:
            raise TaskWorkflowConflict(
                "Esta atividade externa requer registro de evidência (comentário, link ou protocolo) antes da conclusão."
            )

    pending_checklist: list[str] = []
    try:
        checklist_result = await db.execute(
            select(TaskChecklistItem.title).where(
                TaskChecklistItem.company_id == company_id,
                TaskChecklistItem.task_id == task_id,
                TaskChecklistItem.required.is_(True),
                TaskChecklistItem.completed.is_(False),
            )
        )
        pending_checklist = [str(title) for title in checklist_result.scalars().all()]
    except OperationalError as exc:
        # Keep old test/dev databases usable until the additive migration is
        # applied. Production databases should always have this table.
        if "task_checklist_items" not in str(exc).lower():
            raise
    if pending_checklist:
        raise TaskWorkflowConflict(
            "Verifique todos os itens obrigatórios do checklist antes de concluir."
        )

    blocked_by: list[str] = []
    try:
        dependency_result = await db.execute(
            select(TaskDependency, Task)
            .join(Task, Task.id == TaskDependency.depends_on_task_id)
            .where(
                TaskDependency.company_id == company_id,
                TaskDependency.task_id == task_id,
                Task.company_id == company_id,
                Task.archived_at.is_(None),
            )
        )
        blocked_by = [
            prerequisite.title
            for _, prerequisite in dependency_result.all()
            if prerequisite.status != "done"
        ]
    except OperationalError as exc:
        if "task_dependencies" not in str(exc).lower():
            raise
    if blocked_by:
        raise TaskWorkflowConflict(
            "Conclua as tarefas predecessoras antes de concluir esta entrega."
        )


# =============================================================================
# TASK RESPONSE CONVERSION
# =============================================================================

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

async def get_events(
    db: AsyncSession,
    company_id: int,
    start: Optional[str] = None,
    end: Optional[str] = None
) -> List[CalendarEvent]:
    """Get all calendar events, optionally filtered by date range."""
    query = select(CalendarEvent).where(
        cast(Any, CalendarEvent.company_id) == company_id
    ).order_by(cast(Any, CalendarEvent.start_date))
    
    if start:
        query = query.where(cast(Any, CalendarEvent.start_date) >= start)
    if end:
        query = query.where(cast(Any, CalendarEvent.end_date) <= end)
    
    result = await db.execute(query)
    return list(result.scalars().all())


async def get_event_by_id(db: AsyncSession, event_id: int, company_id: int) -> Optional[CalendarEvent]:
    """Get a single calendar event by ID."""
    result = await db.execute(select(CalendarEvent).where(
        cast(Any, CalendarEvent.id) == event_id,
        cast(Any, CalendarEvent.company_id) == company_id,
    ))
    return result.scalar_one_or_none()


async def create_event(
    db: AsyncSession,
    company_id: int,
    event_data: CalendarEventCreate,
    organization_access: Optional[EffectiveAccess] = None,
) -> CalendarEvent:
    """Create a new calendar event."""
    if organization_access is not None and not organization_access.allows(
        "tasks.calendar_manage", target_scope="company"
    ):
        raise PermissionError("Você não tem permissão para gerenciar o calendário.")
    payload = event_data.model_dump()
    start_date = payload.get("start_date")
    end_date = payload.get("end_date")
    if start_date and end_date and end_date <= start_date:
        payload["end_date"] = start_date + timedelta(hours=1)
    event = CalendarEvent(company_id=company_id, **payload)
    db.add(event)
    await db.flush()
    await db.refresh(event)
    return event


async def update_event(
    db: AsyncSession,
    event_id: int,
    company_id: int,
    event_data: CalendarEventUpdate,
    organization_access: Optional[EffectiveAccess] = None,
) -> Optional[CalendarEvent]:
    """Update an existing calendar event."""
    if organization_access is not None and not organization_access.allows(
        "tasks.calendar_manage", target_scope="company"
    ):
        raise PermissionError("Você não tem permissão para gerenciar o calendário.")
    event = await get_event_by_id(db, event_id, company_id)
    if not event:
        return None
    
    update_data = event_data.model_dump(exclude_unset=True)
    new_start = update_data.get("start_date", event.start_date)
    new_end = update_data.get("end_date", event.end_date)
    if new_start and new_end and new_end <= new_start:
        update_data["end_date"] = new_start + timedelta(hours=1)
    for field, value in update_data.items():
        setattr(event, field, value)
    
    event.updated_at = utcnow()
    await db.flush()
    await db.refresh(event)
    return event


async def delete_event(
    db: AsyncSession,
    event_id: int,
    company_id: int,
    organization_access: Optional[EffectiveAccess] = None,
) -> bool:
    """Delete a calendar event by ID."""
    if organization_access is not None and not organization_access.allows(
        "tasks.calendar_manage", target_scope="company"
    ):
        raise PermissionError("Você não tem permissão para gerenciar o calendário.")
    event = await get_event_by_id(db, event_id, company_id)
    if not event:
        return False
    
    await db.delete(event)
    await db.flush()
    return True


# =============================================================================
# BOARD CRUD
# =============================================================================

async def get_boards(db: AsyncSession, company_id: int) -> List[TaskBoard]:
    """List active boards belonging to the current company."""
    result = await db.execute(
        select(TaskBoard)
        .where(cast(Any, TaskBoard.company_id) == company_id)
        .order_by(cast(Any, TaskBoard.created_at))
    )
    return list(result.scalars().all())


async def _get_board_for_company(db: AsyncSession, board_id: int, company_id: int) -> TaskBoard:
    """Resolve a board within the tenant and reject cross-company IDs."""
    result = await db.execute(
        select(TaskBoard).where(
            cast(Any, TaskBoard.id) == board_id,
            cast(Any, TaskBoard.company_id) == company_id,
        )
    )
    board = result.scalar_one_or_none()
    if board is None:
        raise ValueError("Board not found for this company")
    return board


async def create_board(
    db: AsyncSession,
    company_id: int,
    board_data: BoardCreate,
    actor_role: Optional[str] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> TaskBoard:
    """Create a named board for the current company."""
    if organization_access is not None and not organization_access.allows(
        "tasks.boards_manage", target_scope="company"
    ):
        raise PermissionError("Você não tem permissão para gerenciar quadros.")
    if organization_access is None and actor_role == "supervisor":
        raise PermissionError("Supervisor cannot create boards")

    name = board_data.name.strip()
    if not name:
        raise ValueError("Board name is required")

    board = TaskBoard(
        company_id=company_id,
        name=name,
        description=(board_data.description.strip() or None) if board_data.description else None,
    )
    db.add(board)
    await db.flush()
    await db.refresh(board)
    return board


# =============================================================================
# BOARD COLUMN CRUD
# =============================================================================

async def get_columns(db: AsyncSession, company_id: int) -> List[BoardColumn]:
    """Get all columns ordered by order field."""
    result = await db.execute(select(BoardColumn).where(
        cast(Any, BoardColumn.company_id) == company_id
    ).order_by(cast(Any, BoardColumn.order)))
    return list(result.scalars().all())


async def create_column(
    db: AsyncSession,
    company_id: int,
    column_data: BoardColumnCreate,
    organization_access: Optional[EffectiveAccess] = None,
) -> BoardColumn:
    """Create a new column."""
    if organization_access is not None and not organization_access.allows(
        "tasks.columns_manage", target_scope="company"
    ):
        raise PermissionError("Você não tem permissão para gerenciar colunas.")
    column = BoardColumn(company_id=company_id, **column_data.model_dump())
    db.add(column)
    await db.flush()
    await db.refresh(column)
    return column


async def update_column(
    db: AsyncSession,
    column_id: str,
    company_id: int,
    column_data: BoardColumnUpdate,
    organization_access: Optional[EffectiveAccess] = None,
) -> Optional[BoardColumn]:
    """Update an existing column."""
    if organization_access is not None and not organization_access.allows(
        "tasks.columns_manage", target_scope="company"
    ):
        raise PermissionError("Você não tem permissão para gerenciar colunas.")
    result = await db.execute(select(BoardColumn).where(
        cast(Any, BoardColumn.id) == column_id,
        cast(Any, BoardColumn.company_id) == company_id,
    ))
    column = result.scalar_one_or_none()
    
    if not column:
        return None
    
    update_data = column_data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(column, field, value)
    
    column.updated_at = utcnow()
    await db.flush()
    await db.refresh(column)
    return column


async def delete_column(
    db: AsyncSession,
    column_id: str,
    company_id: int,
    organization_access: Optional[EffectiveAccess] = None,
) -> bool:
    """Delete a column."""
    if organization_access is not None and not organization_access.allows(
        "tasks.columns_manage", target_scope="company"
    ):
        raise PermissionError("Você não tem permissão para gerenciar colunas.")
    result = await db.execute(select(BoardColumn).where(
        cast(Any, BoardColumn.id) == column_id,
        cast(Any, BoardColumn.company_id) == company_id,
    ))
    column = result.scalar_one_or_none()
    
    if not column:
        return False
    
    await db.delete(column)
    await db.flush()
    return True


# =============================================================================
# CLEANUP: DELETE OLD COMPLETED TASKS (7+ DAYS)
# =============================================================================

async def cleanup_old_completed_tasks(db: AsyncSession, company_id: int, days: int = 7) -> int:
    """Delete tasks that have been completed for more than N days.
    
    Args:
        db: Database session
        days: Number of days after which completed tasks are deleted (default: 7)
    
    Returns:
        Number of deleted tasks
    """
    cutoff_date = utcnow() - timedelta(days=days)
    
    # Find tasks completed more than N days ago
    result = await db.execute(
        select(Task).where(
            cast(Any, Task.company_id) == company_id,
            cast(Any, Task.status) == "done",
            cast(Any, Task.completed_at).is_not(None),
            cast(Any, Task.completed_at) < cutoff_date,
        )
    )
    old_tasks = result.scalars().all()
    
    deleted_count = 0
    for task in old_tasks:
        await db.delete(task)
        deleted_count += 1
    
    if deleted_count > 0:
        await db.flush()
    
    return deleted_count


async def register_task_evidence(
    db: AsyncSession,
    task_id: int,
    company_id: int,
    *,
    evidence_text: Optional[str] = None,
    evidence_url: Optional[str] = None,
    evidence_protocol: Optional[str] = None,
    actor_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
    organization_access: Optional[EffectiveAccess] = None,
) -> Optional[Task]:
    """Register proof/evidence for an external task."""
    task = await get_task_by_id(db, task_id, company_id)
    if not task:
        return None
    if not _can_edit_task(
        task,
        actor_id,
        None,
        actor_role,
        actor_teams,
        organization_access,
    ):
        raise PermissionError("Você não tem permissão para editar esta tarefa.")

    now = utcnow()
    if evidence_text is not None:
        task.evidence_text = evidence_text.strip() or None
    if evidence_url is not None:
        task.evidence_url = evidence_url.strip() or None
    if evidence_protocol is not None:
        task.evidence_protocol = evidence_protocol.strip() or None

    task.evidence_registered_by = actor_id
    task.evidence_registered_at = now
    task.version += 1
    task.updated_at = now

    db.add(task)
    if actor_id:
        db.add(TaskActivity(
            company_id=company_id,
            task_id=task.id,
            actor_id=actor_id,
            event_type="evidence_registered",
            source_client="web",
            payload=serialize_json_field({
                "evidence_text": task.evidence_text,
                "evidence_url": task.evidence_url,
                "evidence_protocol": task.evidence_protocol,
            }),
        ))
    await db.flush()
    await db.refresh(task)
    return task
