"""Service managing operational task resource links and execution context."""

import hashlib
import json
from datetime import date, datetime
from typing import Any, Dict, List, Optional

from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.tasks import service as task_service
from app.modules.tasks.adapters.finance_adapter import (
    actor_can_view_finance,
    resolve_financial_period,
    resolve_financial_posting,
)
from app.modules.tasks.adapters.procurement_adapter import (
    actor_can_view_purchases,
    resolve_purchase_operation,
)
from app.modules.tasks.execution_schemas import (
    ApplyProposalResponse,
    ExecutionAction,
    ExecutionFinding,
    ExecutionProposal,
    OperationalFactSummary,
    TaskEvidenceState,
    TaskExecutionContextResponse,
    TaskResourceLinkCreate,
    TaskResourceLinkResponse,
)
from app.modules.tasks.focus_models import TaskActivity, TaskFocusPlan
from app.modules.tasks.focus_service import (
    _actor_can_edit,
    _context_checklist,
    _context_dependencies,
    _get_focus_plan,
    _get_visible_task,
)
from app.modules.tasks.models import Task, TaskChecklistItem, TaskDependency, TaskResourceLink
from app.modules.tasks.workflow_models import ApprovalDecision, ApprovalRequest


ALLOWED_RESOURCE_TYPES = {"financial_period", "financial_posting", "purchase_operation"}
ALLOWED_DATE_BASES = {"due_date", "competence_date", "payment_date"}


def _serialize_params(params: Dict[str, Any]) -> str:
    cleaned: Dict[str, Any] = {}
    for key, value in params.items():
        if isinstance(value, (str, int, float, bool)):
            cleaned[key] = value
        elif isinstance(value, (date, datetime)):
            cleaned[key] = value.isoformat()
    return json.dumps(cleaned)


def _deserialize_params(raw: Optional[str]) -> Dict[str, Any]:
    if not raw:
        return {}
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except (json.JSONDecodeError, TypeError):
        return {}


def _link_to_response(link: TaskResourceLink) -> TaskResourceLinkResponse:
    return TaskResourceLinkResponse(
        id=link.id,
        task_id=link.task_id,
        company_id=link.company_id,
        resource_type=link.resource_type,
        resource_id=link.resource_id,
        parameters=_deserialize_params(link.parameters),
        purpose=link.purpose,
        created_by=link.created_by,
        created_at=link.created_at,
        updated_at=link.updated_at,
    )


async def create_resource_link(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
    payload: TaskResourceLinkCreate,
) -> TaskResourceLinkResponse:
    """Attach an operational resource selector to a task."""
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    if not _actor_can_edit(task, actor):
        raise PermissionError("Você não tem permissão para vincular recursos a esta tarefa.")

    resource_type = payload.resource_type.strip().lower()
    if resource_type not in ALLOWED_RESOURCE_TYPES:
        raise ValueError(
            f"Tipo de recurso '{resource_type}' não suportado. "
            f"Tipos permitidos: {', '.join(sorted(ALLOWED_RESOURCE_TYPES))}"
        )

    params = dict(payload.parameters or {})
    resource_id = payload.resource_id.strip() if payload.resource_id else None

    # Domain specific validation
    if resource_type == "financial_period":
        date_basis = str(params.get("date_basis") or "due_date").strip().lower()
        if date_basis not in ALLOWED_DATE_BASES:
            raise ValueError(
                f"Base temporal '{date_basis}' inválida. Permitidas: {', '.join(sorted(ALLOWED_DATE_BASES))}"
            )
        params["date_basis"] = date_basis

        start_val = params.get("start_date")
        end_val = params.get("end_date")
        if not start_val or not isinstance(start_val, str) or not start_val.strip():
            raise ValueError("O parâmetro 'start_date' é obrigatório e deve ser uma string no formato AAAA-MM-DD.")
        if not end_val or not isinstance(end_val, str) or not end_val.strip():
            raise ValueError("O parâmetro 'end_date' é obrigatório e deve ser uma string no formato AAAA-MM-DD.")

        try:
            start_d = date.fromisoformat(start_val.strip())
        except (ValueError, TypeError):
            raise ValueError("Formato de data inválido para start_date: deve ser AAAA-MM-DD.")

        try:
            end_d = date.fromisoformat(end_val.strip())
        except (ValueError, TypeError):
            raise ValueError("Formato de data inválido para end_date: deve ser AAAA-MM-DD.")

        if start_d > end_d:
            raise ValueError(
                f"Intervalo de datas inválido: start_date ({start_val}) não pode ser posterior a end_date ({end_val})."
            )

        params["start_date"] = start_d.isoformat()
        params["end_date"] = end_d.isoformat()

    elif resource_type == "financial_posting":
        if not resource_id:
            raise ValueError("O identificador do lançamento financeiro (resource_id) é obrigatório.")
        try:
            int(resource_id)
        except ValueError:
            raise ValueError("O identificador do lançamento financeiro deve ser um número inteiro.")

    elif resource_type == "purchase_operation":
        if not resource_id:
            raise ValueError("O identificador da operação de compra (resource_id) é obrigatório.")
        try:
            int(resource_id)
        except ValueError:
            raise ValueError("O identificador da operação de compra deve ser um número inteiro.")

    now = utcnow()
    link = TaskResourceLink(
        company_id=company_id,
        task_id=task_id,
        resource_type=resource_type,
        resource_id=resource_id,
        parameters=_serialize_params(params),
        purpose=payload.purpose or "verification",
        created_by=str(actor["id"]),
        created_at=now,
        updated_at=now,
    )
    db.add(link)

    # Activity log
    db.add(TaskActivity(
        company_id=company_id,
        task_id=task_id,
        actor_id=str(actor["id"]),
        event_type="resource_link_added",
        source_client="web",
        payload=json.dumps({
            "resource_type": resource_type,
            "resource_id": resource_id,
            "purpose": link.purpose,
        }),
    ))
    await db.flush()
    await db.refresh(link)
    return _link_to_response(link)


async def delete_resource_link(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
    link_id: int,
) -> bool:
    """Detach an operational resource from a task."""
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    if not _actor_can_edit(task, actor):
        raise PermissionError("Você não tem permissão para remover vínculos desta tarefa.")

    result = await db.execute(
        select(TaskResourceLink).where(
            TaskResourceLink.id == link_id,
            TaskResourceLink.company_id == company_id,
            TaskResourceLink.task_id == task_id,
        )
    )
    link = result.scalar_one_or_none()
    if not link:
        raise LookupError("Vínculo de recurso não encontrado.")

    await db.delete(link)
    db.add(TaskActivity(
        company_id=company_id,
        task_id=task_id,
        actor_id=str(actor["id"]),
        event_type="resource_link_removed",
        source_client="web",
        payload=json.dumps({
            "link_id": link_id,
            "resource_type": link.resource_type,
        }),
    ))
    await db.flush()
    return True


async def list_resource_links(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
) -> List[TaskResourceLinkResponse]:
    """List all operational resources attached to a task, enforcing visibility."""
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")

    result = await db.execute(
        select(TaskResourceLink)
        .where(
            TaskResourceLink.company_id == company_id,
            TaskResourceLink.task_id == task_id,
        )
        .order_by(TaskResourceLink.id)
    )
    return [_link_to_response(item) for item in result.scalars().all()]


async def capture_task_operational_snapshot(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
) -> dict:
    """Capture a deterministic operational evaluation snapshot for review submission or revalidation."""
    try:
        links_result = await db.execute(
            select(TaskResourceLink)
            .where(
                TaskResourceLink.company_id == company_id,
                TaskResourceLink.task_id == task_id,
            )
            .order_by(TaskResourceLink.id)
        )
        links = list(links_result.scalars().all())
    except OperationalError as exc:
        if "task_resource_links" in str(exc).lower():
            return {
                "links_count": 0,
                "links": [],
                "operational_fingerprint": "",
                "facts": [],
                "findings_count": 0,
                "evaluated_at": utcnow().isoformat(),
            }
        raise
    if not links:
        return {
            "links_count": 0,
            "links": [],
            "operational_fingerprint": "",
            "facts": [],
            "findings_count": 0,
            "evaluated_at": utcnow().isoformat(),
        }

    link_data = []
    combined_components = []
    facts_summary = []
    findings_count = 0
    access_error: Optional[str] = None

    for link in links:
        params = _deserialize_params(link.parameters)
        link_data.append({
            "id": link.id,
            "resource_type": link.resource_type,
            "resource_id": link.resource_id,
            "parameters": params,
            "purpose": link.purpose,
        })
        combined_components.append(
            f"link:{link.id}:{link.resource_type}:{link.resource_id or ''}:{json.dumps(params, sort_keys=True)}"
        )

        if link.resource_type == "financial_period":
            fact, period_findings = await resolve_financial_period(
                db, company_id, actor, params, task_id=task_id
            )
            if not fact.access_granted:
                access_error = fact.error or "Acesso restrito aos dados financeiros"
            facts_summary.append({
                "resource_type": fact.resource_type,
                "fingerprint": fact.fingerprint,
                "metrics": fact.metrics,
                "access_granted": fact.access_granted,
            })
            findings_count += len(period_findings)
            if fact.fingerprint:
                combined_components.append(f"fact:period:{fact.fingerprint}")

        elif link.resource_type == "financial_posting":
            fact, posting_findings = await resolve_financial_posting(
                db, company_id, actor, link.resource_id or "", task_id=task_id
            )
            if not fact.access_granted:
                access_error = fact.error or "Acesso restrito aos dados financeiros"
            facts_summary.append({
                "resource_type": fact.resource_type,
                "fingerprint": fact.fingerprint,
                "metrics": fact.metrics,
                "access_granted": fact.access_granted,
            })
            findings_count += len(posting_findings)
            if fact.fingerprint:
                combined_components.append(f"fact:posting:{fact.fingerprint}")

        elif link.resource_type == "purchase_operation":
            fact, op_findings = await resolve_purchase_operation(
                db, company_id, actor, link.resource_id or "", task_id=task_id
            )
            if not fact.access_granted:
                access_error = fact.error or "Acesso restrito aos dados de compras"
            facts_summary.append({
                "resource_type": fact.resource_type,
                "fingerprint": fact.fingerprint,
                "metrics": fact.metrics,
                "access_granted": fact.access_granted,
            })
            findings_count += len(op_findings)
            if fact.fingerprint:
                combined_components.append(f"fact:purchase:{fact.fingerprint}")

    fingerprint_raw = "|".join(combined_components)
    operational_fingerprint = hashlib.sha256(fingerprint_raw.encode("utf-8")).hexdigest()

    result = {
        "links_count": len(links),
        "links": link_data,
        "operational_fingerprint": operational_fingerprint,
        "facts": facts_summary,
        "findings_count": findings_count,
        "evaluated_at": utcnow().isoformat(),
    }
    if access_error:
        result["access_error"] = access_error
    return result


async def get_task_execution_context(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
) -> TaskExecutionContextResponse:
    """Build the typed operational execution context for human review and assistance."""
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")

    now = utcnow()
    plan = await _get_focus_plan(db, company_id, task_id)
    checklist = await _context_checklist(db, company_id, task)
    links = await list_resource_links(db, company_id, actor, task_id)

    operational_facts: List[OperationalFactSummary] = []
    findings: List[ExecutionFinding] = []

    # Execute domain adapters for attached resources
    for link in links:
        if link.resource_type == "financial_period":
            fact, period_findings = await resolve_financial_period(
                db, company_id, actor, link.parameters, task_id=task_id
            )
            operational_facts.append(fact)
            findings.extend(period_findings)

        elif link.resource_type == "financial_posting":
            fact, posting_findings = await resolve_financial_posting(
                db, company_id, actor, link.resource_id or "", task_id=task_id
            )
            operational_facts.append(fact)
            findings.extend(posting_findings)

        elif link.resource_type == "purchase_operation":
            fact, op_findings = await resolve_purchase_operation(
                db, company_id, actor, link.resource_id or "", task_id=task_id
            )
            operational_facts.append(fact)
            findings.extend(op_findings)

    # Pending summary counts
    critical_count = sum(1 for f in findings if f.severity == "critical")
    warning_count = sum(1 for f in findings if f.severity == "warning")
    info_count = sum(1 for f in findings if f.severity == "info")
    pending_summary = {
        "critical": critical_count,
        "warning": warning_count,
        "info": info_count,
        "total_findings": len(findings),
    }

    # Operational evaluation for stale detection
    current_eval = await capture_task_operational_snapshot(db, company_id, actor, task_id)
    current_fingerprint = current_eval.get("operational_fingerprint", "")

    # Check for stale data compared to latest submitted review
    is_stale = False
    latest_request_result = await db.execute(
        select(ApprovalRequest)
        .where(
            ApprovalRequest.company_id == company_id,
            ApprovalRequest.task_id == task_id,
        )
        .order_by(ApprovalRequest.id.desc())
    )
    latest_request = latest_request_result.scalars().first()

    if latest_request and latest_request.state in {"pending", "approved"}:
        snapshot_data = _deserialize_params(latest_request.snapshot)
        snapshot_operational = snapshot_data.get("operational_evaluation") or {}
        snapshot_fingerprint = snapshot_data.get("operational_fingerprint") or snapshot_operational.get("operational_fingerprint")

        if current_eval.get("links_count", 0) > 0 or snapshot_operational:
            if not snapshot_fingerprint or snapshot_fingerprint != current_fingerprint:
                is_stale = True

    # Permissions and prerequisites checks
    can_edit_task = _actor_can_edit(task, actor)
    can_view_fin = actor_can_view_finance(actor)
    dependencies = await _context_dependencies(db, company_id, task_id, actor)
    blocked_deps = [d for d in dependencies if not d.get("is_satisfied")]
    all_dep_pairs = await task_service.get_task_dependencies(db, company_id, task_id) or []
    unsatisfied_db_deps = [prereq for _, prereq in all_dep_pairs if prereq.status != "done"]
    has_unviewable_blocked_dep = len(unsatisfied_db_deps) > len(blocked_deps)

    has_evidence = bool(
        (task.evidence_text and task.evidence_text.strip())
        or (task.evidence_url and task.evidence_url.strip())
        or (task.evidence_protocol and task.evidence_protocol.strip())
    )
    pending_checklist = [item for item in checklist if item.get("required") and not item.get("completed")]
    has_restricted_access = any(not f.access_granted for f in operational_facts)
    has_empty_period = any(f.code == "EMPTY_PERIOD" for f in findings)

    # Determine next executable action deterministically
    next_action: Optional[ExecutionAction] = None
    if task.status in {"done", "canceled", "cancelled"}:
        next_action = ExecutionAction(
            code="task_closed",
            title=f"Tarefa encerrada ({task.status})",
            is_executable=False,
            blocked_reason=f"A tarefa está com status final '{task.status}'.",
        )
    elif task.status == "waiting_third_party":
        next_action = ExecutionAction(
            code="await_third_party",
            title="Aguardando terceiros",
            is_executable=False,
            blocked_reason="A tarefa está aguardando ação de terceiros.",
        )
    elif task.status == "blocked":
        next_action = ExecutionAction(
            code="unblock_task",
            title="Desbloquear tarefa",
            is_executable=can_edit_task,
            blocked_reason=None if can_edit_task else "Você tem permissão apenas de visualização nesta tarefa.",
            navigation_url=None,
        )
    elif critical_count > 0:
        first_crit = next(f for f in findings if f.severity == "critical")
        next_action = ExecutionAction(
            code="resolve_critical_inconsistency",
            title=f"Resolver pendência crítica: {first_crit.title}",
            is_executable=can_view_fin,
            blocked_reason=None if can_view_fin else "Permissão financeira necessária para consultar/resolver o lançamento.",
            navigation_url=first_crit.deep_link,
            parameters={"finding_code": first_crit.code, "resource_id": first_crit.resource_id},
        )
    elif warning_count > 0:
        first_warn = next(f for f in findings if f.severity == "warning")
        next_action = ExecutionAction(
            code="resolve_warning_finding",
            title=f"Conferir achado: {first_warn.title}",
            is_executable=can_view_fin,
            blocked_reason=None if can_view_fin else "Permissão financeira necessária para consultar o lançamento.",
            navigation_url=first_warn.deep_link,
            parameters={"finding_code": first_warn.code, "resource_id": first_warn.resource_id},
        )
    elif has_restricted_access:
        next_action = ExecutionAction(
            code="insufficient_access",
            title="Acesso aos dados operacionais restrito",
            is_executable=False,
            blocked_reason="Permissão de acesso financeiro necessária para realizar a conferência.",
        )
    elif has_empty_period and not pending_checklist:
        first_empty = next((f for f in findings if f.code == "EMPTY_PERIOD"), None)
        empty_url = first_empty.deep_link if first_empty else f"/financeiro/lancamentos?from_task_id={task.id}"
        next_action = ExecutionAction(
            code="verify_empty_period",
            title="Verificar período vinculado",
            is_executable=True,
            navigation_url=empty_url,
            blocked_reason="Nenhum lançamento foi encontrado no período selecionado. Confirme as datas antes da revisão.",
        )
    elif pending_checklist:
        first_item = pending_checklist[0]
        next_action = ExecutionAction(
            code="complete_checklist_item",
            title=f"Cumprir critério: {first_item.get('title')}",
            is_executable=can_edit_task,
            blocked_reason=None if can_edit_task else "Você tem permissão apenas de visualização nesta tarefa.",
            parameters={"checklist_item_id": first_item.get("id")},
        )
    elif blocked_deps or unsatisfied_db_deps:
        if has_unviewable_blocked_dep:
            blocked_reason = "Existem tarefas predecessoras pendentes antes da liberação desta etapa."
        else:
            blocked_reason = f"Existem {len(blocked_deps)} tarefa(s) predecessora(s) pendente(s)."
        next_action = ExecutionAction(
            code="blocked_by_dependencies",
            title="Aguardando tarefas predecessoras",
            is_executable=False,
            blocked_reason=blocked_reason,
        )
    elif task.requires_evidence and not has_evidence:
        next_action = ExecutionAction(
            code="register_evidence",
            title="Registrar evidência de conclusão",
            is_executable=can_edit_task,
            blocked_reason=None if can_edit_task else "Você tem permissão apenas de visualização nesta tarefa.",
        )
    elif task.approval_state == "pending":
        if is_stale:
            next_action = ExecutionAction(
                code="review_stale_recheck",
                title="Dados alterados após submissão: reenviar para revisão",
                is_executable=can_edit_task,
                blocked_reason="Os dados operacionais mudaram desde o envio da revisão. É necessária nova conferência.",
            )
        else:
            next_action = ExecutionAction(
                code="await_review",
                title="Aguardando aprovação do supervisor",
                is_executable=False,
                blocked_reason="A entrega já foi submetida e aguarda decisão do revisor.",
            )
    elif task.approval_state == "approved":
        next_action = ExecutionAction(
            code="completed_and_approved",
            title="Entrega conferida e aprovada",
            is_executable=False,
        )
    else:
        next_action = ExecutionAction(
            code="submit_review",
            title="Enviar entrega para revisão do supervisor",
            is_executable=can_edit_task,
            blocked_reason=None if can_edit_task else "Você tem permissão apenas de visualização nesta tarefa.",
        )

    evidence_state = TaskEvidenceState(
        user_evidence={
            "requires_evidence": task.requires_evidence,
            "evidence_text": task.evidence_text,
            "evidence_url": task.evidence_url,
            "evidence_protocol": task.evidence_protocol,
            "registered_by": task.evidence_registered_by,
            "registered_at": task.evidence_registered_at.isoformat() if task.evidence_registered_at else None,
        },
        system_observation={
            "verified_at": now.isoformat(),
            "fingerprint": current_fingerprint,
            "total_findings": len(findings),
            "critical_findings": critical_count,
            "warning_findings": warning_count,
        },
        review_status={
            "approval_state": task.approval_state,
            "requested_by": task.approval_requested_by,
            "requested_at": task.approval_requested_at.isoformat() if task.approval_requested_at else None,
            "decided_by": task.approval_decided_by,
            "decided_at": task.approval_decided_at.isoformat() if task.approval_decided_at else None,
            "approval_reason": task.approval_reason,
            "is_stale": is_stale,
        },
    )

    from app.modules.tasks.focus_schemas import TaskContextChecklistItem
    typed_checklist = [
        TaskContextChecklistItem(
            id=item.get("id"),
            title=item.get("title", ""),
            position=item.get("position", 0),
            required=item.get("required", True),
            completed=item.get("completed", False),
            completed_by=item.get("completed_by"),
            completed_at=item.get("completed_at"),
        )
        for item in checklist
    ]

    proposals = generate_execution_proposals(task, findings, operational_facts)

    return TaskExecutionContextResponse(
        context_version="4.0-pilot",
        generated_at=now,
        task_id=task.id,
        task_version=task.version,
        company_id=company_id,
        objective=plan.objective if plan else (_plain_text(task.description) or task.title),
        resource_links=links,
        operational_facts=operational_facts,
        findings=findings,
        proposals=proposals,
        pending_summary=pending_summary,
        next_action=next_action,
        checklist=typed_checklist,
        evidence_state=evidence_state,
        is_stale=is_stale,
    )


def generate_execution_proposals(
    task: Task,
    findings: List[ExecutionFinding],
    operational_facts: List[OperationalFactSummary],
) -> List[ExecutionProposal]:
    """Derive deterministic, reviewable action proposals from execution findings."""
    proposals: List[ExecutionProposal] = []
    seen_ids: set[str] = set()

    for finding in findings:
        if finding.code == "OVERDUE_PENDING":
            prop_id = f"prop-subtask-overdue-{task.id}"
            if prop_id not in seen_ids:
                seen_ids.add(prop_id)
                proposals.append(
                    ExecutionProposal(
                        id=prop_id,
                        task_id=task.id,
                        finding_code=finding.code,
                        action_type="create_subtask",
                        title="Cobrar ou regularizar pendência financeira vencida",
                        description=f"Criar sub-tarefa de cobrança para regularizar o lançamento vencido em {finding.resource_id or 'período'}.",
                        payload={
                            "title": f"Regularizar pendência financeira vencida #{finding.resource_id or task.id}",
                            "priority": "high",
                        },
                    )
                )

        elif finding.code == "MISSING_CATEGORY":
            prop_id = f"prop-checklist-category-{task.id}"
            if prop_id not in seen_ids:
                seen_ids.add(prop_id)
                proposals.append(
                    ExecutionProposal(
                        id=prop_id,
                        task_id=task.id,
                        finding_code=finding.code,
                        action_type="add_checklist_item",
                        title="Classificar lançamento no plano de contas",
                        description="Adicionar critério obrigatório para preenchimento da categoria contábil antes da conclusão.",
                        payload={
                            "title": "Classificar todos os lançamentos sem categoria no plano de contas",
                            "required": True,
                        },
                    )
                )

        elif finding.code == "OPERATION_PENDING_APPROVAL":
            prop_id = f"prop-subtask-approval-{task.id}"
            if prop_id not in seen_ids:
                seen_ids.add(prop_id)
                proposals.append(
                    ExecutionProposal(
                        id=prop_id,
                        task_id=task.id,
                        finding_code=finding.code,
                        action_type="create_subtask",
                        title="Solicitar aprovação da operação de compras (Carlos / Fernando)",
                        description="Criar sub-tarefa para validação formal e assinatura de procurement.",
                        payload={
                            "title": f"Aprovação formal da operação de importação #{finding.resource_id or task.id}",
                            "priority": "urgent",
                        },
                    )
                )

        elif finding.code == "LANDED_COST_MISSING":
            prop_id = f"prop-checklist-landed-{task.id}"
            if prop_id not in seen_ids:
                seen_ids.add(prop_id)
                proposals.append(
                    ExecutionProposal(
                        id=prop_id,
                        task_id=task.id,
                        finding_code=finding.code,
                        action_type="add_checklist_item",
                        title="Calcular e congelar o landed cost",
                        description="Adicionar critério obrigatório para cálculo de impostos e custo nacionalizado dos contêineres.",
                        payload={
                            "title": "Calcular e aprovar o landed cost da importação",
                            "required": True,
                        },
                    )
                )

    return proposals


async def apply_execution_proposal(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    task_id: int,
    proposal_id: str,
    parameters: Optional[Dict[str, Any]] = None,
) -> ApplyProposalResponse:
    """Apply an execution proposal with user confirmation, creating actionable items."""
    task = await _get_visible_task(db, company_id, task_id, actor)
    if not task:
        raise LookupError("Task not found")
    if not _actor_can_edit(task, actor):
        raise PermissionError("Você não tem permissão para aplicar propostas nesta tarefa.")

    context = await get_task_execution_context(db, company_id, actor, task_id)
    proposal = next((p for p in context.proposals if p.id == proposal_id), None)
    if not proposal:
        raise LookupError(f"Proposta '{proposal_id}' não encontrada ou não mais aplicável.")

    created_task_id: Optional[int] = None
    created_checklist_id: Optional[int] = None

    if proposal.action_type == "create_subtask":
        subtask_title = (parameters or {}).get("title") or proposal.payload.get("title") or f"Sub-tarefa para {task.title}"
        subtask_priority = (parameters or {}).get("priority") or proposal.payload.get("priority") or "medium"

        new_task = Task(
            company_id=company_id,
            title=subtask_title,
            priority=subtask_priority,
            status="todo",
            visibility_scope=task.visibility_scope,
            team_id=task.team_id,
            owner_id=task.owner_id,
        )
        db.add(new_task)
        await db.flush()
        created_task_id = new_task.id

        dep = TaskDependency(
            company_id=company_id,
            task_id=task.id,
            depends_on_task_id=new_task.id,
            dependency_type="blocks",
        )
        db.add(dep)

    elif proposal.action_type == "add_checklist_item":
        title = (parameters or {}).get("title") or proposal.payload.get("title") or "Critério de validação"
        required = bool((parameters or {}).get("required", proposal.payload.get("required", True)))

        item = TaskChecklistItem(
            company_id=company_id,
            task_id=task.id,
            title=title,
            required=required,
            completed=False,
            position=len(context.checklist) + 1,
        )
        db.add(item)
        await db.flush()
        created_checklist_id = item.id

    db.add(
        TaskActivity(
            company_id=company_id,
            task_id=task.id,
            actor_id=str(actor["id"]),
            event_type="execution_proposal_applied",
            source_client="web",
            payload=task_service.serialize_json_field({
                "proposal_id": proposal.id,
                "action_type": proposal.action_type,
                "finding_code": proposal.finding_code,
                "created_task_id": created_task_id,
                "created_checklist_id": created_checklist_id,
            }),
        )
    )
    await db.flush()

    return ApplyProposalResponse(
        success=True,
        proposal_id=proposal.id,
        created_task_id=created_task_id,
        created_checklist_id=created_checklist_id,
        message=f"Proposta '{proposal.title}' aplicada com sucesso.",
    )


def _plain_text(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    cleaned = " ".join(value.split())
    return cleaned if cleaned else None

