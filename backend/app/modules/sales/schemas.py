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


class DashboardResponse(BaseModel):
    kpis: DashboardKPIs
    top_products: List[ProductPerformance]
    channel_performance: List[ChannelPerformance]

    model_config = ConfigDict(from_attributes=True)
