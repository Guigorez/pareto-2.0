export interface SOPSheet {
    id: number;
    name: string;
    start_year: number;
    start_month: number;
    end_year: number;
    end_month: number;
    display_order: number;
}

export interface SOPSheetProduct {
    id: number;
    sheet_id: number;
    material_id: number;
    display_order: number;
}

export interface AvailableProduct {
    material_id: number;
    product_name: string;
    sku?: string;
    barcode?: string;
}

export interface SOPMonthData {
    year: number;
    month: number;
    consolidated_qty: number;
    forecast_qty: number;
    target_qty: number;
    target_price: number;
    physical_stock: number;
    planned_purchase_qty: number;
    projected_stock: number;
    revenue: number;
}

export interface SOPMatrixRow {
    material_id: number;
    product_sku: string;
    product_name: string;
    initial_stock: number;
    unit_cost: number;
    months: SOPMonthData[];
}

export interface SOPMatrixResponse {
    rows: SOPMatrixRow[];
}
