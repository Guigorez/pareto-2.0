import json
from typing import Any

from sqlalchemy import desc
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Session as SQLModelSession, select

from app.modules.audit.service import record_audit_event
from app.modules.bot_query.services._common import (
    _json_safe,
    _normalize_optional_sku,
    _run_sync_sqlmodel,
)
from app.modules.guilhermina.models import GuilherminaReport
from app.modules.sales.goals_service import GoalsService
from app.modules.sales.period_utils import get_current_period, get_periods_for_month

VALID_LUNETA_STATUSES = frozenset({"draft", "active", "completed"})


def _parse_weekly_config(raw: Any) -> list[dict[str, Any]]:
    if isinstance(raw, list):
        return raw
    if isinstance(raw, str) and raw.strip():
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, list) else []
        except Exception:
            return []
    return []


def _serialize_luneta_product(product: Any) -> dict[str, Any]:
    data = product.model_dump()
    data["weekly_config"] = _parse_weekly_config(data.get("weekly_config"))
    return _json_safe(data)


def _filter_sku_items(items: Any, sku_upper: str) -> Any:
    if not isinstance(items, list):
        return items
    filtered = []
    for item in items:
        if not isinstance(item, dict):
            continue
        code = str(item.get("product_code") or item.get("sku") or "").strip().upper()
        if code == sku_upper:
            filtered.append(item)
    return filtered


def _luneta_actor_author(actor: dict[str, Any]) -> str:
    return str(actor.get("name") or actor.get("email") or actor.get("id") or "Agente MCP")


async def list_company_luneta_cycles(
    db: AsyncSession,
    *,
    company_id: int,
) -> dict[str, Any]:
    cycles = await _run_sync_sqlmodel(
        db,
        lambda sm: GoalsService.get_all_cycles(sm, company_id),
    )
    return {
        "company_id": company_id,
        "cycles": _json_safe(cycles),
        "count": len(cycles),
        "read_only": True,
    }


async def get_company_luneta_period(
    db: AsyncSession,
    *,
    company_id: int,
    year: int,
    month: int,
    sku: str | None = None,
    include_context: bool = False,
    include_ai_insights: bool = True,
    include_sop_preview: bool = False,
    sheet_id: int | None = None,
) -> dict[str, Any]:
    sku_clean = _normalize_optional_sku(sku)
    sku_upper = sku_clean.upper() if sku_clean else None
    period_str = f"{year:04d}-{month:02d}"

    def _load(sm: SQLModelSession) -> dict[str, Any]:
        goal = GoalsService.get_goal_by_period(sm, year, month, company_id)
        products: list[dict[str, Any]] = []
        goal_data: dict[str, Any] | None = None
        if goal and goal.id is not None:
            goal_data = _json_safe(goal.model_dump())
            products = [_serialize_luneta_product(p) for p in GoalsService.get_goal_products(sm, goal.id)]

        performance = _json_safe(GoalsService.get_goal_performance_detail(sm, year, month, company_id))
        progress = _json_safe(GoalsService.get_goal_progress(sm, year, month, company_id))

        context_data: dict[str, Any] | None = None
        if include_context:
            context_data = _json_safe(GoalsService.get_goal_context(sm, year, month, company_id))

        ai_insights: dict[str, Any] | None = None
        if include_ai_insights:
            cached = sm.exec(
                select(GuilherminaReport)
                .where(
                    GuilherminaReport.company_id == company_id,
                    GuilherminaReport.agent_type == "luneta",
                    GuilherminaReport.period == period_str,
                )
                .order_by(desc(GuilherminaReport.updated_at))
                .limit(1)
            ).first()
            if cached:
                ai_insights = {
                    "macro": cached.get_macro(),
                    "micro": cached.get_micro(),
                    "metadata": {
                        "is_cached": True,
                        "report_id": cached.id,
                        "generated_at": cached.updated_at.strftime("%d/%m/%Y às %H:%M"),
                        "generated_by": cached.generated_by,
                    },
                }
            else:
                ai_insights = _json_safe(GoalsService.get_luneta_ai_insights(sm, year, month, company_id))

        sop_preview: dict[str, Any] | None = None
        if include_sop_preview:
            sop_preview = _json_safe(
                GoalsService.get_sop_preview(sm, year, month, company_id, sheet_id=sheet_id)
            )

        if sku_upper:
            products = _filter_sku_items(products, sku_upper)
            if isinstance(performance, dict) and "products" in performance:
                performance["products"] = _filter_sku_items(performance["products"], sku_upper)
            if isinstance(progress, dict) and "products" in progress:
                progress["products"] = _filter_sku_items(progress["products"], sku_upper)
            if isinstance(context_data, dict) and "products" in context_data:
                context_data["products"] = _filter_sku_items(context_data["products"], sku_upper)
            if isinstance(sop_preview, dict) and "products" in sop_preview:
                sop_preview["products"] = _filter_sku_items(sop_preview["products"], sku_upper)
            if isinstance(ai_insights, dict) and isinstance(ai_insights.get("micro"), dict):
                ai_insights["micro"] = {
                    k: v
                    for k, v in ai_insights["micro"].items()
                    if str(k).strip().upper() == sku_upper
                    or (isinstance(v, dict) and str(v.get("sku") or "").strip().upper() == sku_upper)
                }

        periods = _json_safe({
            "periods": get_periods_for_month(year, month),
            "current_period": get_current_period(),
        })
        return {
            "company_id": company_id,
            "year": year,
            "month": month,
            "period": period_str,
            "sku_filter": sku_clean,
            "periods": periods,
            "goal": goal_data,
            "products": products,
            "performance": performance,
            "progress": progress,
            "context": context_data,
            "ai_insights": ai_insights,
            "sop_preview": sop_preview,
            "read_only": True,
        }

    return await _run_sync_sqlmodel(db, _load)


async def save_company_luneta_goal(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict[str, Any],
    year: int,
    month: int,
    products: list[dict[str, Any]],
    status: str = "draft",
    request_id: str | None = None,
) -> dict[str, Any]:
    normalized_status = status.strip().lower()
    if normalized_status not in VALID_LUNETA_STATUSES:
        raise ValueError(f"Status inválido para meta da Luneta: {status}")

    cleaned_products: list[dict[str, Any]] = []
    for item in products:
        code = str(item.get("product_code") or "").strip()
        if not code:
            raise ValueError("Cada produto da Luneta precisa informar product_code não vazio.")
        entry: dict[str, Any] = {
            "product_code": code,
            "product_name": (str(item.get("product_name") or code).strip() or code),
            "target_volume": int(item.get("target_volume") or 0),
            "weekly_config": list(item.get("weekly_config") or []),
        }
        cleaned_products.append(entry)

    period_str = f"{year:04d}-{month:02d}"
    author = _luneta_actor_author(actor)

    def _save(sm: SQLModelSession) -> dict[str, Any]:
        before_goal = GoalsService.get_goal_by_period(sm, year, month, company_id)
        before_snapshot = (
            {
                "id": before_goal.id,
                "status": before_goal.status,
                "target_revenue": before_goal.target_revenue,
                "target_items": before_goal.target_items,
            }
            if before_goal and before_goal.id is not None
            else None
        )
        goal = GoalsService.save_goal(
            session=sm,
            year=year,
            month=month,
            company_id=company_id,
            products_data=cleaned_products,
            status=normalized_status,
            author=author,
            commit=False,
        )
        saved_products = (
            [_serialize_luneta_product(p) for p in GoalsService.get_goal_products(sm, goal.id)]
            if goal.id is not None
            else []
        )
        return {
            "before": before_snapshot,
            "goal": _json_safe(goal.model_dump()),
            "products": saved_products,
        }

    saved = await _run_sync_sqlmodel(db, _save)
    goal_data = saved["goal"]
    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.luneta.goal_saved",
        entity_type="smart_goal",
        entity_id=goal_data.get("id"),
        entity_label_snapshot=period_str,
        changes={
            "before": saved["before"],
            "after": {
                "status": goal_data.get("status"),
                "target_revenue": goal_data.get("target_revenue"),
                "target_items": goal_data.get("target_items"),
            },
            "product_count": len(saved["products"]),
        },
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    return {
        "company_id": company_id,
        "period": period_str,
        "goal": goal_data,
        "products": saved["products"],
        "read_only": False,
    }


async def list_company_luneta_logs(
    db: AsyncSession,
    *,
    company_id: int,
    year: int,
    month: int,
    sku: str | None = None,
    limit: int = 50,
) -> dict[str, Any]:
    sku_clean = _normalize_optional_sku(sku)
    period_str = f"{year:04d}-{month:02d}"
    logs = await _run_sync_sqlmodel(
        db,
        lambda sm: [
            _json_safe(entry.model_dump())
            for entry in GoalsService.get_activity_logs(
                session=sm,
                company_id=company_id,
                period=period_str,
                sku=sku_clean,
                limit=limit,
            )
        ],
    )
    return {
        "company_id": company_id,
        "period": period_str,
        "logs": logs,
        "count": len(logs),
        "read_only": True,
    }


async def create_company_luneta_log(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict[str, Any],
    year: int,
    month: int,
    description: str,
    action_type: str = "note",
    sku: str | None = None,
    product_name: str | None = None,
    week_number: int | None = None,
    old_value: str | None = None,
    new_value: str | None = None,
    request_id: str | None = None,
) -> dict[str, Any]:
    desc_clean = description.strip()
    if not desc_clean:
        raise ValueError("description não pode estar vazia.")
    action_clean = action_type.strip()
    if not action_clean:
        raise ValueError("action_type não pode estar vazio.")
    sku_clean = _normalize_optional_sku(sku)
    period_str = f"{year:04d}-{month:02d}"
    author = _luneta_actor_author(actor)

    log_data = await _run_sync_sqlmodel(
        db,
        lambda sm: _json_safe(
            GoalsService.create_activity_log(
                session=sm,
                company_id=company_id,
                period=period_str,
                sku=sku_clean,
                product_name=product_name.strip() if product_name and product_name.strip() else None,
                week_number=week_number,
                action_type=action_clean,
                old_value=old_value.strip() if old_value and old_value.strip() else None,
                new_value=new_value.strip() if new_value and new_value.strip() else None,
                author=author,
                description=desc_clean,
                commit=False,
            ).model_dump()
        ),
    )
    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.luneta.log_created",
        entity_type="goal_activity_log",
        entity_id=log_data.get("id"),
        entity_label_snapshot=sku_clean or period_str,
        changes={
            "action_type": action_clean,
            "sku": sku_clean,
            "week_number": week_number,
            "old_value": log_data.get("old_value"),
            "new_value": log_data.get("new_value"),
        },
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    return {
        "company_id": company_id,
        "period": period_str,
        "log": log_data,
        "read_only": False,
    }

