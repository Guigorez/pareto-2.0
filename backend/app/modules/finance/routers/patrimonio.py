import json
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.dependencies import get_current_user, get_tenant_db as get_async_session
from app.core.time import utcnow
from app.modules.audit.service import audit_request_context, record_audit_event

from ..access import require_finance_capability
from ..models import FinancialPatrimonioState
from ..schemas import PatrimonioStateRead, PatrimonioStateUpdate

router = APIRouter()

_HISTORY_LIMIT = 100


def _loads_json(raw: Optional[str], default: Any) -> Any:
    if not raw:
        return default
    try:
        parsed = json.loads(raw)
        return parsed if parsed is not None else default
    except (json.JSONDecodeError, TypeError):
        return default


def _to_read_schema(row: Optional[FinancialPatrimonioState]) -> PatrimonioStateRead:
    if row is None:
        return PatrimonioStateRead(initialized=False)

    scope = row.scope if row.scope in ("propria", "animoshop", "consolidado") else "propria"
    return PatrimonioStateRead(
        initialized=True,
        scope=scope,  # type: ignore[arg-type]
        metric_overrides=_loads_json(row.metric_overrides_json, {}),
        animoshop_portfolio=_loads_json(row.animoshop_portfolio_json, None),
        bank_accounts=_loads_json(row.bank_accounts_json, None),
        history=_loads_json(row.history_json, []),
        updated_at=row.updated_at,
        updated_by_name=row.updated_by_name,
    )


@router.get("/patrimonio", response_model=PatrimonioStateRead)
async def get_patrimonio_state(
    request: Request,
    session: AsyncSession = Depends(get_async_session),
):
    """Return shared equity overrides, bank accounts, AnimoShop portfolio and edit history for the company."""
    company_id = request.state.company["id"]
    row = (
        await session.execute(
            select(FinancialPatrimonioState).where(FinancialPatrimonioState.company_id == company_id)
        )
    ).scalars().first()
    return _to_read_schema(row)


@router.put("/patrimonio", response_model=PatrimonioStateRead)
async def upsert_patrimonio_state(
    request: Request,
    payload: PatrimonioStateUpdate,
    session: AsyncSession = Depends(get_async_session),
):
    """Persist shared equity overrides, bank accounts, AnimoShop portfolio or edit history for the company."""
    actor = await require_finance_capability(request, session, "finance.manage")
    company_id = request.state.company["id"]

    current_user = get_current_user(request)
    actor_id = str(current_user.get("id") or actor.get("id") or "")
    actor_name = (
        current_user.get("name")
        or current_user.get("full_name")
        or current_user.get("email")
        or "Financeiro"
    )

    row = (
        await session.execute(
            select(FinancialPatrimonioState).where(FinancialPatrimonioState.company_id == company_id)
        )
    ).scalars().first()

    now = utcnow()
    created = row is None
    if row is None:
        row = FinancialPatrimonioState(
            company_id=company_id,
            created_at=now,
            updated_at=now,
        )
        session.add(row)

    updated_fields: List[str] = []
    if payload.scope is not None:
        row.scope = payload.scope
        updated_fields.append("scope")
    if payload.metric_overrides is not None:
        row.metric_overrides_json = json.dumps(payload.metric_overrides, ensure_ascii=False)
        updated_fields.append("metric_overrides")
    if payload.animoshop_portfolio is not None:
        row.animoshop_portfolio_json = json.dumps(payload.animoshop_portfolio, ensure_ascii=False)
        updated_fields.append("animoshop_portfolio")
    if payload.bank_accounts is not None:
        row.bank_accounts_json = json.dumps(payload.bank_accounts, ensure_ascii=False)
        updated_fields.append("bank_accounts")
    if payload.history is not None:
        capped_history: List[Dict[str, Any]] = payload.history[:_HISTORY_LIMIT]
        row.history_json = json.dumps(capped_history, ensure_ascii=False)
        updated_fields.append("history")

    row.updated_by_id = actor_id or None
    row.updated_by_name = actor_name
    row.updated_at = now

    await session.flush()
    await session.refresh(row)

    if updated_fields:
        record_audit_event(
            session,
            company_id=company_id,
            action="finance.patrimonio_created" if created else "finance.patrimonio_updated",
            entity_type="financial_patrimonio_state",
            entity_id=row.id,
            entity_label_snapshot="Posição Patrimonial & Contas",
            changes={"updated_fields": updated_fields},
            **audit_request_context(request),
        )

    return _to_read_schema(row)
