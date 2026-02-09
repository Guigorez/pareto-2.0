export interface DashboardKPIs {
    total_revenue: number
    total_orders: number
    average_ticket: number
    average_cost: number
    gross_margin_percent: number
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
}

export interface ForecastItem {
    date: string
    value: number
    type: 'real' | 'forecast'
    lower?: number
    upper?: number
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
}

export interface ForecastResponse {
    history: ForecastItem[]
    forecast: ForecastItem[]
    summary: ForecastSummary
    insights?: ForecastInsight[]
    method?: string
}
