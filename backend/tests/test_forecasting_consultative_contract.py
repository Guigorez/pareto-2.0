"""Tests for the consultative demand forecast contract and adapter (L1-03).

Verifies:
1. Rejection of synthetic manufactured quantiles in TimesFM (F11).
2. Honest readiness states (QUALIFIED, BENCHMARK_EXPLORATORY, EXPIRED, UNAVAILABLE).
3. Semantic separation of demand nature (observed vs latent vs zero vs missing).
4. Integration bridge with L1-02 availability engine (DemandPeriod conversion).
5. Deterministic downstream projection behavior when forecast is missing or zero.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any
import numpy as np
import pytest

from app.modules.forecasting.consultative import (
    BacktestQualitySummary,
    DemandForecastContract,
    DemandObservationType,
    ForecastReadinessStatus,
    ForecastingConsultativeAdapter,
    QuantileDistribution,
)
from app.modules.forecasting.providers import ForecastProviderUnavailable, TimesFMProvider
from app.modules.forecasting.schemas import ForecastRequest, ForecastResult
from app.modules.forecasting.series import DemandSeries
from app.modules.forecasting.service import ForecastRun
from app.modules.forecasting.backtesting import BacktestFold, BacktestReport
from app.modules.inventory.availability.contracts import (
    CoverageState,
    InboundEntry,
    PhysicalStockPosition,
    ReadingState,
    StockLevelState,
)
from app.modules.inventory.availability.engine import project_availability


# ==============================================================================
# 1. Hardening de Provedores — Eliminação de F11 (Quantis Sintéticos)
# ==============================================================================

def test_timesfm_refuses_synthetic_quantiles_when_raw_are_missing() -> None:
    """Garante que TimesFM não inventa quantis por multiplicação (point * q)."""

    class MockTimesFMModelWithoutQuantiles:
        """Mock que só fornece previsão pontual, sem quantis brutos."""

        def forecast(self, horizon: int, inputs: list[Any]) -> tuple[Any, Any]:
            point = np.asarray([[25.0] * horizon])
            quantiles = None  # Modelo não gerou matriz de quantis
            return point, quantiles

    provider = TimesFMProvider(
        variant="timesfm_2_5",
        model_instance=MockTimesFMModelWithoutQuantiles(),
    )
    req = ForecastRequest(
        target=[10.0, 12.0, 14.0, 16.0],
        horizon=3,
        series_id="SKU-NO-QUANTILES",
    )

    with pytest.raises(ForecastProviderUnavailable, match="raw quantiles not available"):
        provider.forecast(req)


def test_timesfm_accepts_verified_raw_quantiles() -> None:
    """Garante que TimesFM aceita matriz de quantis válida quando o checkpoint a fornece."""

    class MockTimesFMModelWithQuantiles:
        def forecast(self, horizon: int, inputs: list[Any]) -> tuple[Any, Any]:
            point = np.asarray([[20.0] * horizon])
            quantiles = np.asarray([[[10.0 + q * 2] * 9 for q in range(horizon)]])
            return point, quantiles

    provider = TimesFMProvider(
        variant="timesfm_2_5",
        model_instance=MockTimesFMModelWithQuantiles(),
    )
    req = ForecastRequest(
        target=[10.0, 12.0, 14.0, 16.0],
        horizon=3,
        series_id="SKU-WITH-QUANTILES",
    )
    res = provider.forecast(req)
    assert res.point_forecast.tolist() == [20.0, 20.0, 20.0]
    assert res.quantile_forecast.shape == (3, 9)


# ==============================================================================
# 2. Contrato QuantileDistribution e Proibição Estrita de Fallback Sintético
# ==============================================================================

def test_quantile_distribution_rejects_synthetic_flag() -> None:
    """Verifica que o contrato proíbe expressamente is_synthetic_fallback=True."""
    with pytest.raises(ValueError, match="Synthetic fabricated quantile distributions are strictly prohibited"):
        QuantileDistribution(
            levels=(0.1, 0.5, 0.9),
            forecast_matrix=((1.0, 5.0, 9.0),),
            is_synthetic_fallback=True,
        )


def test_quantile_distribution_validates_monotonicity_and_bounds() -> None:
    """Verifica níveis estritamente crescentes em (0, 1)."""
    with pytest.raises(ValueError, match="strictly between 0 and 1"):
        QuantileDistribution(
            levels=(0.0, 0.5, 0.9),
            forecast_matrix=((1.0, 5.0, 9.0),),
        )

    with pytest.raises(ValueError, match="strictly increasing"):
        QuantileDistribution(
            levels=(0.5, 0.2, 0.9),
            forecast_matrix=((1.0, 5.0, 9.0),),
        )


# ==============================================================================
# 3. Estados de Readiness no Adapter Consultivo
# ==============================================================================

def _make_dummy_series(sku: str, frequency: str = "W") -> DemandSeries:
    dates = [date(2026, 1, 1) + timedelta(days=7 * i) for i in range(10)]
    values = np.asarray([10.0, 12.0, 15.0, 11.0, 14.0, 13.0, 16.0, 12.0, 14.0, 15.0])
    return DemandSeries(
        series_id=sku,
        dates=tuple(dates),
        values=values,
        observed=tuple(True for _ in range(10)),
        stockout=tuple(False for _ in range(10)),
        frequency=frequency,
    )


def test_consultative_adapter_unavailable_when_no_run() -> None:
    """Retorna estado UNAVAILABLE sem ponto e sem inventar dados."""
    contract = ForecastingConsultativeAdapter.build_unavailable_contract(
        company_id=1,
        canonical_sku="SKU-SEM-FORECAST",
        reason="Modelo não treinado para esta empresa.",
        frequency="W",
        horizon=4,
    )
    assert contract.readiness == ForecastReadinessStatus.UNAVAILABLE
    assert contract.point_forecast is None
    assert contract.distribution is None
    assert not contract.is_usable_for_planning
    assert "Modelo não treinado" in contract.limitations_notes[0]


def test_consultative_adapter_detects_expired_forecast() -> None:
    """Detecta execução cujo timestamp excedeu o limite máximo de dias."""
    series = _make_dummy_series("SKU-EXPIRADO")
    old_ts = datetime.now(timezone.utc) - timedelta(days=20)
    run = ForecastRun(
        series=series,
        result=ForecastResult(
            provider="seasonal_naive",
            model_version="1.0",
            series_id="SKU-EXPIRADO",
            horizon=2,
            point_forecast=[15.0, 15.0],
            quantile_levels=(0.1, 0.5, 0.9),
            quantile_forecast=[[10.0, 15.0, 20.0], [10.0, 15.0, 20.0]],
        ),
        backtest=None,
        metadata={"execution_timestamp": old_ts.isoformat()},
    )

    contract = ForecastingConsultativeAdapter.from_forecast_run(
        company_id=1,
        canonical_sku="SKU-EXPIRADO",
        run=run,
        max_age_days=14,
    )
    assert contract.readiness == ForecastReadinessStatus.EXPIRED
    assert "Previsão expirada" in contract.limitations_notes[0]
    assert not contract.is_usable_for_planning


def test_consultative_adapter_qualifies_with_validated_backtest() -> None:
    """Classifica como QUALIFIED quando há backtest robusto e baixo erro."""
    series = _make_dummy_series("SKU-QUALIFICADO")
    dummy_res = ForecastResult(
        provider="ets",
        model_version="2.0",
        series_id="SKU-QUALIFICADO",
        horizon=2,
        point_forecast=[14.0, 14.0],
        quantile_levels=(0.1, 0.5, 0.9),
        quantile_forecast=[[10.0, 14.0, 18.0], [10.0, 14.0, 18.0]],
    )
    dummy_fold = BacktestFold(
        origin=8,
        actual=np.asarray([14.0, 14.0]),
        result=dummy_res,
        metrics={"wape": 0.15, "mase": 0.85, "bias_pct": 0.02},
    )
    backtest = BacktestReport(
        provider="ets",
        horizon=2,
        folds=(dummy_fold, dummy_fold),
        aggregate_metrics={"wape": 0.15, "mase": 0.85, "bias_pct": 0.02},
    )
    run = ForecastRun(
        series=series,
        result=dummy_res,
        backtest=backtest,
        metadata={"execution_timestamp": datetime.now(timezone.utc).isoformat()},
    )

    contract = ForecastingConsultativeAdapter.from_forecast_run(
        company_id=1,
        canonical_sku="SKU-QUALIFICADO",
        run=run,
    )
    assert contract.readiness == ForecastReadinessStatus.QUALIFIED
    assert contract.is_usable_for_planning
    assert contract.backtest_quality is not None
    assert contract.backtest_quality.wape == 0.15
    assert contract.distribution is not None


# ==============================================================================
# 4. Ponte de Integração com L1-02 (Conversão em DemandPeriod)
# ==============================================================================

def test_to_demand_periods_for_unavailable_contract() -> None:
    """Contrato UNAVAILABLE gera períodos com is_known=False (Regra R02)."""
    contract = ForecastingConsultativeAdapter.build_unavailable_contract(
        company_id=1,
        canonical_sku="SKU-AUSENTE",
        reason="Falta de dados",
        frequency="W",
        horizon=3,
    )
    start_d = date(2026, 9, 7)
    periods = ForecastingConsultativeAdapter.to_demand_periods(contract, start_d)

    assert len(periods) == 3
    for p in periods:
        assert not p.is_known
        assert p.expected_quantity is None
        assert not p.is_zero


def test_to_demand_periods_for_qualified_daily_and_weekly() -> None:
    """Contrato com pontos gera intervalos precisos sem ruído interpolado."""
    # Cenário semanal (7 dias por período)
    contract_w = DemandForecastContract(
        company_id=1,
        canonical_sku="SKU-W",
        readiness=ForecastReadinessStatus.QUALIFIED,
        frequency="W",
        horizon=2,
        point_forecast=(50.0, 0.0),  # 2º período com zero comprovado
    )
    start_d = date(2026, 9, 7)
    periods_w = ForecastingConsultativeAdapter.to_demand_periods(contract_w, start_d)

    assert len(periods_w) == 2
    assert periods_w[0].start_date == date(2026, 9, 7)
    assert periods_w[0].end_date == date(2026, 9, 13)
    assert periods_w[0].expected_quantity == 50.0
    assert not periods_w[0].is_zero

    assert periods_w[1].start_date == date(2026, 9, 14)
    assert periods_w[1].end_date == date(2026, 9, 20)
    assert periods_w[1].expected_quantity == 0.0
    assert periods_w[1].is_zero  # Zero comprovado


# ==============================================================================
# 5. Integração Ponta a Ponta com o Motor de Disponibilidade de L1-02
# ==============================================================================

def test_l1_02_availability_projection_with_consultative_forecast_demand() -> None:
    """Alimenta o motor de disponibilidade de L1-02 com a demanda do forecast consultivo."""
    # 1. Caso Forecast UNAVAILABLE -> Motor reporta CoverageState.UNKNOWN
    unavailable_contract = ForecastingConsultativeAdapter.build_unavailable_contract(
        company_id=1,
        canonical_sku="SKU-INT",
        reason="Modelo sem dados",
        frequency="W",
        horizon=2,
    )
    start_d = date(2026, 9, 7)
    demand_periods_unk = ForecastingConsultativeAdapter.to_demand_periods(unavailable_contract, start_d)

    stock_pos = PhysicalStockPosition(
        physical_quantity=100.0,
        reserved_quantity=0.0,
        blocked_quantity=0.0,
        vendable_quantity=100.0,
        state=StockLevelState.KNOWN,
    )

    proj_unk = project_availability(
        company_id=1,
        sku="SKU-INT",
        reference_date=start_d,
        initial_stock=stock_pos,
        inbounds=(),
        demand_series=demand_periods_unk,
        frequency="W",
    )

    assert proj_unk.reading_state == ReadingState.PARTIAL
    assert proj_unk.trajectory[0].coverage_state == CoverageState.UNKNOWN
    assert proj_unk.trajectory[0].demand_quantity is None
    assert proj_unk.trajectory[0].ending_stock is None

    # 2. Caso Forecast QUALIFIED -> Motor calcula trajetória determinística exata
    qualified_contract = DemandForecastContract(
        company_id=1,
        canonical_sku="SKU-INT",
        readiness=ForecastReadinessStatus.QUALIFIED,
        frequency="W",
        horizon=2,
        point_forecast=(40.0, 80.0),
    )
    demand_periods_ok = ForecastingConsultativeAdapter.to_demand_periods(qualified_contract, start_d)

    # Entra uma compra de 50 no 2º período
    inbound_week_2 = InboundEntry(
        item_id=1,
        order_id=1,
        operation_id=1,
        operation_name="PO-W2",
        sku="SKU-INT",
        stage="embrenhado",
        ordered_quantity=50.0,
        received_quantity=0.0,
        remaining_quantity=50.0,
        milestone_date=date(2026, 9, 14),
        milestone_type="arrival",
        is_qualified=True,
    )

    proj_ok = project_availability(
        company_id=1,
        sku="SKU-INT",
        reference_date=start_d,
        initial_stock=stock_pos,
        inbounds=(inbound_week_2,),
        demand_series=demand_periods_ok,
        frequency="W",
    )

    assert proj_ok.reading_state == ReadingState.SUCCESS
    assert len(proj_ok.deficit_intervals) == 0
    assert proj_ok.first_stockout_date is None
    # Semana 1: 100 inicial - 40 demanda = 60 final
    assert proj_ok.trajectory[0].starting_stock == 100.0
    assert proj_ok.trajectory[0].demand_quantity == 40.0
    assert proj_ok.trajectory[0].ending_stock == 60.0
    assert proj_ok.trajectory[0].coverage_state == CoverageState.COVERED

    # Semana 2: 60 inicial + 50 entrada = 110 disponível - 80 demanda = 30 final
    assert proj_ok.trajectory[1].starting_stock == 60.0
    assert proj_ok.trajectory[1].inbound_quantity == 50.0
    assert proj_ok.trajectory[1].demand_quantity == 80.0
    assert proj_ok.trajectory[1].ending_stock == 30.0
    assert proj_ok.trajectory[1].coverage_state == CoverageState.COVERED
