export interface DashboardKPIs {
    total_revenue: number
    total_orders: number
    average_ticket: number
    average_cost: number
    gross_margin_percent: number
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

export interface ProductPerformance {
    product_name: string
    orders_count: number
    items_sold: number
    total_revenue: number
    margin_percent: number
}

export interface ChannelPerformance {
    channel_name: string
    revenue: number
    volume: number
    share_percent: number
}

export interface Sale {
    order_id: number
    date: string
    channel: string
    status: string
    total_value: number
    items_count: number
}

export interface DashboardResponse {
    kpis: DashboardKPIs
    top_products: ProductPerformance[]
    channel_performance: ChannelPerformance[]
    kpi_series: KPISeries
}

export interface ForecastItem {
    date: string
    value: number
    orders?: number
    items?: number
    type: 'real' | 'forecast'
    lower?: number
    upper?: number
    has_actual?: boolean
    actual_revenue?: number | null
    actual_items?: number | null
}

export interface ForecastInsight {
    type: 'warning' | 'danger' | 'info' | 'success'
    message: string
}

export interface ForecastSummary {
    current_date: string

    // Revenue
    realized_revenue: number
    predicted_revenue_remainder: number
    projected_revenue: number
    target_revenue: number

    // Orders (New)
    realized_orders: number
    predicted_orders_remainder: number
    projected_orders: number
    target_orders: number

    // Items
    realized_items?: number
    predicted_items_remainder?: number
    projected_items?: number
    target_items?: number

    // Benchmark dinâmico do mês
    month_name?: string
    days_remaining?: number
    best_month_revenue?: number
    best_month_year?: number | null
    target_items_remainder?: number

    // Accuracy metrics
    accuracy?: {
        revenue_accuracy_pct: number | null
        items_accuracy_pct: number | null
        days_evaluated: number
        message: string | null
    }
}

export interface ForecastResponse {
    history: ForecastItem[]
    forecast: ForecastItem[]
    summary: ForecastSummary
    insights?: ForecastInsight[]
    method?: string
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
    series: ProductTrendPoint[]
}

export interface ProductTrendPoint {
    date: string
    revenue: number
    items: number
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
