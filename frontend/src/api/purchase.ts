
/**
 * Purchase Module API Client
 * ==========================
 * Functions for CRUD operations on Purchase Orders, Items, NCMs and Costs.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

// =============================================================================
// TYPES
// =============================================================================

export interface NcmTax {
    id: number;
    ncm_code: string;
    ii_rate: number;
    ipi_rate: number;
    pis_rate: number;
    cofins_rate: number;
    icms_rate: number;
    description?: string;
}

export interface ImportCost {
    id: number;
    name: string;
    value: number;
    is_percentage: boolean;
    currency: string;
    description?: string;
}

export interface SiscomexTax {
    num_ncms: number;
    value: number;
}

// --- Import Operation (The "Pasta" or "Processo") ---
export interface ImportOperation {
    id: number;
    name: string;
    description?: string;
    status: string;
    created_at: string;
    updated_at: string;

    // Global Premissas
    exchange_rate: number;
    freight_value: number;
    insurance_value: number;
    thc_value: number;
    siscomex_value: number;

    // Nationalization
    freight_agent_fee: number;
    merchant_marine_tax: number;
    storage_fee: number;
    li_licensing_fee: number;
    li_emission_fee: number;
    pro_employment_fund: number;
    customs_broker_fee: number;
    national_transport_cost: number;

    // Other Costs
    lisa_reception_fee: number;
    icms_fixed_cost: number;
    inspection_fee: number;
    advisory_fee: number;

    containers?: PurchaseOrder[]; // Relations
}

export interface PurchaseItem {
    id: number;
    order_id: number;
    product_name: string;
    photo_url?: string;
    ncm_code: string;
    description?: string;
    supplier?: string;
    exporter?: string;
    products_value_brl: number;

    // Quantities & Prices
    quantity: number;
    unit_exw: number;
    unit_fob: number;
    quantity_per_carton: number;

    // Dimensions
    carton_quantity: number;
    carton_length: number;
    carton_width: number;
    carton_height: number;
    carton_cbm: number;
    carton_net_weight: number;
    carton_gross_weight: number;

    // Calculated Totals
    total_exw: number;
    total_fob: number;
    fob_30_percent: number;
    fob_70_percent: number;

    total_cbm: number;
    cbm_percent: number;

    unit_net_weight: number;
    unit_gross_weight: number;
    total_net_weight: number;
    total_gross_weight: number;
    net_weight_percent: number;

    // Payment Logic
    payment_exw: number;
    payment_est: number;
    payment_100_usd: number;
    total_payment: number;
    payment_percent: number;

    // Cost Structure
    freight_cost: number;
    freight_di: number;
    thc_cost: number;
    insurance_cost: number;
    insurance_di: number;
    customs_value: number;
    customs_value_percent: number;

    // Taxes
    ii_tax_rate: number;
    ii_value: number;
    ipi_tax_rate: number;
    ipi_value: number;
    pis_tax_rate: number;
    pis_value: number;
    cofins_tax_rate: number;
    cofins_value: number;
    siscomex_value: number;
    di_taxes_value: number;
    icms_value: number;
    icms_rate: number;

    // Other Costs
    handling_cost: number;
    enter_invoice: number;
    enter_invoice_percent: number;
    coaching_cost: number;

    total_import_cost: number;
    inland_cost: number;
    fca_cost: number;
    extra_cost: number;
    total_extra_cost: number;
    real_total_import_cost: number;

    // Final Costs
    final_total_cost: number;
    unit_import_cost: number;
    unit_final_cost: number;

    // Market & Sales
    sale_price: number;
    market_price_comp: number;
    our_price: number;

    ml_link_1?: string;
    ml_link_2?: string;
    ml_link_3?: string;

    markup: number;
    margin_contribution: number;
    margin_contribution_percent: number;
    margin_net: number;
    margin_net_percent: number;
    margin_no_difal: number;
    margin_no_difal_percent: number;

    difal_venda_cost: number;
    icms_venda_cost: number;
    pis_cofins_venda_cost: number;
    shopee_cost: number;
    shopee_coupon_cost: number;
    other_sales_cost: number;
    icms_acre_cost: number;
    pis_cofins_acre_cost: number;
    pis_cofins_shopee_cost: number;
    inland_freight_cost: number;
    ipi_acre_cost: number;
    difal_cost: number;
}

export interface PurchaseOrder {
    id: number;
    name: string;
    description?: string;
    status: string;
    supplier?: string;
    created_at: string;
    updated_at: string;
    exchange_rate: number;
    operation_id?: number;

    // Totals
    total_products_value: number;
    total_freight: number;
    total_insurance: number;
    total_cif: number;
    total_ii: number;
    total_ipi: number;
    total_pis: number;
    total_cofins: number;
    total_siscomex: number;
    total_di_taxes: number;
    total_handling: number;
    total_import_cost: number;
    final_total_cost: number;

    items?: PurchaseItem[];
    operation?: ImportOperation;
}

// Status types for containers
export type ContainerStatus = 
    | 'negociacao' 
    | 'fabricacao' 
    | 'estufagem' 
    | 'embarcado' 
    | 'transporte'
    | 'aduana' 
    | 'entregue';

// Full Create/Update Types Omitted for brevity, adding as needed.
export interface PurchaseOrderCreate {
    name: string;
    description?: string;
    status?: string;
    supplier?: string;
    exchange_rate?: number;
}

export interface PurchaseItemCreate {
    order_id: number;
    product_name: string;
    photo_url?: string;
    ncm_code: string;
    description?: string;
    supplier?: string;
    quantity: number;
    unit_exw: number;
    unit_fob: number;
    quantity_per_carton?: number;
    carton_length?: number;
    carton_width?: number;
    carton_height?: number;
    carton_net_weight?: number;
    carton_gross_weight?: number;
    sale_price?: number;
    extra_cost?: number;
    fca_cost?: number;

    // Sales Costs
    difal_venda_cost?: number;
    icms_venda_cost?: number;
    pis_cofins_venda_cost?: number;
    shopee_cost?: number;
    shopee_coupon_cost?: number;
    other_sales_cost?: number;

    // Acre Costs
    icms_acre_cost?: number;
    pis_cofins_acre_cost?: number;
    pis_cofins_shopee_cost?: number;
    inland_freight_cost?: number;
    ipi_acre_cost?: number;
    difal_cost?: number;
}


// =============================================================================
// API FUNCTIONS
// =============================================================================

// --- API Service ---

const API_URL = `${API_BASE}/purchase`;
const OPS_URL = `${API_BASE}/purchase/operations`; // Assuming mapped

// --- Orders ---

export async function getOrders(): Promise<PurchaseOrder[]> {
    const response = await fetch(`${API_URL}/orders`);
    if (!response.ok) throw new Error('Failed to fetch orders');
    return response.json();
}

export async function fetchOrder(orderId: number): Promise<PurchaseOrder> {
    const response = await fetch(`${API_URL}/orders/${orderId}`);
    if (!response.ok) throw new Error('Order not found');
    return response.json();
}

export async function createOrder(order: Partial<PurchaseOrder>): Promise<PurchaseOrder> {
    const response = await fetch(`${API_URL}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(order),
    });
    if (!response.ok) throw new Error('Failed to create order');
    return response.json();
}

export async function updateOrder(orderId: number, order: Partial<PurchaseOrder>): Promise<PurchaseOrder> {
    const response = await fetch(`${API_URL}/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(order),
    });
    if (!response.ok) throw new Error('Failed to update order');
    return response.json();
}

export async function deleteOrder(orderId: number): Promise<void> {
    const response = await fetch(`${API_URL}/orders/${orderId}`, {
        method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete order');
}

export async function recalculateOrder(orderId: number): Promise<PurchaseOrder> {
    const response = await fetch(`${API_URL}/orders/${orderId}/recalculate`, {
        method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to recalculate order');
    return response.json();
}

// --- Items ---

export async function createItem(orderId: number, item: Partial<PurchaseItem>): Promise<PurchaseItem> {
    const response = await fetch(`${API_URL}/orders/${orderId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
    });
    if (!response.ok) throw new Error('Failed to create item');
    return response.json();
}

// Update Item
export async function updateItem(orderId: number, itemId: number, item: Partial<PurchaseItem>): Promise<PurchaseItem> {
    const response = await fetch(`${API_URL}/orders/${orderId}/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
    });
    if (!response.ok) throw new Error('Failed to update item');
    return response.json();
}

// Delete Item
export async function deleteItem(orderId: number, itemId: number): Promise<void> {
    const response = await fetch(`${API_URL}/orders/${orderId}/items/${itemId}`, {
        method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete item');
}

// --- Operations ---

export async function getOperations(): Promise<ImportOperation[]> {
    const res = await fetch(`${OPS_URL}`);
    if (!res.ok) throw new Error('Failed to fetch operations');
    return res.json();
}

export async function createOperation(op: Partial<ImportOperation>): Promise<ImportOperation> {
    const res = await fetch(`${OPS_URL}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(op)
    });
    if (!res.ok) throw new Error('Failed to create operation');
    return res.json();
}

export async function getOperation(id: number): Promise<ImportOperation> {
    const res = await fetch(`${OPS_URL}/${id}`);
    if (!res.ok) throw new Error('Failed to fetch operation');
    return res.json();
}

export async function updateOperation(id: number, op: Partial<ImportOperation>): Promise<ImportOperation> {
    const res = await fetch(`${OPS_URL}/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(op)
    });
    if (!res.ok) throw new Error('Failed to update operation');
    return res.json();
}

export async function deleteOperation(id: number): Promise<void> {
    const res = await fetch(`${OPS_URL}/${id}`, {
        method: 'DELETE'
    });
    if (!res.ok) throw new Error('Failed to delete operation');
}

// --- NCMs & Costs ---

export async function fetchNcms(): Promise<NcmTax[]> {
    const response = await fetch(`${API_URL}/ncms`);
    if (!response.ok) throw new Error('Failed to fetch NCMs');
    return response.json();
}

export async function fetchCosts(): Promise<ImportCost[]> {
    const response = await fetch(`${API_BASE}/purchase/costs`);
    if (!response.ok) throw new Error('Failed to fetch costs');
    return response.json();
}

export async function updateImportCost(costId: number, cost: Partial<ImportCost>): Promise<ImportCost> {
    const response = await fetch(`${API_BASE}/purchase/costs/${costId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cost),
    });
    if (!response.ok) throw new Error('Failed to update cost');
    return response.json();
}

export async function fetchSiscomexFees(): Promise<SiscomexTax[]> {
    const response = await fetch(`${API_BASE}/purchase/siscomex-fees`);
    if (!response.ok) throw new Error('Failed to fetch siscomex fees');
    return response.json();
}

export async function createNcm(ncm: Partial<NcmTax>): Promise<NcmTax> {
    const response = await fetch(`${API_BASE}/purchase/ncms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ncm),
    });
    if (!response.ok) throw new Error('Failed to create NCM');
    return response.json();
}

export async function updateNcm(ncmCode: string, ncm: Partial<NcmTax>): Promise<NcmTax> {
    const response = await fetch(`${API_BASE}/purchase/ncms/${ncmCode}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ncm),
    });
    if (!response.ok) throw new Error('Failed to update NCM');
    return response.json();
}

export async function deleteNcm(ncmCode: string): Promise<void> {
    const response = await fetch(`${API_BASE}/purchase/ncms/${ncmCode}`, {
        method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete NCM');
}
