"""Core forecasting contracts and model-agnostic providers for Pareto."""

from .backtesting import BacktestFold, BacktestReport, rolling_backtest
from .decision_engine import (
    ABC_XYZ_SERVICE_LEVEL_MAP,
    InventoryPolicy,
    PurchaseRecommendation,
    SupplierOrderRecommendation,
    consolidate_supplier_orders,
    recommend_purchase,
)
from .engine import ForecastEngine
from .metrics import evaluate_forecast
from .models import (
    ForecastAlertRecord,
    ForecastDecisionRecord,
    ForecastMetricRecord,
    ForecastPointRecord,
    ForecastRunRecord,
)
from .calendar import build_retail_calendar_covariates
from .providers import (
    AdaptiveMeanReversionProvider,
    CrostonSBAProvider,
    ETSProvider,
    ForecastProvider,
    ForecastProviderUnavailable,
    MovingAverageProvider,
    RidgeARXProvider,
    SeasonalNaiveProvider,
    TimesFMProvider,
)
from .repository import (
    load_demand_series,
    load_inventory_snapshots,
    load_sales_demand_records,
)
from .selection import (
    ProviderComparisonReport,
    ProviderEvaluation,
    compare_providers,
)
from .schemas import (
    DEFAULT_QUANTILES,
    ForecastRequest,
    ForecastResult,
    PlannedPromotion,
)
from .service import ForecastComparisonRun, ForecastRun, ForecastService
from .health_monitor import InventoryHealthMonitor, InventoryHealthScanSummary
from .simulator import (
    PolicySimulator,
    SimulationSummary,
    SimulationWeekResult,
)
from .series import (
    DemandSeries,
    SalesDemandRecord,
    StockSnapshot,
    aggregate_demand_series,
    future_periods,
    is_terminal_sale_status,
)
from .elasticity import (
    PriceElasticityResult,
    estimate_price_elasticity,
)
from .consultative import (
    BacktestQualitySummary,
    DemandForecastContract,
    DemandObservationType,
    ForecastReadinessStatus,
    ForecastingConsultativeAdapter,
    QuantileDistribution,
)

__all__ = [
    "ABC_XYZ_SERVICE_LEVEL_MAP",
    "BacktestFold",
    "BacktestReport",
    "DEFAULT_QUANTILES",
    "ForecastAlertRecord",
    "ForecastDecisionRecord",
    "ForecastEngine",
    "ForecastMetricRecord",
    "ForecastPointRecord",
    "ForecastRunRecord",
    "ForecastComparisonRun",
    "InventoryPolicy",
    "ETSProvider",
    "CrostonSBAProvider",
    "ForecastProvider",
    "ForecastProviderUnavailable",
    "ForecastRequest",
    "ForecastResult",
    "ForecastRun",
    "ForecastService",
    "ProviderComparisonReport",
    "ProviderEvaluation",
    "PurchaseRecommendation",
    "DemandSeries",
    "MovingAverageProvider",
    "RidgeARXProvider",
    "SalesDemandRecord",
    "SeasonalNaiveProvider",
    "StockSnapshot",
    "aggregate_demand_series",
    "evaluate_forecast",
    "future_periods",
    "is_terminal_sale_status",
    "load_demand_series",
    "load_inventory_snapshots",
    "load_sales_demand_records",
    "rolling_backtest",
    "compare_providers",
    "recommend_purchase",
    "SupplierOrderRecommendation",
    "consolidate_supplier_orders",
    "build_retail_calendar_covariates",
    "TimesFMProvider",
    "AdaptiveMeanReversionProvider",
    "PolicySimulator",
    "SimulationSummary",
    "SimulationWeekResult",
    "InventoryHealthMonitor",
    "InventoryHealthScanSummary",
    "PlannedPromotion",
    "PriceElasticityResult",
    "estimate_price_elasticity",
    "BacktestQualitySummary",
    "DemandForecastContract",
    "DemandObservationType",
    "ForecastReadinessStatus",
    "ForecastingConsultativeAdapter",
    "QuantileDistribution",
]
