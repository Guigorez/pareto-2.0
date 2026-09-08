"""Finance domain reading adapter for task execution context and deterministic checks."""

import calendar
from datetime import date, datetime
from decimal import Decimal
import hashlib
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.finance.models import FinancialCategory, FinancialPosting
from app.modules.tasks.execution_schemas import ExecutionFinding, OperationalFactSummary


def actor_can_view_finance(actor: dict) -> bool:
    """Check if actor is authorized to read company financial records using canonical access."""
    if not actor:
        return False
    if actor.get("is_superuser") is True:
        return True
    access = actor.get("organization_access")
    if access:
        if access.allows("finance.view") or access.allows("finance.manage"):
            return True
        team_ids = getattr(access, "team_ids", []) or []
        if any(
            access.allows("finance.view", target_scope="team", target_team_id=t)
            or access.allows("finance.manage", target_scope="team", target_team_id=t)
            for t in team_ids
        ):
            return True
    return False


def _parse_date(value: Any, default: date) -> date:
    if isinstance(value, date):
        return value
    if isinstance(value, str) and value.strip():
        try:
            return date.fromisoformat(value.strip())
        except ValueError:
            pass
    return default


def _compute_postings_fingerprint(postings: List[FinancialPosting]) -> str:
    """Deterministic SHA-256 hash across sorted postings in the scope."""
    items = []
    for p in sorted(postings, key=lambda item: item.id or 0):
        items.append(
            f"{p.id}:{p.amount}:{p.status}:{p.type}:{p.category_id}:"
            f"{p.due_date}:{p.competence_date}:{p.payment_date}:{p.beneficiary or ''}"
        )
    return hashlib.sha256(";".join(items).encode("utf-8")).hexdigest()


def _build_period_link(
    start_date: date,
    end_date: date,
    date_basis: str,
    posting_id: Optional[int] = None,
    task_id: Optional[int] = None,
) -> str:
    url = f"/financeiro/lancamentos?start_date={start_date.isoformat()}&end_date={end_date.isoformat()}&date_basis={date_basis}"
    if posting_id is not None:
        url += f"&posting_id={posting_id}"
    if task_id is not None:
        url += f"&from_task_id={task_id}"
    return url


def _build_posting_link(
    posting_id: int,
    task_id: Optional[int] = None,
) -> str:
    url = f"/financeiro/lancamentos?posting_id={posting_id}"
    if task_id is not None:
        url += f"&from_task_id={task_id}"
    return url


async def resolve_financial_period(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    parameters: Dict[str, Any],
    task_id: Optional[int] = None,
) -> Tuple[OperationalFactSummary, List[ExecutionFinding]]:
    """Query financial postings for a period and run deterministic checks."""
    now = utcnow()
    today = now.date()

    if not actor_can_view_finance(actor):
        fact = OperationalFactSummary(
            resource_type="financial_period",
            queried_at=now,
            fingerprint="",
            metrics={},
            summary_text="Acesso restrito aos dados financeiros desta empresa.",
            access_granted=False,
            error="Permissão 'finance.view' ou 'finance.manage' necessária.",
        )
        return fact, []

    # Temporal selector validation
    start_date = _parse_date(parameters.get("start_date"), today.replace(day=1))
    last_day_of_month = calendar.monthrange(today.year, today.month)[1]
    end_date = _parse_date(parameters.get("end_date"), today.replace(day=last_day_of_month))

    # Reject inverted ranges
    if start_date > end_date:
        start_date, end_date = end_date, start_date

    date_basis = str(parameters.get("date_basis") or "due_date").strip().lower()
    if date_basis not in {"due_date", "competence_date", "payment_date"}:
        date_basis = "due_date"

    # Query postings filtered strictly by company and date range
    statement = select(FinancialPosting).where(FinancialPosting.company_id == company_id)
    if date_basis == "competence_date":
        statement = statement.where(
            FinancialPosting.competence_date >= start_date,
            FinancialPosting.competence_date <= end_date,
        )
    elif date_basis == "payment_date":
        statement = statement.where(
            FinancialPosting.payment_date >= start_date,
            FinancialPosting.payment_date <= end_date,
        )
    else:
        statement = statement.where(
            FinancialPosting.due_date >= start_date,
            FinancialPosting.due_date <= end_date,
        )

    statement = statement.order_by(FinancialPosting.due_date, FinancialPosting.id)
    result = await db.execute(statement)
    all_postings: List[FinancialPosting] = list(result.scalars().all())
    total_count = len(all_postings)
    volume_exceeded = total_count > 1000
    postings: List[FinancialPosting] = all_postings[:1000] if volume_exceeded else all_postings

    # Full period precision arithmetic & cryptographic fingerprint
    payable_sum = sum((p.amount for p in all_postings if p.type == "payable"), Decimal("0.00"))
    receivable_sum = sum((p.amount for p in all_postings if p.type == "receivable"), Decimal("0.00"))
    paid_count = sum(1 for p in all_postings if p.status == "paid")
    pending_count = sum(1 for p in all_postings if p.status == "pending")
    overdue_count = sum(1 for p in all_postings if p.status == "overdue")

    fingerprint = _compute_postings_fingerprint(all_postings)

    metrics = {
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "date_basis": date_basis,
        "total_postings": total_count,
        "payable_total": float(payable_sum),
        "receivable_total": float(receivable_sum),
        "paid_count": paid_count,
        "pending_count": pending_count,
        "overdue_count": overdue_count,
        "is_partial": volume_exceeded,
    }

    date_basis_labels = {
        "due_date": "vencimento",
        "competence_date": "competência",
        "payment_date": "pagamento",
    }
    partial_notice = " [AVISO: conferência parcial >1.000 lançamentos]" if volume_exceeded else ""
    summary_text = (
        f"{total_count} lançamentos encontrados no período de "
        f"{start_date.strftime('%d/%m/%Y')} a {end_date.strftime('%d/%m/%Y')} "
        f"(base: {date_basis_labels.get(date_basis, date_basis)}). "
        f"A pagar: R$ {payable_sum:.2f} | A receber: R$ {receivable_sum:.2f}.{partial_notice}"
    )

    fact = OperationalFactSummary(
        resource_type="financial_period",
        queried_at=now,
        fingerprint=fingerprint,
        metrics=metrics,
        summary_text=summary_text,
        access_granted=True,
    )

    findings: List[ExecutionFinding] = []

    # Rule 1: EMPTY_PERIOD
    if total_count == 0:
        findings.append(ExecutionFinding(
            code="EMPTY_PERIOD",
            severity="info",
            status="insufficient_info",
            title="Nenhum registro no recorte",
            message=(
                f"Nenhum lançamento foi encontrado para o período de "
                f"{start_date.strftime('%d/%m/%Y')} a {end_date.strftime('%d/%m/%Y')} "
                f"(base temporal: {date_basis_labels.get(date_basis, date_basis)}). "
                f"Isto indica ausência de lançamentos, e não garantia de regularidade financeira."
            ),
            resource_type="financial_period",
            deep_link=_build_period_link(start_date, end_date, date_basis, task_id=task_id),
            suggested_action="Verificar se o período e a base temporal estão corretos ou registrar lançamentos.",
        ))
        return fact, findings

    # Rule 2: MISSING_CATEGORY
    for p in postings:
        if p.category_id is None:
            findings.append(ExecutionFinding(
                code="MISSING_CATEGORY",
                severity="warning",
                status="confirmed",
                title=f"Lançamento sem categoria: {p.title}",
                message=(
                    f"Lançamento #{p.id} ('{p.title}') no valor de R$ {p.amount:.2f} "
                    f"não possui categoria financeira associada."
                ),
                resource_type="financial_posting",
                resource_id=str(p.id),
                deep_link=_build_period_link(start_date, end_date, date_basis, posting_id=p.id, task_id=task_id),
                suggested_action="Abrir lançamento no financeiro e selecionar uma categoria.",
            ))

    # Rule 3: MISSING_PAYMENT_DATE
    for p in postings:
        if p.status == "paid" and not p.payment_date:
            findings.append(ExecutionFinding(
                code="MISSING_PAYMENT_DATE",
                severity="critical",
                status="confirmed",
                title=f"Pago sem data de liquidação: {p.title}",
                message=(
                    f"Lançamento #{p.id} ('{p.title}') consta com status 'Pago', "
                    f"mas não tem data de pagamento preenchida."
                ),
                resource_type="financial_posting",
                resource_id=str(p.id),
                deep_link=_build_period_link(start_date, end_date, date_basis, posting_id=p.id, task_id=task_id),
                suggested_action="Informar a data real de liquidação do pagamento.",
            ))

    # Rule 4: OVERDUE_PENDING
    for p in postings:
        if p.status == "pending" and p.due_date and p.due_date < today:
            findings.append(ExecutionFinding(
                code="OVERDUE_PENDING",
                severity="warning",
                status="confirmed",
                title=f"Vencido não baixado: {p.title}",
                message=(
                    f"Lançamento #{p.id} ('{p.title}') venceu em {p.due_date.strftime('%d/%m/%Y')} "
                    f"e ainda consta como pendente."
                ),
                resource_type="financial_posting",
                resource_id=str(p.id),
                deep_link=_build_period_link(start_date, end_date, date_basis, posting_id=p.id, task_id=task_id),
                suggested_action="Confirmar pagamento ou registrar justificativa de atraso.",
            ))

    # Rule 5: SUSPECTED_DUPLICATE
    # Group by (type, amount, due_date)
    grouped: Dict[Tuple[str, Decimal, Optional[date]], List[FinancialPosting]] = {}
    for p in postings:
        key = (p.type, p.amount, p.due_date)
        grouped.setdefault(key, []).append(p)

    for (p_type, p_amount, p_due), candidates in grouped.items():
        if len(candidates) > 1:
            for c in candidates:
                findings.append(ExecutionFinding(
                    code="SUSPECTED_DUPLICATE",
                    severity="warning",
                    status="suspect",
                    title=f"Candidato a duplicidade: {c.title}",
                    message=(
                        f"Lançamento #{c.id} possui mesmo valor (R$ {p_amount:.2f}), "
                        f"tipo ('{p_type}') e vencimento ({p_due.strftime('%d/%m/%Y') if p_due else 's/d'}) "
                        f"que outros {len(candidates) - 1} registro(s) no mesmo período. "
                        f"Candidato a duplicidade requer verificação manual; nunca exclua sem conferência."
                    ),
                    resource_type="financial_posting",
                    resource_id=str(c.id),
                    deep_link=_build_period_link(start_date, end_date, date_basis, posting_id=c.id, task_id=task_id),
                    suggested_action="Conferir comprovantes e confirmar se representam despesas distintas.",
                ))

    if volume_exceeded:
        findings.append(ExecutionFinding(
            code="VOLUME_LIMIT_EXCEEDED",
            severity="warning",
            status="confirmed",
            title="Limite de amostragem atingido (>1.000 lançamentos)",
            message=(
                f"O período consultado possui {total_count} lançamentos (acima de 1.000). "
                "Os totais e o hash de integridade cobrem todo o período, mas a conferência detalhada "
                "exige recortar intervalos menores para aprovação integral."
            ),
            resource_type="financial_period",
            deep_link=_build_period_link(start_date, end_date, date_basis, task_id=task_id),
            suggested_action="Refinar o intervalo de datas do vínculo para conferência integral de períodos menores.",
        ))

    return fact, findings


async def resolve_financial_posting(
    db: AsyncSession,
    company_id: int,
    actor: dict,
    posting_id_str: str,
    task_id: Optional[int] = None,
) -> Tuple[OperationalFactSummary, List[ExecutionFinding]]:
    """Query a single financial posting and evaluate its individual checks."""
    now = utcnow()
    today = now.date()

    if not actor_can_view_finance(actor):
        fact = OperationalFactSummary(
            resource_type="financial_posting",
            queried_at=now,
            fingerprint="",
            metrics={},
            summary_text="Acesso restrito aos dados financeiros desta empresa.",
            access_granted=False,
            error="Permissão 'finance.view' ou 'finance.manage' necessária.",
        )
        return fact, []

    try:
        posting_id = int(posting_id_str)
    except (ValueError, TypeError):
        fact = OperationalFactSummary(
            resource_type="financial_posting",
            queried_at=now,
            fingerprint="",
            summary_text="Identificador de lançamento inválido.",
            access_granted=True,
            error=f"ID inválido: {posting_id_str}",
        )
        return fact, []

    statement = select(FinancialPosting).where(
        FinancialPosting.company_id == company_id,
        FinancialPosting.id == posting_id,
    )
    result = await db.execute(statement)
    posting = result.scalar_one_or_none()
    if not posting:
        fact = OperationalFactSummary(
            resource_type="financial_posting",
            queried_at=now,
            fingerprint="",
            summary_text="Lançamento financeiro não encontrado nesta empresa.",
            access_granted=True,
            error=f"Lançamento #{posting_id} não encontrado.",
        )
        return fact, []

    fingerprint = _compute_postings_fingerprint([posting])
    fact = OperationalFactSummary(
        resource_type="financial_posting",
        queried_at=now,
        fingerprint=fingerprint,
        metrics={
            "id": posting.id,
            "title": posting.title,
            "amount": float(posting.amount),
            "status": posting.status,
            "type": posting.type,
            "due_date": posting.due_date.isoformat() if posting.due_date else None,
            "payment_date": posting.payment_date.isoformat() if posting.payment_date else None,
        },
        summary_text=f"Lançamento #{posting.id} ({posting.title}) - R$ {posting.amount:.2f} ({posting.status})",
        access_granted=True,
    )

    findings: List[ExecutionFinding] = []
    if posting.category_id is None:
        findings.append(ExecutionFinding(
            code="MISSING_CATEGORY",
            severity="warning",
            status="confirmed",
            title=f"Lançamento sem categoria: {posting.title}",
            message=f"Lançamento #{posting.id} não possui categoria financeira atribuída.",
            resource_type="financial_posting",
            resource_id=str(posting.id),
            deep_link=_build_posting_link(posting.id, task_id=task_id),
            suggested_action="Classificar categoria no módulo financeiro.",
        ))

    if posting.status == "paid" and not posting.payment_date:
        findings.append(ExecutionFinding(
            code="MISSING_PAYMENT_DATE",
            severity="critical",
            status="confirmed",
            title=f"Pago sem data de liquidação: {posting.title}",
            message=f"Lançamento #{posting.id} está marcado como 'paid', mas sem data de pagamento.",
            resource_type="financial_posting",
            resource_id=str(posting.id),
            deep_link=_build_posting_link(posting.id, task_id=task_id),
            suggested_action="Preencher a data de liquidação do pagamento.",
        ))

    return fact, findings
