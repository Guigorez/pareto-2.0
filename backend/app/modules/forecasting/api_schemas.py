"""HTTP contracts for the consultative forecasting endpoint.

The domain contracts in :mod:`app.modules.forecasting.schemas` deliberately do
not depend on Pydantic or FastAPI.  These models are the thin API boundary that
validates user input and keeps the transport representation separate from the
forecasting engine itself.
"""

from __future__ import annotations

from datetime import date
import math
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .schemas import DEFAULT_QUANTILES


class ForecastRunRequest(BaseModel):
    """Input for one tenant-scoped, read-only forecast run."""

    model_config = ConfigDict(extra="forbid")

    sku: str = Field(min_length=1, description="SKU or material code to forecast")
    start_date: date
    end_date: date
    horizon: int = Field(gt=0, le=104, description="Number of future periods")
    provider: str = Field(default="seasonal_naive", min_length=1)
    frequency: str = Field(default="W", min_length=1)
    channel: str | None = None
    quantiles: tuple[float, ...] = DEFAULT_QUANTILES
    seasonal_period: int | None = Field(
        default=None, gt=0, description="Optional seasonal period override"
    )
    include_empty: bool = True
    include_terminal_statuses: bool = False
    run_backtest: bool = True
    min_train_size: int | None = Field(default=None, gt=0)
    step: int = Field(default=1, gt=0)
    persist: bool = Field(
        default=False,
        description="Whether to persist this execution in the database audit log",
    )

    @field_validator("sku", "provider", "frequency")
    @classmethod
    def _strip_non_empty_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("value cannot be empty")
        return normalized

    @field_validator("channel")
    @classmethod
    def _strip_channel(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("quantiles")
    @classmethod
    def _validate_quantiles(cls, levels: tuple[float, ...]) -> tuple[float, ...]:
        if not levels:
            raise ValueError("quantiles must contain at least one level")
        if any(not math.isfinite(level) for level in levels):
            raise ValueError("quantiles must be finite")
        if any(level <= 0.0 or level >= 1.0 for level in levels):
            raise ValueError("quantiles must be strictly between 0 and 1")
        if any(left >= right for left, right in zip(levels, levels[1:])):
            raise ValueError("quantiles must be strictly increasing")
        return levels

    @model_validator(mode="after")
    def _validate_date_range(self) -> "ForecastRunRequest":
        if self.start_date > self.end_date:
            raise ValueError("start_date cannot be after end_date")
        return self


class ForecastComparisonRequest(BaseModel):
    """Input for comparing several providers on the same historical window."""

    model_config = ConfigDict(extra="forbid")

    sku: str = Field(min_length=1, description="SKU or material code to compare")
    start_date: date
    end_date: date
    horizon: int = Field(gt=0, le=104, description="Number of future periods")
    providers: tuple[str, ...] = (
        "seasonal_naive",
        "moving_average",
        "ets",
        "croston_sba",
    )
    frequency: str = Field(default="W", min_length=1)
    channel: str | None = None
    quantiles: tuple[float, ...] = DEFAULT_QUANTILES
    seasonal_period: int | None = Field(
        default=None, gt=0, description="Optional seasonal period override"
    )
    include_empty: bool = True
    include_terminal_statuses: bool = False
    min_train_size: int | None = Field(default=None, gt=0)
    step: int = Field(default=1, gt=0)
    target_coverage: float = Field(default=0.8, gt=0.0, lt=1.0)

    @field_validator("sku", "frequency")
    @classmethod
    def _strip_non_empty_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("value cannot be empty")
        return normalized

    @field_validator("providers")
    @classmethod
    def _normalize_providers(cls, values: tuple[str, ...]) -> tuple[str, ...]:
        if not values:
            raise ValueError("providers must contain at least one provider")
        normalized = tuple(value.strip() for value in values)
        if any(not value for value in normalized):
            raise ValueError("provider names cannot be empty")
        if len(normalized) != len(set(normalized)):
            raise ValueError("providers cannot contain duplicates")
        if len(normalized) > 8:
            raise ValueError("providers cannot contain more than 8 candidates")
        return normalized

    @field_validator("channel")
    @classmethod
    def _strip_channel(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("quantiles")
    @classmethod
    def _validate_quantiles(cls, levels: tuple[float, ...]) -> tuple[float, ...]:
        if not levels:
            raise ValueError("quantiles must contain at least one level")
        if any(not math.isfinite(level) for level in levels):
            raise ValueError("quantiles must be finite")
        if any(level <= 0.0 or level >= 1.0 for level in levels):
            raise ValueError("quantiles must be strictly between 0 and 1")
        if any(left >= right for left, right in zip(levels, levels[1:])):
            raise ValueError("quantiles must be strictly increasing")
        return levels

    @model_validator(mode="after")
    def _validate_date_range(self) -> "ForecastComparisonRequest":
        if self.start_date > self.end_date:
            raise ValueError("start_date cannot be after end_date")
        return self


class ForecastRunResponse(BaseModel):
    """JSON response shared by the UI, agents and future integrations."""

    model_config = ConfigDict(extra="forbid")

    series: dict[str, Any]
    forecast: dict[str, Any]
    backtest: dict[str, Any] | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class ForecastRecommendationRequest(ForecastRunRequest):
    """Forecast request with read-only replenishment policy inputs."""

    current_stock: float = Field(ge=0.0)
    lead_time_periods: int = Field(ge=0)
    review_periods: int = Field(default=1, gt=0)
    service_level: float = Field(default=0.9, gt=0.0, lt=1.0)
    min_order_quantity: float = Field(default=0.0, ge=0.0)
    order_multiple: float = Field(default=1.0, gt=0.0)
    inbound_by_period: tuple[float, ...] = ()
    cost_price: float = Field(default=0.0, ge=0.0)
    order_fixed_cost: float = Field(default=0.0, ge=0.0)
    holding_rate_annual: float = Field(default=0.20, ge=0.0)
    supplier_id: str | None = None
    supplier_name: str | None = None
    min_supplier_order_value: float = Field(default=0.0, ge=0.0)
    cbm_per_unit: float = Field(default=0.0, ge=0.0)
    weight_kg_per_unit: float = Field(default=0.0, ge=0.0)
    master_box_qty: float = Field(default=1.0, gt=0.0)
    max_coverage_periods: int | None = Field(default=None, gt=0)

    @field_validator("inbound_by_period")
    @classmethod
    def _validate_inbound(cls, values: tuple[float, ...]) -> tuple[float, ...]:
        if any(not math.isfinite(value) or value < 0.0 for value in values):
            raise ValueError("inbound_by_period values must be finite and non-negative")
        return values


class ForecastProviderResponse(BaseModel):
    """Public provider capability advertised to the UI and agents."""

    model_config = ConfigDict(extra="forbid")

    provider: str
    version: str
    status: str = Field(
        default="ready",
        description="ready, unavailable, degraded or experimental",
    )


class ForecastComparisonResponse(BaseModel):
    """JSON response containing the source series and provider ranking."""

    model_config = ConfigDict(extra="forbid")

    series: dict[str, Any]
    comparison: dict[str, Any]
    metadata: dict[str, Any] = Field(default_factory=dict)


class ForecastRecommendationResponse(BaseModel):
    """JSON response combining forecast evidence and replenishment signal."""

    model_config = ConfigDict(extra="forbid")

    series: dict[str, Any]
    forecast: dict[str, Any]
    recommendation: dict[str, Any]
    metadata: dict[str, Any] = Field(default_factory=dict)


class DecisionReviewRequest(BaseModel):
    """Input payload for human buyer approval or adjustment of replenishment decision."""

    model_config = ConfigDict(extra="forbid")

    decision: str = Field(description="'approved', 'rejected', or 'modified'")
    notes: str | None = None
    modified_quantity: float | None = Field(default=None, ge=0.0)

    @field_validator("decision")
    @classmethod
    def _validate_decision(cls, value: str) -> str:
        val = value.strip().lower()
        if val not in {"approved", "rejected", "modified"}:
            raise ValueError("decision must be 'approved', 'rejected', or 'modified'")
        return val

class DecisionReviewResponse(BaseModel):
    """JSON response after a replenishment decision review is registered."""

    model_config = ConfigDict(extra="forbid")

    id: int
    run_id: int
    company_id: int
    series_id: str
    status: str
    suggested_quantity: float
    modified_quantity: float | None = None
    requires_approval: bool
    reviewed_by: str | None = None
    reviewed_at: str | None = None
    review_decision: str | None = None
    review_notes: str | None = None


class ForecastRunSummaryResponse(BaseModel):
    """Summary of a past forecast run stored in the audit log."""

    model_config = ConfigDict(extra="forbid")

    id: int
    company_id: int
    series_id: str
    provider: str
    model_version: str
    frequency: str
    horizon: int
    start_date: date
    end_date: date
    created_at: str


class SupplierOrderConsolidationRequest(BaseModel):
    """Input payload to consolidate recommendations for multiple SKUs from a supplier."""

    model_config = ConfigDict(extra="forbid")

    items: list[ForecastRecommendationRequest]
    supplier_id: str | None = None
    supplier_name: str | None = None
    min_order_value: float = Field(default=0.0, ge=0.0)
    container_type: str = Field(default="40_hc", min_length=1)
    container_cbm_capacity: float | None = Field(default=None, gt=0.0)
    container_weight_capacity_kg: float | None = Field(default=None, gt=0.0)
    budget_ceiling: float | None = Field(default=None, gt=0.0)
    max_coverage_periods: int | None = Field(default=None, gt=0)


class SupplierOrderConsolidationResponse(BaseModel):
    """Consolidated supplier order evaluation with smart top-up suggestions."""

    model_config = ConfigDict(extra="forbid")

    supplier_id: str
    supplier_name: str
    items: list[ForecastRecommendationResponse]
    total_quantity: float
    total_value: float
    min_order_value: float
    meets_minimum_value: bool
    value_deficit: float
    total_cbm: float = 0.0
    total_weight_kg: float = 0.0
    containers_required: int = 0
    budget_ceiling: float | None = None
    budget_exceeded: bool = False
    top_up_suggestions: list[dict[str, Any]]
    metadata: dict[str, Any] = Field(default_factory=dict)


class GeneratePurchaseOperationItemPayload(BaseModel):
    """Line item to be converted into an official PurchaseItem."""

    model_config = ConfigDict(extra="forbid")

    sku: str = Field(min_length=1)
    product_name: str = Field(min_length=1)
    quantity: int = Field(gt=0)
    unit_cost_fob_usd: float = Field(default=0.0, ge=0.0)
    unit_cost_brl: float = Field(default=0.0, ge=0.0)
    ncm_code: str = Field(min_length=1)
    supplier: str | None = None

    @field_validator("sku", "product_name", "supplier")
    @classmethod
    def _strip_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("ncm_code")
    @classmethod
    def _validate_ncm(cls, value: str) -> str:
        normalized = value.strip()
        digits = "".join(char for char in normalized if char.isdigit())
        if len(digits) != 8:
            raise ValueError("ncm_code must contain exactly 8 digits")
        return normalized


class GeneratePurchaseOperationRequest(BaseModel):
    """Payload to spawn an official ImportOperation and PurchaseOrder from forecast recommendations."""

    model_config = ConfigDict(extra="forbid")

    # The route requires an approved, persisted decision and a retry-safe key.
    decision_id: int = Field(gt=0)
    idempotency_key: str = Field(min_length=16, max_length=128)
    operation_name: str = Field(min_length=1)
    supplier_name: str = Field(min_length=1)
    container_type: str = Field(min_length=1)
    dispatch_port: str = Field(min_length=1)
    dispatch_destination: str = Field(min_length=1)
    exchange_rate: float = Field(gt=0.0)
    items: list[GeneratePurchaseOperationItemPayload] = Field(min_length=1)

    @field_validator(
        "idempotency_key",
        "operation_name",
        "supplier_name",
        "container_type",
        "dispatch_port",
        "dispatch_destination",
    )
    @classmethod
    def _strip_required_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("value cannot be empty")
        return normalized


class GeneratePurchaseOperationResponse(BaseModel):
    """Confirmation and IDs of the newly created official ImportOperation and Container."""

    operation_id: int
    operation_name: str
    container_id: int
    container_name: str
    company_id: int
    total_items: int
    total_quantity: int
    total_fob_usd: float
    total_fob_brl: float
    status: str
    created_at: str


class InventoryAlertResponse(BaseModel):
    """Proactive alert detail for stockout risk, overstock, or dead stock."""

    id: int
    company_id: int
    sku: str
    product_name: str
    alert_type: str
    severity: str
    current_stock: float
    inbound_stock: float
    projected_weekly_demand: float
    coverage_days: float
    lead_time_days: int
    stockout_date: date | None = None
    financial_impact: float
    revenue_at_risk: float = 0.0
    margin_at_risk: float | None = None
    capital_at_risk: float = 0.0
    price_source: str | None = None
    data_confidence: str | None = None
    suggested_action: str
    status: str
    acknowledged_by: str | None = None
    created_at: str


class InventoryScanResponse(BaseModel):
    """Summary of a proactive inventory health scan."""

    company_id: int
    scanned_at: str
    total_skus_scanned: int
    critical_alerts: int
    warning_alerts: int
    info_alerts: int
    total_revenue_at_risk: float
    total_idle_capital_at_risk: float
    alerts_count: int
    stale_skus_count: int = 0


class PlannedPromotionPayload(BaseModel):
    """Single promotional campaign planned during forecast horizon."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1)
    period_start: int = Field(ge=0)
    duration_periods: int = Field(default=1, gt=0)
    expected_lift: float = Field(default=1.0, gt=0.0)
    discount_percentage: float = Field(default=0.0, ge=0.0, lt=1.0)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("name cannot be empty")
        return normalized


class PromotionalScenarioPeriodDetail(BaseModel):
    period_index: int
    date: str
    base_demand: float
    promo_demand: float
    lift_factor: float
    has_active_promotion: bool
    projected_ending_stock: float = 0.0
    is_stockout: bool = False


class PromotionalScenarioRequest(BaseModel):
    """Simulate what-if promotional impact on forecast, replenishment and CBM."""

    model_config = ConfigDict(extra="forbid")

    sku: str = Field(min_length=1)
    company_id: int = Field(gt=0)
    start_date: date
    end_date: date
    horizon: int = Field(default=12, gt=0, le=104)
    channel: str | None = None
    promotions: list[PlannedPromotionPayload] = Field(min_length=1)
    current_stock: float = Field(ge=0.0)
    inbound_by_period: tuple[float, ...] = ()
    lead_time_weeks: int = Field(default=12, ge=0)
    service_level: float = Field(default=0.95, gt=0.0, lt=1.0)
    cost_price: float = Field(default=0.0, ge=0.0)
    selling_price: float = Field(default=0.0, ge=0.0)
    cbm_per_unit: float = Field(default=0.0, ge=0.0)
    weight_kg_per_unit: float = Field(default=0.0, ge=0.0)

    @field_validator("sku")
    @classmethod
    def _strip_sku(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("sku cannot be empty")
        return normalized

    @field_validator("inbound_by_period")
    @classmethod
    def _validate_inbound(cls, values: tuple[float, ...]) -> tuple[float, ...]:
        if any(not math.isfinite(value) or value < 0.0 for value in values):
            raise ValueError("inbound_by_period values must be finite and non-negative")
        return values

    @model_validator(mode="after")
    def _validate_date_range(self) -> "PromotionalScenarioRequest":
        if self.start_date > self.end_date:
            raise ValueError("start_date cannot be after end_date")
        if len(self.inbound_by_period) > self.horizon:
            raise ValueError("inbound_by_period cannot exceed horizon")
        return self


class PromotionalScenarioResponse(BaseModel):
    """Detailed comparison between baseline and promotional scenario."""

    sku: str
    horizon: int
    base_total_demand: float
    promo_total_demand: float
    incremental_demand_units: float
    demand_increase_pct: float
    base_suggested_order: float
    promo_suggested_order: float
    incremental_order_units: float
    incremental_order_value: float
    base_cbm: float
    promo_cbm: float
    incremental_cbm: float
    estimated_revenue_base: float = 0.0
    estimated_revenue_promo: float = 0.0
    estimated_margin_base: float = 0.0
    estimated_margin_promo: float = 0.0
    margin_impact: float = 0.0
    stockout_risk_flag: bool = False
    stockout_week_index: int | None = None
    promotions_applied: list[str]
    timeline: list[PromotionalScenarioPeriodDetail]


class PriceElasticityResponse(BaseModel):
    """Price elasticity of demand (PED) analysis for a SKU."""

    sku: str
    elasticity_coefficient: float
    classification: str
    r_squared: float
    sample_size: int
    min_historical_price: float
    max_historical_price: float
    mean_historical_price: float
    optimal_promotional_discount_pct: float
    interpretation: str


class SkuAccuracyMetric(BaseModel):
    """Realized accuracy metrics for one evaluated SKU in shadow mode."""

    sku: str
    points_count: int
    actual_units: float
    forecast_units: float
    wape: float
    bias: float
    mae: float
    drift_status: str


class ShadowAccuracyAuditResponse(BaseModel):
    """Realized out-of-sample accuracy evaluation and drift diagnostics."""

    company_id: int
    evaluated_at: str
    total_points_evaluated: int
    total_forecast_units: float
    total_actual_units: float
    realized_wape: float
    realized_bias: float
    realized_mae: float
    quantile_coverage_80: float | None = None
    drift_detected: bool
    drift_severity: str
    drift_summary: str
    sku_metrics: list[SkuAccuracyMetric]
    active_drift_alerts_created: int


__all__ = [
    "DecisionReviewRequest",
    "DecisionReviewResponse",
    "ForecastComparisonRequest",
    "ForecastComparisonResponse",
    "ForecastRecommendationRequest",
    "ForecastRecommendationResponse",
    "ForecastProviderResponse",
    "ForecastRunRequest",
    "ForecastRunResponse",
    "ForecastRunSummaryResponse",
    "SupplierOrderConsolidationRequest",
    "SupplierOrderConsolidationResponse",
    "GeneratePurchaseOperationItemPayload",
    "GeneratePurchaseOperationRequest",
    "GeneratePurchaseOperationResponse",
    "InventoryAlertResponse",
    "InventoryScanResponse",
    "PlannedPromotionPayload",
    "PromotionalScenarioPeriodDetail",
    "PromotionalScenarioRequest",
    "PromotionalScenarioResponse",
    "PriceElasticityResponse",
    "SkuAccuracyMetric",
    "ShadowAccuracyAuditResponse",
]

