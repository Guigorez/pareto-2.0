"""Contract and authorization-boundary tests for the forecast API."""

from __future__ import annotations

from datetime import date, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.modules.forecasting import (
    ForecastService,
    SalesDemandRecord,
    aggregate_demand_series,
)
from app.modules.forecasting.api_schemas import (
    ForecastComparisonRequest,
    ForecastComparisonResponse,
    ForecastRecommendationRequest,
    ForecastRecommendationResponse,
    ForecastRunRequest,
    ForecastRunResponse,
)
from app.modules.forecasting.router import (
    compare_forecast,
    create_forecast,
    create_purchase_recommendation,
    forecast_service,
    list_forecast_providers,
)


def _request_context(company: object | None) -> SimpleNamespace:
    return SimpleNamespace(state=SimpleNamespace(company=company))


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
    ]
    assert all(item.version for item in providers)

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
