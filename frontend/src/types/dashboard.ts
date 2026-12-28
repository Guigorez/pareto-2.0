export interface DashboardKPIs {
    total_revenue: number
    total_orders: number
    total_items: number
    average_ticket: number
    average_cost: number
    gross_margin_percent: number
    total_difal?: number
    net_profit?: number
    net_margin_percent?: number
    consolidated_revenue: number
    coverage_pct: number
}

export interface DailyMetricPoint {
    date: string
    value: number
}

export interface KPISeries {
    total_revenue: DailyMetricPoint[]
    total_orders: DailyMetricPoint[]
    average_ticket: DailyMetricPoint[]
    average_cost: DailyMetricPoint[]
}

export interface HourlySeries extends KPISeries {
    orders_total: number
    orders_with_hour: number
    orders_without_hour: number
    revenue_without_hour: number
}

export interface ProductChannelStats {
    channel: string
    orders_count: number
    items_sold: number
    total_revenue: number
    commission_amount?: number
    erp_subsidy_amount?: number
    freight_amount?: number
    tax_amount?: number
    logistics_amount?: number
    ads_spend?: number
    tax_credit: number;
    difal?: number;
    cost: number;
    margin_percent?: number
    margin_amount?: number
    top_cities?: string[]
}

export interface StateDifalItem {
    uf: string
    total_difal: number
    orders_count: number
    total_revenue: number
}

export interface ProductPerformance {
    product_sku?: string
    product_name: string
    orders_count: number
    items_sold: number
    total_revenue: number
    margin_percent: number
    acos: number
    tacos: number
    image_url?: string | null
}

export interface ProductTrendPoint {
    date: string
    revenue: number
    items: number
}

export interface ProductTrendItem {
    product_name: string
    current_revenue: number
    previous_revenue: number
    revenue_delta_percent: number
    current_share_percent: number
    previous_share_percent: number
    share_delta_percent: number
    current_items: number
    previous_items: number
    margin_percent: number
    series: ProductTrendPoint[]
}

export interface ElasticityPoint {
    week_start: string
    revenue: number
    orders: number
    items: number
    avg_ticket: number
}

export interface ElasticitySummary {
    ticket_change_percent: number
    volume_change_percent: number
    correlation: number
    interpretation: string
}

export interface ElasticityResponse {
    series: ElasticityPoint[]
    summary: ElasticitySummary
}

export interface ChannelPerformance {
    channel_name: string
    revenue: number
    volume: number
    share_percent: number
    acos: number
    tacos: number
    margin_percent: number
    margin_amount: number
}

export interface Sale {
    order_id: number
    date: string
    channel: string
    status: string
    total_value: number
    items_count: number
}

export interface CityPerformance {
    city_name: string
    uf?: string | null
    revenue: number
    orders_count: number
    items_count?: number
}

export interface DashboardComparison {
    kpis: DashboardKPIs
    kpi_series?: KPISeries | null
    hourly_series?: HourlySeries | null
    channel_performance?: ChannelPerformance[] | null
}

export interface DashboardResponse {
    kpis: DashboardKPIs
    top_products: ProductPerformance[]
    channel_performance: ChannelPerformance[]
    kpi_series: KPISeries
    hourly_series?: HourlySeries | null
    city_performance: CityPerformance[]
    state_performance?: StatePerformance[]
    previous?: DashboardComparison | null
    current_month?: DashboardComparison | null
    applied_ads_percent?: number | null
    cached?: boolean
}

export interface StatePerformance {
    uf: string
    total_revenue: number
    orders_count: number
    items_count?: number
    share_percent: number
}

export interface RegionPerformance {
    region_name: string
    avg_ticket: number
    avg_freight: number
    freight_share: number
    orders_volume: number
}

export interface BuyerProfileMetrics {
    total_sales_gender_m: number
    total_sales_gender_f: number
    total_sales_gender_u: number
    top_states: StatePerformance[]
    avg_freight_national: number
    freight_share_national: number
    regional_data: RegionPerformance[]
}
