"""Persistence models for forecasting runs, point distributions and replenishment decisions."""

from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from sqlalchemy import Index, Numeric, Text
from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class ForecastRunRecord(SQLModel, table=True):
    """Auditable log of an executed forecast run."""

    __tablename__ = "forecast_runs"
    __table_args__ = (
        Index("ix_forecast_runs_company_series", "company_id", "series_id"),
        Index("ix_forecast_runs_company_created", "company_id", "created_at"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    series_id: str = Field(index=True)
    provider: str
    model_version: str
    frequency: str = Field(default="W")
    horizon: int
    start_date: date
    end_date: date
    seasonal_period: Optional[int] = None
    status: str = Field(default="completed")
    execution_time_ms: Optional[float] = None
    metadata_json: Optional[str] = Field(default=None, sa_type=Text)
    created_at: datetime = Field(default_factory=utcnow, index=True)


class ForecastPointRecord(SQLModel, table=True):
    """Point and quantile forecast for one future period of a run."""

    __tablename__ = "forecast_points"
    __table_args__ = (
        Index("ix_forecast_points_run_period", "run_id", "period_index"),
        Index("ix_forecast_points_company_date", "company_id", "period_date"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    run_id: int = Field(foreign_key="forecast_runs.id", index=True)
    company_id: int = Field(index=True)
    series_id: str = Field(index=True)
    period_index: int
    period_date: date
    point_forecast: float
    p10: Optional[float] = None
    p50: Optional[float] = None
    p90: Optional[float] = None
    actual_value: Optional[float] = None


class ForecastMetricRecord(SQLModel, table=True):
    """Backtest diagnostic metric evaluated out-of-sample."""

    __tablename__ = "forecast_metrics"

    id: Optional[int] = Field(default=None, primary_key=True)
    run_id: int = Field(foreign_key="forecast_runs.id", index=True)
    company_id: int = Field(index=True)
    metric_name: str
    metric_value: float
    fold_count: Optional[int] = None


class ForecastDecisionRecord(SQLModel, table=True):
    """Replenishment and stockout decision signal derived from a forecast."""

    __tablename__ = "forecast_decisions"
    __table_args__ = (
        Index("ix_forecast_decisions_company_series", "company_id", "series_id"),
        Index(
            "uq_forecast_decisions_company_idempotency",
            "company_id",
            "purchase_idempotency_key",
            unique=True,
        ),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    run_id: int = Field(foreign_key="forecast_runs.id", index=True)
    company_id: int = Field(index=True)
    series_id: str = Field(index=True)
    status: str  # "covered", "order_recommended", "insufficient_horizon"
    current_stock: float
    stock_position: float
    expected_demand: float
    service_level_demand: float
    safety_stock: float
    suggested_quantity: float
    modified_quantity: Optional[float] = None
    stockout_probability: float
    likely_stockout_period: Optional[int] = None
    likely_stockout_date: Optional[date] = None
    reorder_point: Optional[float] = None
    target_stock: Optional[float] = None
    economic_order_quantity: Optional[float] = None
    cost_price: Optional[float] = Field(default=None, sa_type=Numeric(14, 4, asdecimal=False))
    estimated_order_value: Optional[float] = Field(default=None, sa_type=Numeric(14, 2, asdecimal=False))
    supplier_id: Optional[str] = None
    supplier_name: Optional[str] = None
    requires_approval: bool = Field(default=True)
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    review_decision: Optional[str] = None  # "approved", "rejected", "modified"
    review_notes: Optional[str] = None
    # Set only after an approved decision has produced an official purchase
    # operation.  Keeping the link on the decision gives retries a stable,
    # tenant-scoped idempotency boundary without trusting request payloads.
    purchase_operation_id: Optional[int] = Field(default=None, index=True)
    purchase_idempotency_key: Optional[str] = Field(
        default=None, max_length=128, index=True
    )
    metadata_json: Optional[str] = Field(default=None, sa_type=Text)
    created_at: datetime = Field(default_factory=utcnow, index=True)


class ForecastAlertRecord(SQLModel, table=True):
    """Proactive supply chain health alert for imminent stockout, dead stock, or excess."""

    __tablename__ = "forecast_alerts"
    __table_args__ = (
        Index("ix_forecast_alerts_company_status", "company_id", "status"),
        Index("ix_forecast_alerts_company_severity", "company_id", "severity"),
        Index("ix_forecast_alerts_company_sku", "company_id", "sku"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    sku: str = Field(index=True, max_length=64)
    product_name: str = Field(max_length=255)
    alert_type: str = Field(index=True, max_length=32)
    severity: str = Field(index=True, max_length=16)
    current_stock: float
    inbound_stock: float = 0.0
    projected_weekly_demand: float
    coverage_days: float
    lead_time_days: int
    stockout_date: Optional[date] = None
    financial_impact: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    # Explicit financial bases. ``financial_impact`` remains a compatibility
    # sorting field; these columns tell agents what was actually estimated.
    revenue_at_risk: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    margin_at_risk: Optional[float] = Field(default=None, sa_type=Numeric(14, 2, asdecimal=False))
    capital_at_risk: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    price_source: Optional[str] = Field(default=None, max_length=64)
    data_confidence: Optional[str] = Field(default=None, max_length=16)
    suggested_action: str = Field(sa_type=Text)
    status: str = Field(default="active", index=True, max_length=16)
    acknowledged_by: Optional[str] = None
    acknowledged_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=utcnow, index=True)
    updated_at: datetime = Field(default_factory=utcnow)


__all__ = [
    "ForecastAlertRecord",
    "ForecastDecisionRecord",
    "ForecastMetricRecord",
    "ForecastPointRecord",
    "ForecastRunRecord",
]
