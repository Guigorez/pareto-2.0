"""Realized Accuracy Evaluator and Drift Monitor for Forecasting Shadow Mode.

Compares previously generated forecast points against realized sales materialization,
computes rolling WAPE, Bias, MAE, and 80% quantile coverage, and detects model
drift to prevent premature automation or unmonitored baseline decay.
"""

from __future__ import annotations

import dataclasses
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.sales.models import Sale, SaleItem

from .models import ForecastAlertRecord, ForecastPointRecord, ForecastRunRecord


@dataclasses.dataclass(frozen=True)
class SkuAccuracyMetricData:
    sku: str
    points_count: int
    actual_units: float
    forecast_units: float
    wape: float
    bias: float
    mae: float
    drift_status: str  # "stable", "overforecasting", "underforecasting"


@dataclasses.dataclass(frozen=True)
class ShadowAccuracyReport:
    company_id: int
    evaluated_at: datetime
    total_points_evaluated: int
    total_forecast_units: float
    total_actual_units: float
    realized_wape: float
    realized_bias: float
    realized_mae: float
    quantile_coverage_80: float | None
    drift_detected: bool
    drift_severity: str  # "none", "warning", "critical"
    drift_summary: str
    sku_metrics: list[SkuAccuracyMetricData]
    active_drift_alerts_created: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "company_id": self.company_id,
            "evaluated_at": self.evaluated_at.isoformat(),
            "total_points_evaluated": self.total_points_evaluated,
            "total_forecast_units": round(self.total_forecast_units, 2),
            "total_actual_units": round(self.total_actual_units, 2),
            "realized_wape": round(self.realized_wape, 4),
            "realized_bias": round(self.realized_bias, 4),
            "realized_mae": round(self.realized_mae, 4),
            "quantile_coverage_80": (
                round(self.quantile_coverage_80, 4)
                if self.quantile_coverage_80 is not None
                else None
            ),
            "drift_detected": self.drift_detected,
            "drift_severity": self.drift_severity,
            "drift_summary": self.drift_summary,
            "sku_metrics": [dataclasses.asdict(m) for m in self.sku_metrics],
            "active_drift_alerts_created": self.active_drift_alerts_created,
        }


class ForecastAccuracyMonitor:
    """Evaluates out-of-sample realization metrics and drift signals in shadow mode."""

    @staticmethod
    def _frequency_days(frequency: str) -> int:
        freq = frequency.upper().strip()
        if freq.startswith("W"):
            return 7
        if freq.startswith("M"):
            return 30
        if freq.startswith("D"):
            return 1
        return 7

    async def evaluate_shadow_accuracy(
        self,
        session: AsyncSession,
        company_id: int,
        *,
        lookback_days: int = 90,
        drift_bias_threshold: float = 0.20,
        sku_drift_bias_threshold: float = 0.25,
        commit: bool = True,
    ) -> ShadowAccuracyReport:
        """Scan completed forecast points, populate realized sales and evaluate drift."""
        today = date.today()
        now = utcnow()
        earliest_date = today - timedelta(days=lookback_days)

        # 1. Query points linked to runs for this company within lookback window
        # Join with ForecastRunRecord to identify frequency
        stmt = (
            select(ForecastPointRecord, ForecastRunRecord.frequency)
            .join(
                ForecastRunRecord,
                ForecastRunRecord.id == ForecastPointRecord.run_id,
            )
            .where(
                ForecastPointRecord.company_id == company_id,
                ForecastPointRecord.period_date >= earliest_date,
            )
            .order_by(ForecastPointRecord.period_date.asc())
        )
        point_rows = (await session.execute(stmt)).all()

        if not point_rows:
            return ShadowAccuracyReport(
                company_id=company_id,
                evaluated_at=now,
                total_points_evaluated=0,
                total_forecast_units=0.0,
                total_actual_units=0.0,
                realized_wape=0.0,
                realized_bias=0.0,
                realized_mae=0.0,
                quantile_coverage_80=None,
                drift_detected=False,
                drift_severity="none",
                drift_summary="Nenhum ponto de forecast encontrado na janela de avaliação.",
                sku_metrics=[],
                active_drift_alerts_created=0,
            )

        # 2. Filter points whose full period has already elapsed
        completed_pairs: list[tuple[ForecastPointRecord, int]] = []
        target_skus: set[str] = set()
        min_period_date: date | None = None
        max_period_end: date | None = None

        for point, freq_str in point_rows:
            duration = self._frequency_days(freq_str or "W")
            period_end = point.period_date + timedelta(days=duration - 1)
            # Only evaluate points whose target horizon period is fully completed
            if period_end <= today:
                completed_pairs.append((point, duration))
                target_skus.add(point.series_id)
                if min_period_date is None or point.period_date < min_period_date:
                    min_period_date = point.period_date
                if max_period_end is None or period_end > max_period_end:
                    max_period_end = period_end

        if not completed_pairs:
            return ShadowAccuracyReport(
                company_id=company_id,
                evaluated_at=now,
                total_points_evaluated=0,
                total_forecast_units=0.0,
                total_actual_units=0.0,
                realized_wape=0.0,
                realized_bias=0.0,
                realized_mae=0.0,
                quantile_coverage_80=None,
                drift_detected=False,
                drift_severity="none",
                drift_summary="Todos os pontos registrados referem-se a períodos futuros em aberto.",
                sku_metrics=[],
                active_drift_alerts_created=0,
            )

        # 3. Identify points needing sales realization from DB
        needs_resolution = [
            (p, dur) for p, dur in completed_pairs if p.actual_value is None
        ]

        if needs_resolution and min_period_date and max_period_end:
            # Batch query realized sales within date range to avoid N+1 queries
            sales_stmt = (
                select(
                    SaleItem.code,
                    Sale.issue_date,
                    func.coalesce(func.sum(SaleItem.quantity), 0.0),
                )
                .join(Sale, Sale.id == SaleItem.sale_id)
                .where(
                    Sale.company_id == company_id,
                    SaleItem.code.in_(target_skus),
                    Sale.issue_date >= min_period_date,
                    Sale.issue_date <= max_period_end,
                    Sale.status.notin_(
                        ("cancelado", "cancelled", "devolvido", "refunded")
                    ),
                )
                .group_by(SaleItem.code, Sale.issue_date)
            )
            sales_rows = (await session.execute(sales_stmt)).all()

            # Map: (sku, issue_date) -> sum_qty
            sales_by_date: dict[tuple[str, date], float] = {
                (str(sku).strip(), dt): float(qty)
                for sku, dt, qty in sales_rows
                if sku and dt
            }

            # Populate actual_value for points needing resolution
            for point, dur in needs_resolution:
                p_sku = str(point.series_id).strip()
                p_start = point.period_date
                actual_sum = 0.0
                for d in range(dur):
                    dt = p_start + timedelta(days=d)
                    actual_sum += sales_by_date.get((p_sku, dt), 0.0)

                point.actual_value = float(actual_sum)
                session.add(point)

        # 4. Compute realized metrics
        evaluated_points = [p for p, _ in completed_pairs]
        total_forecast_units = sum(float(p.point_forecast) for p in evaluated_points)
        total_actual_units = sum(float(p.actual_value or 0.0) for p in evaluated_points)

        abs_errors = [
            abs(float(p.actual_value or 0.0) - float(p.point_forecast))
            for p in evaluated_points
        ]
        realized_wape = (
            sum(abs_errors) / total_actual_units if total_actual_units > 0 else 0.0
        )
        realized_bias = (
            (total_forecast_units - total_actual_units) / total_actual_units
            if total_actual_units > 0
            else 0.0
        )
        realized_mae = sum(abs_errors) / len(abs_errors) if abs_errors else 0.0

        # Quantile coverage [p10, p90]
        points_with_bounds = [
            p
            for p in evaluated_points
            if p.p10 is not None and p.p90 is not None
        ]
        quantile_coverage_80: float | None = None
        if points_with_bounds:
            covered_count = sum(
                1
                for p in points_with_bounds
                if float(p.p10 or 0.0) <= float(p.actual_value or 0.0) <= float(p.p90 or 0.0)
            )
            quantile_coverage_80 = covered_count / len(points_with_bounds)

        # 5. Compute per-SKU metrics
        sku_groups: dict[str, list[ForecastPointRecord]] = {}
        for p in evaluated_points:
            sku_groups.setdefault(str(p.series_id).strip(), []).append(p)

        sku_metrics: list[SkuAccuracyMetricData] = []
        drift_skus: list[str] = []

        for sku, pts in sorted(sku_groups.items()):
            act_sum = sum(float(p.actual_value or 0.0) for p in pts)
            fc_sum = sum(float(p.point_forecast) for p in pts)
            sku_abs_err = [
                abs(float(p.actual_value or 0.0) - float(p.point_forecast)) for p in pts
            ]
            sku_wape = sum(sku_abs_err) / act_sum if act_sum > 0 else 0.0
            sku_bias = (fc_sum - act_sum) / act_sum if act_sum > 0 else 0.0
            sku_mae = sum(sku_abs_err) / len(sku_abs_err) if sku_abs_err else 0.0

            if len(pts) >= 2 and sku_bias > sku_drift_bias_threshold:
                status = "overforecasting"
                drift_skus.append(f"{sku} (+{sku_bias:.0%})")
            elif len(pts) >= 2 and sku_bias < -sku_drift_bias_threshold:
                status = "underforecasting"
                drift_skus.append(f"{sku} ({sku_bias:.0%})")
            else:
                status = "stable"

            sku_metrics.append(
                SkuAccuracyMetricData(
                    sku=sku,
                    points_count=len(pts),
                    actual_units=round(act_sum, 1),
                    forecast_units=round(fc_sum, 1),
                    wape=round(sku_wape, 4),
                    bias=round(sku_bias, 4),
                    mae=round(sku_mae, 2),
                    drift_status=status,
                )
            )

        # 6. Global drift detection
        drift_detected = False
        drift_severity = "none"
        active_alerts_created = 0

        cov_str = (
            f" Cobertura P10-P90: {(quantile_coverage_80 * 100):.1f}%."
            if quantile_coverage_80 is not None
            else ""
        )

        if abs(realized_bias) > drift_bias_threshold:
            drift_detected = True
            drift_severity = "critical" if abs(realized_bias) > 0.35 else "warning"
            direction = "superestimação (risco de excesso)" if realized_bias > 0 else "subestimação (risco de ruptura)"
            drift_summary = (
                f"Drift global detectado: viés realizado de {realized_bias:+.1%} ({direction}). "
                f"WAPE realizado: {realized_wape:.1%}.{cov_str}"
            )
        elif drift_skus:
            drift_detected = True
            drift_severity = "warning"
            drift_summary = (
                f"Drift focalizado em {len(drift_skus)} SKU(s): {', '.join(drift_skus[:5])}. "
                f"Viés global estabilizado em {realized_bias:+.1%}.{cov_str}"
            )
        else:
            drift_detected = False
            drift_severity = "none"
            drift_summary = (
                f"Desempenho estável sem drift significativo. Viés global de {realized_bias:+.1%} "
                f"dentro da tolerância de ±{drift_bias_threshold:.0%}. WAPE realizado: {realized_wape:.1%}.{cov_str}"
            )

        # 7. Persist or update drift alert if drift is detected
        if drift_detected:
            # Check existing active drift alert
            alert_stmt = select(ForecastAlertRecord).where(
                ForecastAlertRecord.company_id == company_id,
                ForecastAlertRecord.alert_type == "forecast_drift",
                ForecastAlertRecord.status == "active",
            )
            existing_alert = (await session.execute(alert_stmt)).scalar_one_or_none()

            suggested = (
                f"{drift_summary} Recomendado calibrar os modelos do motor adaptativo "
                f"e auditar desrepressão causal antes de aprovar novas ordens automáticas."
            )
            fin_impact = abs(total_forecast_units - total_actual_units)

            if existing_alert:
                existing_alert.severity = drift_severity
                existing_alert.financial_impact = float(fin_impact)
                existing_alert.revenue_at_risk = float(fin_impact)
                existing_alert.suggested_action = suggested
                existing_alert.data_confidence = "high"
                existing_alert.updated_at = now
                session.add(existing_alert)
            else:
                new_alert = ForecastAlertRecord(
                    company_id=company_id,
                    sku="PORTFOLIO_DRIFT",
                    product_name="Portfólio Global de Forecasting (Shadow Mode)",
                    alert_type="forecast_drift",
                    severity=drift_severity,
                    current_stock=0.0,
                    projected_weekly_demand=total_forecast_units,
                    coverage_days=0.0,
                    lead_time_days=0,
                    financial_impact=float(fin_impact),
                    revenue_at_risk=float(fin_impact),
                    capital_at_risk=0.0,
                    data_confidence="high",
                    suggested_action=suggested,
                    status="active",
                    created_at=now,
                    updated_at=now,
                )
                session.add(new_alert)
                active_alerts_created = 1

        if commit:
            await session.commit()

        return ShadowAccuracyReport(
            company_id=company_id,
            evaluated_at=now,
            total_points_evaluated=len(evaluated_points),
            total_forecast_units=total_forecast_units,
            total_actual_units=total_actual_units,
            realized_wape=realized_wape,
            realized_bias=realized_bias,
            realized_mae=realized_mae,
            quantile_coverage_80=quantile_coverage_80,
            drift_detected=drift_detected,
            drift_severity=drift_severity,
            drift_summary=drift_summary,
            sku_metrics=sku_metrics,
            active_drift_alerts_created=active_alerts_created,
        )


__all__ = [
    "ForecastAccuracyMonitor",
    "ShadowAccuracyReport",
    "SkuAccuracyMetricData",
]
