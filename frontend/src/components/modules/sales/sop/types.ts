export interface SOPSheet {
    id: number;
    name: string;
    start_year: number;
    start_month: number;
    end_year: number;
    end_month: number;
    display_order: number;
}

export interface SOPConsolidatedMonthTotal {
    year: number;
    month: number;
    total_purchase_qty: number;
    total_cbm: number;
    container_40hc_count: number;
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
    price_source?: "manual" | "purchase_catalog" | "missing";
}

export interface SOPMatrixRow {
    material_id: number;
    product_sku: string;
    product_name: string;
    initial_stock: number;
    unit_cost: number;
    unit_cbm?: number;
    units_per_pallet?: number;
    months: SOPMonthData[];
}

export interface SOPMatrixResponse {
    rows: SOPMatrixRow[];
    financials?: SOPFinancialsResponse;
}

export interface SOPPurchasePremises {
    exchange_rate: number;
    freight_value: number;
    insurance_value: number;
    thc_value: number;
    siscomex_value: number;
    extra_cost: number;
    freight_agent_fee: number;
    merchant_marine_tax: number;
    storage_fee: number;
    li_licensing_fee: number;
    li_emission_fee: number;
    pro_employment_fund: number;
    customs_broker_fee: number;
    national_transport_cost: number;
    lisa_reception_fee: number;
    icms_fixed_cost: number;
    inspection_fee: number;
    advisory_fee: number;
    container_capacity_cbm: number;
    source: string;
    payment_split: {
        first_payment_pct: number;
        mold_pct: number;
    };
}

export interface SOPMonthlyFinance {
    year: number;
    month: number;
    sales_qty: number;
    planned_purchase_qty: number;
    gross_revenue: number;
    net_revenue: number;
    cmv: number;
    commission_cost: number;
    freight_cost: number;
    tax_cost: number;
    ads_cost: number;
    logistics_cost: number;
    fixed_cost: number;
    tax_credit: number;
    operating_profit: number;
    operating_margin_pct: number;
    first_payment: number;
    mold: number;
    nationalization: number;
    total_import_cash: number;
    cash_after_purchases: number;
    cumulative_cash_flow: number;
    stock_units: number;
    rupture_count: number;
    unmatched_products: number;
}

export interface SOPFinancialSummary {
    sales_qty: number;
    planned_purchase_qty: number;
    gross_revenue: number;
    net_revenue: number;
    cmv: number;
    sales_costs: number;
    tax_credit: number;
    operating_profit: number;
    operating_margin_pct: number;
    first_payment: number;
    mold: number;
    nationalization: number;
    total_import_cash: number;
    cash_after_purchases: number;
    ending_stock_units: number;
    total_ruptures: number;
    unmatched_products: number;
}

export interface SOPFinancialsResponse {
    summary: SOPFinancialSummary;
    monthly: SOPMonthlyFinance[];
    premises: SOPPurchasePremises;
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

