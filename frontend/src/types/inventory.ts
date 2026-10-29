export interface InventoryItem {
    material_id: number
    product_name: string
    sku?: string
    barcode?: string
    quantity: number
    reserved: number
    cost_price: number
    sales_period: number
    sales_revenue?: number
    // Computed frontend fields
    abc?: 'A' | 'B' | 'C'
    dailySales?: number
    leadTime?: number
    trend?: number[]
    transit_qty?: number
}

export interface GlobalKPI {
    value: number
    unit: string
    trend: number
    status: "good" | "neutral" | "bad"
}

export interface InventoryAnalytics {
    gmroi: GlobalKPI
    sell_through_rate: GlobalKPI
    total_invested: number
    opportunity_cost: number
    aging_breakdown: Record<string, number>
    stock_coverage: number
}

export interface InventorySyncStatusResponse {
    last_sync: string | null;
    total_items: number;
    total_value: number;
    status: string;
}
