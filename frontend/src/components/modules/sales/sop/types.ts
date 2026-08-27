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

export interface NalaMonthlyAdjustment {
    material_id: number;
    sku: string;
    product_name: string;
    year: number;
    month: number;
    original_purchase_qty: number;
    suggested_purchase_qty: number;
    diff_qty: number;
    unit_cbm: number;
    total_cbm: number;
    total_fob_usd: number;
    order_placement_period?: string;
    arrival_period?: string;
    rationale: string;
}

export interface NalaDecisionItem {
    period: string;
    year: number;
    month: number;
    action_title: string;
    total_units: number;
    total_cbm: number;
    container_allocation: string;
    skus_involved: string[];
    order_placement_period?: string;
    arrival_period?: string;
    strategic_reason: string;
}

export interface NalaSOPAnalysisResponse {
    sheet_id: number;
    sheet_name: string;
    macro_summary: {
        headline: string;
        urgency_level: "critica" | "alta" | "moderada" | "equilibrada";
        total_modifications_count: number;
        total_suggested_units: number;
        total_cbm: number;
        total_containers_40hc: number;
        total_investment_usd: number;
        executive_summary: string;
    };
    monthly_adjustments: NalaMonthlyAdjustment[];
    decisions_timeline: NalaDecisionItem[];
    container_proposals: any[];
    metadata?: {
        is_cached: boolean;
        generated_at: string;
    };
}

