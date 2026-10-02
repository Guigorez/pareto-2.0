from datetime import date
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class HeatmapCell(BaseModel):
    weekday: int = Field(..., description="0=Domingo, 1=Segunda, ..., 6=Sábado")
    weekday_name: str = Field(..., description="Nome do dia em português")
    hour: int = Field(..., description="0 a 23")
    hour_label: str = Field(..., description="Ex: 14h às 15h")
    orders_count: int = Field(default=0)
    revenue: float = Field(default=0.0)
    intensity_level: int = Field(default=0, description="0 (sem vendas) a 4 (pico)")


class HeatmapData(BaseModel):
    matrix: List[List[HeatmapCell]] = Field(
        ..., description="7 linhas (dias da semana, 0=Dom a 6=Sáb), 24 colunas (horas 0 a 23)"
    )
    max_orders_in_slot: int = 0
    total_orders_analyzed: int = 0
    peak_slot: Optional[Dict[str, Any]] = None
    peak_day: Optional[Dict[str, Any]] = None
    night_orders_pct: float = Field(default=0.0, description="% de pedidos entre 18h e 06h")
    weekend_orders_pct: float = Field(default=0.0, description="% de pedidos em Sáb e Dom")
    dayparting_insight: str = Field(default="")


class PeriodInfo(BaseModel):
    year: int
    month: int
    month_name: str
    days_in_month: int
    start_date: str
    end_date: str


class BestDayInfo(BaseModel):
    date: str
    day_of_month: int
    weekday: str
    revenue: float
    orders_count: int


class SummaryMetrics(BaseModel):
    total_revenue: float = 0.0
    total_orders: int = 0
    total_items: int = 0
    avg_ticket: float = 0.0
    previous_month_revenue: float = 0.0
    revenue_growth_pct: Optional[float] = None
    target_revenue: Optional[float] = None
    target_orders: Optional[int] = None
    target_achievement_pct: Optional[float] = None
    best_day: Optional[BestDayInfo] = None


class SkuPodiumItem(BaseModel):
    sku: str
    name: str
    metric_label: str
    metric_value: str
    secondary_info: Optional[str] = None


class ChannelBreakdownItem(BaseModel):
    channel: str
    revenue: float
    orders_count: int
    share_pct: float
    avg_ticket: float


class StateGeoItem(BaseModel):
    uf: str
    name: str
    revenue: float
    orders_count: int
    share_pct: float


class GeographyMetrics(BaseModel):
    top_states: List[StateGeoItem] = []
    total_freight: float = 0.0
    total_difal: float = 0.0
    states_count: int = 0


class AdsMetrics(BaseModel):
    has_ads_data: bool = False
    total_spend: float = 0.0
    roas: float = 0.0
    acos_pct: float = 0.0
    attributed_revenue: float = 0.0


class PostSalesMetrics(BaseModel):
    has_refund_data: bool = False
    total_refunds_count: int = 0
    total_refunds_value: float = 0.0
    refund_rate_pct: float = 0.0
    top_reason: Optional[str] = None


class VerdictMetrics(BaseModel):
    operational_score: int = Field(default=85, description="Score 0 a 100")
    score_label: str = Field(default="Muito Bom")
    recommendations: List[str] = []


class MonthlyRetrospectiveResponse(BaseModel):
    period: PeriodInfo
    summary: SummaryMetrics
    heatmap: HeatmapData
    podium: List[SkuPodiumItem]
    channels: List[ChannelBreakdownItem]
    geography: GeographyMetrics
    ads: AdsMetrics
    post_sales: PostSalesMetrics
    verdict: VerdictMetrics
