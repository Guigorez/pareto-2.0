"""Modular task service layer split from app.modules.tasks.service."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any, List, Optional

from sqlalchemy import func
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.organization.authorization import EffectiveAccess
from app.modules.tasks.focus_models import TaskActivity, TaskFocusPlan
from app.modules.tasks.models import (
    Task,
    TaskChecklistItem,
    TaskChecklistTemplate,
    TaskChecklistTemplateItem,
    TaskDependency,
)
from app.modules.tasks.schemas import (
    TaskChecklistItemCreate,
    TaskChecklistItemUpdate,
    TaskDependencyCreate,
)
from app.modules.tasks.workflow_models import ApprovalDecision, ApprovalRequest

logger = logging.getLogger(__name__)

from app.modules.tasks.services.common import (
    TaskVersionConflict,
    TaskWorkflowConflict,
    _approval_snapshot,
    _can_approve_task,
    _can_edit_task,
    _get_approval_request,
    can_view_task,
    deserialize_json_field,
    serialize_json_field,
)
from app.modules.tasks.services.queries import get_task_by_id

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
                        from app.modules.tasks import service as _tasks_service_facade
                        await _tasks_service_facade._record_autonomous_task_activity(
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
