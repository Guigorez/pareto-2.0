from datetime import date, datetime
from typing import List, Optional, Union
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class SaleBase(BaseModel):
    """
    Modelo base para representar uma venda do ERP legado.
    """

    order_id: int
    date: datetime
    channel: str
    status: str
    total_value: float
    items_count: int
    uf: Optional[str] = None
    city: Optional[str] = None
    gender: Optional[str] = None
    freight_value: Optional[float] = 0.0

    model_config = ConfigDict(from_attributes=True)


class SalesFilter(BaseModel):
    """
    Filtros para busca de vendas.
    """

    start_date: Optional[date] = None
    end_date: Optional[date] = None


class SaleAnalyticsItem(BaseModel):
    """
    Representa uma linha bruta de venda para análise no Polars.
    """

    id: UUID
    date: date
    channel: str
    product_name: str
    quantity: int
    total_amount: float
    total_cost: float


class DashboardKPIs(BaseModel):
    total_revenue: float
    total_orders: int
    average_ticket: float
    average_cost: float
    gross_margin_percent: float


class DailyMetricPoint(BaseModel):
    date: datetime
    value: float


class KPISeries(BaseModel):
    total_revenue: List[DailyMetricPoint]
    total_orders: List[DailyMetricPoint]
    average_ticket: List[DailyMetricPoint]
    average_cost: List[DailyMetricPoint]


class ProductChannelStats(BaseModel):
    channel: str
    orders_count: int
    items_sold: int
    total_revenue: float
    margin_percent: float = 0.0
    commission_amount: float = 0.0
    freight_amount: float = 0.0
    tax_amount: float = 0.0
    logistics_amount: float = 0.0
    ads_spend: float = 0.0
    cost: float = 0.0


class ProductPerformance(BaseModel):
    product_sku: Optional[str] = None
    product_name: str
    orders_count: int
    items_sold: int
    total_revenue: float
    margin_percent: float


class ChannelPerformance(BaseModel):
    channel_name: str
    revenue: float
    volume: int
    share_percent: float


class ProductTrendItem(BaseModel):
    product_name: str
    current_revenue: float
    previous_revenue: float
    revenue_delta_percent: float
    current_share_percent: float
    previous_share_percent: float
    share_delta_percent: float
    current_items: int
    previous_items: int
    margin_percent: float
    series: List["ProductTrendPoint"]


class ProductTrendPoint(BaseModel):
    date: date
    revenue: float
    items: int


class ElasticityPoint(BaseModel):
    week_start: date
    revenue: float
    orders: int
    items: int
    avg_ticket: float


class ElasticitySummary(BaseModel):
    ticket_change_percent: float
    volume_change_percent: float
    correlation: float
    interpretation: str


class ElasticityResponse(BaseModel):
    series: List[ElasticityPoint]
    summary: ElasticitySummary


class DashboardResponse(BaseModel):
    kpis: DashboardKPIs
    top_products: List[ProductPerformance]
    channel_performance: List[ChannelPerformance]
    kpi_series: KPISeries

    model_config = ConfigDict(from_attributes=True)


class BuyerProfileMetrics(BaseModel):
    # Demographics
    total_sales_gender_m: float
    total_sales_gender_f: float
    total_sales_gender_u: float  # Undefined
    
    # Geographic (Simplified for frontend map)
    top_states: List["StatePerformance"]
    
    # Logistics
    avg_freight_national: float
    freight_share_national: float  # % of freight over total ticket
    
    # Ticket vs Freight by Region (Scatter plot data)
    regional_data: List["RegionPerformance"]


class StatePerformance(BaseModel):
    uf: str
    total_revenue: float
    orders_count: int
    share_percent: float


class RegionPerformance(BaseModel):
    region_name: str  # Sul, Sudeste, etc or just State
    avg_ticket: float
    avg_freight: float
    freight_share: float
    orders_volume: int


class GoalContextProduct(BaseModel):
    product_code: str
    last_month_sales: int
    last_month_goal: Optional[int]
    success_rate: Optional[float]


class GoalContextResponse(BaseModel):
    year: int
    month: int
    previous_year: int
    previous_month: int
    products: List[GoalContextProduct]


class ProductMarginAnalysis(BaseModel):
    product_name: str
    sku: Optional[str] = None
    avg_cif_cost: float
    avg_sale_price: float
    margin_brl: float
    margin_percent: float
    volume_sold: int
    total_revenue: float
    category_quadrant: str  # "Stars", "Cash Cows", "Question Marks", "Dogs"


class GenderProductRow(BaseModel):
    product_name: str
    channel: str
    revenue: float
    total_qty: float
    male_qty: float
    female_qty: float
    unknown_qty: float
    male_share: float
    female_share: float
    unknown_share: float


# ── ADS / Marketing ──────────────────────────────────────────────


class CategoryMonthlyRow(BaseModel):
    month_key: str
    month_label: str
    category: str
    revenue: float
    quantity: float
    margin_brl: float
    margin_percent: float


class AdSpendCreate(BaseModel):
    product_sku: str
    channel: str
    spend_date: Union[date, str]
    budget: Optional[float] = None
    spent: Optional[float] = None
    orders_with_ads: Optional[int] = None
    total_orders: Optional[int] = None
    marketplace: Optional[str] = None


class AdSpendWeeklyCreate(BaseModel):
    product_sku: str
    channel: str
    week_start_date: Union[date, str]  # Should be a Monday
    weekly_budget: float
    orders_with_ads: Optional[int] = None  # Optional: if provided, applied to each day
    total_orders: Optional[int] = None


class AdSpendDailyGrid(BaseModel):
    date: date
    budget: float
    spent: float
    orders_with_ads: int = 0
    total_orders: int = 0
    acos: Optional[float] = None
    tacos: Optional[float] = None


class AdSpendWeeklyGrid(BaseModel):
    product_sku: str
    product_name: Optional[str] = None
    channel: str
    week_start_date: date
    weekly_budget: float
    weekly_spent: float
    total_orders_with_ads: int = 0
    total_orders: int = 0
    days: List[AdSpendDailyGrid]


class AdSpendBatchCreate(BaseModel):
    entries: List[AdSpendCreate]


class AdSpendResponse(BaseModel):
    id: int
    product_sku: str
    channel: str
    spend_date: date
    budget: float
    spent: float
    orders_with_ads: int = 0
    total_orders: int = 0
    marketplace: Optional[str] = None
    model_config = ConfigDict(from_attributes=True)


class AdsDashboardKPIs(BaseModel):
    total_budget: float
    total_spent: float
    budget_utilization: float
    roas: float
    tacos: float
    acos: float
    cpa: float
    margin_with_ads: float
    margin_without_ads: float


class AdSpendByProduct(BaseModel):
    product_sku: str
    product_name: str
    channel: str
    total_budget: float
    total_spent: float
    revenue: float
    orders_count: int
    roas: float
    acos: float
    margin_percent: float

