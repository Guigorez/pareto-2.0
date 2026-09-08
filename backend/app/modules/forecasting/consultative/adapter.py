"""Consultative forecast adapter for Pareto 3.0 (L1-03).

Provides auditable consumption of demand forecasts for planning and L1-02 availability,
guaranteeing explicit readiness states and preventing unverified numbers from passing as fact.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any, Optional, Sequence

from app.modules.inventory.availability.contracts import DemandPeriod
from .contracts import (
    BacktestQualitySummary,
    DemandForecastContract,
    DemandObservationType,
    ForecastReadinessStatus,
    QuantileDistribution,
)


class ForecastingConsultativeAdapter:
    """Adapter consultivo de previsão de demanda."""

    DEFAULT_EXPIRATION_DAYS: int = 14

    @classmethod
    def from_forecast_run(
        cls,
        *,
        company_id: int,
        canonical_sku: str,
        run: Any,  # ForecastRun from service.py
        max_age_days: Optional[int] = None,
        is_exploratory_benchmark: bool = False,
    ) -> DemandForecastContract:
        """Converte um ForecastRun do motor existente em um contrato semântico consultivo."""
        if run is None:
            return cls.build_unavailable_contract(
                company_id=company_id,
                canonical_sku=canonical_sku,
                reason="Nenhuma execução de forecast encontrada para o SKU.",
            )

        expiration_limit = max_age_days if max_age_days is not None else cls.DEFAULT_EXPIRATION_DAYS
        notes: list[str] = []

        # 1. Avaliação temporal de expiração
        exec_ts = run.metadata.get("execution_timestamp")
        if isinstance(exec_ts, str):
            try:
                parsed_exec_ts = datetime.fromisoformat(exec_ts)
            except ValueError:
                parsed_exec_ts = None
        elif isinstance(exec_ts, datetime):
            parsed_exec_ts = exec_ts
        else:
            parsed_exec_ts = datetime.now(timezone.utc)

        is_expired = False
        if parsed_exec_ts:
            now = datetime.now(timezone.utc)
            if parsed_exec_ts.tzinfo is None:
                parsed_exec_ts = parsed_exec_ts.replace(tzinfo=timezone.utc)
            if (now - parsed_exec_ts).days > expiration_limit:
                is_expired = True
                notes.append(
                    f"Previsão expirada: executada há {(now - parsed_exec_ts).days} dias "
                    f"(limite permitido: {expiration_limit} dias)."
                )

        # 2. Avaliação de qualidade fora da amostra (Backtest)
        backtest_quality: Optional[BacktestQualitySummary] = None
        if run.backtest is not None:
            folds_count = len(run.backtest.folds)
            wape = float(run.backtest.aggregate_metrics.get("wape") or 0.0)
            mase = float(run.backtest.aggregate_metrics.get("mase") or 0.0)
            bias_pct = float(run.backtest.aggregate_metrics.get("bias_pct") or 0.0)
            backtest_quality = BacktestQualitySummary(
                wape=wape,
                mase=mase,
                bias_pct=bias_pct,
                test_periods_count=folds_count,
            )
            notes.append(f"Backtest avaliado com {folds_count} janelas: WAPE={wape:.1%}, MASE={mase:.2f}.")

        # 3. Licenciamento e avisos do modelo
        if run.result.metadata.get("commercial_use_restricted"):
            notes.append("AVISO: Modelo com restrição de uso estritamente de pesquisa (não comercial).")

        if run.metadata.get("uncensored_stockouts"):
            notes.append("Tratamento causal de desrepressão aplicado durante rupturas históricas.")

        # 4. Distribuição de quantis (R04: rejeição estrita de synthetic fallback)
        distribution: Optional[QuantileDistribution] = None
        if (
            run.result.quantile_forecast is not None
            and run.result.quantile_levels is not None
            and len(run.result.quantile_levels) > 0
        ):
            q_matrix = tuple(
                tuple(float(v) for v in row) for row in run.result.quantile_forecast
            )
            distribution = QuantileDistribution(
                levels=tuple(float(lvl) for lvl in run.result.quantile_levels),
                forecast_matrix=q_matrix,
                is_synthetic_fallback=False,
            )

        # 5. Determinação do Readiness Status
        if is_expired:
            readiness = ForecastReadinessStatus.EXPIRED
        elif is_exploratory_benchmark:
            readiness = ForecastReadinessStatus.BENCHMARK_EXPLORATORY
            notes.append("Classificado como benchmark exploratório: requer validação em produção.")
        elif backtest_quality is not None and backtest_quality.test_periods_count >= 2 and backtest_quality.wape <= 0.50:
            readiness = ForecastReadinessStatus.QUALIFIED
        else:
            # Sem backtest suficiente ou histórico curto
            readiness = ForecastReadinessStatus.BENCHMARK_EXPLORATORY
            notes.append("Acurácia fora da amostra ainda não homologada por backtest robusto.")

        point_vals = tuple(float(max(0.0, v)) for v in run.result.point_forecast)

        # Determinação da natureza da demanda
        demand_type = DemandObservationType.OBSERVED_SALES
        if run.metadata.get("uncensored_stockouts"):
            demand_type = DemandObservationType.LATENT_DEMAND_ESTIMATED

        return DemandForecastContract(
            company_id=company_id,
            canonical_sku=canonical_sku,
            run_id=str(run.metadata.get("input_snapshot_sha256", ""))[:12] or None,
            provider=run.result.provider,
            model_version=run.result.model_version,
            execution_timestamp=parsed_exec_ts,
            readiness=readiness,
            frequency=run.series.frequency,
            horizon=run.result.horizon,
            point_forecast=point_vals,
            distribution=distribution,
            backtest_quality=backtest_quality,
            limitations_notes=tuple(notes),
            demand_type=demand_type,
        )

    @classmethod
    def build_unavailable_contract(
        cls,
        *,
        company_id: int,
        canonical_sku: str,
        reason: str,
        frequency: str = "W",
        horizon: int = 4,
    ) -> DemandForecastContract:
        """Cria um contrato explicitamente indisponível com motivo auditável."""
        return DemandForecastContract(
            company_id=company_id,
            canonical_sku=canonical_sku,
            run_id=None,
            provider="none",
            model_version=None,
            execution_timestamp=datetime.now(timezone.utc),
            readiness=ForecastReadinessStatus.UNAVAILABLE,
            frequency=frequency,
            horizon=horizon,
            point_forecast=None,
            distribution=None,
            backtest_quality=None,
            limitations_notes=(reason,),
            demand_type=DemandObservationType.MISSING_OBSERVATION,
        )

    @classmethod
    def to_demand_periods(
        cls,
        contract: DemandForecastContract,
        start_date: date,
    ) -> Sequence[DemandPeriod]:
        """Converte o contrato consultivo de forecast em períodos de demanda para L1-02.

        Garante:
        - Se o forecast for UNAVAILABLE ou EXPIRED sem pontos: gera períodos com is_known=False (R02).
        - Se o ponto for 0.0: gera período com is_known=True, is_zero=True (não inventa perda de venda).
        - Datas de início/fim calculadas com precisão conforme a frequência ('D', 'W', 'M').
        """
        periods: list[DemandPeriod] = []
        days_per_period = 1
        if contract.frequency == "W":
            days_per_period = 7
        elif contract.frequency == "M":
            days_per_period = 30

        if not contract.is_usable_for_planning or contract.point_forecast is None:
            for idx in range(contract.horizon):
                step_start = start_date + timedelta(days=idx * days_per_period)
                step_end = step_start + timedelta(days=days_per_period - 1)
                periods.append(
                    DemandPeriod.unknown(
                        period_index=idx,
                        start_date=step_start,
                        end_date=step_end,
                    )
                )
            return tuple(periods)

        for idx, val in enumerate(contract.point_forecast):
            step_start = start_date + timedelta(days=idx * days_per_period)
            step_end = step_start + timedelta(days=days_per_period - 1)
            periods.append(
                DemandPeriod.known(
                    period_index=idx,
                    start_date=step_start,
                    end_date=step_end,
                    quantity=float(val),
                )
            )

        return tuple(periods)
