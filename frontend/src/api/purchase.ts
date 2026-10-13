import api, { getApiUrl } from '@/services/api';

/**
 * Purchase Module API Client
 * ==========================
 * Functions for CRUD operations on Purchase Orders, Items, NCMs and Costs.
 */

// =============================================================================
// TYPES
// =============================================================================

export interface NcmTax {
    id: number;
    company_id?: number;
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

export type PurchaseCostCategory = 'origem' | 'nacionalizacao' | 'outros';
export type PurchaseCostCurrency = 'BRL' | 'USD' | '%';

export interface PurchaseCustomCost {
    id: string;
    name: string;
    category: PurchaseCostCategory;
    currency: PurchaseCostCurrency;
    value: number;
    isAuto?: boolean;
    isRemovable?: boolean;
}

// --- Import Operation (The "Pasta" or "Processo") ---
export interface ImportOperation {
    id: number;
    name: string;
    description?: string;
    invoice_number?: string;
    incoterms?: string;
    container_type?: string;
    status: string;
    calculation_mode: string;
    created_at: string;
    updated_at: string;

    // Dispatch Fields
    dispatch_company?: string | null;
    dispatch_assessor?: string | null;
    dispatch_port?: string | null;
    dispatch_destination?: string | null;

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
    other_customs_expenses?: number;
    national_transport_cost: number;

    // Other Costs
    lisa_reception_fee?: number;
    icms_fixed_cost: number;
    inspection_fee: number;
    advisory_fee: number;
    prejuizo_estimado?: number;
    cbm_base?: number;

    // Financeiro
    financeiro_pct_primeiro?: number;
    financeiro_pct_segundo?: number;
    date_primeiro_pagamento?: string | null;
    date_segundo_pagamento?: string | null;
    date_nacionalizacao?: string | null;

    // Timeline Dates
    date_planning?: string | null;
    date_negociacao?: string | null;
    date_fabricacao?: string | null;
    date_estufagem?: string | null;
    date_embarcado?: string | null;
    date_transporte?: string | null;
    date_aduana?: string | null;
    date_entregue?: string | null;
    // Dynamic Costs & Layout
    custom_costs?: PurchaseCustomCost[];

    // Formal Approval Lifecycle (Procurement Governance)
    approval_status?: 'draft' | 'in_review' | 'approved' | 'changes_requested';
    submitted_by?: string | null;
    submitted_at?: string | null;
    submission_notes?: string | null;
    reviewed_by?: string | null;
    reviewed_at?: string | null;
    review_decision?: string | null;
    review_notes?: string | null;
    approved_total_fob?: number | null;
    approved_total_cif?: number | null;
    approved_total_landed_cost?: number | null;
    approved_exchange_rate?: number | null;

    containers?: PurchaseOrder[]; // Relations
    items?: PurchaseItem[];
}

// --- Purchase Item Variant ---
export interface PurchaseItemVariant {
    id: number;
    item_id: number;
    voltage: string; // "127V", "220V"
    quantity: number;
    fob_unit_price: number;
    selling_price: number;
    // Calculated fields from backend
    unit_import_cost: number;
    unit_final_cost: number;
    margin_contribution: number;
    margin_contribution_percent: number;
    margin_net: number;
    margin_net_percent: number;
    margin_no_difal: number;
    margin_no_difal_percent: number;
    sku?: string;
}

export interface ChannelMetric {
    channel_key: string;
    channel_name: string;
    commission_rate: number;
    coupon_rate: number;
    freight_rate: number;
    fixed_cost: number;
    share: number;
    commission_cost: number;
    coupon_cost: number;
    freight_cost: number;
    total_channel_cost: number;
    sales_taxes_unit: number;
    unit_final_cost: number;
    markup: number;
    margin_contribution: number;
    margin_contribution_percent: number;
    margin_net: number;
    margin_net_percent: number;
    margin_no_difal: number;
    margin_no_difal_percent: number;
    mc_cbm_sem_difal_percent?: number;
}

export interface PurchaseItemVariantCreate {
    voltage: string;
    quantity: number;
    fob_unit_price: number;
    selling_price: number;
    sku?: string;
}

export interface PurchaseItem {
    id: number;
    company_id?: number;
    order_id?: number | null;
    operation_id?: number | null;
    product_name: string;
    product_code?: string;
    product_sku?: string;
    photo_url?: string;
    ncm_code: string;
    description?: string;
    supplier?: string;
    exporter?: string;
    mold_supplier?: string;
    products_value_brl: number;

    // Spare parts logic
    is_spare_part?: boolean;
    spare_parts_json?: string;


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
    total_di_taxes?: number;
    icms_value: number;
    icms_rate: number;

    // Other Costs
    handling_cost: number;
    brazil_man_cost?: number;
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
    shopee_fixed_cost: number;
    shopee_coupon_cost: number;
    other_sales_cost: number;
    icms_acre_cost: number;
    pis_cofins_acre_cost: number;
    pis_cofins_shopee_cost: number;
    inland_freight_cost: number;
    ipi_acre_cost: number;
    difal_cost: number;

    // Analytic Simulation Columns (CBM & Prejuízo - Planilha 2026)
    enter_invoice_cbm_percent?: number;
    unit_import_cost_cbm?: number;
    recup_impostos_cbm?: number;
    mc_cbm_com_difal_percent?: number;
    mc_cbm_sem_difal_percent?: number;
    mc_sem_prejuizo_percent?: number;

    // Multichannel Marketplace Simulation & Metrics
    channel_metrics?: Record<string, ChannelMetric>;

    // Voltage
    voltage_mode: string; // "single" | "dual"
    voltage?: string; // "127V", "220V", "BIVOLT"
    sku_127v?: string;
    sku_220v?: string;
    sku_bivolt?: string;
    is_auto_quantity?: boolean;
    variants: PurchaseItemVariant[];
}

export interface PurchaseOrder {
    id: number;
    name: string;
    description?: string;
    status: string;
    supplier?: string;
    container_type?: string;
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

export type OperationNoteCategory = 'geral' | 'logistica' | 'financeiro' | 'documentos' | 'urgente';

export interface OperationNote {
    id: number;
    operation_id: number;
    author_id: string;
    author_name: string;
    author_avatar?: string | null;
    content: string;
    category: OperationNoteCategory;
    mentions: string;
    created_at: string;
    edited_at: string | null;
    client_id?: string | null;
}

export interface OperationNoteCounts {
    total: number;
    categories: Record<OperationNoteCategory, number>;
}

export interface OperationChatRealtimeSession {
    ticket: string;
    expires_in: number;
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
    product_code?: string;
    product_sku?: string;
    photo_url?: string;
    ncm_code: string;
    description?: string;
    supplier?: string;
    exporter?: string;
    mold_supplier?: string;
    
    is_spare_part?: boolean;
    spare_parts_json?: string;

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
    shopee_fixed_cost?: number;
    shopee_coupon_cost?: number;
    other_sales_cost?: number;

    // Acre Costs
    icms_acre_cost?: number;
    pis_cofins_acre_cost?: number;
    pis_cofins_shopee_cost?: number;
    inland_freight_cost?: number;
    ipi_acre_cost?: number;
    difal_cost?: number;

    // Voltage
    voltage_mode?: string;
    voltage?: string;
    sku_127v?: string;
    sku_220v?: string;
    sku_bivolt?: string;
    variants?: PurchaseItemVariantCreate[];
}

export type PurchaseItemVariantUpdate = PurchaseItemVariantCreate & { id?: number };
export type PurchaseItemUpdate = Omit<Partial<PurchaseItemCreate>, 'variants'> & {
    variants?: PurchaseItemVariantUpdate[];
};


// --- Orders ---

export async function getOrders(headers?: Record<string, string>): Promise<PurchaseOrder[]> {
    const response = await api.get<PurchaseOrder[]>('/purchase/orders', { headers });
    return response.data;
}

export async function fetchOrder(orderId: number, headers?: Record<string, string>): Promise<PurchaseOrder> {
    const response = await api.get<PurchaseOrder>(`/purchase/orders/${orderId}`, { headers });
    return response.data;
}

export async function createOrder(order: Partial<PurchaseOrder>, headers?: Record<string, string>): Promise<PurchaseOrder> {
    const response = await api.post<PurchaseOrder>('/purchase/orders', order, { headers });
    return response.data;
}

export async function updateOrder(orderId: number, order: Partial<PurchaseOrder>, headers?: Record<string, string>): Promise<PurchaseOrder> {
    const response = await api.put<PurchaseOrder>(`/purchase/orders/${orderId}`, order, { headers });
    return response.data;
}

export async function deleteOrder(orderId: number, headers?: Record<string, string>): Promise<void> {
    await api.delete(`/purchase/orders/${orderId}`, { headers });
}

export async function recalculateOrder(orderId: number, headers?: Record<string, string>): Promise<PurchaseOrder> {
    const response = await api.post<PurchaseOrder>(`/purchase/orders/${orderId}/recalculate`, {}, { headers });
    return response.data;
}

// --- Items ---

export async function createItem(orderId: number, item: PurchaseItemCreate | Partial<PurchaseItem>, headers?: Record<string, string>): Promise<PurchaseItem> {
    const response = await api.post<PurchaseItem>(`/purchase/orders/${orderId}/items`, item, { headers });
    return response.data;
}

export async function createOperationItem(operationId: number, item: PurchaseItemCreate | Partial<PurchaseItem>, headers?: Record<string, string>): Promise<PurchaseItem> {
    const response = await api.post<PurchaseItem>(`/purchase/operations/${operationId}/items`, item, { headers });
    return response.data;
}

// Update Item
export async function updateItem(orderId: number, itemId: number, item: PurchaseItemUpdate, headers?: Record<string, string>): Promise<PurchaseItem> {
    const response = await api.patch<PurchaseItem>(`/purchase/orders/${orderId}/items/${itemId}`, item, { headers });
    return response.data;
}

export async function updateOperationItem(operationId: number, itemId: number, item: PurchaseItemUpdate, headers?: Record<string, string>): Promise<PurchaseItem> {
    const response = await api.patch<PurchaseItem>(`/purchase/operations/${operationId}/items/${itemId}`, item, { headers });
    return response.data;
}

// Delete Item
export async function deleteItem(orderId: number, itemId: number, keepInCatalog: boolean = false, headers?: Record<string, string>): Promise<void> {
    await api.delete(`/purchase/orders/${orderId}/items/${itemId}?keep_in_catalog=${keepInCatalog}`, { headers });
}

export async function deleteOperationItem(operationId: number, itemId: number, keepInCatalog: boolean = false, headers?: Record<string, string>): Promise<void> {
    await api.delete(`/purchase/operations/${operationId}/items/${itemId}?keep_in_catalog=${keepInCatalog}`, { headers });
}

// --- Operations ---

export async function getOperations(headers?: Record<string, string>): Promise<ImportOperation[]> {
    const response = await api.get<ImportOperation[]>('/purchase/operations', { headers });
    return response.data;
}

export async function createOperation(op: Partial<ImportOperation>, headers?: Record<string, string>): Promise<ImportOperation> {
    const response = await api.post<ImportOperation>('/purchase/operations', op, { headers });
    return response.data;
}

export async function getOperation(id: number, headers?: Record<string, string>): Promise<ImportOperation> {
    const response = await api.get<ImportOperation>(`/purchase/operations/${id}`, { headers });
    return response.data;
}

export async function updateOperation(id: number, op: Partial<ImportOperation>, headers?: Record<string, string>): Promise<ImportOperation> {
    const response = await api.patch<ImportOperation>(`/purchase/operations/${id}`, op, { headers });
    return response.data;
}

export async function deleteOperation(id: number, headers?: Record<string, string>): Promise<void> {
    await api.delete(`/purchase/operations/${id}`, { headers });
}

// --- Operation Notes ---

export interface GetOperationNotesOptions {
    limit?: number;
    before_id?: number;
    since_id?: number;
    category?: string;
}

export interface GetOperationNotesResult {
    notes: OperationNote[];
    hasMore: boolean;
    oldestId: number | null;
}

export async function getOperationNotes(
    operationId: number,
    options?: GetOperationNotesOptions,
    headers?: Record<string, string>,
): Promise<OperationNote[]> {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.before_id) params.set('before_id', String(options.before_id));
    if (options?.since_id !== undefined) params.set('since_id', String(options.since_id));
    if (options?.category && options.category !== 'all') params.set('category', options.category);

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const response = await api.get<OperationNote[]>(`/purchase/operations/${operationId}/notes${queryString}`, { headers });
    return response.data;
}

export async function getOperationNotesWithMeta(
    operationId: number,
    options?: GetOperationNotesOptions,
    headers?: Record<string, string>,
): Promise<GetOperationNotesResult> {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.before_id) params.set('before_id', String(options.before_id));
    if (options?.since_id !== undefined) params.set('since_id', String(options.since_id));
    if (options?.category && options.category !== 'all') params.set('category', options.category);

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const response = await api.get<OperationNote[]>(`/purchase/operations/${operationId}/notes${queryString}`, { headers });
    const hasMore = response.headers['x-has-more'] === 'true';
    const oldestIdHeader = response.headers['x-oldest-id'];
    const oldestId = oldestIdHeader ? Number(oldestIdHeader) : (response.data.length > 0 ? response.data[0].id : null);

    return {
        notes: response.data,
        hasMore,
        oldestId,
    };
}

export async function getOperationNotesCounts(
    operationId: number,
    headers?: Record<string, string>,
): Promise<OperationNoteCounts> {
    const response = await api.get<OperationNoteCounts>(`/purchase/operations/${operationId}/notes/counts`, { headers });
    return response.data;
}

export async function createOperationNote(
    operationId: number,
    content: string,
    mentions: string = "[]",
    category: OperationNoteCategory = 'geral',
    clientId?: string,
    headers?: Record<string, string>,
): Promise<OperationNote> {
    const response = await api.post(`/purchase/operations/${operationId}/notes`, {
        content,
        mentions,
        category,
        client_id: clientId,
    }, { headers });
    return response.data;
}

export async function deleteOperationNote(operationId: number, noteId: number, headers?: Record<string, string>): Promise<void> {
    await api.delete(`/purchase/operations/${operationId}/notes/${noteId}`, { headers });
}

export async function updateOperationNote(operationId: number, noteId: number, content: string, mentions: string = "[]", category: OperationNoteCategory = 'geral', headers?: Record<string, string>): Promise<OperationNote> {
    const response = await api.put(`/purchase/operations/${operationId}/notes/${noteId}`, { content, mentions, category }, { headers });
    return response.data;
}

export async function createOperationChatRealtimeSession(operationId: number): Promise<OperationChatRealtimeSession> {
    const response = await api.post<OperationChatRealtimeSession>(`/purchase/operations/${operationId}/notes/realtime-session`);
    return response.data;
}

export function getOperationChatRealtimeUrl(operationId: number): string {
    const apiUrl = getApiUrl();
    const websocketBase = /^https?:\/\//.test(apiUrl)
        ? apiUrl.replace(/^http/, 'ws')
        : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}${apiUrl.startsWith('/') ? '' : '/'}${apiUrl}`;
    return `${websocketBase}/purchase/operations/${operationId}/notes/ws`;
}

export async function getMentionableUsers(headers?: Record<string, string>): Promise<{ id: string, name: string, email: string, avatar?: string | null, nickname?: string | null }[]> {
    const response = await api.get(`/purchase/operations/users/mentionable`, { headers });
    return response.data;
}

// --- NCMs & Costs ---

export async function fetchNcms(headers?: Record<string, string>): Promise<NcmTax[]> {
    const response = await api.get<NcmTax[]>('/purchase/ncms', { headers });
    return response.data;
}

export async function fetchCosts(headers?: Record<string, string>): Promise<ImportCost[]> {
    const response = await api.get<ImportCost[]>('/purchase/costs', { headers });
    return response.data;
}

export async function updateImportCost(costId: number, cost: Partial<ImportCost>, headers?: Record<string, string>): Promise<ImportCost> {
    const response = await api.put<ImportCost>(`/purchase/costs/${costId}`, cost, { headers });
    return response.data;
}

export async function fetchSiscomexFees(headers?: Record<string, string>): Promise<SiscomexTax[]> {
    const response = await api.get<SiscomexTax[]>('/purchase/siscomex-fees', { headers });
    return response.data;
}

export async function createNcm(ncm: Partial<NcmTax>, headers?: Record<string, string>): Promise<NcmTax> {
    const response = await api.post<NcmTax>('/purchase/ncms', ncm, { headers });
    return response.data;
}

export async function updateNcm(ncmCode: string, ncm: Partial<NcmTax>, headers?: Record<string, string>): Promise<NcmTax> {
    const response = await api.put<NcmTax>(`/purchase/ncms/${encodeURIComponent(ncmCode)}`, ncm, { headers });
    return response.data;
}

export async function deleteNcm(ncmCode: string, headers?: Record<string, string>): Promise<void> {
    await api.delete(`/purchase/ncms/${encodeURIComponent(ncmCode)}`, { headers });
}


// --- Definitive Costs ---
export interface DefinitiveCost {
    id?: number;
    operation_id: number;
    ii_value: number;
    ipi_value: number;
    pis_value: number;
    cofins_value: number;
    siscomex_value: number;
    icms_value: number;
    afrmm_value: number;
    armazenagem_dtc: number;
    armazenagem_clif: number;
    transporte_dtc: number;
    scanner_ioa: number;
    honorarios_despacho: number;
    emissao_li: number;
    taxa_li: number;
    sda_value: number;
    transporte_value: number;
    tarifas_bancarias: number;
    inmetro_name?: string;
    inmetro_value: number;
    recebimento_lisa: number;
    inspecao_qima: number;
    produtos_pi: number;
    produtos_mold: number;
    frete_gnh_value: number;
    dynamic_costs?: Record<string, number>;
}

export async function getDefinitiveCosts(operationId: number): Promise<DefinitiveCost> {
    const response = await api.get<DefinitiveCost>(`/purchase/operations/${operationId}/definitive-costs`);
    return response.data;
}

export async function upsertDefinitiveCosts(operationId: number, data: Partial<DefinitiveCost>): Promise<DefinitiveCost> {
    const response = await api.put<DefinitiveCost>(`/purchase/operations/${operationId}/definitive-costs`, data);
    return response.data;
}

// --- Operation Documents ---
export interface OperationDocument {
    id: number;
    operation_id: number;
    doc_type: string;
    file_name: string;
    file_url: string;
    uploaded_at: string;
}

export async function getOperationDocuments(operationId: number): Promise<OperationDocument[]> {
    const response = await api.get<OperationDocument[]>(`/purchase/operations/${operationId}/documents`);
    return response.data;
}

export async function uploadOperationDocument(operationId: number, docType: string, file: File): Promise<OperationDocument> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post<OperationDocument>(
        `/purchase/operations/${operationId}/documents/upload?doc_type=${docType}`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return response.data;
}


export async function deleteOperationDocument(documentId: number): Promise<void> {
    await api.delete(`/purchase/operations/documents/${documentId}`);
}

export async function fetchProductCatalog(headers?: Record<string, string>): Promise<PurchaseItem[]> {
    const response = await api.get<PurchaseItem[]>('/purchase/products/catalog', { headers });
    return response.data;
}

// --- Simulation ---
export interface SimulationRequest {
    items: Partial<PurchaseItem>[];
    operation_params: Partial<ImportOperation>;
}

export interface SimulationResponse {
    items: PurchaseItem[];
    total_fob: number;
    total_cbm: number;
    total_import_cost: number;
    final_total_cost: number;
    total_payment: number;
    total_freight: number;
    total_insurance: number;
    total_taxes: number;
}

export async function simulatePurchase(data: SimulationRequest, headers?: Record<string, string>): Promise<SimulationResponse> {
    const response = await api.post<SimulationResponse>('/purchase/simulate', data, { headers });
    return response.data;
}

export async function addProductToCatalog(item: Partial<PurchaseItem>, headers?: Record<string, string>): Promise<PurchaseItem> {
    const response = await api.post<PurchaseItem>('/purchase/products/catalog', item, { headers });
    return response.data;
}

export async function updateProductInCatalog(itemId: number, item: Partial<PurchaseItem>, headers?: Record<string, string>): Promise<PurchaseItem> {
    const response = await api.put<PurchaseItem>(`/purchase/products/catalog/${itemId}`, item, { headers });
    return response.data;
}

export async function deleteProductFromCatalog(itemId: number, headers?: Record<string, string>): Promise<void> {
    await api.delete(`/purchase/products/catalog/${itemId}`, { headers });
}

export interface SyncToSOPResponse {
    synced: Array<{material_id: number; sku: string; qty: number; year: number; month: number}>;
    skipped: Array<{sku: string; reason: string}>;
}

export async function syncOperationsToSOP(operationIds: number[], mode: 'overwrite' | 'add', headers?: Record<string, string>): Promise<SyncToSOPResponse> {
    const response = await api.post<SyncToSOPResponse>('/purchase/sync-to-sop', { operation_ids: operationIds, mode }, { headers });
    return response.data;
}


export async function submitOperationForReview(operationId: number, notes?: string): Promise<ImportOperation> {
    const response = await api.post(`/purchase/operations/${operationId}/submit-review`, { notes });
    return response.data;
}

export async function decideOperationReview(
    operationId: number,
    decision: 'approve' | 'changes_requested' | 'reopen',
    notes?: string
): Promise<ImportOperation> {
    const response = await api.post(`/purchase/operations/${operationId}/decide`, { decision, notes });
    return response.data;
}
