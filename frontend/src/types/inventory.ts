export interface InventoryItem {
    material_id: number
    product_name: string
    sku?: string
    barcode?: string
    quantity: number
    reserved: number
    cost_price: number
    sales_period: number
    // Computed frontend fields
    abc?: 'A' | 'B' | 'C'
    dailySales?: number
    leadTime?: number
}
