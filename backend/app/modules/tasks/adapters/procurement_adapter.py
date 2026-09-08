"""Procurement domain reading adapter for task execution context and deterministic checks."""

from datetime import datetime
import hashlib
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.purchase.models import ImportOperation, PurchaseOrder
from app.modules.tasks.execution_schemas import ExecutionFinding, OperationalFactSummary


def actor_can_view_purchases(actor: dict) -> bool:
    """Check if actor is authorized to view company procurement records."""
    if not actor:
        return False
    if actor.get("is_superuser") is True:
        return True
    access = actor.get("organization_access")
    if access:
        if (
            access.allows("purchases.view")
            or access.allows("purchases.manage")
            or access.allows("purchases.approve")
        ):
            return True
        team_ids = getattr(access, "team_ids", []) or []
        if any(
            access.allows("purchases.view", target_scope="team", target_team_id=t)
            or access.allows("purchases.manage", target_scope="team", target_team_id=t)
            or access.allows("purchases.approve", target_scope="team", target_team_id=t)
            for t in team_ids
        ):
            return True
    return False


async def resolve_purchase_operation(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    operation_id_str: str,
    task_id: Optional[int] = None,
) -> Tuple[OperationalFactSummary, List[ExecutionFinding]]:
    """Resolve operational facts and findings for a linked import purchase operation."""
    now = utcnow()

    if not actor_can_view_purchases(actor):
        return (
            OperationalFactSummary(
                resource_type="purchase_operation",
                queried_at=now,
                fingerprint="",
                metrics={},
                summary_text="Acesso restrito: você não possui permissão para visualizar dados de compras (purchases.view).",
                access_granted=False,
                error="UNAUTHORIZED_PURCHASE_ACCESS",
            ),
            [],
        )

    try:
        op_id = int(str(operation_id_str).strip())
    except (ValueError, TypeError):
        return (
            OperationalFactSummary(
                resource_type="purchase_operation",
                queried_at=now,
                fingerprint="",
                metrics={},
                summary_text=f"ID de operação inválido: '{operation_id_str}'.",
                access_granted=True,
                error="INVALID_OPERATION_ID",
            ),
            [],
        )

    result = await db.execute(
        select(ImportOperation).where(
            ImportOperation.id == op_id,
            ImportOperation.company_id == company_id,
        )
    )
    operation = result.scalars().first()

    if not operation:
        return (
            OperationalFactSummary(
                resource_type="purchase_operation",
                queried_at=now,
                fingerprint="",
                metrics={},
                summary_text=f"Operação de importação #{op_id} não encontrada.",
                access_granted=True,
                error="OPERATION_NOT_FOUND",
            ),
            [],
        )

    # Load containers associated with operation
    containers_result = await db.execute(
        select(PurchaseOrder).where(
            PurchaseOrder.operation_id == op_id,
            PurchaseOrder.company_id == company_id,
        )
    )
    containers = containers_result.scalars().all()

    deep_link = f"/compras/operacoes?operation_id={operation.id}"
    if task_id:
        deep_link += f"&from_task_id={task_id}"

    findings: List[ExecutionFinding] = []

    # Rule 1: Draft Operation
    if operation.approval_status == "draft":
        findings.append(
            ExecutionFinding(
                code="OPERATION_DRAFT",
                severity="info",
                status="confirmed",
                title="Operação de importação em rascunho",
                message=f"A operação '{operation.name}' ainda está em fase de planejamento/rascunho.",
                resource_type="purchase_operation",
                resource_id=str(operation.id),
                deep_link=deep_link,
                suggested_action="Finalizar premissas de custo e submeter para revisão.",
            )
        )

    # Rule 2: Pending Approval
    elif operation.approval_status == "in_review":
        findings.append(
            ExecutionFinding(
                code="OPERATION_PENDING_APPROVAL",
                severity="warning",
                status="confirmed",
                title="Operação aguardando aprovação de supervisão",
                message=(
                    f"A operação '{operation.name}' foi submetida por {operation.submitted_by or 'usuário'} "
                    f"em {operation.submitted_at.strftime('%d/%m/%Y') if operation.submitted_at else 'data recente'} "
                    "e aguarda parecer da supervisão (Carlos / Fernando)."
                ),
                resource_type="purchase_operation",
                resource_id=str(operation.id),
                deep_link=deep_link,
                suggested_action="Solicitar revisão formal da operação de compras.",
            )
        )

    # Rule 3: Changes Requested
    elif operation.approval_status == "changes_requested":
        findings.append(
            ExecutionFinding(
                code="OPERATION_CHANGES_REQUESTED",
                severity="critical",
                status="confirmed",
                title="Ajustes solicitados pelo revisor",
                message=(
                    f"A operação '{operation.name}' recebeu solicitação de ajustes: "
                    f"{operation.review_notes or 'Consulte as notas de revisão.'}"
                ),
                resource_type="purchase_operation",
                resource_id=str(operation.id),
                deep_link=deep_link,
                suggested_action="Efetuar as correções solicitadas e ressubmeter a operação.",
            )
        )

    # Rule 4: Approved without Landed Cost
    if operation.approval_status == "approved" and not operation.approved_total_landed_cost:
        findings.append(
            ExecutionFinding(
                code="LANDED_COST_MISSING",
                severity="warning",
                status="suspect",
                title="Custo landed não calculado",
                message="A operação foi aprovada mas não possui o snapshot do custo total de importação (landed cost).",
                resource_type="purchase_operation",
                resource_id=str(operation.id),
                deep_link=deep_link,
                suggested_action="Recalcular e congelar o custo unitário nacionalizado dos produtos.",
            )
        )

    # Rule 5: Empty containers
    if not containers:
        findings.append(
            ExecutionFinding(
                code="OPERATION_NO_CONTAINERS",
                severity="info",
                status="confirmed",
                title="Sem contêineres vinculados",
                message="Nenhum contêiner ou pedido de compra foi vinculado a esta pasta de operação.",
                resource_type="purchase_operation",
                resource_id=str(operation.id),
                deep_link=deep_link,
                suggested_action="Adicionar contêineres e vincular itens de catálogo na operação.",
            )
        )

    # Deterministic fingerprint over operation state
    fp_raw = f"op:{operation.id}:{operation.approval_status}:{operation.updated_at.isoformat()}:{len(containers)}"
    fingerprint = hashlib.sha256(fp_raw.encode("utf-8")).hexdigest()

    summary_text = (
        f"Operação '{operation.name}' ({operation.container_type or '40_hc'}) • "
        f"{len(containers)} contêiner(es) • "
        f"Aprovação: {operation.approval_status}"
    )

    metrics = {
        "operation_id": operation.id,
        "name": operation.name,
        "container_type": operation.container_type,
        "container_count": len(containers),
        "approval_status": operation.approval_status,
        "submitted_by": operation.submitted_by,
        "approved_total_fob": operation.approved_total_fob,
        "approved_total_cif": operation.approved_total_cif,
        "approved_total_landed_cost": operation.approved_total_landed_cost,
        "exchange_rate": operation.exchange_rate,
    }

    fact = OperationalFactSummary(
        resource_type="purchase_operation",
        queried_at=now,
        fingerprint=fingerprint,
        metrics=metrics,
        summary_text=summary_text,
        access_granted=True,
    )

    return fact, findings
