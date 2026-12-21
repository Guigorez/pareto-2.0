from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional, Union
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
    total_items: int = 0
    average_ticket: float
    average_cost: float
    gross_margin_percent: float
    total_difal: float = 0.0
    net_profit: float = 0.0
    net_margin_percent: float = 0.0
    consolidated_revenue: float = 0.0
    coverage_pct: float = 0.0
    items_revenue: float = 0.0
    freight_revenue: float = 0.0
    cmv_cost: float = 0.0
    operational_deductions: float = 0.0
    ads_spend: Optional[float] = None
    tax_credits: float = 0.0
    costs_available: bool = True
    cmv_available: bool = True
    ads_available: bool = True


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
    margin_amount: float = 0.0
    commission_amount: float = 0.0
    erp_subsidy_amount: float = 0.0
    freight_amount: float = 0.0
    tax_amount: float = 0.0
    logistics_amount: float = 0.0
    ads_spend: float = 0.0
    tax_credit: float = 0.0
    difal: float = 0.0
    cost: float = 0.0
    top_cities: List[str] = []


class ProductPerformance(BaseModel):
    product_sku: Optional[str] = None
    product_name: str
    orders_count: int
    items_sold: int
    total_revenue: float
    margin_percent: float
    acos: float = 0.0
    tacos: float = 0.0
    image_url: Optional[str] = None


class ChannelPerformance(BaseModel):
    channel_name: str
    revenue: float
    volume: int
    share_percent: float
    acos: float = 0.0
    tacos: float = 0.0
    margin_percent: float = 0.0
    margin_amount: float = 0.0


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


class CityPerformance(BaseModel):
    city_name: str
    uf: Optional[str] = None
    revenue: float
    orders_count: int


class ProductComparisonItem(BaseModel):
    sku: str
    name: str
    current_revenue: float
    previous_revenue: float
    current_volume: float
    previous_volume: float
    revenue_delta: float
    volume_delta: float
    growth_percent: Optional[float] = None
    contribution_percent: Optional[float] = None
    status: str
    is_new: bool = False
    is_churned: bool = False


class ChannelComparisonItem(BaseModel):
    channel: str
    current_revenue: float
    previous_revenue: float
    current_orders: int
    previous_orders: int
    revenue_delta: float
    orders_delta: int
    growth_percent: Optional[float] = None
    contribution_percent: Optional[float] = None
    status: str
    is_new: bool = False
    is_churned: bool = False


class PeriodComparisonResponse(BaseModel):
    current_period: Dict[str, Any]
    previous_period: Dict[str, Any]
    total_revenue_delta: float
    total_revenue_growth_percent: Optional[float] = None
    products_comparison: List[ProductComparisonItem] = []
    channels_comparison: List[ChannelComparisonItem] = []
    reconciliation: Dict[str, Any] = {}
    entries_count: int = 0
    exits_count: int = 0


class DashboardGoalComparison(BaseModel):
    year: int
    month: int
    target_revenue: float
    target_orders: int
    target_items: int
    status: str
    actual_revenue: float = 0.0
    achievement_percent: Optional[float] = None
    revenue_gap: float = 0.0


class SOPProductPreviewItem(BaseModel):
    material_id: Optional[int] = None
    sku: str
    product_name: str
    sop_target_volume: int
    current_goal_volume: int = 0
    delta_volume: int = 0
    unit_cost: float = 0.0
    projected_revenue: float = 0.0
    is_new_in_goal: bool = False


class SOPPreviewResponse(BaseModel):
    sheet_id: Optional[int] = None
    sheet_name: str
    year: int
    month: int
    total_products_count: int
    matched_skus_count: int
    unmatched_skus_count: int
    total_target_volume: int
    projected_revenue: float
    products: List[SOPProductPreviewItem] = []

class DashboardComparison(BaseModel):
    kpis: DashboardKPIs
    kpi_series: Optional[KPISeries] = None
    channel_performance: Optional[List[ChannelPerformance]] = None
    top_products: Optional[List[ProductPerformance]] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None


class StatePerformance(BaseModel):
    uf: str
    total_revenue: float
    orders_count: int
    share_percent: float


class DashboardResponse(BaseModel):
    kpis: DashboardKPIs
    top_products: List[ProductPerformance]
    channel_performance: List[ChannelPerformance]
    kpi_series: KPISeries
    city_performance: List[CityPerformance] = []
    state_performance: List[StatePerformance] = []
    previous: Optional[DashboardComparison] = None
    current_month: Optional[DashboardComparison] = None
    applied_ads_percent: Optional[float] = None
    cached: Optional[bool] = False
    period_comparison: Optional[PeriodComparisonResponse] = None
    goal: Optional[DashboardGoalComparison] = None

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


class AdsTargetGoal(BaseModel):
    product_sku: str
    marketplace: str
    target_acos: float
    target_tacos: float
    daily_budget: float


# --- Novas schemas para o S&OP ---


class SOPSheetCreate(BaseModel):
    name: str
    start_year: int
    start_month: int
    end_year: int
    end_month: int


class SOPSheetUpdate(BaseModel):
    name: Optional[str] = None
    start_year: Optional[int] = None
    start_month: Optional[int] = None
    end_year: Optional[int] = None
    end_month: Optional[int] = None
    display_order: Optional[int] = None


class SOPSheetResponse(SOPSheetCreate):
    id: int
    display_order: int
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class SOPSheetProductCreate(BaseModel):
    material_id: int


class SOPSheetProductResponse(BaseModel):
    id: int
    sheet_id: int
    material_id: int
    display_order: int
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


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
    ads_group_id: Optional[int] = None
    product_sku: str
    channel: str
    spend_date: Union[date, str]
    budget: Optional[float] = None
    spent: Optional[float] = None
    orders_with_ads: Optional[int] = None
    total_orders: Optional[int] = None
    impressions: Optional[int] = None
    clicks: Optional[int] = None
    revenue: Optional[float] = None
    items_sold: Optional[int] = None
    add_to_cart: Optional[int] = None
    marketplace: Optional[str] = None
    ads_category: str = "DIARIO"


class AdSpendWeeklyCreate(BaseModel):
    ads_group_id: Optional[int] = None
    product_sku: str
    channel: str
    marketplace: Optional[str] = None
    week_start_date: Union[date, str]  # Should be a Monday
    ads_category: str = "DIARIO"
    orders_with_ads: Optional[int] = None  # Optional: if provided, applied to each day
    total_orders: Optional[int] = None


class AdSpendDailySource(BaseModel):
    """Original SKU values retained when voltage variants are consolidated."""
    product_sku: str
    budget: float = 0.0
    spent: float = 0.0
    orders_with_ads: int = 0
    total_orders: int = 0
    impressions: int = 0
    clicks: int = 0
    revenue: float = 0.0
    items_sold: int = 0
    add_to_cart: int = 0


class AdSpendDailyGrid(BaseModel):
    date: date
    budget: float
    spent: float
    orders_with_ads: int = 0
    total_orders: int = 0
    total_items: int = 0
    impressions: int = 0
    clicks: int = 0
    revenue: float = 0.0
    total_sales_revenue: float = 0.0
    sources: List[AdSpendDailySource] = []
    items_sold: int = 0
    add_to_cart: int = 0
    acos: Optional[float] = None
    tacos: Optional[float] = None


class AdSpendWeeklyGrid(BaseModel):
    ads_group_id: Optional[int] = None
    group_code: Optional[str] = None
    member_skus: List[str] = []
    product_sku: str
    product_name: Optional[str] = None
    channel: str
    marketplace: Optional[str] = None
    ads_category: str = "DIARIO"
    week_start_date: date
    weekly_budget: float
    weekly_spent: float
    weekly_impressions: int = 0
    weekly_clicks: int = 0
    weekly_revenue: float = 0.0
    weekly_total_sales_revenue: float = 0.0
    weekly_items_sold: int = 0
    weekly_add_to_cart: int = 0
    weekly_acos: Optional[float] = None
    weekly_tacos: Optional[float] = None
    weekly_target_margin: Optional[float] = None
    weekly_real_margin: Optional[float] = None
    total_orders_with_ads: int = 0
    total_orders: int = 0
    total_items: int = 0
    days: List[AdSpendDailyGrid]


class AdSpendBatchCreate(BaseModel):
    entries: List[AdSpendCreate]


class AdSpendResponse(BaseModel):
    id: int
    ads_group_id: Optional[int] = None
    product_sku: str
    channel: str
    spend_date: date
    budget: float
    spent: float
    orders_with_ads: int = 0
    total_orders: int = 0
    marketplace: Optional[str] = None
    model_config = ConfigDict(from_attributes=True)


class AdsPlanBase(BaseModel):
    ads_group_id: Optional[int] = None
    product_sku: str
    channel: str = "GLOBAL"
    marketplace: Optional[str] = None
    period_type: Literal["daily", "weekly", "monthly"] = "weekly"
    period_start: date
    period_end: date
    budget_amount: float
    target_acos: Optional[float] = None
    target_tacos: Optional[float] = None
    status: str = "active"


class AdsPlanCreate(AdsPlanBase):
    pass


class AdsPlanUpdate(BaseModel):
    marketplace: Optional[str] = None
    period_end: Optional[date] = None
    budget_amount: Optional[float] = None
    target_acos: Optional[float] = None
    target_tacos: Optional[float] = None
    status: Optional[str] = None


class AdsPlanResponse(AdsPlanBase):
    id: int
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class AdsDailySnapshotBase(BaseModel):
    snapshot_date: date
    ads_group_id: Optional[int] = None
    product_sku: str
    channel: str = "GLOBAL"
    marketplace: Optional[str] = None
    budget_amount: float = 0.0
    spent_amount: float = 0.0
    gross_orders: int = 0
    gross_orders_with_ads: int = 0
    gross_revenue: float = 0.0
    valid_orders: int = 0
    valid_orders_with_ads: int = 0
    valid_revenue: float = 0.0
    cancelled_orders: int = 0
    cancelled_revenue: float = 0.0
    acos_gross: Optional[float] = None
    acos_valid: Optional[float] = None
    tacos_gross: Optional[float] = None
    tacos_valid: Optional[float] = None
    safety_buffer_percent: float = 0.0
    acos_adjusted: Optional[float] = None
    tacos_adjusted: Optional[float] = None
    status: Literal["partial", "reprocessed", "closed"] = "partial"
    calc_version: int = 1
    last_reprocessed_at: Optional[datetime] = None


class AdsDailySnapshotCreate(AdsDailySnapshotBase):
    pass


class AdsDailySnapshotResponse(AdsDailySnapshotBase):
    id: int
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class AdsAllocationAuditResponse(BaseModel):
    id: int
    snapshot_date: date
    ads_group_id: Optional[int] = None
    product_sku: str
    sale_id: int
    allocation_method: str
    allocated_ads_cost: float
    source_spent: float
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class AdsSafetyProfileResponse(BaseModel):
    id: int
    product_sku: str
    channel: str
    marketplace: Optional[str] = None
    window_days: int
    cancel_rate_orders: float
    cancel_rate_revenue: float
    suggested_buffer_percent: float
    last_calculated_at: datetime
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class AdsProductGroupBase(BaseModel):
    code: str
    name: str
    channel: str = "GLOBAL"
    marketplace: Optional[str] = None
    allocation_rule: Literal["equal_split", "by_revenue", "by_orders", "by_units", "manual_weight"] = "equal_split"
    status: str = "active"
    notes: Optional[str] = None
    shopee_product_id: Optional[str] = None
    tiktok_product_id: Optional[str] = None
    ml_product_id: Optional[str] = None


class AdsProductGroupCreate(AdsProductGroupBase):
    pass


class AdsProductGroupUpdate(BaseModel):
    name: Optional[str] = None
    marketplace: Optional[str] = None
    allocation_rule: Optional[Literal["equal_split", "by_revenue", "by_orders", "by_units", "manual_weight"]] = None
    status: Optional[str] = None
    notes: Optional[str] = None
    shopee_product_id: Optional[str] = None
    tiktok_product_id: Optional[str] = None
    ml_product_id: Optional[str] = None


class AdsProductGroupResponse(AdsProductGroupBase):
    id: int
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class AdsProductGroupItemBase(BaseModel):
    product_sku: str
    allocation_weight: Optional[float] = None
    is_primary: bool = False


class AdsProductGroupItemCreate(AdsProductGroupItemBase):
    pass


class AdsProductGroupItemUpdate(BaseModel):
    allocation_weight: Optional[float] = None
    is_primary: Optional[bool] = None


class AdsProductGroupItemResponse(AdsProductGroupItemBase):
    id: int
    group_id: int
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class AdsDashboardKPIs(BaseModel):
    total_budget: float
    total_spent: float
    budget_utilization: float
    roas: Optional[float] = None
    tacos: Optional[float] = None
    acos: Optional[float] = None
    cpa: Optional[float] = None
    margin_with_ads: Optional[float] = None
    margin_without_ads: Optional[float] = None
    shopee_reported_revenue: float = 0.0
    total_sales_revenue: float = 0.0
    planned_budget: Optional[float] = None
    budget_variance: Optional[float] = None
    planned_vs_realized_percent: Optional[float] = None
    kpi_metadata: Dict[str, Any] = {}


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
    shopee_reported_revenue: float = 0.0
    spend_share_percent: Optional[float] = None
    revenue_share_percent: Optional[float] = None
    source_category: Optional[str] = None


class StateDifalItem(BaseModel):
    uf: str
    total_difal: float
    orders_count: int
    total_revenue: float


class ShopeeUploadPreviewMatchItem(BaseModel):
    shopee_product_id: str
    ad_name: str
    product_sku: str
    group_id: Optional[int] = None
    spent: float = 0.0
    gmv: float = 0.0
    impressions: int = 0
    clicks: int = 0
    orders: int = 0
    items_sold: int = 0
    add_to_cart: int = 0
    category: str = "DIARIO"
    status: Optional[str] = None
    shopee_acos: Optional[float] = None
    shopee_roas: Optional[float] = None
    has_manual_collision: bool = False
    has_divergent_collision: bool = False
    action: str = "insert"
    provenance_status: Optional[str] = None
    before_metrics: Optional[Dict[str, Any]] = None
    after_metrics: Optional[Dict[str, Any]] = None
    diff_metrics: Optional[Dict[str, Any]] = None


class ShopeeUploadPreviewUnmappedItem(BaseModel):
    shopee_product_id: str
    name: str
    spent: float = 0.0
    gmv: float = 0.0
    impressions: int = 0
    clicks: int = 0
    reason: str = "Shopee ID não mapeado no catálogo ou ProductProfile"


class ShopeeUploadPreviewAggregateItem(BaseModel):
    name: str
    shopee_product_id: str = "-"
    spent: float = 0.0
    gmv: float = 0.0
    impressions: int = 0
    clicks: int = 0
    orders: int = 0
    note: str
    excluded_from_spend_to_prevent_duplication: bool = True


class ShopeeUploadSummary(BaseModel):
    filename: str
    format: str
    report_type: str
    period_start: Optional[str] = None
    period_end: Optional[str] = None
    is_multi_day: bool = False
    date_valid: bool = True
    date_error: Optional[str] = None
    can_import: bool = True
    total_file_rows: int
    valid_data_rows: int
    matched_rows_count: int
    ignored_rows_count: int = 0
    ignored_skus: List[str] = []
    importable_rows_count: int = 0
    no_changes: bool = False
    unmapped_rows_count: int
    aggregate_rows_count: int
    total_spent: float
    total_gmv: float
    total_impressions: int
    total_clicks: int
    total_orders: int
    overlap_risk_detected: bool = False
    overlap_notes: List[str] = []
    has_manual_collision: bool = False
    manual_collision_skus: List[str] = []
    has_divergent_collision: bool = False
    divergent_collision_skus: List[str] = []
    has_updates: bool = False
    updated_rows_count: int = 0
    identical_rows_count: int = 0
    has_ambiguous_collision: bool = False
    ambiguous_collision_skus: List[str] = []
    has_regressive_collision: bool = False
    regressive_collision_skus: List[str] = []
    before_after_preview: List[Dict[str, Any]] = []
    date_source: Optional[str] = None


class ShopeeUploadPreviewResponse(BaseModel):
    success: bool = True
    summary: ShopeeUploadSummary
    matches: List[ShopeeUploadPreviewMatchItem] = []
    unmapped_products: List[ShopeeUploadPreviewUnmappedItem] = []
    aggregate_rows: List[ShopeeUploadPreviewAggregateItem] = []
    replace_policy_options: List[str] = ["update", "merge", "replace"]
    reconciliation: Optional[Dict[str, Any]] = None


class ShopeeUploadConfirmResponse(BaseModel):
    success: bool = True
    period: str
    report_type: str
    inserted_count: int
    updated_count: int = 0
    skipped_count: int = 0
    no_changes: bool = False
    replace_policy: str = "upsert"
    batch_id: Optional[int] = None
    total_spent: float
    total_gmv: float
    unmapped_products: List[ShopeeUploadPreviewUnmappedItem] = []
    overlap_notes: List[str] = []
    updated_skus: List[str] = []
    inserted_skus: List[str] = []


class TikTokUploadPreviewMatchItem(BaseModel):
    tiktok_product_id: str
    ad_name: str
    product_sku: str
    group_id: Optional[int] = None
    spent: float = 0.0
    gmv: float = 0.0
    impressions: int = 0
    clicks: int = 0
    orders: int = 0
    items_sold: int = 0
    add_to_cart: int = 0
    category: str = "DIARIO"
    status: Optional[str] = None
    platform_roas: Optional[float] = None
    has_manual_collision: bool = False
    has_divergent_collision: bool = False
    action: str = "insert"
    provenance_status: Optional[str] = None
    before_metrics: Optional[Dict[str, Any]] = None
    after_metrics: Optional[Dict[str, Any]] = None
    diff_metrics: Optional[Dict[str, Any]] = None


class TikTokUploadPreviewUnmappedItem(BaseModel):
    tiktok_product_id: str
    name: str
    spent: float = 0.0
    gmv: float = 0.0
    orders: int = 0
    impressions: int = 0
    clicks: int = 0
    reason: str = "TikTok ID não mapeado no catálogo ou ProductProfile"


class TikTokUploadPreviewResponse(BaseModel):
    success: bool = True
    summary: ShopeeUploadSummary
    matches: List[TikTokUploadPreviewMatchItem] = []
    unmapped_products: List[TikTokUploadPreviewUnmappedItem] = []
    aggregate_rows: List[ShopeeUploadPreviewAggregateItem] = []
    replace_policy_options: List[str] = ["upsert"]
    preview_token: Optional[str] = None


class TikTokUploadConfirmResponse(BaseModel):
    success: bool = True
    period: str
    report_type: str
    inserted_count: int
    updated_count: int = 0
    skipped_count: int = 0
    no_changes: bool = False
    replace_policy: str = "upsert"
    total_spent: float
    total_gmv: float
    unmapped_products: List[TikTokUploadPreviewUnmappedItem] = []
    overlap_notes: List[str] = []
    updated_skus: List[str] = []
    inserted_skus: List[str] = []


class MercadoLivreUploadPreviewMatchItem(BaseModel):
    ml_product_id: str
    ad_name: str
    campaign_name: Optional[str] = None
    product_sku: str
    group_id: Optional[int] = None
    spent: float = 0.0
    gmv: float = 0.0
    impressions: int = 0
    clicks: int = 0
    orders: int = 0
    direct_orders: int = 0
    indirect_orders: int = 0
    direct_revenue: float = 0.0
    indirect_revenue: float = 0.0
    items_sold: int = 0
    add_to_cart: int = 0
    category: str = "DIARIO"
    status: Optional[str] = None
    platform_acos: Optional[float] = None
    platform_roas: Optional[float] = None
    has_manual_collision: bool = False
    has_divergent_collision: bool = False
    action: str = "insert"
    provenance_status: Optional[str] = None
    before_metrics: Optional[Dict[str, Any]] = None
    after_metrics: Optional[Dict[str, Any]] = None
    diff_metrics: Optional[Dict[str, Any]] = None


class MercadoLivreUploadPreviewUnmappedItem(BaseModel):
    ml_product_id: str
    name: str
    campaign_name: Optional[str] = None
    spent: float = 0.0
    gmv: float = 0.0
    orders: int = 0
    impressions: int = 0
    clicks: int = 0
    reason: str = "Código MLB não mapeado no catálogo ou ProductProfile"


class MercadoLivreUploadPreviewResponse(BaseModel):
    success: bool = True
    summary: ShopeeUploadSummary
    matches: List[MercadoLivreUploadPreviewMatchItem] = []
    unmapped_products: List[MercadoLivreUploadPreviewUnmappedItem] = []
    aggregate_rows: List[ShopeeUploadPreviewAggregateItem] = []
    replace_policy_options: List[str] = ["upsert"]
    preview_token: Optional[str] = None


class MercadoLivreUploadConfirmResponse(BaseModel):
    success: bool = True
    period: str
    report_type: str
    inserted_count: int
    updated_count: int = 0
    skipped_count: int = 0
    no_changes: bool = False
    replace_policy: str = "upsert"
    total_spent: float
    total_gmv: float
    unmapped_products: List[MercadoLivreUploadPreviewUnmappedItem] = []
    overlap_notes: List[str] = []
    updated_skus: List[str] = []
    inserted_skus: List[str] = []
