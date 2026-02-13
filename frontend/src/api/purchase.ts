
/**
 * Purchase Module API Client
 * ==========================
 * Functions for CRUD operations on Purchase Orders, Items, NCMs and Costs.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api/v1';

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

export interface PurchaseItem {
    id: number;
    order_id: number;
    product_name: string;
    photo_url?: string;
    ncm_code: string;
    description?: string;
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
    total_cbm: number;
    total_net_weight: number;
    total_gross_weight: number;

    // Costs & Taxes
    freight_cost: number;
    insurance_cost: number;
    customs_value: number; // CIF
    ii_value: number;
    ipi_value: number;
    pis_value: number;
    cofins_value: number;
    siscomex_value: number;
    di_taxes_value: number;

    total_import_cost: number;
    final_total_cost: number;
    unit_final_cost: number;

    // Market
    sale_price: number;
    margin_net: number;
    markup: number;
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
}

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
    ncm_code: string;
    quantity: number;
    unit_exw: number;
    unit_fob: number;
    quantity_per_carton?: number;
    carton_length?: number;
    carton_width?: number;
    carton_height?: number;
    carton_gross_weight?: number;
    sale_price?: number;
}


// =============================================================================
// API FUNCTIONS
// =============================================================================

// --- Orders ---

export async function fetchOrders(): Promise<PurchaseOrder[]> {
    // Note: Backend router doesn't have list_orders yet? 
    // Wait, checking backend router... I only implemented create_order, get_order, recalculate.
    // I missed list_orders in router.py!
    // I will implement fetchOrders assuming I will fix the backend in a moment.
    const response = await fetch(`${API_BASE}/purchase/orders`);
    if (!response.ok) throw new Error('Failed to fetch orders');
    return response.json();
}

export async function fetchOrder(orderId: number): Promise<PurchaseOrder> {
    const response = await fetch(`${API_BASE}/purchase/orders/${orderId}`);
    if (!response.ok) throw new Error('Order not found');
    return response.json();
}

export async function createOrder(order: PurchaseOrderCreate): Promise<PurchaseOrder> {
    const response = await fetch(`${API_BASE}/purchase/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(order),
    });
    if (!response.ok) throw new Error('Failed to create order');
    return response.json();
}

export async function recalculateOrder(orderId: number): Promise<PurchaseOrder> {
    const response = await fetch(`${API_BASE}/purchase/orders/${orderId}/recalculate`, {
        method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to recalculate order');
    return response.json();
}

// --- Items ---

export async function createItem(orderId: number, item: PurchaseItemCreate): Promise<PurchaseItem> {
    const response = await fetch(`${API_BASE}/purchase/orders/${orderId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
    });
    if (!response.ok) throw new Error('Failed to create item');
    return response.json();
}

// --- NCMs & Costs ---

export async function fetchNcms(): Promise<NcmTax[]> {
    const response = await fetch(`${API_BASE}/purchase/ncms`);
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
