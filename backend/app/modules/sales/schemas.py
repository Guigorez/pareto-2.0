from datetime import date, datetime
from typing import List, Optional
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


class ProductPerformance(BaseModel):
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
