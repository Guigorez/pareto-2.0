"""Consultative HTTP surface for the Pareto Forecast Engine."""

from __future__ import annotations

from datetime import date, timedelta
import math

from fastapi import APIRouter, Depends, HTTPException, Query, Request
import numpy as np
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.dependencies import get_tenant_db
from app.core.config import settings
from app.core.time import utcnow
from app.modules.audit.service import audit_request_context, record_audit_event
from app.modules.purchase.access import require_procurement_capability

from .api_schemas import (
    DecisionReviewRequest,
    DecisionReviewResponse,
    ForecastComparisonRequest,
    ForecastComparisonResponse,
    ForecastProviderResponse,
    ForecastRecommendationRequest,
    ForecastRecommendationResponse,
    ForecastRunRequest,
    ForecastRunResponse,
    ForecastRunSummaryResponse,
    GeneratePurchaseOperationRequest,
    GeneratePurchaseOperationResponse,
    InventoryAlertResponse,
    InventoryScanResponse,
    PlannedPromotionPayload,
    PriceElasticityResponse,
    PromotionalScenarioPeriodDetail,
    PromotionalScenarioRequest,
    PromotionalScenarioResponse,
    ShadowAccuracyAuditResponse,
    SkuAccuracyMetric,
    SupplierOrderConsolidationRequest,
    SupplierOrderConsolidationResponse,
)
from .accuracy_monitor import ForecastAccuracyMonitor
from .decision_engine import (
    InventoryPolicy,
    consolidate_supplier_orders,
    recommend_purchase,
)
from .elasticity import estimate_price_elasticity
from .health_monitor import InventoryHealthMonitor
from .models import ForecastAlertRecord, ForecastDecisionRecord, ForecastRunRecord
from .procurement_bridge import create_import_operation_from_forecast
from .providers.base import ForecastProviderUnavailable
from .schemas import ForecastRequest, PlannedPromotion
from .service import ForecastService
from .series import future_periods


router = APIRouter()
forecast_service = ForecastService()


def _company_id(request: Request) -> int:
    """Resolve the active company without trusting a client-supplied ID."""

    company = getattr(request.state, "company", None)
    raw_company_id = company.get("id") if isinstance(company, dict) else None
    try:
        company_id = int(raw_company_id)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=400,
            detail="Contexto de empresa não fornecido.",
        ) from exc
    if company_id <= 0:
        raise HTTPException(
            status_code=400, detail="Contexto de empresa não fornecido."
        )
    return company_id


def _require_forecast_write_actions_enabled() -> None:
    """Keep official procurement writes behind an explicit deployment gate."""

    if not settings.FORECAST_WRITE_ACTIONS_ENABLED:
        raise HTTPException(
            status_code=503,
            detail=(
                "A criação de operações de compra pelo Forecast Engine está "
                "desabilitada neste ambiente."
            ),
        )


@router.post(
    "/forecast",
    response_model=ForecastRunResponse,
    summary="Forecast consultivo de demanda",
)
async def create_forecast(
    payload: ForecastRunRequest,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
) -> ForecastRunResponse:
    """Forecast one SKU using local tenant data, without persisting decisions."""

    company_id = _company_id(request)
    try:
        run = await forecast_service.forecast_from_repository(
            session,
            company_id,
            payload.start_date,
            payload.end_date,
            payload.horizon,
            sku=payload.sku,
            provider=payload.provider,
            frequency=payload.frequency,
            channel=payload.channel,
            quantiles=payload.quantiles,
            seasonal_period=payload.seasonal_period,
            include_empty=payload.include_empty,
            include_terminal_statuses=payload.include_terminal_statuses,
            run_backtest=payload.run_backtest,
            min_train_size=payload.min_train_size,
            step=payload.step,
        )

        response_data = run.to_dict()
        if payload.persist:
            run_record = await forecast_service.persist_forecast_run(
                session,
                company_id,
                run,
                start_date=payload.start_date,
                end_date=payload.end_date,
            )
            response_data.setdefault("metadata", {})["persist_run_id"] = run_record.id

    except ForecastProviderUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        # Invalid provider, date/range or missing SKU are client-correctable
        # errors.  They must not become generic 500 responses for agents.
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return ForecastRunResponse.model_validate(response_data)


@router.post(
    "/compare",
    response_model=ForecastComparisonResponse,
    summary="Comparar providers de forecast",
)
async def compare_forecast(
    payload: ForecastComparisonRequest,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
) -> ForecastComparisonResponse:
    """Backtest candidates on the active tenant's SKU without persisting changes."""

    company_id = _company_id(request)
    try:
        run = await forecast_service.compare_from_repository(
            session,
            company_id,
            payload.start_date,
            payload.end_date,
            payload.horizon,
            sku=payload.sku,
            providers=payload.providers,
            frequency=payload.frequency,
            channel=payload.channel,
            quantiles=payload.quantiles,
            include_empty=payload.include_empty,
            include_terminal_statuses=payload.include_terminal_statuses,
            min_train_size=payload.min_train_size,
            step=payload.step,
            target_coverage=payload.target_coverage,
        )
    except ForecastProviderUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return ForecastComparisonResponse.model_validate(run.to_dict())


@router.post(
    "/recommendation",
    response_model=ForecastRecommendationResponse,
    summary="Simular recomendação de reposição",
)
async def create_purchase_recommendation(
    payload: ForecastRecommendationRequest,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
) -> ForecastRecommendationResponse:
    """Combine forecast and stock policy without creating a purchase order."""

    company_id = _company_id(request)
    try:
        run = await forecast_service.forecast_from_repository(
            session,
            company_id,
            payload.start_date,
            payload.end_date,
            payload.horizon,
            sku=payload.sku,
            provider=payload.provider,
            frequency=payload.frequency,
            channel=payload.channel,
            quantiles=payload.quantiles,
            seasonal_period=payload.seasonal_period,
            include_empty=payload.include_empty,
            include_terminal_statuses=payload.include_terminal_statuses,
            run_backtest=payload.run_backtest,
            min_train_size=payload.min_train_size,
            step=payload.step,
        )
        policy = InventoryPolicy(
            current_stock=payload.current_stock,
            lead_time_periods=payload.lead_time_periods,
            frequency=payload.frequency,
            review_periods=payload.review_periods,
            service_level=payload.service_level,
            min_order_quantity=payload.min_order_quantity,
            order_multiple=payload.order_multiple,
            inbound_by_period=payload.inbound_by_period,
            cost_price=payload.cost_price,
            order_fixed_cost=payload.order_fixed_cost,
            holding_rate_annual=payload.holding_rate_annual,
            supplier_id=payload.supplier_id,
            supplier_name=payload.supplier_name,
            min_supplier_order_value=payload.min_supplier_order_value,
            cbm_per_unit=payload.cbm_per_unit,
            weight_kg_per_unit=payload.weight_kg_per_unit,
            master_box_qty=payload.master_box_qty,
            max_coverage_periods=payload.max_coverage_periods,
        )
        recommendation = forecast_service.recommend_purchase(
            run,
            policy,
            future_dates=future_periods(
                run.series.dates[-1],
                run.series.frequency,
                run.result.horizon,
            ),
        )

        metadata = {
            **run.metadata,
            "recommendation_status": recommendation.status,
        }

        if payload.persist:
            run_record = await forecast_service.persist_forecast_run(
                session,
                company_id,
                run,
                start_date=payload.start_date,
                end_date=payload.end_date,
                commit=False,
            )
            decision_record = await forecast_service.persist_purchase_decision(
                session,
                company_id,
                run_record.id,
                run.series.series_id,
                recommendation,
                policy,
                commit=False,
            )
            await session.commit()
            metadata["persist_run_id"] = run_record.id
            metadata["decision_id"] = decision_record.id

    except ForecastProviderUnavailable as exc:
        await session.rollback()
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception:
        await session.rollback()
        raise

    return ForecastRecommendationResponse.model_validate(
        {
            "series": run.series.to_dict(),
            "forecast": run.result.to_dict(),
            "recommendation": recommendation.to_dict(),
            "metadata": metadata,
        }
    )


@router.get(
    "/runs/{sku}",
    response_model=list[ForecastRunSummaryResponse],
    summary="Histórico de execuções de forecast por SKU",
)
async def list_forecast_runs_for_sku(
    sku: str,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
) -> list[ForecastRunSummaryResponse]:
    """Retrieve previous persisted forecast executions for this SKU."""

    company_id = _company_id(request)
    clean_sku = sku.strip()
    stmt = (
        select(ForecastRunRecord)
        .where(
            ForecastRunRecord.company_id == company_id,
            ForecastRunRecord.series_id == clean_sku,
        )
        .order_by(ForecastRunRecord.created_at.desc())
        .limit(50)
    )
    rows = (await session.execute(stmt)).scalars().all()
    return [
        ForecastRunSummaryResponse(
            id=row.id,
            company_id=row.company_id,
            series_id=row.series_id,
            provider=row.provider,
            model_version=row.model_version,
            frequency=row.frequency,
            horizon=row.horizon,
            start_date=row.start_date,
            end_date=row.end_date,
            created_at=row.created_at.isoformat(),
        )
        for row in rows
    ]


@router.post(
    "/decisions/{decision_id}/review",
    response_model=DecisionReviewResponse,
    summary="Revisão e alçada humana para recomendação de compra",
)
async def review_purchase_decision(
    decision_id: int,
    payload: DecisionReviewRequest,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
) -> DecisionReviewResponse:
    """Register a human buyer's approval, rejection or manual quantity adjustment."""

    company_id = _company_id(request)
    actor = await require_procurement_capability(
        request, session, "procurement.orders_manage"
    )
    decision = await session.get(ForecastDecisionRecord, decision_id)
    if not decision or decision.company_id != company_id:
        raise HTTPException(
            status_code=404, detail="Decisão de reposição não encontrada."
        )
    if decision.review_decision is not None:
        raise HTTPException(
            status_code=409,
            detail="Esta decisão já foi revisada e não pode ser revisada novamente.",
        )
    if payload.decision == "modified" and payload.modified_quantity is None:
        raise HTTPException(
            status_code=400,
            detail="modified_quantity é obrigatório quando a decisão é 'modified'.",
        )

    now = utcnow()
    reviewer_id = str(actor.get("id") or "").strip()
    if not reviewer_id:
        raise HTTPException(status_code=401, detail="Identidade do revisor não fornecida.")
    decision.reviewed_by = reviewer_id
    decision.reviewed_at = now
    decision.review_decision = payload.decision
    decision.review_notes = payload.notes
    decision.requires_approval = False

    if payload.decision == "modified":
        assert payload.modified_quantity is not None
        decision.modified_quantity = payload.modified_quantity
    elif payload.decision == "approved":
        decision.modified_quantity = decision.suggested_quantity
    elif payload.decision == "rejected":
        decision.modified_quantity = 0.0

    session.add(decision)
    record_audit_event(
        session,
        company_id=company_id,
        action="forecast.decision_reviewed",
        entity_type="forecast_decision",
        entity_id=decision.id,
        entity_label_snapshot=decision.series_id,
        changes={
            "decision": payload.decision,
            "modified_quantity": decision.modified_quantity,
            "reviewed_by": reviewer_id,
            "notes": payload.notes,
        },
        **audit_request_context(request),
    )
    try:
        await session.commit()
        await session.refresh(decision)
    except Exception:
        await session.rollback()
        raise

    return DecisionReviewResponse(
        id=decision.id,
        run_id=decision.run_id,
        company_id=decision.company_id,
        series_id=decision.series_id,
        status=decision.status,
        suggested_quantity=decision.suggested_quantity,
        modified_quantity=decision.modified_quantity,
        requires_approval=decision.requires_approval,
        reviewed_by=decision.reviewed_by,
        reviewed_at=decision.reviewed_at.isoformat() if decision.reviewed_at else None,
        review_decision=decision.review_decision,
        review_notes=decision.review_notes,
    )


@router.get(
    "/providers",
    response_model=list[ForecastProviderResponse],
    summary="Providers de forecast disponíveis",
)
async def list_forecast_providers(request: Request) -> list[ForecastProviderResponse]:
    """List providers enabled for this deployment after tenant resolution."""

    _company_id(request)
    return [
        ForecastProviderResponse.model_validate(description)
        for description in forecast_service.engine.describe_providers()
    ]


@router.post(
    "/supplier-orders/consolidate",
    response_model=SupplierOrderConsolidationResponse,
    summary="Consolidação de compras por fornecedor com smart top-up",
)
async def consolidate_supplier_order_endpoint(
    payload: SupplierOrderConsolidationRequest,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
) -> SupplierOrderConsolidationResponse:
    """Generate individual SKU recommendations and consolidate into a supplier order."""
    company_id = _company_id(request)
    if not payload.items:
        raise HTTPException(status_code=400, detail="items cannot be empty")

    from .decision_engine import PurchaseRecommendation

    recommendation_responses: list[ForecastRecommendationResponse] = []
    recs: list[PurchaseRecommendation] = []

    for item_payload in payload.items:
        res = await create_purchase_recommendation(item_payload, request, session)
        recommendation_responses.append(res)
        rec_data = res.recommendation
        rec = PurchaseRecommendation(
            series_id=rec_data.get("series_id"),
            provider=rec_data.get("provider", "unknown"),
            status=rec_data.get("status", "covered"),
            suggested_quantity=float(rec_data.get("suggested_quantity", 0.0)),
            current_stock=float(rec_data.get("current_stock", 0.0)),
            inbound_quantity=float(rec_data.get("inbound_quantity", 0.0)),
            stock_position=float(rec_data.get("stock_position", 0.0)),
            protection_periods=int(rec_data.get("protection_periods", 1)),
            expected_demand=float(rec_data.get("expected_demand", 0.0)),
            service_level_demand=float(rec_data.get("service_level_demand", 0.0)),
            safety_stock=float(rec_data.get("safety_stock", 0.0)),
            stockout_probability=float(rec_data.get("stockout_probability", 0.0)),
            likely_stockout_period=rec_data.get("likely_stockout_period"),
            likely_stockout_date=None,
            requires_approval=bool(rec_data.get("requires_approval", False)),
            reorder_point=float(rec_data.get("reorder_point", 0.0)),
            target_stock=float(rec_data.get("target_stock", 0.0)),
            economic_order_quantity=rec_data.get("economic_order_quantity"),
            cost_price=float(rec_data.get("cost_price", 0.0)),
            estimated_order_value=float(rec_data.get("estimated_order_value", 0.0)),
            is_reorder_triggered=bool(rec_data.get("is_reorder_triggered", False)),
            supplier_id=payload.supplier_id or rec_data.get("supplier_id"),
            supplier_name=payload.supplier_name or rec_data.get("supplier_name"),
            cbm_total=float(rec_data.get("cbm_total", 0.0)),
            weight_kg_total=float(rec_data.get("weight_kg_total", 0.0)),
            metadata=rec_data.get("metadata", {}),
        )
        recs.append(rec)

    consolidated = consolidate_supplier_orders(
        recs,
        supplier_id=payload.supplier_id,
        supplier_name=payload.supplier_name,
        min_order_value=payload.min_order_value,
        container_type=payload.container_type,
        container_cbm_capacity=payload.container_cbm_capacity,
        container_weight_capacity_kg=payload.container_weight_capacity_kg,
        budget_ceiling=payload.budget_ceiling,
        max_coverage_periods=payload.max_coverage_periods,
    )

    return SupplierOrderConsolidationResponse.model_validate(
        {
            "supplier_id": consolidated.supplier_id,
            "supplier_name": consolidated.supplier_name,
            "items": [item.model_dump() for item in recommendation_responses],
            "total_quantity": consolidated.total_quantity,
            "total_value": consolidated.total_value,
            "min_order_value": consolidated.min_order_value,
            "meets_minimum_value": consolidated.meets_minimum_value,
            "value_deficit": consolidated.value_deficit,
            "total_cbm": consolidated.total_cbm,
            "total_weight_kg": consolidated.total_weight_kg,
            "containers_required": consolidated.containers_required,
            "budget_ceiling": consolidated.budget_ceiling,
            "budget_exceeded": consolidated.budget_exceeded,
            "top_up_suggestions": list(consolidated.top_up_suggestions),
            "metadata": {
                **consolidated.metadata,
                "company_id": company_id,
            },
        }
    )


@router.post(
    "/purchase-orders/create-from-recommendation",
    response_model=GeneratePurchaseOperationResponse,
    summary="Gerar processo de importação e container oficial a partir de recomendação",
)
async def create_purchase_order_from_recommendation(
    payload: GeneratePurchaseOperationRequest,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
) -> GeneratePurchaseOperationResponse:
    """Create an official purchase operation from one approved decision.

    This is deliberately a gated write.  The request cannot introduce a new
    SKU, quantity or supplier that is not represented by the approved
    forecast decision, and retries are rejected after the decision is linked
    to an operation.
    """
    _require_forecast_write_actions_enabled()
    company_id = _company_id(request)
    await require_procurement_capability(
        request, session, "procurement.operations_manage"
    )
    existing_key = (
        await session.execute(
            select(ForecastDecisionRecord).where(
                ForecastDecisionRecord.company_id == company_id,
                ForecastDecisionRecord.purchase_idempotency_key
                == payload.idempotency_key,
            )
        )
    ).scalars().first()
    if existing_key is not None and existing_key.id != payload.decision_id:
        raise HTTPException(
            status_code=409,
            detail="A chave de idempotência já foi usada por outra decisão.",
        )
    decision = await session.get(ForecastDecisionRecord, payload.decision_id)
    if not decision or decision.company_id != company_id:
        raise HTTPException(
            status_code=404, detail="Decisão de reposição não encontrada."
        )

    if decision.purchase_operation_id is not None:
        raise HTTPException(
            status_code=409,
            detail="Esta decisão já está vinculada a uma operação de compra.",
        )
    if decision.purchase_idempotency_key is not None:
        raise HTTPException(
            status_code=409,
            detail="Esta decisão já possui uma tentativa de criação registrada.",
        )
    if decision.review_decision not in {"approved", "modified"}:
        raise HTTPException(
            status_code=409,
            detail="A decisão precisa estar aprovada por um comprador autorizado.",
        )
    if decision.requires_approval:
        raise HTTPException(
            status_code=409,
            detail="A decisão ainda requer aprovação humana.",
        )
    if not decision.supplier_name:
        raise HTTPException(
            status_code=409,
            detail="A decisão não possui fornecedor validado.",
        )
    if len(payload.items) != 1:
        raise HTTPException(
            status_code=400,
            detail="Uma operação derivada de decisão deve conter exatamente um item.",
        )

    item = payload.items[0]
    if item.sku.strip() != decision.series_id.strip():
        raise HTTPException(
            status_code=409,
            detail="O SKU do item não corresponde à decisão aprovada.",
        )
    if payload.supplier_name.strip().casefold() != decision.supplier_name.strip().casefold():
        raise HTTPException(
            status_code=409,
            detail="O fornecedor do payload não corresponde ao fornecedor aprovado.",
        )
    if item.supplier and item.supplier.strip().casefold() != payload.supplier_name.strip().casefold():
        raise HTTPException(
            status_code=409,
            detail="O fornecedor do item não corresponde ao fornecedor da operação.",
        )

    expected_quantity = (
        decision.modified_quantity
        if decision.modified_quantity is not None
        else decision.suggested_quantity
    )
    if expected_quantity <= 0 or not math.isclose(
        float(item.quantity), float(expected_quantity), rel_tol=0.0, abs_tol=1e-6
    ):
        raise HTTPException(
            status_code=409,
            detail="A quantidade do item não corresponde à decisão aprovada.",
        )
    if decision.cost_price is None or decision.cost_price <= 0.0:
        raise HTTPException(
            status_code=409,
            detail="A decisão não possui custo unitário validado.",
        )
    effective_brl = (
        float(item.unit_cost_fob_usd) * float(payload.exchange_rate)
        if item.unit_cost_fob_usd > 0.0
        else float(item.unit_cost_brl)
    )
    if effective_brl <= 0.0 or not math.isclose(
        effective_brl,
        float(decision.cost_price),
        rel_tol=0.0,
        abs_tol=0.01,
    ):
        raise HTTPException(
            status_code=409,
            detail="O custo do item não corresponde ao custo validado na decisão.",
        )
    if item.unit_cost_brl > 0.0 and not math.isclose(
        float(item.unit_cost_brl),
        float(decision.cost_price),
        rel_tol=0.0,
        abs_tol=0.01,
    ):
        raise HTTPException(
            status_code=409,
            detail="unit_cost_brl não corresponde ao custo validado na decisão.",
        )

    try:
        result = await create_import_operation_from_forecast(
            session, company_id, payload, commit=False
        )
        decision.purchase_operation_id = result.operation_id
        decision.purchase_idempotency_key = payload.idempotency_key
        session.add(decision)
        record_audit_event(
            session,
            company_id=company_id,
            action="forecast.purchase_operation_created",
            entity_type="forecast_decision",
            entity_id=decision.id,
            entity_label_snapshot=decision.series_id,
            changes={
                "operation_id": result.operation_id,
                "container_id": result.container_id,
                "quantity": item.quantity,
                "supplier_name": payload.supplier_name,
                "idempotency_key": payload.idempotency_key,
            },
            **audit_request_context(request),
        )
        await session.commit()
        return result
    except Exception:
        await session.rollback()
        raise


@router.post(
    "/alerts/scan",
    response_model=InventoryScanResponse,
    summary="Executar varredura proativa de saúde e riscos de estoque",
)
async def scan_inventory_health(
    request: Request,
    lead_time_days: int = 84,
    session: AsyncSession = Depends(get_tenant_db),
) -> InventoryScanResponse:
    """Trigger an autonomous health scan to detect imminent stockouts, overstock, and dead stock."""
    company_id = _company_id(request)
    await require_procurement_capability(request, session, "procurement.orders_manage")
    monitor = InventoryHealthMonitor()
    summary = await monitor.scan_company_inventory(
        session, company_id, default_lead_time_days=lead_time_days
    )
    return InventoryScanResponse.model_validate(summary.to_dict())


@router.get(
    "/alerts",
    response_model=list[InventoryAlertResponse],
    summary="Listar alertas proativos de estoque da empresa",
)
async def list_inventory_alerts(
    request: Request,
    status: str = "active",
    severity: str | None = None,
    sku: str | None = None,
    session: AsyncSession = Depends(get_tenant_db),
) -> list[InventoryAlertResponse]:
    """Query active, acknowledged, or historical stockout and overstock alerts."""
    company_id = _company_id(request)
    stmt = select(ForecastAlertRecord).where(
        ForecastAlertRecord.company_id == company_id,
        ForecastAlertRecord.status == status,
    )
    if severity:
        stmt = stmt.where(ForecastAlertRecord.severity == severity)
    if sku:
        stmt = stmt.where(ForecastAlertRecord.sku == sku.strip())

    stmt = stmt.order_by(ForecastAlertRecord.financial_impact.desc())
    rows = (await session.execute(stmt)).scalars().all()

    return [
        InventoryAlertResponse(
            id=row.id,
            company_id=row.company_id,
            sku=row.sku,
            product_name=row.product_name,
            alert_type=row.alert_type,
            severity=row.severity,
            current_stock=row.current_stock,
            inbound_stock=row.inbound_stock,
            projected_weekly_demand=row.projected_weekly_demand,
            coverage_days=row.coverage_days,
            lead_time_days=row.lead_time_days,
            stockout_date=row.stockout_date,
            financial_impact=row.financial_impact,
            revenue_at_risk=row.revenue_at_risk,
            margin_at_risk=row.margin_at_risk,
            capital_at_risk=row.capital_at_risk,
            price_source=row.price_source,
            data_confidence=row.data_confidence,
            suggested_action=row.suggested_action,
            status=row.status,
            acknowledged_by=row.acknowledged_by,
            created_at=row.created_at.isoformat(),
        )
        for row in rows
    ]


@router.post(
    "/alerts/{alert_id}/acknowledge",
    response_model=InventoryAlertResponse,
    summary="Marcar alerta de estoque como ciente pelo comprador",
)
async def acknowledge_inventory_alert(
    alert_id: int,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
) -> InventoryAlertResponse:
    """Acknowledge an active inventory alert without dismissing its record."""
    company_id = _company_id(request)
    actor = await require_procurement_capability(
        request, session, "procurement.orders_manage"
    )
    alert = await session.get(ForecastAlertRecord, alert_id)
    if not alert or alert.company_id != company_id:
        raise HTTPException(status_code=404, detail="Alerta de estoque não encontrado.")

    actor_id = str(actor.get("id") or "").strip()
    if not actor_id:
        raise HTTPException(status_code=401, detail="Identidade do comprador não fornecida.")

    now = utcnow()
    alert.status = "acknowledged"
    alert.acknowledged_by = actor_id
    alert.acknowledged_at = now
    alert.updated_at = now
    session.add(alert)
    record_audit_event(
        session,
        company_id=company_id,
        action="forecast.inventory_alert_acknowledged",
        entity_type="forecast_alert",
        entity_id=alert.id,
        entity_label_snapshot=alert.sku,
        changes={"acknowledged_by": actor_id, "previous_status": "active"},
        **audit_request_context(request),
    )
    try:
        await session.commit()
        await session.refresh(alert)
    except Exception:
        await session.rollback()
        raise

    return InventoryAlertResponse(
        id=alert.id,
        company_id=alert.company_id,
        sku=alert.sku,
        product_name=alert.product_name,
        alert_type=alert.alert_type,
        severity=alert.severity,
        current_stock=alert.current_stock,
        inbound_stock=alert.inbound_stock,
        projected_weekly_demand=alert.projected_weekly_demand,
        coverage_days=alert.coverage_days,
        lead_time_days=alert.lead_time_days,
        stockout_date=alert.stockout_date,
        financial_impact=alert.financial_impact,
        revenue_at_risk=alert.revenue_at_risk,
        margin_at_risk=alert.margin_at_risk,
        capital_at_risk=alert.capital_at_risk,
        price_source=alert.price_source,
        data_confidence=alert.data_confidence,
        suggested_action=alert.suggested_action,
        status=alert.status,
        acknowledged_by=alert.acknowledged_by,
        created_at=alert.created_at.isoformat(),
    )


@router.post(
    "/scenarios/simulate-promo",
    response_model=PromotionalScenarioResponse,
    summary="Simulação What-If de cenários promocionais (Promo Lift & Elasticidade)",
)
async def simulate_promotional_scenario(
    payload: PromotionalScenarioRequest,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
) -> PromotionalScenarioResponse:
    company_id = _company_id(request)
    if payload.company_id != company_id:
        raise HTTPException(
            status_code=403, detail="Acesso negado para a empresa informada."
        )

    series = await forecast_service.load_series(
        session,
        company_id=company_id,
        sku=payload.sku,
        start_date=payload.start_date,
        end_date=payload.end_date,
        channel=payload.channel,
    )
    if series is None or series.context_length == 0:
        raise HTTPException(
            status_code=404,
            detail=f"Histórico de demanda não encontrado para SKU '{payload.sku}' no período informado.",
        )

    # Convert payloads to PlannedPromotion objects
    promotions = tuple(
        PlannedPromotion(
            name=p.name,
            period_start=p.period_start,
            duration_periods=p.duration_periods,
            expected_lift=p.expected_lift,
            discount_percentage=p.discount_percentage,
        )
        for p in payload.promotions
    )

    target = (
        series.uncensored_values()
        if series.stockout_periods > 0
        else series.values
    )
    as_of = series.dates[-1] if series.dates else payload.end_date
    past_covariates = (
        {"relative_price": series.relative_prices}
        if series.relative_prices
        else None
    )

    # 1. Base forecast (no planned promotions)
    base_req = ForecastRequest(
        target=target,
        horizon=payload.horizon,
        series_id=payload.sku,
        as_of=as_of,
        past_covariates=past_covariates,
    )
    provider = forecast_service.engine.get_provider("adaptive_mean_reversion")
    base_res = provider.forecast(base_req)

    # 2. Promo forecast (with planned promotions)
    promo_req = ForecastRequest(
        target=target,
        horizon=payload.horizon,
        series_id=payload.sku,
        as_of=as_of,
        past_covariates=past_covariates,
        planned_promotions=promotions,
    )
    promo_res = provider.forecast(promo_req)

    # Replenishment policies
    policy = InventoryPolicy(
        current_stock=payload.current_stock,
        lead_time_periods=payload.lead_time_weeks,
        inbound_by_period=payload.inbound_by_period,
        service_level=payload.service_level,
        cost_price=payload.cost_price,
        cbm_per_unit=payload.cbm_per_unit,
        weight_kg_per_unit=payload.weight_kg_per_unit,
    )
    future_dates = [
        as_of + timedelta(days=7 * (i + 1))
        for i in range(payload.horizon)
    ]
    base_rec = recommend_purchase(base_res, policy, future_dates=future_dates)
    promo_rec = recommend_purchase(promo_res, policy, future_dates=future_dates)

    base_tot = float(np.sum(base_res.point_forecast))
    promo_tot = float(np.sum(promo_res.point_forecast))
    inc_units = max(promo_tot - base_tot, 0.0)
    pct_inc = (inc_units / base_tot * 100.0) if base_tot > 0 else 0.0

    # Pricing premisses for margin impact (Gate 6)
    base_price = (
        payload.selling_price
        if payload.selling_price > 0.0
        else (payload.cost_price * 1.5 if payload.cost_price > 0.0 else 0.0)
    )
    cost_price = payload.cost_price

    # Simulate inventory balance and detect stockout risk period-by-period
    timeline: list[PromotionalScenarioPeriodDetail] = []
    running_stock = float(payload.current_stock)
    inbound_schedule = list(payload.inbound_by_period) + [0.0] * max(
        0, payload.horizon - len(payload.inbound_by_period)
    )
    stockout_risk_flag = False
    stockout_week_index: int | None = None

    estimated_revenue_promo = 0.0
    estimated_margin_promo = 0.0

    for i in range(payload.horizon):
        bp = float(base_res.point_forecast[i])
        pp = float(promo_res.point_forecast[i])
        active_p = next(
            (
                p
                for p in promotions
                if p.period_start <= i < p.period_start + p.duration_periods
            ),
            None,
        )
        has_promo = active_p is not None
        discount = active_p.discount_percentage if active_p else 0.0
        effective_price = base_price * (1.0 - discount)

        # Financial tracking
        estimated_revenue_promo += pp * effective_price
        estimated_margin_promo += pp * (effective_price - cost_price)

        # Inventory balance
        running_stock += float(inbound_schedule[i])
        running_stock -= pp
        is_stockout_period = running_stock <= 0.0

        if is_stockout_period and not stockout_risk_flag:
            stockout_risk_flag = True
            stockout_week_index = i

        timeline.append(
            PromotionalScenarioPeriodDetail(
                period_index=i,
                date=future_dates[i].isoformat(),
                base_demand=round(bp, 1),
                promo_demand=round(pp, 1),
                lift_factor=round(pp / bp, 2) if bp > 0 else 1.0,
                has_active_promotion=has_promo,
                projected_ending_stock=round(max(0.0, running_stock), 1),
                is_stockout=is_stockout_period,
            )
        )

    estimated_revenue_base = float(base_tot * base_price)
    estimated_margin_base = float(base_tot * (base_price - cost_price))
    margin_impact = float(estimated_margin_promo - estimated_margin_base)

    inc_order_units = max(
        promo_rec.suggested_quantity - base_rec.suggested_quantity, 0.0
    )
    inc_order_val = float(inc_order_units * payload.cost_price)
    inc_cbm = max(promo_rec.cbm_total - base_rec.cbm_total, 0.0)

    return PromotionalScenarioResponse(
        sku=payload.sku,
        horizon=payload.horizon,
        base_total_demand=round(base_tot, 1),
        promo_total_demand=round(promo_tot, 1),
        incremental_demand_units=round(inc_units, 1),
        demand_increase_pct=round(pct_inc, 1),
        base_suggested_order=base_rec.suggested_quantity,
        promo_suggested_order=promo_rec.suggested_quantity,
        incremental_order_units=round(inc_order_units, 1),
        incremental_order_value=round(inc_order_val, 2),
        base_cbm=round(base_rec.cbm_total, 2),
        promo_cbm=round(promo_rec.cbm_total, 2),
        incremental_cbm=round(inc_cbm, 2),
        estimated_revenue_base=round(estimated_revenue_base, 2),
        estimated_revenue_promo=round(estimated_revenue_promo, 2),
        estimated_margin_base=round(estimated_margin_base, 2),
        estimated_margin_promo=round(estimated_margin_promo, 2),
        margin_impact=round(margin_impact, 2),
        stockout_risk_flag=stockout_risk_flag,
        stockout_week_index=stockout_week_index,
        promotions_applied=[p.name for p in promotions],
        timeline=timeline,
    )


@router.get(
    "/analytics/elasticity/{sku}",
    response_model=PriceElasticityResponse,
    summary="Análise econométrica de elasticidade-preço da demanda (PED)",
)
async def get_sku_price_elasticity(
    sku: str,
    request: Request,
    start_date: date = Query(default=date(2023, 1, 1)),
    end_date: date = Query(default_factory=lambda: date.today()),
    channel: str | None = Query(default=None),
    session: AsyncSession = Depends(get_tenant_db),
) -> PriceElasticityResponse:
    company_id = _company_id(request)
    series = await forecast_service.load_series(
        session,
        company_id=company_id,
        sku=sku,
        start_date=start_date,
        end_date=end_date,
        channel=channel,
    )
    if series is None or series.context_length == 0:
        raise HTTPException(
            status_code=404,
            detail=f"Histórico de vendas não encontrado para o SKU '{sku}'.",
        )

    res = estimate_price_elasticity(series)
    return PriceElasticityResponse(
        sku=res.sku,
        elasticity_coefficient=res.elasticity_coefficient,
        classification=res.classification,
        r_squared=res.r_squared,
        sample_size=res.sample_size,
        min_historical_price=res.min_historical_price,
        max_historical_price=res.max_historical_price,
        mean_historical_price=res.mean_historical_price,
        optimal_promotional_discount_pct=res.optimal_promotional_discount_pct,
        interpretation=res.interpretation,
    )


@router.get(
    "/analytics/shadow-accuracy",
    response_model=ShadowAccuracyAuditResponse,
    summary="Auditoria de acurácia realizada (shadow mode) e drift de modelos",
)
async def get_shadow_accuracy_audit(
    request: Request,
    lookback_days: int = Query(default=90, ge=7, le=365),
    session: AsyncSession = Depends(get_tenant_db),
) -> ShadowAccuracyAuditResponse:
    await require_procurement_capability(request, session, "procurement.orders_manage")
    company_id = _company_id(request)
    monitor = ForecastAccuracyMonitor()
    report = await monitor.evaluate_shadow_accuracy(
        session, company_id=company_id, lookback_days=lookback_days
    )
    return ShadowAccuracyAuditResponse(
        company_id=report.company_id,
        evaluated_at=report.evaluated_at.isoformat(),
        total_points_evaluated=report.total_points_evaluated,
        total_forecast_units=report.total_forecast_units,
        total_actual_units=report.total_actual_units,
        realized_wape=report.realized_wape,
        realized_bias=report.realized_bias,
        realized_mae=report.realized_mae,
        quantile_coverage_80=report.quantile_coverage_80,
        drift_detected=report.drift_detected,
        drift_severity=report.drift_severity,
        drift_summary=report.drift_summary,
        sku_metrics=[
            SkuAccuracyMetric(
                sku=m.sku,
                points_count=m.points_count,
                actual_units=m.actual_units,
                forecast_units=m.forecast_units,
                wape=m.wape,
                bias=m.bias,
                mae=m.mae,
                drift_status=m.drift_status,
            )
            for m in report.sku_metrics
        ],
        active_drift_alerts_created=report.active_drift_alerts_created,
    )


@router.post(
    "/analytics/shadow-accuracy/audit",
    response_model=ShadowAccuracyAuditResponse,
    summary="Dispara auditoria de acurácia realizada e detecção de drift sob demanda",
)
async def run_shadow_accuracy_audit_endpoint(
    request: Request,
    lookback_days: int = Query(default=90, ge=7, le=365),
    session: AsyncSession = Depends(get_tenant_db),
) -> ShadowAccuracyAuditResponse:
    return await get_shadow_accuracy_audit(
        request, lookback_days=lookback_days, session=session
    )


__all__ = [
    "acknowledge_inventory_alert",
    "compare_forecast",
    "consolidate_supplier_order_endpoint",
    "create_purchase_order_from_recommendation",
    "create_purchase_recommendation",
    "create_forecast",
    "forecast_service",
    "get_shadow_accuracy_audit",
    "get_sku_price_elasticity",
    "list_forecast_providers",
    "list_forecast_runs_for_sku",
    "list_inventory_alerts",
    "review_purchase_decision",
    "router",
    "run_shadow_accuracy_audit_endpoint",
    "scan_inventory_health",
    "simulate_promotional_scenario",
]

