from datetime import date
import uuid
from typing import Any

from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.audit.service import record_audit_event
from app.modules.bot_query.constants import MAX_LIST_ROWS
from app.modules.bot_query.services._common import _json_safe
from app.modules.tasks import service as tasks_service
from app.modules.tasks.focus_models import TaskActivity
from app.modules.tasks.models import Task
from app.modules.tasks.schemas import SubtaskSchema, TaskCreate, TaskUpdate, UserSchema
from app.modules.workflow.contracts import CaseCategory, CaseStatus, OperationalCaseContract
from app.modules.workflow.models import OperationalCase
from app.modules.workflow.service import WorkflowService

ACTIVE_CASE_STATUSES = (
    CaseStatus.OPEN.value,
    CaseStatus.IN_ANALYSIS.value,
    CaseStatus.ACTION_PROPOSED.value,
    CaseStatus.WAITING_EVIDENCE.value,
)
OPEN_OR_UPDATE_CASE_STATUSES = frozenset(ACTIVE_CASE_STATUSES)
CASE_SEVERITIES = frozenset({"LOW", "MEDIUM", "HIGH", "CRITICAL"})



def _serialize_task(task: Task) -> dict[str, Any]:
    data = tasks_service.task_to_response(task)
    data.update({
        "requires_evidence": bool(task.requires_evidence),
        "evidence_text": task.evidence_text,
        "evidence_url": task.evidence_url,
        "evidence_protocol": task.evidence_protocol,
        "evidence_registered_by": task.evidence_registered_by,
        "evidence_registered_at": task.evidence_registered_at,
    })
    return _json_safe(data)


def _serialize_case(case: OperationalCase) -> dict[str, Any]:
    return _json_safe({
        "id": case.id,
        "case_id": case.case_id,
        "company_id": case.company_id,
        "category": case.category,
        "cause_identifier": case.cause_identifier,
        "title": case.title,
        "description": case.description,
        "severity": case.severity,
        "status": case.status,
        "affected_entities": case.affected_entities or [],
        "assignee_user_id": case.assignee_user_id,
        "assignee_user_name": case.assignee_user_name,
        "task_id": case.task_id,
        "last_processed_version": case.last_processed_version,
        "resolution_evidence": case.resolution_evidence,
        "resolved_at": case.resolved_at,
        "resolved_by": case.resolved_by,
        "created_at": case.created_at,
        "updated_at": case.updated_at,
    })


async def _resolve_assignees(
    db: AsyncSession,
    *,
    company_id: int,
    assignee_ids: list[str],
    team_id: str | None = None,
) -> list[UserSchema]:
    clean_ids: list[str] = []
    for raw_id in assignee_ids:
        uid = str(raw_id).strip()
        if uid and uid not in clean_ids:
            clean_ids.append(uid)
    if not clean_ids:
        return []
    candidates = await tasks_service.get_task_assignees(db, company_id, team_id=team_id)
    by_id = {str(item["id"]): item for item in candidates}
    resolved: list[UserSchema] = []
    for uid in clean_ids:
        candidate = by_id.get(uid)
        if candidate is None:
            raise ValueError(f"Responsável inválido ou fora da empresa: {uid}")
        resolved.append(
            UserSchema(
                id=str(candidate["id"]),
                name=str(candidate["name"]),
                avatar=candidate.get("avatar"),
                role=candidate.get("role"),
            )
        )
    return resolved


def _can_actor_submit_new_task_for_review(actor: dict, task: Task) -> bool:
    org_access = actor.get("organization_access")
    if org_access is None:
        return True
    target_scope = (
        "own"
        if task.visibility_scope in {"personal", "private"}
        else ("team" if task.visibility_scope == "team" else "company")
    )
    return org_access.allows(
        "tasks.edit",
        target_scope=target_scope,
        target_team_id=task.team_id,
        target_owner_id=task.owner_id,
    )


async def list_company_tasks(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    status: str | None = None,
    priority: str | None = None,
    due_date: date | None = None,
    scope: str | None = None,
    team_id: str | None = None,
    limit: int = 50,
    include_checklist: bool = False,
) -> dict[str, Any]:
    effective_limit = max(1, min(int(limit), MAX_LIST_ROWS))
    effective_owner_id = actor["id"] if scope in {None, "personal", "private"} else None
    tasks = await tasks_service.get_tasks(
        db,
        company_id,
        status=status.strip() if status else None,
        due_date=due_date.isoformat() if due_date else None,
        scope=scope.strip() if scope else None,
        owner_id=effective_owner_id,
        team_id=team_id.strip() if team_id else None,
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_id=actor["id"],
        actor_is_superuser=bool(actor.get("is_superuser") or actor["role"] == "admin"),
        organization_access=actor.get("organization_access"),
    )
    if priority:
        wanted_priority = priority.strip().lower()
        tasks = [task for task in tasks if (task.priority or "").lower() == wanted_priority]

    truncated = len(tasks) > effective_limit
    sliced = tasks[:effective_limit]
    items: list[dict[str, Any]] = []
    for task in sliced:
        payload = _serialize_task(task)
        if include_checklist and task.id is not None:
            checklist = await tasks_service.get_task_checklist(
                db,
                company_id,
                task.id,
            )
            payload["checklist"] = [
                _json_safe({
                    "id": row.id,
                    "title": row.title,
                    "position": row.position,
                    "required": row.required,
                    "completed": row.completed,
                    "completed_by": row.completed_by,
                    "completed_at": row.completed_at,
                })
                for row in (checklist or [])
            ]
        items.append(payload)

    return {
        "company_id": company_id,
        "count": len(items),
        "truncated": truncated,
        "tasks": items,
        "read_only": True,
    }


async def create_company_task(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    title: str,
    description: str | None = None,
    status: str = "todo",
    priority: str = "medium",
    due_date: date | None = None,
    project: str | None = None,
    visibility_scope: str = "general",
    team_id: str | None = None,
    tags: list[str] | None = None,
    assignee_ids: list[str] | None = None,
    checklist_items: list[str] | None = None,
    requires_evidence: bool = False,
    submit_for_approval: bool = False,
    request_id: str | None = None,
) -> dict[str, Any]:
    clean_title = (title or "").strip()
    if not clean_title:
        raise ValueError("Título da tarefa é obrigatório.")

    assignees = (
        await _resolve_assignees(
            db, company_id=company_id, assignee_ids=assignee_ids, team_id=team_id
        )
        if assignee_ids
        else []
    )
    subtasks = [
        SubtaskSchema(id=f"step-{idx + 1}-{uuid.uuid4().hex[:6]}", title=item.strip(), completed=False)
        for idx, item in enumerate(checklist_items or [])
        if item and item.strip()
    ]
    task_data = TaskCreate(
        title=clean_title,
        description=description,
        status=status,
        priority=priority,
        due_date=due_date,
        project=project,
        visibility_scope=visibility_scope,
        team_id=team_id,
        tags=tags or [],
        assignees=assignees,
        subtasks=subtasks,
        requires_evidence=requires_evidence,
    )
    task = await tasks_service.create_task(
        db,
        company_id,
        task_data,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        organization_access=actor.get("organization_access"),
    )

    if submit_for_approval and task.id is not None:
        can_use_org_access = _can_actor_submit_new_task_for_review(actor, task)
        submitted = await tasks_service.submit_task_for_review(
            db,
            task.id,
            company_id,
            actor_id=actor["id"],
            actor_role=actor["role"] if can_use_org_access else "admin",
            actor_teams=actor["team_ids"],
            actor_is_superuser=bool(actor.get("is_superuser")),
            organization_access=actor.get("organization_access") if can_use_org_access else None,
        )
        if submitted is not None:
            task = submitted

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.task.created",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes={
            "status": task.status,
            "priority": task.priority,
            "approval_state": task.approval_state,
            "submit_for_approval": submit_for_approval,
        },
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    await db.refresh(task)
    return {
        "company_id": company_id,
        "task": _serialize_task(task),
        "submitted_for_approval": bool(submit_for_approval),
        "read_only": False,
    }


async def update_company_task(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    task_id: int,
    title: str | None = None,
    description: str | None = None,
    status: str | None = None,
    priority: str | None = None,
    due_date: date | None = None,
    tags: list[str] | None = None,
    assignee_ids: list[str] | None = None,
    comment: str | None = None,
    expected_version: int | None = None,
    request_id: str | None = None,
) -> dict[str, Any] | None:
    existing = await tasks_service.get_task_by_id(db, task_id, company_id)
    if not existing or not tasks_service.can_view_task(
        existing,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_is_superuser=bool(actor.get("is_superuser")),
        organization_access=actor.get("organization_access"),
    ):
        return None

    update_payload: dict[str, Any] = {}
    if title is not None:
        clean_title = title.strip()
        if not clean_title:
            raise ValueError("Título da tarefa não pode ser vazio.")
        update_payload["title"] = clean_title
    if description is not None:
        update_payload["description"] = description
    if status is not None:
        update_payload["status"] = status
    if priority is not None:
        update_payload["priority"] = priority
    if due_date is not None:
        update_payload["due_date"] = due_date
    if tags is not None:
        update_payload["tags"] = tags
    if assignee_ids is not None:
        update_payload["assignees"] = await _resolve_assignees(
            db,
            company_id=company_id,
            assignee_ids=assignee_ids,
            team_id=existing.team_id,
        )
    if expected_version is not None:
        update_payload["expected_version"] = expected_version

    clean_comment = comment.strip() if comment and comment.strip() else None
    if clean_comment is not None:
        now_label = utcnow().strftime("%d/%m/%Y %H:%M")
        base_description = update_payload.get("description", existing.description) or ""
        separator = "\n" if base_description else ""
        update_payload["description"] = f"{base_description}{separator}[Nota MCP {now_label}]: {clean_comment}"

    if not update_payload:
        raise ValueError("Nenhum campo de atualização fornecido.")

    task_update = TaskUpdate(**update_payload)
    task = await tasks_service.update_task(
        db,
        task_id,
        company_id,
        task_update,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        organization_access=actor.get("organization_access"),
    )
    if not task:
        return None

    if clean_comment is not None and task.id is not None:
        db.add(
            TaskActivity(
                company_id=company_id,
                task_id=task.id,
                actor_id=actor["id"],
                event_type="task_comment_added",
                source_client="mcp",
                payload=tasks_service.serialize_json_field({"comment": clean_comment}),
            )
        )

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.task.updated",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes=task_update.model_dump(exclude_unset=True),
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    await db.refresh(task)
    return {
        "company_id": company_id,
        "task": _serialize_task(task),
        "read_only": False,
    }


async def register_task_evidence_and_review(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    task_id: int,
    evidence_text: str | None = None,
    evidence_url: str | None = None,
    evidence_protocol: str | None = None,
    submit_for_review: bool = False,
    request_id: str | None = None,
) -> dict[str, Any] | None:
    existing = await tasks_service.get_task_by_id(db, task_id, company_id)
    if not existing or not tasks_service.can_view_task(
        existing,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_is_superuser=bool(actor.get("is_superuser")),
        organization_access=actor.get("organization_access"),
    ):
        return None

    has_evidence = any(
        value is not None and value.strip()
        for value in (evidence_text, evidence_url, evidence_protocol)
    )
    if not has_evidence and not submit_for_review:
        raise ValueError("Informe evidência ou solicite envio para revisão.")

    task = existing
    if has_evidence:
        updated = await tasks_service.register_task_evidence(
            db,
            task_id,
            company_id,
            evidence_text=evidence_text,
            evidence_url=evidence_url,
            evidence_protocol=evidence_protocol,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            organization_access=actor.get("organization_access"),
        )
        if not updated:
            return None
        task = updated

    if submit_for_review:
        submitted = await tasks_service.submit_task_for_review(
            db,
            task_id,
            company_id,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            actor_is_superuser=bool(actor.get("is_superuser")),
            organization_access=actor.get("organization_access"),
        )
        if not submitted:
            return None
        task = submitted

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.task.evidence_review",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes={
            "has_evidence": has_evidence,
            "submit_for_review": submit_for_review,
            "approval_state": task.approval_state,
        },
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    await db.refresh(task)
    return {
        "company_id": company_id,
        "task": _serialize_task(task),
        "approval_state": task.approval_state,
        "read_only": False,
    }


async def list_company_cases(
    db: AsyncSession,
    *,
    company_id: int,
    status: str | None = None,
    category: str | None = None,
    limit: int = 50,
) -> dict[str, Any]:
    effective_limit = max(1, min(int(limit), MAX_LIST_ROWS))
    cases = await WorkflowService.list_cases(
        db,
        company_id=company_id,
        status=status.strip().upper() if status else None,
        category=category.strip().upper() if category else None,
        limit=effective_limit,
    )
    return {
        "company_id": company_id,
        "count": len(cases),
        "cases": [_serialize_case(case) for case in cases],
        "read_only": True,
    }


async def open_or_update_company_case(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    category: str,
    cause_identifier: str,
    title: str,
    description: str,
    severity: str = "MEDIUM",
    status: str = "OPEN",
    affected_skus: list[str] | None = None,
    submit_task_for_approval: bool = False,
    request_id: str | None = None,
) -> dict[str, Any]:
    norm_category = (category or "").strip().upper()
    valid_categories = {item.value for item in CaseCategory}
    if norm_category not in valid_categories:
        raise ValueError(f"Categoria inválida: {category}. Permitidas: {sorted(valid_categories)}")

    norm_severity = (severity or "MEDIUM").strip().upper()
    if norm_severity not in CASE_SEVERITIES:
        raise ValueError(f"Severidade inválida: {severity}. Permitidas: {sorted(CASE_SEVERITIES)}")

    norm_status = (status or "OPEN").strip().upper()
    if norm_status not in OPEN_OR_UPDATE_CASE_STATUSES:
        raise ValueError(
            f"Status inválido para abertura/atualização: {status}. Permitidos: {sorted(OPEN_OR_UPDATE_CASE_STATUSES)}"
        )

    clean_cause = (cause_identifier or "").strip()
    clean_title = (title or "").strip()
    clean_desc = (description or "").strip()
    if not clean_cause or not clean_title or not clean_desc:
        raise ValueError("cause_identifier, title e description são obrigatórios.")

    dedup_hash = OperationalCaseContract.compute_deduplication_hash(
        company_id=company_id,
        category=norm_category,
        cause_identifier=clean_cause,
    )

    existing_stmt = select(OperationalCase).where(
        OperationalCase.company_id == company_id,
        OperationalCase.deduplication_hash == dedup_hash,
        OperationalCase.status.in_(ACTIVE_CASE_STATUSES),
    )
    existing_case = (await db.execute(existing_stmt)).scalars().first()

    now = utcnow()
    clean_skus = [sku.strip() for sku in (affected_skus or []) if sku and sku.strip()]
    task: Task | None = None

    if existing_case is not None:
        action = "updated"
        existing_case.last_processed_version += 1
        existing_case.severity = norm_severity
        existing_case.status = norm_status
        note = f"\n[Atualização MCP {now.strftime('%d/%m/%Y %H:%M')}]: {clean_desc}"
        existing_case.description = (existing_case.description or "") + note
        existing_case.updated_at = now

        entities = list(existing_case.affected_entities or [])
        known_ids = {str(entry.get("entity_id")) for entry in entities if isinstance(entry, dict)}
        for sku in clean_skus:
            if sku not in known_ids:
                entities.append({
                    "entity_type": "sku",
                    "entity_id": sku,
                    "canonical_sku": sku,
                    "impact_description": f"Entidade afetada em {clean_title}",
                })
                known_ids.add(sku)
        existing_case.affected_entities = entities
        db.add(existing_case)

        if existing_case.task_id is not None:
            task = (
                await db.execute(
                    select(Task).where(Task.id == existing_case.task_id, Task.company_id == company_id)
                )
            ).scalars().first()
            if task is not None:
                task.description = (task.description or "") + note
                task.priority = "urgent" if norm_severity in {"HIGH", "CRITICAL"} else "high"
                task.version += 1
                task.updated_at = now
                db.add(task)
        case = existing_case
    else:
        action = "created"
        prior_count_res = await db.execute(
            select(func.count(OperationalCase.id)).where(
                OperationalCase.company_id == company_id,
                OperationalCase.deduplication_hash == dedup_hash,
            )
        )
        prior_count = int(prior_count_res.scalar_one() or 0)
        suffix = f"-{prior_count + 1}" if prior_count > 0 else ""
        case_id = f"case:{company_id}:{norm_category.lower()}:{dedup_hash[:10]}{suffix}"

        entities = [
            {
                "entity_type": "sku",
                "entity_id": sku,
                "canonical_sku": sku,
                "impact_description": f"Entidade afetada em {clean_title}",
            }
            for sku in clean_skus
        ]

        task = Task(
            company_id=company_id,
            title=f"[Caso Operacional] {clean_title}",
            description=(
                f"Caso Operacional: {case_id}\n\n"
                f"{clean_desc}\n\n"
                "Regra de Encerramento: A resolução deste caso exige registro de evidência factual comprobatória."
            ),
            status="todo",
            priority="urgent" if norm_severity in {"HIGH", "CRITICAL"} else "high",
            requires_evidence=True,
            version=1,
            created_at=now,
            updated_at=now,
        )
        db.add(task)
        await db.flush()

        case = OperationalCase(
            case_id=case_id,
            company_id=company_id,
            deduplication_hash=dedup_hash,
            cause_identifier=clean_cause,
            category=norm_category,
            title=clean_title,
            description=clean_desc,
            severity=norm_severity,
            status=norm_status,
            affected_entities=entities,
            assignee_user_id=None,
            assignee_user_name=None,
            task_id=task.id,
            last_processed_version=1,
            resolution_evidence=None,
            created_at=now,
            updated_at=now,
        )
        db.add(case)
        await db.flush()

    should_submit = submit_task_for_approval or norm_status == CaseStatus.ACTION_PROPOSED.value
    if should_submit and task is not None and task.id is not None and task.approval_state not in {"pending", "approved"}:
        can_use_org_access = _can_actor_submit_new_task_for_review(actor, task)
        submitted = await tasks_service.submit_task_for_review(
            db,
            task.id,
            company_id,
            actor_id=actor["id"],
            actor_role=actor["role"] if can_use_org_access else "admin",
            actor_teams=actor["team_ids"],
            actor_is_superuser=bool(actor.get("is_superuser")),
            organization_access=actor.get("organization_access") if can_use_org_access else None,
        )
        if submitted is not None:
            task = submitted

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.case.upserted",
        entity_type="operational_case",
        entity_id=case.case_id,
        entity_label_snapshot=case.title,
        changes={
            "action": action,
            "category": case.category,
            "severity": case.severity,
            "status": case.status,
            "task_id": case.task_id,
            "approval_state": task.approval_state if task else None,
        },
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    await db.refresh(case)
    if task is not None:
        await db.refresh(task)

    return {
        "company_id": company_id,
        "action": action,
        "case": _serialize_case(case),
        "task_id": case.task_id,
        "approval_state": task.approval_state if task else None,
        "read_only": False,
    }


async def resolve_company_case(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    case_id: str,
    resolution_evidence: str,
    request_id: str | None = None,
) -> dict[str, Any]:
    case = await WorkflowService.get_case(db, company_id, case_id)
    if case is None:
        raise LookupError(f"Caso {case_id} não encontrado para a empresa {company_id}.")

    if case.task_id is not None:
        linked_task = (
            await db.execute(
                select(Task).where(Task.id == case.task_id, Task.company_id == company_id)
            )
        ).scalars().first()
        if linked_task is not None and linked_task.approval_state == "pending":
            raise RuntimeError(
                "O caso possui uma proposta aguardando aprovação humana e não pode ser encerrado antes da decisão."
            )

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.case.resolved",
        entity_type="operational_case",
        entity_id=case.case_id,
        entity_label_snapshot=case.title,
        changes={"resolution_evidence": resolution_evidence.strip()},
        source_client="mcp",
        request_id=request_id,
    )
    resolved = await WorkflowService.resolve_case(
        db,
        company_id=company_id,
        case_id=case_id,
        resolved_by=actor["id"],
        resolution_evidence=resolution_evidence,
    )
    return {
        "company_id": company_id,
        "case": _serialize_case(resolved),
        "read_only": False,
    }

