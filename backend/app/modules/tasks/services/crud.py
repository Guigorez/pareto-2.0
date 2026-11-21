"""Modular task service layer split from app.modules.tasks.service."""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any, List, Optional, cast

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.organization.authorization import EffectiveAccess
from app.modules.tasks.focus_models import TaskActivity
from app.modules.tasks.models import (
    BoardColumn,
    CalendarEvent,
    Task,
    TaskAssignee,
    TaskBoard,
)
from app.modules.tasks.schemas import (
    BoardColumnCreate,
    BoardColumnUpdate,
    BoardCreate,
    CalendarEventCreate,
    CalendarEventUpdate,
    TaskCreate,
    TaskUpdate,
)

logger = logging.getLogger(__name__)

from app.modules.tasks.services.common import (
    TaskVersionConflict,
    TaskWorkflowConflict,
    _can_assign_task_users,
    _can_edit_task,
    _is_lock_active,
    _validate_task_responsibility,
    _validate_visibility,
    deserialize_json_field,
    normalize_tags,
    serialize_json_field,
    validate_task_transition,
)
from app.modules.tasks.services.queries import get_task_by_id
from app.modules.tasks.services.workflow import (
    _seed_initial_checklist,
    assert_task_completion_ready,
)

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


