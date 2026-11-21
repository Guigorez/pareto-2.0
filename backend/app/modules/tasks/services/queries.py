"""Modular task service layer split from app.modules.tasks.service."""

from __future__ import annotations

import logging
from datetime import date, timedelta
from typing import Any, List, Optional, cast

from sqlalchemy import func, or_, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.organization.authorization import EffectiveAccess
from app.modules.organization.models import OperationalResponsibility
from app.modules.tasks.models import (
    Task,
    TaskTag,
)
from app.modules.tasks.schemas import (
    TaskTagCreate,
)

logger = logging.getLogger(__name__)

from app.modules.tasks.services.common import (
    _can_supervise_task,
    _organization_task_allows,
    can_view_task,
    deserialize_json_field,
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


