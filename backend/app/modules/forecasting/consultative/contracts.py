"""Semantic contracts for consultative demand forecasting in Pareto 3.0 (L1-03).

Resolves findings F11 and R04 by enforcing:
1. Honest readiness states (QUALIFIED, BENCHMARK_EXPLORATORY, EXPIRED, UNAVAILABLE).
2. Separation between observed sales, estimated latent demand, missing data, and real zero.
3. Strict prohibition of synthetic/fabricated quantile distributions (no point * q).
4. Full auditability and tenant isolation.
"""

from __future__ import annotations

import dataclasses
from datetime import datetime
from enum import Enum
import math
from typing import Any, Optional


class ForecastReadinessStatus(str, Enum):
    """Prontidão e qualificação do modelo de forecast."""

    QUALIFIED = "QUALIFIED"  # Aprovado com backtest reproduzível e qualidade homologada
    BENCHMARK_EXPLORATORY = "BENCHMARK_EXPLORATORY"  # Piloto experimental sob avaliação técnica
    EXPIRED = "EXPIRED"  # Previsão expirada ou defasada temporalmente
    UNAVAILABLE = "UNAVAILABLE"  # Provedor indisponível, sem dados ou sem checkpoint homologado


class DemandObservationType(str, Enum):
    """Distinção semântica da natureza da demanda na série temporal."""

    OBSERVED_SALES = "OBSERVED_SALES"  # Vendas faturadas observadas no ERP/Marketplace
    LATENT_DEMAND_ESTIMATED = "LATENT_DEMAND_ESTIMATED"  # Estimativa desreprimida durante ruptura
    REAL_ZERO = "REAL_ZERO"  # Estoque disponível com zero vendas reais comprovadas
    MISSING_OBSERVATION = "MISSING_OBSERVATION"  # Ausência de registro / período não informado
    STOCKOUT = "STOCKOUT"  # Período de estoque zerado comprovado


@dataclasses.dataclass(frozen=True)
class QuantileDistribution:
    """Distribuição de incerteza por quantis reais verificados.

    Proíbe estritamente fallbacks sintéticos gerados por multiplicação percentual.
    """

    levels: tuple[float, ...]
    forecast_matrix: tuple[tuple[float, ...], ...]
    is_synthetic_fallback: bool = False

    def __post_init__(self) -> None:
        if self.is_synthetic_fallback:
            raise ValueError(
                "Synthetic fabricated quantile distributions are strictly prohibited (R04/F11)."
            )
        if not self.levels:
            raise ValueError("levels must contain at least one quantile level")
        for i, lvl in enumerate(self.levels):
            if not (0.0 < lvl < 1.0):
                raise ValueError(f"quantile level {lvl} must be strictly between 0 and 1")
            if i > 0 and lvl <= self.levels[i - 1]:
                raise ValueError("quantile levels must be strictly increasing")

        for row_idx, row in enumerate(self.forecast_matrix):
            if len(row) != len(self.levels):
                raise ValueError(
                    f"Row {row_idx} length ({len(row)}) does not match levels length ({len(self.levels)})"
                )
            for val in row:
                if not math.isfinite(val) or val < 0.0:
                    raise ValueError(f"Quantile forecast value {val} must be non-negative and finite")


@dataclasses.dataclass(frozen=True)
class BacktestQualitySummary:
    """Métricas de acurácia comprovada fora da amostra (out-of-sample)."""

    wape: float
    mase: float
    bias_pct: float
    test_periods_count: int

    def __post_init__(self) -> None:
        if self.test_periods_count < 0:
            raise ValueError("test_periods_count cannot be negative")
        if not math.isfinite(self.wape) or not math.isfinite(self.mase) or not math.isfinite(self.bias_pct):
            raise ValueError("backtest metrics must be finite numbers")


@dataclasses.dataclass(frozen=True)
class DemandForecastContract:
    """Contrato oficial de consumo consultivo de previsão de demanda (L1-03).

    Garante que nenhum consumidor receba números fabricados para suprir ausências.
    """

    company_id: int
    canonical_sku: str
    run_id: Optional[str] = None
    provider: str = "none"
    model_version: Optional[str] = None
    execution_timestamp: Optional[datetime] = None
    readiness: ForecastReadinessStatus = ForecastReadinessStatus.UNAVAILABLE

    frequency: str = "W"  # "D", "W", "M"
    horizon: int = 0
    point_forecast: Optional[tuple[float, ...]] = None

    distribution: Optional[QuantileDistribution] = None
    backtest_quality: Optional[BacktestQualitySummary] = None
    limitations_notes: tuple[str, ...] = ()
    demand_type: DemandObservationType = DemandObservationType.OBSERVED_SALES

    def __post_init__(self) -> None:
        if self.company_id <= 0:
            raise ValueError("company_id must be positive")
        if not self.canonical_sku.strip():
            raise ValueError("canonical_sku cannot be empty")
        if self.horizon < 0:
            raise ValueError("horizon cannot be negative")

        if self.readiness == ForecastReadinessStatus.UNAVAILABLE:
            if self.point_forecast is not None:
                raise ValueError("point_forecast must be None when readiness is UNAVAILABLE")
            if self.distribution is not None:
                raise ValueError("distribution must be None when readiness is UNAVAILABLE")

        if self.point_forecast is not None:
            if len(self.point_forecast) != self.horizon:
                raise ValueError(
                    f"point_forecast length ({len(self.point_forecast)}) must match horizon ({self.horizon})"
                )
            for val in self.point_forecast:
                if not math.isfinite(val) or val < 0.0:
                    raise ValueError(f"forecast point {val} must be non-negative and finite")

    @property
    def is_usable_for_planning(self) -> bool:
        """Indica se o forecast possui acurácia qualificada ou exploratória suficiente para sugerir planos."""
        return (
            self.readiness in (ForecastReadinessStatus.QUALIFIED, ForecastReadinessStatus.BENCHMARK_EXPLORATORY)
            and self.point_forecast is not None
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "company_id": self.company_id,
            "canonical_sku": self.canonical_sku,
            "run_id": self.run_id,
            "provider": self.provider,
            "model_version": self.model_version,
            "execution_timestamp": (
                self.execution_timestamp.isoformat() if self.execution_timestamp else None
            ),
            "readiness": self.readiness.value,
            "frequency": self.frequency,
            "horizon": self.horizon,
            "point_forecast": list(self.point_forecast) if self.point_forecast else None,
            "distribution": (
                {
                    "levels": list(self.distribution.levels),
                    "forecast_matrix": [list(row) for row in self.distribution.forecast_matrix],
                    "is_synthetic_fallback": self.distribution.is_synthetic_fallback,
                }
                if self.distribution
                else None
            ),
            "backtest_quality": (
                dataclasses.asdict(self.backtest_quality) if self.backtest_quality else None
            ),
            "limitations_notes": list(self.limitations_notes),
            "demand_type": self.demand_type.value,
            "is_usable_for_planning": self.is_usable_for_planning,
        }
