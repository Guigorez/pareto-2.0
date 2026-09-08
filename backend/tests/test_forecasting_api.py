"""Contract and authorization-boundary tests for the forecast API."""

from __future__ import annotations

from datetime import date, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlmodel import SQLModel, select

from app.core.company import Company
from app.core.config import settings
from app.modules.audit.models import AuditEvent
from app.modules.forecasting import (
    ForecastDecisionRecord,
    ForecastMetricRecord,
    ForecastPointRecord,
    ForecastRunRecord,
    ForecastService,
    SalesDemandRecord,
    aggregate_demand_series,
)
from app.modules.forecasting.api_schemas import (
    DecisionReviewRequest,
    ForecastComparisonRequest,
    ForecastComparisonResponse,
    ForecastRecommendationRequest,
    ForecastRecommendationResponse,
    ForecastRunRequest,
    ForecastRunResponse,
    GeneratePurchaseOperationItemPayload,
    GeneratePurchaseOperationRequest,
    PlannedPromotionPayload,
    PriceElasticityResponse,
    PromotionalScenarioRequest,
    PromotionalScenarioResponse,
    SupplierOrderConsolidationRequest,
    SupplierOrderConsolidationResponse,
)
from app.modules.forecasting.router import (
    compare_forecast,
    consolidate_supplier_order_endpoint,
    create_forecast,
    create_purchase_recommendation,
    forecast_service,
    get_sku_price_elasticity,
    list_forecast_providers,
    list_forecast_runs_for_sku,
    review_purchase_decision,
    simulate_promotional_scenario,
    create_purchase_order_from_recommendation,
)
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
from app.modules.forecasting.series import DemandSeries
from app.modules.forecasting.providers.base import ForecastProviderUnavailable


def _request_context(company: object | None) -> SimpleNamespace:
    return SimpleNamespace(
        state=SimpleNamespace(company=company, user={"id": "authenticated-user"})
    )


def _sample_run(horizon: int = 2):
    records = [
        SalesDemandRecord(
            "SKU-1",
            date(2026, 1, 5) + timedelta(weeks=index),
            10 + index % 2,
        )
        for index in range(10)
    ]
    series = aggregate_demand_series(
        records,
        start_date="2026-01-05",
        end_date="2026-03-09",
    )["SKU-1"]
    return ForecastService().forecast_series(
        series, horizon=horizon, run_backtest=False
    )


def test_forecast_request_normalizes_text_and_rejects_invalid_range() -> None:
    payload = ForecastRunRequest(
        sku=" SKU-1 ",
        start_date="2026-01-01",
        end_date="2026-01-31",
        horizon=4,
        provider=" seasonal_naive ",
        frequency=" weekly ",
        channel=" Loja ",
        quantiles=[0.1, 0.5, 0.9],
    )

    assert payload.sku == "SKU-1"
    assert payload.provider == "seasonal_naive"
    assert payload.frequency == "weekly"
    assert payload.channel == "Loja"
    assert payload.quantiles == (0.1, 0.5, 0.9)

    with pytest.raises(ValidationError, match="start_date cannot be after end_date"):
        ForecastRunRequest(
            sku="SKU-1",
            start_date="2026-02-01",
            end_date="2026-01-01",
            horizon=1,
        )

    comparison = ForecastComparisonRequest(
        sku="SKU-1",
        start_date="2026-01-01",
        end_date="2026-01-31",
        horizon=2,
        providers=[" ets ", "seasonal_naive"],
    )
    assert comparison.providers == ("ets", "seasonal_naive")

    with pytest.raises(ValidationError, match="duplicates"):
        ForecastComparisonRequest(
            sku="SKU-1",
            start_date="2026-01-01",
            end_date="2026-01-31",
            horizon=2,
            providers=["ets", "ets"],
        )

    with pytest.raises(ValidationError, match="strictly increasing"):
        ForecastRunRequest(
            sku="SKU-1",
            start_date="2026-01-01",
            end_date="2026-01-01",
            horizon=1,
            quantiles=[0.5, 0.1],
        )

    with pytest.raises(ValidationError, match="finite"):
        ForecastRunRequest(
            sku="SKU-1",
            start_date="2026-01-01",
            end_date="2026-01-01",
            horizon=1,
            quantiles=[0.1, float("nan")],
        )


@pytest.mark.asyncio
async def test_create_forecast_uses_active_tenant_and_returns_auditable_payload(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    payload = ForecastRunRequest(
        sku="SKU-1",
        start_date="2026-01-01",
        end_date="2026-03-31",
        horizon=2,
        run_backtest=False,
    )
    fake = AsyncMock(return_value=_sample_run())
    monkeypatch.setattr(forecast_service, "forecast_from_repository", fake)

    response = await create_forecast(
        payload,
        _request_context({"id": 42, "schema_name": "tenant_42"}),
        object(),
    )

    assert isinstance(response, ForecastRunResponse)
    assert response.series["series_id"] == "SKU-1"
    assert response.forecast["provider"] == "seasonal_naive"
    assert response.metadata["backtest_status"] == "disabled"
    fake.assert_awaited_once()
    assert fake.await_args.args[1] == 42
    assert fake.await_args.kwargs["sku"] == "SKU-1"


@pytest.mark.asyncio
async def test_create_forecast_requires_active_company_context() -> None:
    payload = ForecastRunRequest(
        sku="SKU-1",
        start_date="2026-01-01",
        end_date="2026-01-31",
        horizon=1,
    )

    with pytest.raises(HTTPException) as error:
        await create_forecast(payload, _request_context(None), object())

    assert getattr(error.value, "status_code", None) == 400


@pytest.mark.asyncio
async def test_create_forecast_maps_provider_errors_to_bad_request(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    payload = ForecastRunRequest(
        sku="SKU-1",
        start_date="2026-01-01",
        end_date="2026-01-31",
        horizon=1,
    )
    fake = AsyncMock(side_effect=ValueError("Unknown forecast provider: nope"))
    monkeypatch.setattr(forecast_service, "forecast_from_repository", fake)

    with pytest.raises(HTTPException) as error:
        await create_forecast(payload, _request_context({"id": 42}), object())

    assert getattr(error.value, "status_code", None) == 400
    assert "Unknown forecast provider" in str(getattr(error.value, "detail", ""))


@pytest.mark.asyncio
async def test_create_forecast_maps_unavailable_provider_to_service_unavailable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    payload = ForecastRunRequest(
        sku="SKU-1",
        start_date="2026-01-01",
        end_date="2026-01-31",
        horizon=1,
        provider="timesfm_3_research",
    )
    fake = AsyncMock(
        side_effect=ForecastProviderUnavailable("TimesFM checkpoint unavailable")
    )
    monkeypatch.setattr(forecast_service, "forecast_from_repository", fake)

    with pytest.raises(HTTPException) as error:
        await create_forecast(payload, _request_context({"id": 42}), object())

    assert error.value.status_code == 503
    assert "checkpoint unavailable" in str(error.value.detail)


@pytest.mark.asyncio
async def test_compare_forecast_uses_active_tenant_and_returns_ranking(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    payload = ForecastComparisonRequest(
        sku="SKU-1",
        start_date="2026-01-01",
        end_date="2026-03-31",
        horizon=2,
        providers=["seasonal_naive", "moving_average"],
        min_train_size=4,
    )
    sample_run = _sample_run()
    fake = AsyncMock(
        return_value=ForecastService().compare_series(
            sample_run.series,
            horizon=2,
            providers=("seasonal_naive", "moving_average"),
            min_train_size=4,
        )
    )
    monkeypatch.setattr(forecast_service, "compare_from_repository", fake)

    response = await compare_forecast(
        payload,
        _request_context({"id": 42}),
        object(),
    )

    assert isinstance(response, ForecastComparisonResponse)
    assert response.series["series_id"] == "SKU-1"
    assert response.comparison["selected_provider"] in {
        "seasonal_naive",
        "moving_average",
    }
    fake.assert_awaited_once()
    assert fake.await_args.args[1] == 42
    assert fake.await_args.kwargs["providers"] == (
        "seasonal_naive",
        "moving_average",
    )


@pytest.mark.asyncio
async def test_list_forecast_providers_requires_company_and_reports_versions() -> None:
    providers = await list_forecast_providers(_request_context({"id": 42}))

    assert [item.provider for item in providers] == [
        "seasonal_naive",
        "moving_average",
        "ets",
        "croston_sba",
        "ridge_arx",
        "adaptive_mean_reversion",
        "timesfm_2_5",
        "timesfm_3_research",
    ]
    assert all(item.version for item in providers)
    status_by_provider = {item.provider: item.status for item in providers}
    assert status_by_provider["timesfm_2_5"] == "unavailable"
    assert status_by_provider["timesfm_3_research"] == "unavailable"

    with pytest.raises(HTTPException) as error:
        await list_forecast_providers(_request_context(None))
    assert error.value.status_code == 400


@pytest.mark.asyncio
async def test_purchase_recommendation_route_is_read_only_and_returns_policy_result(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    payload = ForecastRecommendationRequest(
        sku="SKU-1",
        start_date="2026-01-01",
        end_date="2026-03-31",
        horizon=4,
        provider="seasonal_naive",
        run_backtest=False,
        current_stock=1,
        lead_time_periods=2,
        review_periods=1,
        service_level=0.9,
        min_order_quantity=5,
        order_multiple=5,
        inbound_by_period=(0, 2, 0),
    )
    fake = AsyncMock(return_value=_sample_run(horizon=4))
    monkeypatch.setattr(forecast_service, "forecast_from_repository", fake)

    response = await create_purchase_recommendation(
        payload,
        _request_context({"id": 42}),
        object(),
    )

    assert isinstance(response, ForecastRecommendationResponse)
    assert response.recommendation["status"] == "order_recommended"
    assert response.recommendation["suggested_quantity"] >= 5
    assert response.recommendation["requires_approval"] is True
    assert response.metadata["recommendation_status"] == "order_recommended"
    fake.assert_awaited_once()


@pytest.mark.asyncio
async def test_forecast_route_persists_run_when_requested(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(
            lambda sync_conn: SQLModel.metadata.create_all(
                sync_conn,
                tables=[
                    Company.__table__,
                    AuditEvent.__table__,
                    ForecastRunRecord.__table__,
                    ForecastPointRecord.__table__,
                    ForecastMetricRecord.__table__,
                    ForecastDecisionRecord.__table__,
                ],
            )
        )

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    fake = AsyncMock(return_value=_sample_run(horizon=2))
    monkeypatch.setattr(forecast_service, "forecast_from_repository", fake)

    payload = ForecastRunRequest(
        sku="SKU-1",
        start_date="2026-01-01",
        end_date="2026-03-31",
        horizon=2,
        persist=True,
    )

    async with sessions() as session:
        response = await create_forecast(
            payload,
            _request_context({"id": 42}),
            session,
        )

        assert "persist_run_id" in response.metadata
        run_id = response.metadata["persist_run_id"]
        assert isinstance(run_id, int)

        # Test listing runs for SKU
        runs = await list_forecast_runs_for_sku(
            "SKU-1",
            _request_context({"id": 42}),
            session,
        )
        assert len(runs) == 1
        assert runs[0].id == run_id
        assert runs[0].series_id == "SKU-1"

    await engine.dispose()


@pytest.mark.asyncio
async def test_purchase_recommendation_persists_and_allows_review(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(
            lambda sync_conn: SQLModel.metadata.create_all(
                sync_conn,
                tables=[
                    Company.__table__,
                    AuditEvent.__table__,
                    ForecastRunRecord.__table__,
                    ForecastPointRecord.__table__,
                    ForecastMetricRecord.__table__,
                    ForecastDecisionRecord.__table__,
                ],
            )
        )

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    fake = AsyncMock(return_value=_sample_run(horizon=4))
    monkeypatch.setattr(forecast_service, "forecast_from_repository", fake)

    async def allow_procurement(*args, **kwargs):
        return {"id": "authenticated-user", "role": "buyer"}

    monkeypatch.setattr(
        "app.modules.forecasting.router.require_procurement_capability",
        allow_procurement,
    )

    payload = ForecastRecommendationRequest(
        sku="SKU-1",
        start_date="2026-01-01",
        end_date="2026-03-31",
        horizon=4,
        provider="seasonal_naive",
        run_backtest=False,
        current_stock=2,
        lead_time_periods=2,
        review_periods=1,
        service_level=0.9,
        min_order_quantity=10,
        order_multiple=5,
        persist=True,
    )

    async with sessions() as session:
        response = await create_purchase_recommendation(
            payload,
            _request_context({"id": 42}),
            session,
        )

        assert "persist_run_id" in response.metadata
        assert "decision_id" in response.metadata
        decision_id = response.metadata["decision_id"]

        # Human buyer review: approve
        review_payload = DecisionReviewRequest(
            decision="approved",
            notes="Aprovado lote padrão",
        )
        review_res = await review_purchase_decision(
            decision_id,
            review_payload,
            _request_context({"id": 42}),
            session,
        )
        assert review_res.review_decision == "approved"
        assert review_res.reviewed_by == "authenticated-user"
        assert review_res.requires_approval is False
        assert review_res.modified_quantity == review_res.suggested_quantity

        # A decision is immutable after the first review.
        with pytest.raises(HTTPException) as exc_info:
            await review_purchase_decision(
                decision_id,
                DecisionReviewRequest(
                    decision="modified",
                    notes="Tentativa de alterar após aprovação",
                    modified_quantity=50.0,
                ),
                _request_context({"id": 42}),
                session,
            )
        assert exc_info.value.status_code == 409

    await engine.dispose()


def _purchase_operation_payload(decision_id: int = 1) -> GeneratePurchaseOperationRequest:
    return GeneratePurchaseOperationRequest(
        decision_id=decision_id,
        idempotency_key="forecast-operation-idempotency-1",
        operation_name="Reposição aprovada",
        supplier_name="Fornecedor Validado",
        container_type="40_hc",
        dispatch_port="Ningbo",
        dispatch_destination="Navegantes",
        exchange_rate=5.5,
        items=[
            GeneratePurchaseOperationItemPayload(
                sku="SKU-APPROVED",
                product_name="Produto aprovado",
                quantity=12,
                unit_cost_fob_usd=10.0,
                unit_cost_brl=55.0,
                ncm_code="8516.79.90",
                supplier="Fornecedor Validado",
            )
        ],
    )


@pytest.mark.asyncio
async def test_purchase_operation_is_disabled_by_default(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "FORECAST_WRITE_ACTIONS_ENABLED", False)
    with pytest.raises(HTTPException) as exc_info:
        await create_purchase_order_from_recommendation(
            _purchase_operation_payload(),
            _request_context({"id": 42}),
            object(),
        )
    assert exc_info.value.status_code == 503


@pytest.mark.asyncio
async def test_purchase_operation_requires_approved_decision_and_is_idempotent(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(
            lambda sync_conn: SQLModel.metadata.create_all(
                sync_conn,
                tables=[
                    Company.__table__,
                    AuditEvent.__table__,
                    ForecastRunRecord.__table__,
                    ForecastDecisionRecord.__table__,
                    ImportOperation.__table__,
                    PurchaseOrder.__table__,
                    PurchaseItem.__table__,
                ],
            )
        )
    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def allow_procurement(*args, **kwargs):
        return {"id": "authenticated-user", "role": "buyer"}

    monkeypatch.setattr(
        "app.modules.forecasting.router.require_procurement_capability",
        allow_procurement,
    )
    monkeypatch.setattr(settings, "FORECAST_WRITE_ACTIONS_ENABLED", True)

    async with sessions() as session:
        session.add(
            Company(
                id=42,
                slug="forecast-test",
                name="Forecast Test",
                erp_server="localhost",
                erp_database="forecast",
                erp_user="user",
                erp_password="password",
                schema_name="public",
            )
        )
        run = ForecastRunRecord(
            id=1,
            company_id=42,
            series_id="SKU-APPROVED",
            provider="seasonal_naive",
            model_version="test",
            frequency="W",
            horizon=4,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 3, 31),
        )
        decision = ForecastDecisionRecord(
            id=1,
            run_id=1,
            company_id=42,
            series_id="SKU-APPROVED",
            status="order_recommended",
            current_stock=1.0,
            stock_position=1.0,
            expected_demand=12.0,
            service_level_demand=12.0,
            safety_stock=0.0,
            suggested_quantity=12.0,
            modified_quantity=12.0,
            stockout_probability=0.8,
            supplier_name="Fornecedor Validado",
            cost_price=55.0,
            requires_approval=False,
            review_decision="approved",
            reviewed_by="authenticated-user",
        )
        session.add_all([run, decision])
        await session.commit()

        payload = _purchase_operation_payload()
        response = await create_purchase_order_from_recommendation(
            payload,
            _request_context({"id": 42}),
            session,
        )
        assert response.operation_id is not None

        with pytest.raises(HTTPException) as exc_info:
            await create_purchase_order_from_recommendation(
                payload,
                _request_context({"id": 42}),
                session,
            )
        assert exc_info.value.status_code == 409

        operations = (
            (await session.execute(select(ImportOperation))).scalars().all()
        )
        assert len(operations) == 1

    await engine.dispose()


@pytest.mark.asyncio
async def test_consolidate_supplier_orders_route(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake = AsyncMock(return_value=_sample_run(horizon=4))
    monkeypatch.setattr(forecast_service, "forecast_from_repository", fake)

    item1 = ForecastRecommendationRequest(
        sku="SKU-SUP-1",
        start_date="2026-01-01",
        end_date="2026-03-31",
        horizon=4,
        current_stock=5,
        lead_time_periods=2,
        cost_price=100.0,
        supplier_id="FAB-10",
        supplier_name="Fabrica Central",
    )
    item2 = ForecastRecommendationRequest(
        sku="SKU-SUP-2",
        start_date="2026-01-01",
        end_date="2026-03-31",
        horizon=4,
        current_stock=10,
        lead_time_periods=2,
        cost_price=50.0,
        supplier_id="FAB-10",
        supplier_name="Fabrica Central",
    )

    payload = SupplierOrderConsolidationRequest(
        items=[item1, item2],
        supplier_id="FAB-10",
        supplier_name="Fabrica Central",
        min_order_value=10000.0,
    )

    res = await consolidate_supplier_order_endpoint(
        payload,
        _request_context({"id": 42}),
        object(),
    )

    assert isinstance(res, SupplierOrderConsolidationResponse)
    assert res.supplier_id == "FAB-10"
    assert res.supplier_name == "Fabrica Central"
    assert len(res.items) == 2
    assert res.min_order_value == 10000.0
    assert res.meets_minimum_value is False
    assert len(res.top_up_suggestions) > 0


@pytest.mark.asyncio
async def test_consolidate_supplier_orders_route_with_budget_ceiling(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake = AsyncMock(return_value=_sample_run(horizon=4))
    monkeypatch.setattr(forecast_service, "forecast_from_repository", fake)

    item = ForecastRecommendationRequest(
        sku="SKU-BUDGET-ROUTE",
        start_date="2026-01-01",
        end_date="2026-03-31",
        horizon=4,
        current_stock=5,
        lead_time_periods=2,
        cost_price=100.0,
        master_box_qty=6.0,
        supplier_id="FAB-BUDGET",
    )

    payload = SupplierOrderConsolidationRequest(
        items=[item],
        supplier_id="FAB-BUDGET",
        min_order_value=10000.0,
        budget_ceiling=5000.0,
    )

    res = await consolidate_supplier_order_endpoint(
        payload,
        _request_context({"id": 42}),
        object(),
    )

    assert isinstance(res, SupplierOrderConsolidationResponse)
    assert res.budget_ceiling == 5000.0
    assert res.budget_exceeded is False
    for top_up in res.top_up_suggestions:
        # Every suggested addition must be rounded to master_box_qty (6)
        assert top_up["top_up_quantity"] % 6 == 0
        assert "caixas master de 6 un" in top_up["reason"]


@pytest.mark.asyncio
async def test_simulate_promotional_scenario_endpoint(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    sample = _sample_run()
    monkeypatch.setattr(
        forecast_service, "load_series", AsyncMock(return_value=sample.series)
    )

    payload = PromotionalScenarioRequest(
        sku="SKU-PROMO",
        company_id=42,
        start_date=date(2026, 1, 1),
        end_date=date(2026, 3, 31),
        horizon=6,
        current_stock=20.0,
        cost_price=50.0,
        promotions=[
            PlannedPromotionPayload(
                name="Mega 8.8",
                period_start=2,
                duration_periods=1,
                expected_lift=1.8,
                discount_percentage=0.20,
            )
        ],
    )

    res = await simulate_promotional_scenario(
        payload,
        _request_context({"id": 42}),
        object(),
    )

    assert isinstance(res, PromotionalScenarioResponse)
    assert res.sku == "SKU-PROMO"
    assert res.horizon == 6
    assert res.promo_total_demand > res.base_total_demand
    assert res.incremental_demand_units > 0.0
    assert len(res.timeline) == 6
    assert res.timeline[2].has_active_promotion is True
    assert res.timeline[2].lift_factor > 1.5


@pytest.mark.asyncio
async def test_get_sku_price_elasticity_endpoint(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import numpy as np

    prices = (100.0, 90.0, 80.0, 70.0, 60.0)
    quantities = np.array([10.0, 15.0, 22.0, 32.0, 45.0], dtype=np.float64)
    dates = (
        date(2026, 1, 1),
        date(2026, 1, 8),
        date(2026, 1, 15),
        date(2026, 1, 22),
        date(2026, 1, 29),
    )
    series = DemandSeries(
        series_id="SKU-ELASTIC",
        dates=dates,
        values=quantities,
        observed=(True, True, True, True, True),
        prices=prices,
    )
    monkeypatch.setattr(
        forecast_service, "load_series", AsyncMock(return_value=series)
    )

    res = await get_sku_price_elasticity(
        sku="SKU-ELASTIC",
        request=_request_context({"id": 42}),
        session=object(),
    )

    assert isinstance(res, PriceElasticityResponse)
    assert res.sku == "SKU-ELASTIC"
    assert res.classification == "elastic"
    assert res.elasticity_coefficient < -1.0
