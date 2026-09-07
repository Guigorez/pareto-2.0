"""Use-case service for Meu dia and Modo Foco.

The service owns the state transitions. Clients only send intent (start,
pause, switch or complete), which keeps a future Windows widget equivalent to
the web experience instead of implementing a second task engine.
"""

import json
import html
import re
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Optional

from sqlalchemy import and_, or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import OperationalError
from sqlmodel import select

from app.core.time import utcnow
from app.modules.organization.models import OperationalResponsibility
from app.modules.tasks import service as task_service
from app.modules.tasks.focus_models import DailyPlan, DailyPlanItem, FocusSession, TaskActivity, TaskFocusPlan
from app.modules.tasks.focus_schemas import TaskFocusPlanUpdate
from app.modules.tasks.models import CalendarEvent, Task, TaskChecklistItem, TaskDependency
from app.modules.tasks.schemas import TaskCreate
from app.modules.tasks.workflow_models import ApprovalDecision

MAX_NEXT_COMMITMENTS = 3
HTML_TAG_RE = re.compile(r"<[^>]+>")


def _actor_can_view(task: Task, actor: dict) -> bool:
    return task_service.can_view_task(
        task,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_is_superuser=actor["is_superuser"] or actor["role"] == "admin",
        organization_access=actor.get("organization_access"),
    )


def _actor_can_edit(task: Task, actor: dict) -> bool:
    """Focus can only transition work that the actor is allowed to execute."""
    return task_service._can_edit_task(  # noqa: SLF001 - shared task policy
        task,
        actor_id=actor["id"],
        actor_team_id=None,
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        organization_access=actor.get("organization_access"),
    )


async def _get_visible_task(
    db: AsyncSession,
    company_id: int,
    task_id: int,
    actor: dict,
) -> Optional[Task]:
    task = await task_service.get_task_by_id(db, task_id, company_id)
    if not task or not _actor_can_view(task, actor):
        return None
    return task


async def _get_or_create_plan(
    db: AsyncSession,
    company_id: int,
    user_id: str,
    local_date: date,
    timezone: str = "America/Sao_Paulo",
) -> DailyPlan:
    result = await db.execute(
        select(DailyPlan).where(
            DailyPlan.company_id == company_id,
            DailyPlan.user_id == user_id,
            DailyPlan.local_date == local_date,
        )
    )
    plan = result.scalar_one_or_none()
    if plan:
        return plan

    plan = DailyPlan(
        company_id=company_id,
        user_id=user_id,
        local_date=local_date,
        timezone=timezone,
    )
    db.add(plan)
    await db.flush()
    await db.refresh(plan)
    return plan


async def _active_session(
    db: AsyncSession,
    company_id: int,
    user_id: str,
) -> Optional[FocusSession]:
    result = await db.execute(
        select(FocusSession)
        .where(
            FocusSession.company_id == company_id,
            FocusSession.user_id == user_id,
            FocusSession.ended_at.is_(None),
        )
        .order_by(FocusSession.started_at.desc())
    )
    return result.scalars().first()


def _activity(
    company_id: int,
    task_id: int,
    actor_id: str,
    event_type: str,
    *,
    source_client: str = "web",
    reason: Optional[str] = None,
    from_status: Optional[str] = None,
    to_status: Optional[str] = None,
    payload: Optional[dict[str, Any]] = None,
) -> TaskActivity:
    return TaskActivity(
        company_id=company_id,
        task_id=task_id,
        actor_id=actor_id,
        event_type=event_type,
        source_client=source_client,
        reason=reason,
        from_status=from_status,
        to_status=to_status,
        payload=json.dumps(payload, ensure_ascii=False) if payload else None,
    )


def _item_response(item: DailyPlanItem, task: Task) -> dict:
    return {
        "id": item.id,
        "task_id": item.task_id,
        "position": item.position,
        "commitment_status": item.commitment_status,
        "source": item.source,
        "scheduled_start_at": item.scheduled_start_at,
        "scheduled_end_at": item.scheduled_end_at,
        "task": task_service.task_to_response(task),
    }


def _plain_text(value: Optional[str]) -> str:
    if not value:
        return ""
    return " ".join(html.unescape(HTML_TAG_RE.sub(" ", value)).split())


def _default_next_action(task: Task) -> Optional[str]:
    for subtask in task_service.deserialize_json_field(task.subtasks, []):
        if isinstance(subtask, dict) and not subtask.get("completed") and subtask.get("title"):
            return str(subtask["title"]).strip() or None
    return None


def _context_action(
    key: str,
    label: str,
    allowed: bool,
    reason: Optional[str] = None,
) -> dict[str, Any]:
    return {
        "key": key,
        "label": label,
        "allowed": bool(allowed),
        "reason": reason,
    }


def _context_risk(code: str, label: str, severity: str) -> dict[str, str]:
    return {"code": code, "label": label, "severity": severity}


def _context_subtasks(task: Task) -> list[dict[str, Any]]:
    """Return only the stable fields needed by clients and the copilot."""
    result: list[dict[str, Any]] = []
    for index, item in enumerate(task_service.deserialize_json_field(task.subtasks, [])):
        if not isinstance(item, dict) or not str(item.get("title") or "").strip():
            continue
        result.append({
            "id": str(item.get("id") or f"subtask-{index + 1}"),
            "title": " ".join(str(item["title"]).split()),
            "completed": bool(item.get("completed")),
        })
    return result[:50]


async def _context_checklist(
    db: AsyncSession,
    company_id: int,
    task: Task,
) -> list[dict[str, Any]]:
    """Prefer normalized criteria and gracefully project legacy subtasks."""
    await task_service.ensure_task_criteria_normalized(db, company_id, task)

    items: list[TaskChecklistItem] = []
    try:
        result = await db.execute(
            select(TaskChecklistItem)
            .where(
                TaskChecklistItem.company_id == company_id,
                TaskChecklistItem.task_id == task.id,
            )
            .order_by(TaskChecklistItem.position, TaskChecklistItem.id)
        )
        items = list(result.scalars().all())
    except OperationalError as exc:
        if "task_checklist_items" not in str(exc).lower():
            raise
    if items:
        return [
            {
                "id": item.id,
                "title": item.title,
                "position": item.position,
                "required": item.required,
                "completed": item.completed,
                "completed_by": item.completed_by,
                "completed_at": item.completed_at,
            }
            for item in items[:100]
        ]
    return [
        {
            "id": None,
            "title": item["title"],
            "position": index,
            "required": True,
            "completed": item["completed"],
            "completed_by": None,
            "completed_at": None,
        }
        for index, item in enumerate(_context_subtasks(task))
    ][:100]


async def _context_dependencies(
    db: AsyncSession,
    company_id: int,
    task_id: int,
    actor: dict,
) -> list[dict[str, Any]]:
    """Return only persisted prerequisites and their current satisfaction."""

    pairs: list[tuple[TaskDependency, Task]] = []
    try:
        pairs = await task_service.get_task_dependencies(db, company_id, task_id) or []
    except OperationalError as exc:
        if "task_dependencies" not in str(exc).lower():
            raise
    return [
        {
            "id": dependency.id,
            "task_id": dependency.task_id,
            "depends_on_task_id": dependency.depends_on_task_id,
            "dependency_type": dependency.dependency_type,
            "title": prerequisite.title,
            "status": prerequisite.status,
            "is_satisfied": prerequisite.status == "done",
        }
        for dependency, prerequisite in pairs
        if _actor_can_view(prerequisite, actor)
    ]


def _checklist_next_action(checklist: list[dict[str, Any]]) -> Optional[str]:
    for item in checklist:
        if item.get("required", True) and not item.get("completed") and item.get("title"):
            return str(item["title"])
    return None


async def _assert_completion_ready(
    db: AsyncSession,
    company_id: int,
    task_id: int,
) -> None:
    """Keep focus completion on the canonical task service gate."""

    await task_service.assert_task_completion_ready(db, company_id, task_id)


def _context_assignees(task: Task) -> list[dict[str, Any]]:
    """Normalize assignees without exposing arbitrary client JSON fields."""
    result: list[dict[str, Any]] = []
    for item in task_service.deserialize_json_field(task.assignees, []):
        if not isinstance(item, dict) or not item.get("id"):
            continue
        result.append({
            "id": str(item["id"]),
            "name": " ".join(str(item.get("name") or "Usuário").split()),
            "avatar": item.get("avatar"),
            "role": item.get("role"),
        })
    return result[:25]


async def _context_responsibility(
    db: AsyncSession,
    company_id: int,
    task: Task,
) -> Optional[dict[str, Any]]:
    """Return the human-readable responsibility linked to a task."""

    if task.responsibility_id is None:
        return None
    result = await db.execute(
        select(OperationalResponsibility).where(
            OperationalResponsibility.id == task.responsibility_id,
            OperationalResponsibility.company_id == company_id,
        )
    )
    responsibility = result.scalar_one_or_none()
    if responsibility is None:
        return None
    return {
        "id": responsibility.id,
        "name": responsibility.name,
        "description": responsibility.description,
        "team_id": responsibility.team_id,
        "function_id": responsibility.function_id,
    }


def _context_next_action(task: Task, focus_plan: Optional[TaskFocusPlan]) -> Optional[str]:
    if focus_plan and focus_plan.next_action:
        return focus_plan.next_action
    subtask = _default_next_action(task)
    if subtask:
        return subtask
    if task.status == "blocked":
        return "Remover o bloqueio ou registrar o impedimento."
    if task.status == "todo":
        return "Iniciar a execução da tarefa."
    if task.status == "in_progress":
        return "Atualizar o progresso ou concluir a entrega."
    if task.approval_state == "pending":
        return "Aguardar a decisão da supervisão."
    if task.approval_state == "changes_requested":
        return "Aplicar os ajustes solicitados e reenviar para revisão."
    if task.status == "done":
        return "Revisar a entrega e registrar evidência, se necessário."
    return None


def _context_risks(task: Task, *, now: datetime) -> list[dict[str, str]]:
    risks: list[dict[str, str]] = []
    assignees = _context_assignees(task)
    if not task.owner_id and not assignees:
        risks.append(_context_risk("unassigned", "Sem responsável definido", "warning"))
    if task.status == "blocked":
        risks.append(_context_risk("blocked", "Tarefa bloqueada", "critical"))
    if task.approval_state == "changes_requested":
        risks.append(_context_risk("changes_requested", "Aguardando correções", "warning"))
    if task.due_date and task.status not in {"done", "canceled"}:
        if task.due_date < now.date():
            risks.append(_context_risk("overdue", "Prazo vencido", "critical"))
        elif task.due_date <= now.date() + timedelta(days=2):
            risks.append(_context_risk("due_soon", "Prazo próximo", "warning"))
    if (
        task.updated_at
        and task.status not in {"done", "canceled"}
        and task.updated_at < now - timedelta(days=3)
    ):
        risks.append(_context_risk("stale", "Sem atualização há mais de 3 dias", "info"))
    return risks


def _focus_plan_response(plan: TaskFocusPlan, checklist: Optional[list[dict[str, Any]]] = None) -> dict:
    if checklist is not None:
        completion_criteria = [
            {
                "id": str(item.get("id") or f"crit-{idx + 1}"),
                "title": item.get("title", ""),
                "completed": bool(item.get("completed", False)),
                "required": bool(item.get("required", True)),
            }
            for idx, item in enumerate(checklist)
        ]
    else:
        completion_criteria = task_service.deserialize_json_field(plan.completion_criteria, [])

    return {
        "id": plan.id,
        "task_id": plan.task_id,
        "objective": plan.objective,
        "next_action": plan.next_action,
        "completion_criteria": completion_criteria,
        "evidence": task_service.deserialize_json_field(plan.evidence, []),
        "source": plan.source,
        "version": plan.version,
        "created_by": plan.created_by,
        "updated_by": plan.updated_by,
        "created_at": plan.created_at,
        "updated_at": plan.updated_at,
    }


async def _sync_focus_criteria_to_checklist(
    db: AsyncSession,
    company_id: int,
    task_id: int,
    actor_id: str,
    raw_criteria: list,
    source: str = "manual",
) -> None:
    """Synchronize criteria into canonical TaskChecklistItem rows."""
    try:
        existing_result = await db.execute(
            select(TaskChecklistItem)
            .where(
                TaskChecklistItem.company_id == company_id,
                TaskChecklistItem.task_id == task_id,
            )
            .order_by(TaskChecklistItem.position, TaskChecklistItem.id)
        )
        existing_items = list(existing_result.scalars().all())
    except OperationalError:
        return

    now = utcnow()
    existing_by_id = {item.id: item for item in existing_items if item.id is not None}
    existing_by_title = {item.title.strip().casefold(): item for item in existing_items}
    matched_ids = set()

    for index, raw_item in enumerate(raw_criteria):
        item_data = raw_item.model_dump() if hasattr(raw_item, "model_dump") else raw_item
        if not isinstance(item_data, dict):
            continue
        title = " ".join(str(item_data.get("title") or "").split())
        if not title:
            continue
        required = bool(item_data.get("required", True))
        completed = bool(item_data.get("completed", False))

        raw_id = item_data.get("id")
        matched: Optional[TaskChecklistItem] = None
        if raw_id is not None:
            try:
                int_id = int(raw_id)
                if int_id in existing_by_id:
                    matched = existing_by_id[int_id]
            except (ValueError, TypeError):
                pass

        if not matched and title.casefold() in existing_by_title:
            matched = existing_by_title[title.casefold()]

        if matched:
            matched.title = title
            # Procedural requirements cannot be demoted to optional by sync
            matched.required = bool(matched.required or required)
            matched.position = index
            if completed and not matched.completed:
                matched.completed = True
                matched.completed_by = item_data.get("completed_by") or (actor_id if source != "migration" else None)
                matched.completed_at = now
            elif not completed and matched.completed:
                matched.completed = False
                matched.completed_by = None
                matched.completed_at = None
            matched.updated_at = now
            matched_ids.add(matched.id)
        else:
            historical_by = item_data.get("completed_by") or (actor_id if (completed and source != "migration") else None)
            historical_at = None
            if item_data.get("completed_at"):
                try:
                    historical_at = datetime.fromisoformat(str(item_data["completed_at"]))
                except (ValueError, TypeError):
                    historical_at = None
            if completed and not historical_at:
                historical_at = now

            new_item = TaskChecklistItem(
                company_id=company_id,
                task_id=task_id,
                title=title,
                position=index,
                required=required,
                completed=completed,
                completed_by=historical_by,
                completed_at=historical_at,
                created_at=now,
                updated_at=now,
            )
            db.add(new_item)
            await db.flush()
            matched_ids.add(new_item.id)

    # Protect required procedural criteria from silent removal
    if source != "ai" and source != "migration":
        for item in existing_items:
            if item.id not in matched_ids:
                if not item.required:
                    await db.delete(item)

    await db.flush()


async def _get_focus_plan(
    db: AsyncSession,
    company_id: int,
    task_id: int,
) -> Optional[TaskFocusPlan]:
    result = await db.execute(
        select(TaskFocusPlan).where(
            TaskFocusPlan.company_id == company_id,
            TaskFocusPlan.task_id == task_id,
        )
    )
    return result.scalar_one_or_none()


async def _ensure_focus_plan(
    db: AsyncSession,
    company_id: int,
    actor_id: str,
    task: Task,
) -> TaskFocusPlan:
    plan = await _get_focus_plan(db, company_id, task.id)
    if plan:
        return plan

    plan = TaskFocusPlan(
        company_id=company_id,
        task_id=task.id,
        objective=_plain_text(task.description) or task.title,
        next_action=_default_next_action(task),
        created_by=actor_id,
        updated_by=actor_id,
    )
    db.add(plan)
    await db.flush()
    await db.refresh(plan)
    return plan


async def get_task_focus_plan(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
) -> dict:
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    plan = await _ensure_focus_plan(db, company_id, actor["id"], task)
    checklist = await _context_checklist(db, company_id, task)
    if not checklist and plan.completion_criteria and plan.completion_criteria != "[]":
        legacy = task_service.deserialize_json_field(plan.completion_criteria, [])
        if legacy:
            await _sync_focus_criteria_to_checklist(
                db, company_id, task_id, actor["id"], legacy, source="migration"
            )
            checklist = await _context_checklist(db, company_id, task)
    return _focus_plan_response(plan, checklist=checklist)


async def update_task_focus_plan(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
    payload: TaskFocusPlanUpdate,
) -> dict:
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    if not _actor_can_edit(task, actor):
        raise PermissionError("Você não pode alterar o plano desta tarefa.")

    plan = await _ensure_focus_plan(db, company_id, actor["id"], task)
    changes = payload.model_dump(exclude_unset=True, mode="json")
    if "objective" in changes:
        objective = " ".join(str(changes["objective"] or "").split())
        if not objective:
            raise ValueError("O resultado esperado é obrigatório.")
        plan.objective = objective
    if "next_action" in changes:
        plan.next_action = " ".join(str(changes["next_action"] or "").split()) or None
    if "completion_criteria" in changes:
        raw_list = [
            criterion.model_dump() if hasattr(criterion, "model_dump") else criterion
            for criterion in (changes["completion_criteria"] or [])
        ]
        plan.completion_criteria = task_service.serialize_json_field(raw_list) or "[]"
        await _sync_focus_criteria_to_checklist(
            db, company_id, task_id, actor["id"], raw_list, source=changes.get("source") or plan.source
        )
    if "evidence" in changes:
        plan.evidence = task_service.serialize_json_field([
            item.model_dump(mode="json") if hasattr(item, "model_dump") else item
            for item in (changes["evidence"] or [])
        ]) or "[]"
    if changes.get("source"):
        plan.source = changes["source"]

    plan.version += 1
    plan.updated_by = actor["id"]
    plan.updated_at = utcnow()
    db.add(_activity(
        company_id,
        task_id,
        actor["id"],
        "focus_plan_updated",
        payload={
            "version": plan.version,
            "criteria_count": len(task_service.deserialize_json_field(plan.completion_criteria, [])),
            "evidence_count": len(task_service.deserialize_json_field(plan.evidence, [])),
            "source": plan.source,
        },
    ))
    await db.flush()
    await db.refresh(plan)
    checklist = await _context_checklist(db, company_id, task)
    return _focus_plan_response(plan, checklist=checklist)



async def get_focus_state(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    local_date: date,
) -> dict:
    """Return the complete state needed by the web view or widget."""
    plan = await _get_or_create_plan(db, company_id, actor["id"], local_date)
    item_result = await db.execute(
        select(DailyPlanItem)
        .where(DailyPlanItem.daily_plan_id == plan.id)
        .order_by(DailyPlanItem.position, DailyPlanItem.created_at)
    )
    plan_items = []
    completed_items = []
    for item in item_result.scalars().all():
        task = await _get_visible_task(db, company_id, item.task_id, actor)
        if not task:
            continue
        if item.commitment_status == "completed":
            completed_items.append(_item_response(item, task))
        elif item.commitment_status not in {"blocked", "displaced"}:
            plan_items.append(_item_response(item, task))

    blocked_result = await db.execute(
        select(Task)
        .where(Task.company_id == company_id, Task.status == "blocked")
        .order_by(Task.due_date, Task.updated_at.desc())
    )
    blocked_tasks = [
        task_service.task_to_response(task)
        for task in blocked_result.scalars().all()
        if _actor_can_view(task, actor)
    ]

    active = await _active_session(db, company_id, actor["id"])
    active_response = None
    if active:
        active_task = await _get_visible_task(db, company_id, active.task_id, actor)
        if active_task:
            focus_plan = await _ensure_focus_plan(db, company_id, actor["id"], active_task)
            active_checklist = await _context_checklist(db, company_id, active_task)
            active_response = {
                "id": active.id,
                "task_id": active.task_id,
                "started_at": active.started_at,
                "elapsed_seconds": max(0, int((utcnow() - active.started_at).total_seconds())),
                "source_client": active.source_client,
                "task": task_service.task_to_response(active_task),
                "focus_plan": _focus_plan_response(focus_plan, checklist=active_checklist),
            }

    return {
        "date": local_date,
        "timezone": plan.timezone,
        "plan_id": plan.id,
        "active_session": active_response,
        "next_items": plan_items,
        "completed_items": completed_items,
        "blocked_items": blocked_tasks,
        "server_time": utcnow(),
    }


async def get_plan_candidates(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    local_date: date,
) -> list[Task]:
    """Return visible, actionable work that can be committed to Meu dia."""
    plan = await _get_or_create_plan(db, company_id, actor["id"], local_date)
    item_result = await db.execute(
        select(DailyPlanItem.task_id).where(
            DailyPlanItem.daily_plan_id == plan.id,
            DailyPlanItem.commitment_status.in_(["queued", "active"]),
        )
    )
    committed_ids = set(item_result.scalars().all())
    tasks = await task_service.get_tasks(
        db,
        company_id=company_id,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        owner_id=actor["id"],
        actor_is_superuser=actor["is_superuser"] or actor["role"] == "admin",
        organization_access=actor.get("organization_access"),
    )
    priority_order = {"urgent": 0, "high": 1, "medium": 2, "low": 3}
    return sorted(
        (
            task for task in tasks
            if task.id not in committed_ids
            and task.status not in {"done", "canceled", "blocked"}
            and _actor_can_edit(task, actor)
        ),
        key=lambda task: (
            priority_order.get(task.priority, 9),
            task.due_date is None,
            task.due_date or date.max,
            task.created_at,
        ),
    )[:30]


async def remove_plan_item(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    local_date: date,
    task_id: int,
) -> dict:
    """Remove a commitment without deleting the underlying task."""
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    if not _actor_can_edit(task, actor):
        raise PermissionError("Você não pode remover esta tarefa do Meu dia.")
    plan = await _get_or_create_plan(db, company_id, actor["id"], local_date)
    result = await db.execute(
        select(DailyPlanItem).where(
            DailyPlanItem.daily_plan_id == plan.id,
            DailyPlanItem.task_id == task_id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise LookupError("Esta tarefa não está no Meu dia.")
    if item.commitment_status == "active":
        raise ValueError("Pause o foco antes de remover este compromisso.")
    await db.delete(item)
    plan.updated_at = utcnow()
    await db.flush()
    return await get_focus_state(db, company_id, actor, local_date)


async def update_plan_item_schedule(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    local_date: date,
    task_id: int,
    scheduled_start_at: Optional[datetime],
    scheduled_end_at: Optional[datetime],
) -> dict:
    """Set or clear the execution block for an existing daily commitment."""
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    if not _actor_can_edit(task, actor):
        raise PermissionError("Você não pode agendar esta tarefa.")

    plan = await _get_or_create_plan(db, company_id, actor["id"], local_date)
    result = await db.execute(
        select(DailyPlanItem).where(
            DailyPlanItem.daily_plan_id == plan.id,
            DailyPlanItem.task_id == task_id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise LookupError("Esta tarefa não está no Meu dia.")
    item.scheduled_start_at = scheduled_start_at
    item.scheduled_end_at = scheduled_end_at
    item.updated_at = utcnow()
    plan.updated_at = utcnow()
    db.add(_activity(
        company_id,
        task_id,
        actor["id"],
        "daily_plan_schedule_updated",
        payload={
            "scheduled_start_at": scheduled_start_at.isoformat() if scheduled_start_at else None,
            "scheduled_end_at": scheduled_end_at.isoformat() if scheduled_end_at else None,
        },
    ))
    await db.flush()
    return await get_focus_state(db, company_id, actor, local_date)


async def quick_capture_task(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    payload,
) -> dict:
    """Create a private task and add it to the selected daily plan atomically."""
    task = await task_service.create_task(
        db,
        company_id,
        TaskCreate(
            title=payload.title.strip(),
            description=payload.description,
            status="todo",
            priority=payload.priority,
            due_date=payload.due_date,
            visibility_scope="personal",
            owner_id=actor["id"],
        ),
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        organization_access=actor.get("organization_access"),
    )
    plan_date = payload.local_date or utcnow().date()
    await add_plan_item(
        db,
        company_id,
        actor,
        plan_date,
        task.id,
        payload.position,
    )
    return await get_focus_state(db, company_id, actor, plan_date)


async def add_plan_item(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    local_date: date,
    task_id: int,
    position: int = 0,
    scheduled_start_at: Optional[datetime] = None,
    scheduled_end_at: Optional[datetime] = None,
) -> dict:
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    if not _actor_can_edit(task, actor):
        raise PermissionError("Você não pode planejar esta tarefa.")
    if task.status in {"done", "canceled", "blocked"}:
        raise ValueError("Não é possível planejar uma tarefa encerrada ou bloqueada.")

    plan = await _get_or_create_plan(db, company_id, actor["id"], local_date)
    result = await db.execute(
        select(DailyPlanItem).where(
            DailyPlanItem.daily_plan_id == plan.id,
            DailyPlanItem.task_id == task_id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        count_result = await db.execute(
            select(DailyPlanItem.id).where(
                DailyPlanItem.daily_plan_id == plan.id,
                DailyPlanItem.commitment_status.in_(["queued", "active"]),
            )
        )
        if len(count_result.scalars().all()) >= MAX_NEXT_COMMITMENTS:
            raise ValueError("Meu dia aceita no máximo três próximos compromissos.")
        item = DailyPlanItem(
            daily_plan_id=plan.id,
            task_id=task_id,
            position=position,
            source="manual",
            scheduled_start_at=scheduled_start_at,
            scheduled_end_at=scheduled_end_at,
        )
        db.add(item)
    else:
        item.position = position
        item.scheduled_start_at = scheduled_start_at
        item.scheduled_end_at = scheduled_end_at
        if item.commitment_status == "displaced":
            item.commitment_status = "queued"
        item.updated_at = utcnow()
    plan.updated_at = utcnow()
    await db.flush()
    await db.refresh(item)
    return _item_response(item, task)


async def reorder_plan(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    local_date: date,
    task_ids: list[int],
) -> dict:
    if len(task_ids) > MAX_NEXT_COMMITMENTS or len(set(task_ids)) != len(task_ids):
        raise ValueError("Meu dia aceita no máximo três compromissos diferentes.")
    plan = await _get_or_create_plan(db, company_id, actor["id"], local_date)
    existing_result = await db.execute(
        select(DailyPlanItem).where(DailyPlanItem.daily_plan_id == plan.id)
    )
    requested_ids = set(task_ids)
    for existing_item in existing_result.scalars().all():
        if existing_item.task_id not in requested_ids and existing_item.commitment_status == "queued":
            existing_item.commitment_status = "displaced"
            existing_item.updated_at = utcnow()
    for position, task_id in enumerate(task_ids):
        task = await _get_visible_task(db, company_id, task_id, actor)
        if not task or task.status in {"done", "canceled", "blocked"}:
            raise LookupError("Uma das tarefas não está disponível para este usuário.")
        result = await db.execute(
            select(DailyPlanItem).where(
                DailyPlanItem.daily_plan_id == plan.id,
                DailyPlanItem.task_id == task_id,
            )
        )
        item = result.scalar_one_or_none()
        if item is None:
            db.add(DailyPlanItem(daily_plan_id=plan.id, task_id=task_id, position=position))
        else:
            item.position = position
            if item.commitment_status == "displaced":
                item.commitment_status = "queued"
            item.updated_at = utcnow()
    plan.updated_at = utcnow()
    await db.flush()
    return await get_focus_state(db, company_id, actor, local_date)


async def start_focus(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
    source_client: str = "web",
    local_date: Optional[date] = None,
) -> dict:
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    if not _actor_can_edit(task, actor):
        raise PermissionError("Você não pode executar esta tarefa.")
    if task.status in {"done", "canceled", "blocked"}:
        raise ValueError("Não é possível iniciar foco em uma tarefa encerrada ou bloqueada.")

    now = utcnow()
    plan_date = local_date or now.date()
    active = await _active_session(db, company_id, actor["id"])
    if active and active.task_id == task_id:
        return await get_focus_state(db, company_id, actor, plan_date)
    if active:
        active.ended_at = now
        active.end_reason = "switched"
        active.updated_at = now
        elapsed_seconds = max(0, int((now - active.started_at).total_seconds()))
        db.add(_activity(
            company_id,
            active.task_id,
            actor["id"],
            "focus_interrupted",
            source_client=active.source_client,
            reason="interrupted_by_new_focus",
            payload={
                "from_task_id": active.task_id,
                "to_task_id": task_id,
                "elapsed_seconds": elapsed_seconds,
            },
        ))

    plan = await _get_or_create_plan(db, company_id, actor["id"], plan_date)
    active_items_result = await db.execute(
        select(DailyPlanItem).where(
            DailyPlanItem.daily_plan_id == plan.id,
            DailyPlanItem.commitment_status == "active",
        )
    )
    for item in active_items_result.scalars().all():
        item.commitment_status = "queued"
        item.updated_at = now

    item_result = await db.execute(
        select(DailyPlanItem).where(
            DailyPlanItem.daily_plan_id == plan.id,
            DailyPlanItem.task_id == task_id,
        )
    )
    item = item_result.scalar_one_or_none()
    if item is None or item.commitment_status not in {"queued", "active"}:
        count_result = await db.execute(
            select(DailyPlanItem.id).where(
                DailyPlanItem.daily_plan_id == plan.id,
                DailyPlanItem.commitment_status.in_(["queued", "active"]),
            )
        )
        if len(count_result.scalars().all()) >= MAX_NEXT_COMMITMENTS:
            raise ValueError("Meu dia aceita no máximo três próximos compromissos.")
    if item is None:
        item = DailyPlanItem(
            daily_plan_id=plan.id,
            task_id=task_id,
            position=0,
            source="focus",
            commitment_status="active",
        )
        db.add(item)
    else:
        item.commitment_status = "active"
        item.source = "focus"
        item.updated_at = now

    old_status = task.status
    if task.status in {"todo", "planned", "inbox"}:
        task_service.validate_task_transition(task.status, "in_progress")
        task.status = "in_progress"
        task.updated_at = now
        task.version += 1
    session = FocusSession(
        company_id=company_id,
        user_id=actor["id"],
        task_id=task_id,
        started_at=now,
        source_client=source_client,
    )
    db.add(session)
    db.add(_activity(
        company_id,
        task_id,
        actor["id"],
        "focus_started",
        source_client=source_client,
        from_status=old_status,
        to_status=task.status,
    ))
    await db.flush()
    return await get_focus_state(db, company_id, actor, plan_date)


async def pause_focus(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    reason: str = "paused",
    local_date: Optional[date] = None,
    source_client: str = "web",
) -> dict:
    active = await _active_session(db, company_id, actor["id"])
    if not active:
        raise LookupError("Não há sessão de foco ativa.")
    now = utcnow()
    active.ended_at = now
    active.end_reason = reason
    active.updated_at = now
    plan_date = local_date or now.date()
    plan = await _get_or_create_plan(db, company_id, actor["id"], plan_date)
    result = await db.execute(
        select(DailyPlanItem).where(
            DailyPlanItem.daily_plan_id == plan.id,
            DailyPlanItem.task_id == active.task_id,
            DailyPlanItem.commitment_status == "active",
        )
    )
    item = result.scalar_one_or_none()
    if item:
        item.commitment_status = "queued"
        item.updated_at = now
    db.add(_activity(
        company_id,
        active.task_id,
        actor["id"],
        "focus_paused",
        source_client=source_client,
        reason=reason,
    ))
    await db.flush()
    return await get_focus_state(db, company_id, actor, plan_date)


async def complete_focus(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
    local_date: Optional[date] = None,
    source_client: str = "web",
) -> dict:
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    if not _actor_can_edit(task, actor):
        raise PermissionError("Você não pode concluir esta tarefa.")
    if task.status == "blocked":
        raise ValueError("Desbloqueie a tarefa antes de concluí-la.")
    await _assert_completion_ready(db, company_id, task_id)
    now = utcnow()
    old_status = task.status
    task_service.validate_task_transition(old_status, "done")
    task.status = "done"
    task.completed_at = now
    task.updated_at = now
    task.version += 1

    active = await _active_session(db, company_id, actor["id"])
    if active and active.task_id == task_id:
        active.ended_at = now
        active.end_reason = "completed"
        active.updated_at = now
    plan_date = local_date or now.date()
    plan = await _get_or_create_plan(db, company_id, actor["id"], plan_date)
    result = await db.execute(
        select(DailyPlanItem).where(
            DailyPlanItem.daily_plan_id == plan.id,
            DailyPlanItem.task_id == task_id,
        )
    )
    item = result.scalar_one_or_none()
    if item:
        item.commitment_status = "completed"
        item.updated_at = now
    db.add(_activity(
        company_id,
        task_id,
        actor["id"],
        "task_completed",
        source_client=source_client,
        from_status=old_status,
        to_status="done",
    ))
    await db.flush()
    return await get_focus_state(db, company_id, actor, plan_date)


async def block_task(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
    reason: str,
    source_client: str = "web",
) -> Task:
    """Block a task and close every active focus interval for that task."""
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    if not _actor_can_edit(task, actor):
        raise PermissionError("Você não pode bloquear esta tarefa.")
    if task.status == "blocked":
        return task
    if task.status in {"done", "canceled"}:
        raise ValueError("Não é possível bloquear uma tarefa encerrada.")

    now = utcnow()
    old_status = task.status
    task_service.validate_task_transition(old_status, "blocked")
    task.status = "blocked"
    task.blocked_from_status = old_status
    task.blocked_at = now
    task.blocked_by = actor["id"]
    task.blocked_reason = " ".join(reason.strip().split()) or None
    task.updated_at = now
    task.version += 1

    sessions_result = await db.execute(
        select(FocusSession).where(
            FocusSession.company_id == company_id,
            FocusSession.task_id == task_id,
            FocusSession.ended_at.is_(None),
        )
    )
    for session in sessions_result.scalars().all():
        session.ended_at = now
        session.end_reason = "blocked"
        session.updated_at = now
        db.add(_activity(
            company_id,
            task_id,
            session.user_id,
            "focus_ended_blocked",
            source_client=session.source_client,
            reason=reason,
            payload={"blocked_by": actor["id"]},
        ))

    items_result = await db.execute(
        select(DailyPlanItem)
        .join(DailyPlan, DailyPlan.id == DailyPlanItem.daily_plan_id)
        .where(
            DailyPlan.company_id == company_id,
            DailyPlanItem.task_id == task_id,
            DailyPlanItem.commitment_status.in_(["queued", "active"]),
        )
    )
    for item in items_result.scalars().all():
        item.commitment_status = "blocked"
        item.updated_at = now

    db.add(_activity(
        company_id,
        task_id,
        actor["id"],
        "task_blocked",
        source_client=source_client,
        reason=reason,
        from_status=old_status,
        to_status="blocked",
    ))
    await db.flush()
    await db.refresh(task)
    return task


async def unblock_task(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
    reason: str = "Desbloqueio registrado",
) -> Task:
    """Return a blocked task to the normal queue without starting focus."""
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    if not _actor_can_edit(task, actor):
        raise PermissionError("Você não pode desbloquear esta tarefa.")
    if task.status != "blocked":
        return task

    now = utcnow()
    restored_status = task.blocked_from_status or "todo"
    if restored_status == "blocked" or restored_status not in task_service.TASK_STATUSES:
        restored_status = "todo"
    task_service.validate_task_transition("blocked", restored_status)
    task.status = restored_status
    task.blocked_from_status = None
    task.blocked_at = None
    task.blocked_by = None
    task.blocked_reason = None
    task.updated_at = now
    task.version += 1
    items_result = await db.execute(
        select(DailyPlanItem)
        .join(DailyPlan, DailyPlan.id == DailyPlanItem.daily_plan_id)
        .where(
            DailyPlan.company_id == company_id,
            DailyPlanItem.task_id == task_id,
            DailyPlanItem.commitment_status == "blocked",
        )
    )
    for item in items_result.scalars().all():
        item.commitment_status = "queued"
        item.updated_at = now

    db.add(_activity(
        company_id,
        task_id,
        actor["id"],
        "task_unblocked",
        reason=reason,
        from_status="blocked",
        to_status=restored_status,
    ))
    await db.flush()
    await db.refresh(task)
    return task


async def get_task_activity(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
    limit: int = 50,
) -> list[dict]:
    """Read an auditable task history without exposing another scope."""
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")

    result = await db.execute(
        select(TaskActivity)
        .where(
            TaskActivity.company_id == company_id,
            TaskActivity.task_id == task_id,
        )
        .order_by(TaskActivity.created_at.desc(), TaskActivity.id.desc())
        .limit(max(1, min(limit, 100)))
    )
    activities = []
    for activity in result.scalars().all():
        payload = None
        if activity.payload:
            try:
                decoded = json.loads(activity.payload)
                payload = decoded if isinstance(decoded, dict) else {"value": decoded}
            except (json.JSONDecodeError, TypeError):
                payload = {"raw": activity.payload}
        activities.append({
            "id": activity.id,
            "task_id": activity.task_id,
            "actor_id": activity.actor_id,
            "event_type": activity.event_type,
            "source_client": activity.source_client,
            "reason": activity.reason,
            "from_status": activity.from_status,
            "to_status": activity.to_status,
            "payload": payload,
            "created_at": activity.created_at,
        })
    return activities


async def _context_approval(db: AsyncSession, task: Task) -> dict:
    """Build the normalized approval projection for the task context."""
    request = await task_service._get_approval_request(db, task)  # noqa: SLF001 - shared context projection
    result = await db.execute(
        select(ApprovalDecision)
        .where(
            ApprovalDecision.company_id == task.company_id,
            ApprovalDecision.task_id == task.id,
        )
        .order_by(ApprovalDecision.created_at.desc(), ApprovalDecision.id.desc())
        .limit(10)
    )
    decisions = [
        {
            "id": decision.id,
            "request_id": decision.request_id,
            "decision": decision.decision,
            "decided_by": decision.decided_by,
            "reason": decision.reason,
            "evaluated_task_version": decision.evaluated_task_version,
            "created_at": decision.created_at,
        }
        for decision in result.scalars().all()
    ]
    return {
        "state": task.approval_state,
        "request_id": request.id if request else None,
        "requested_by": request.requested_by if request else task.approval_requested_by,
        "requested_at": request.requested_at if request else task.approval_requested_at,
        "submitted_task_version": request.submitted_task_version if request else None,
        "latest_decision": decisions[0] if decisions else None,
        "decisions": decisions,
    }


async def get_task_context(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
) -> dict[str, Any]:
    """Build the compact deterministic context shared by every client.

    This endpoint intentionally reads persisted state only. It does not call
    an LLM, infer permissions from labels, or invent dependencies that are
    not persisted in the task database.
    """
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")

    now = utcnow()
    plan = await _get_focus_plan(db, company_id, task_id)
    subtasks = _context_subtasks(task)
    checklist = await _context_checklist(db, company_id, task)
    dependencies = await _context_dependencies(db, company_id, task_id, actor)
    assignees = _context_assignees(task)
    responsibility = await _context_responsibility(db, company_id, task)
    approval = await _context_approval(db, task)
    can_edit = _actor_can_edit(task, actor)
    can_approve = task_service._can_approve_task(  # noqa: SLF001 - shared task policy
        task,
        actor_id=actor["id"],
        actor_role=actor["role"],
        organization_access=actor.get("organization_access"),
    )
    can_supervise = task_service._can_supervise_task(  # noqa: SLF001 - shared task policy
        task,
        actor_id=actor["id"],
        actor_role=actor["role"],
        organization_access=actor.get("organization_access"),
    )
    terminal = task.status in {"done", "canceled"}
    self_approval = approval.get("requested_by") == actor["id"]
    can_approve = can_approve and not self_approval

    missing_context: list[str] = []
    if not task.team_id:
        missing_context.append("team")
    if not responsibility:
        missing_context.append("responsibility")
    if not task.owner_id and not assignees:
        missing_context.append("responsible")
    if not task.due_date:
        missing_context.append("due_date")
    if not plan:
        missing_context.append("focus_plan")
    if not checklist:
        missing_context.append("checklist")
    if any(not item.get("completed") for item in checklist if item.get("required", True)):
        missing_context.append("incomplete_checklist")
    if any(
        not item.get("is_satisfied")
        for item in dependencies
        if item.get("dependency_type") == "blocks"
    ):
        missing_context.append("dependencies")

    risks = _context_risks(task, now=now)
    if any(not item.get("completed") for item in checklist if item.get("required", True)):
        risks.append(_context_risk("incomplete_checklist", "Checklist obrigatório pendente", "warning"))
    if any(
        not item.get("is_satisfied")
        for item in dependencies
        if item.get("dependency_type") == "blocks"
    ):
        risks.append(_context_risk("blocked_by_dependency", "Aguardando tarefa predecessora", "critical"))

    next_actions = [
        _context_action(
            "start_focus",
            "Iniciar foco",
            can_edit and not terminal and task.status != "blocked",
            "A tarefa está bloqueada ou encerrada." if terminal or task.status == "blocked" else (
                None if can_edit else "Você não pode editar esta tarefa."
            ),
        ),
        _context_action(
            "edit_task",
            "Editar tarefa",
            can_edit,
            None if can_edit else "Você não pode editar esta tarefa.",
        ),
        _context_action(
            "submit_review",
            "Enviar para revisão",
            can_edit and task.approval_state not in {"pending", "approved"},
            "A tarefa já está aguardando ou possui uma aprovação ativa."
            if task.approval_state in {"pending", "approved"}
            else (None if can_edit else "Você não pode alterar esta tarefa."),
        ),
        _context_action(
            "assign_task",
            "Delegar tarefa",
            can_supervise,
            None if can_supervise else "Autoridade de supervisão necessária.",
        ),
        _context_action(
            "approve_review",
            "Aprovar revisão",
            can_approve and task.approval_state == "pending",
            "Não há revisão pendente." if task.approval_state != "pending" else (
                "A pessoa que enviou a entrega não pode aprová-la." if self_approval
                else (None if can_approve else "Autoridade de aprovação necessária.")
            ),
        ),
        _context_action(
            "block_task",
            "Bloquear tarefa",
            can_edit and not terminal and task.status != "blocked",
            "A tarefa está encerrada ou já bloqueada." if terminal or task.status == "blocked" else (
                None if can_edit else "Você não pode editar esta tarefa."
            ),
        ),
        _context_action(
            "unblock_task",
            "Desbloquear tarefa",
            can_edit and task.status == "blocked",
            "A tarefa não está bloqueada." if task.status != "blocked" else (
                None if can_edit else "Você não pode editar esta tarefa."
            ),
        ),
        _context_action(
            "reopen_review",
            "Reabrir entrega",
            can_approve and task.approval_state == "approved",
            "Somente uma entrega aprovada pode ser reaberta."
            if task.approval_state != "approved" else (
                None if can_approve else "Autoridade de aprovação necessária."
            ),
        ),
    ]

    return {
        "context_version": "3",
        "generated_at": now,
        "task": task_service.task_to_response(task),
        "task_version": task.version,
        "focus_plan": _focus_plan_response(plan, checklist=checklist) if plan else None,
        "next_action": _checklist_next_action(checklist) or _context_next_action(task, plan),
        "subtasks": subtasks,
        "checklist": checklist,
        "dependencies": dependencies,
        "assignees": assignees,
        "responsibility": responsibility,
        "approval": approval,
        "risks": risks,
        "missing_context": missing_context,
        "next_actions": next_actions,
        "allowed_actions": next_actions,
        "recent_activity": await get_task_activity(db, company_id, actor, task_id, limit=10),
    }


async def get_activity_feed(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    limit: int = 50,
    event_type: Optional[str] = None,
) -> list[dict]:
    """Return a company activity stream filtered by the actor's visibility."""
    statement = (
        select(TaskActivity, Task)
        .join(Task, Task.id == TaskActivity.task_id)
        .where(TaskActivity.company_id == company_id, Task.company_id == company_id)
        .order_by(TaskActivity.created_at.desc(), TaskActivity.id.desc())
        .limit(max(1, min(limit, 100)))
    )
    if event_type:
        statement = statement.where(TaskActivity.event_type == event_type)

    result = await db.execute(statement)
    activities = []
    for activity, task in result.all():
        if not _actor_can_view(task, actor):
            continue
        payload = None
        if activity.payload:
            try:
                decoded = json.loads(activity.payload)
                payload = decoded if isinstance(decoded, dict) else {"value": decoded}
            except (json.JSONDecodeError, TypeError):
                payload = {"raw": activity.payload}
        activities.append({
            "id": activity.id,
            "task_id": activity.task_id,
            "task_title": task.title,
            "actor_id": activity.actor_id,
            "event_type": activity.event_type,
            "source_client": activity.source_client,
            "reason": activity.reason,
            "from_status": activity.from_status,
            "to_status": activity.to_status,
            "payload": payload,
            "created_at": activity.created_at,
        })
    return activities


def _calendar_task_matches_scope(task: Task, actor: dict, scope: Optional[str], team_id: Optional[str]) -> bool:
    """Apply the same visibility vocabulary used by the task workspaces."""
    if team_id and task.team_id != team_id:
        return False
    if scope == "general" and task.visibility_scope != "general":
        return False
    if scope == "team" and task.visibility_scope != "team":
        return False
    if scope in {"personal", "private"} and task.visibility_scope not in {"personal", "private"}:
        return False
    return _actor_can_view(task, actor)


async def get_unified_calendar(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    start: date,
    end: date,
    scope: Optional[str] = None,
    team_id: Optional[str] = None,
) -> dict:
    """Return tasks and events as one authorization-aware calendar projection.

    Tasks remain all-day entries because their persisted dates have day
    precision. Events keep their time precision. Both sources are merged and
    sorted here so web and desktop clients cannot drift into different rules.
    """
    if end < start:
        raise ValueError("A data final deve ser igual ou posterior à data inicial.")
    if (end - start).days > 92:
        raise ValueError("O intervalo do calendário não pode exceder 93 dias.")

    entries: list[dict[str, Any]] = []
    range_start = datetime.combine(start, time.min)
    range_end_exclusive = datetime.combine(end + timedelta(days=1), time.min)

    event_result = await db.execute(
        select(CalendarEvent)
        .where(
            CalendarEvent.company_id == company_id,
            CalendarEvent.start_date < range_end_exclusive,
            CalendarEvent.end_date >= range_start,
        )
        .order_by(CalendarEvent.start_date, CalendarEvent.id)
    )
    for event in event_result.scalars().all():
        entries.append({
            "id": f"event:{event.id}",
            "source": "event",
            "kind": "event",
            "title": event.title,
            "description": event.description,
            "start_at": event.start_date,
            "end_at": event.end_date,
            "all_day": False,
            "event_id": event.id,
            "event_type": event.event_type,
            "color": event.color,
            "meet_url": getattr(event, "meet_url", None),
            "platform": getattr(event, "platform", None),
        })

    # A task can be anchored by either date. The predicate keeps the query
    # bounded while the final Python check handles malformed/reversed dates.
    task_window = or_(
        and_(
            Task.start_date.is_not(None),
            Task.start_date <= end,
            or_(Task.due_date.is_(None), Task.due_date >= start),
        ),
        and_(
            Task.start_date.is_(None),
            Task.due_date.is_not(None),
            Task.due_date >= start,
            Task.due_date <= end,
        ),
    )
    task_result = await db.execute(
        select(Task)
        .where(Task.company_id == company_id, task_window)
        .order_by(Task.start_date, Task.due_date, Task.id)
    )
    for task in task_result.scalars().all():
        if not _calendar_task_matches_scope(task, actor, scope, team_id):
            continue
        task_start = task.start_date or task.due_date
        task_end = task.due_date or task.start_date
        if task_start is None:
            continue
        if task_end is None or task_end < task_start:
            task_end = task_start
        if task_end < start or task_start > end:
            continue
        entries.append({
            "id": f"task:{task.id}",
            "source": "task",
            "kind": "deadline",
            "title": task.title,
            "description": task.description,
            "start_at": datetime.combine(task_start, time.min),
            "end_at": datetime.combine(task_end, time.min),
            "all_day": True,
            "task_id": task.id,
            "status": task.status,
            "priority": task.priority,
            "visibility_scope": task.visibility_scope,
        })

    # Planned execution blocks come from Meu dia. They are a projection of
    # the same task, not a duplicated CalendarEvent, and retain the exact
    # time window chosen by the user.
    planned_result = await db.execute(
        select(DailyPlanItem, DailyPlan, Task)
        .join(DailyPlan, DailyPlan.id == DailyPlanItem.daily_plan_id)
        .join(Task, Task.id == DailyPlanItem.task_id)
        .where(
            DailyPlan.company_id == company_id,
            DailyPlan.user_id == actor["id"],
            DailyPlan.local_date >= start,
            DailyPlan.local_date <= end,
            DailyPlanItem.commitment_status.in_(["queued", "active", "completed"]),
            DailyPlanItem.scheduled_start_at.is_not(None),
        )
        .order_by(DailyPlanItem.scheduled_start_at, DailyPlanItem.id)
    )
    for item, plan, task in planned_result.all():
        if not _calendar_task_matches_scope(task, actor, scope, team_id):
            continue
        if item.scheduled_start_at is None:
            continue
        scheduled_end = item.scheduled_end_at or (item.scheduled_start_at + timedelta(minutes=30))
        entries.append({
            "id": f"planned:{item.id}",
            "source": "task",
            "kind": "planned_block",
            "title": task.title,
            "description": task.description,
            "start_at": item.scheduled_start_at,
            "end_at": scheduled_end,
            "all_day": False,
            "task_id": task.id,
            "status": task.status,
            "priority": task.priority,
            "visibility_scope": task.visibility_scope,
        })

    kind_order = {"planned_block": 0, "event": 1, "deadline": 2}
    def _sort_key_dt(dt: Any) -> float:
        if isinstance(dt, datetime):
            if dt.tzinfo is not None:
                return dt.timestamp()
            return dt.replace(tzinfo=timezone.utc).timestamp()
        return 0.0

    entries.sort(key=lambda entry: (_sort_key_dt(entry.get("start_at")), kind_order.get(entry.get("kind"), 9), str(entry.get("id"))))
    return {"start": start, "end": end, "entries": entries}
