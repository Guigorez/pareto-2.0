"""Core forecasting contracts and model-agnostic providers for Pareto."""

from .backtesting import BacktestFold, BacktestReport, rolling_backtest
from .decision_engine import (
    InventoryPolicy,
    PurchaseRecommendation,
    recommend_purchase,
)
from .engine import ForecastEngine
from .metrics import evaluate_forecast
from .providers import (
    CrostonSBAProvider,
    ETSProvider,
    ForecastProvider,
    MovingAverageProvider,
    SeasonalNaiveProvider,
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
from .schemas import DEFAULT_QUANTILES, ForecastRequest, ForecastResult
from .service import ForecastComparisonRun, ForecastRun, ForecastService
from .series import (
    DemandSeries,
    SalesDemandRecord,
    StockSnapshot,
    aggregate_demand_series,
    future_periods,
    is_terminal_sale_status,
)

__all__ = [
    "BacktestFold",
    "BacktestReport",
    "DEFAULT_QUANTILES",
    "ForecastEngine",
    "ForecastComparisonRun",
    "InventoryPolicy",
    "ETSProvider",
    "CrostonSBAProvider",
    "ForecastProvider",
    "ForecastRequest",
    "ForecastResult",
    "ForecastRun",
    "ForecastService",
    "ProviderComparisonReport",
    "ProviderEvaluation",
    "PurchaseRecommendation",
    "DemandSeries",
    "MovingAverageProvider",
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
]
