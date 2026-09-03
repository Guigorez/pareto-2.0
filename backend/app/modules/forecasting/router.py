"""Consultative HTTP surface for the Pareto Forecast Engine."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db

from .api_schemas import (
    ForecastComparisonRequest,
    ForecastComparisonResponse,
    ForecastProviderResponse,
    ForecastRecommendationRequest,
    ForecastRecommendationResponse,
    ForecastRunRequest,
    ForecastRunResponse,
)
from .decision_engine import InventoryPolicy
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
            include_empty=payload.include_empty,
            include_terminal_statuses=payload.include_terminal_statuses,
            run_backtest=payload.run_backtest,
            min_train_size=payload.min_train_size,
            step=payload.step,
        )
    except ValueError as exc:
        # Invalid provider, date/range or missing SKU are client-correctable
        # errors.  They must not become generic 500 responses for agents.
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return ForecastRunResponse.model_validate(run.to_dict())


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
            include_empty=payload.include_empty,
            include_terminal_statuses=payload.include_terminal_statuses,
            run_backtest=payload.run_backtest,
            min_train_size=payload.min_train_size,
            step=payload.step,
        )
        policy = InventoryPolicy(
            current_stock=payload.current_stock,
            lead_time_periods=payload.lead_time_periods,
            review_periods=payload.review_periods,
            service_level=payload.service_level,
            min_order_quantity=payload.min_order_quantity,
            order_multiple=payload.order_multiple,
            inbound_by_period=payload.inbound_by_period,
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
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return ForecastRecommendationResponse.model_validate(
        {
            "series": run.series.to_dict(),
            "forecast": run.result.to_dict(),
            "recommendation": recommendation.to_dict(),
            "metadata": {
                **run.metadata,
                "recommendation_status": recommendation.status,
            },
        }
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


__all__ = [
    "compare_forecast",
    "create_purchase_recommendation",
    "create_forecast",
    "forecast_service",
    "list_forecast_providers",
    "router",
]
