export type PostingType = 'payable' | 'receivable';
export type PostingStatus = 'pending' | 'paid' | 'overdue';

export type DRESubcategory = string;

export interface DRESubcategoryDefinition {
    id: number;
    code: string;
    label: string;
    block: string;
    sort_order: number;
    is_active: boolean;
}

export interface Attachment {
    name: string;
    url: string;
}



export interface FinancialCategory {
    id: number;
    name: string;
    color: string;
    description?: string | null;
    created_at: string;
    updated_at: string;
}

export interface CategoryCreate {
    name: string;
    color?: string;
    description?: string | null;
}

export interface CategoryUpdate {
    name?: string;
    color?: string;
    description?: string | null;
}

export interface FinancialPosting {
    id: number;
    type: PostingType;
    title: string;
    category_id?: number | null;
    category_name?: string | null;
    dre_subcategory?: DRESubcategory | null;
    competence_date?: string | null;
    due_date: string;
    payment_date?: string | null;
    amount: number;
    fines?: number;
    interest?: number;
    status: PostingStatus;
    barcode?: string | null;
    beneficiary: string;
    payment_method?: string | null;
    payment_pix_key?: string | null;
    payment_bank?: string | null;
    payment_agency?: string | null;
    payment_account?: string | null;
    observation?: string | null;
    attachments: Attachment[];
    created_at: string;
    updated_at: string;
}

export interface RecurrenceCreate {
    count: number;
    period: string;
}

export interface PostingCreate {
    type: PostingType;
    title: string;
    category_id?: number | null;
    dre_subcategory?: DRESubcategory | null;
    competence_date?: string | null;
    due_date: string;
    payment_date?: string | null;
    amount: number;
    fines?: number;
    interest?: number;
    status?: PostingStatus;
    barcode?: string | null;
    beneficiary: string;
    payment_method?: string | null;
    payment_pix_key?: string | null;
    payment_bank?: string | null;
    payment_agency?: string | null;
    payment_account?: string | null;
    observation?: string | null;
    recurrence?: RecurrenceCreate;
    attachments?: Attachment[];
}

export interface PostingUpdate {
    type?: PostingType;
    title?: string;
    category_id?: number | null;
    dre_subcategory?: DRESubcategory | null;
    competence_date?: string | null;
    due_date?: string;
    payment_date?: string | null;
    amount?: number;
    fines?: number;
    interest?: number;
    status?: PostingStatus;
    barcode?: string | null;
    beneficiary?: string;
    payment_method?: string | null;
    payment_pix_key?: string | null;
    payment_bank?: string | null;
    payment_agency?: string | null;
    payment_account?: string | null;
    observation?: string | null;
    attachments?: Attachment[];
}

export interface PostingFilters {
    status?: PostingStatus;
    type?: PostingType;
    start_date?: string;
    end_date?: string;
    offset?: number;
    limit?: number;
}

export interface BoletoData {
    type: 'bancario' | 'concessionaria';
    barcode: string;
    barcode_formatted: string;
    barcode_44?: string | null;
    bank_code?: string | null;
    bank_name?: string | null;
    due_date?: string | null;
    amount?: number;
    beneficiary?: string | null;
    cnpj?: string | null;
    is_valid: boolean;
}

export interface BoletoParseResponse {
    success: boolean;
    message?: string | null;
    attachment?: Attachment | null;
    boleto?: BoletoData | null;
}

export interface DRELineItem {
    key: string;
    label: string;
    value: number;
    display_mode?: 'currency' | 'percent';
    is_deduction?: boolean;
    is_result?: boolean;
    is_subitem?: boolean;
    pct_gross?: number | null;
}

export interface DREBlock {
    id: string;
    label: string;
    items: DRELineItem[];
    result_value: number;
    result_label: string;
    result_key: string;
    pct_gross?: number | null;
}

export interface DREResponse {
    year: number;
    month: number;
    period_label: string;
    gross_revenue: number;
    net_revenue: number;
    gross_profit: number;
    contribution_margin: number;
    ebitda: number;
    net_income: number;
    taxes_mode: string;
    blocks: DREBlock[];
}

export type DREClosingStatus = 'draft' | 'in_review' | 'changes_requested' | 'approved' | 'presented';

export interface DREPeriodClosing {
    id?: number;
    company_id: number;
    year: number;
    month: number;
    status: DREClosingStatus;
    submitted_by?: string | null;
    submitted_by_name?: string | null;
    submitted_at?: string | null;
    reviewed_by?: string | null;
    reviewed_by_name?: string | null;
    reviewed_at?: string | null;
    review_decision?: string | null;
    review_notes?: string | null;
    presented_by?: string | null;
    presented_by_name?: string | null;
    presented_at?: string | null;
    net_revenue_snapshot?: number | null;
    net_profit_snapshot?: number | null;
    margin_snapshot?: number | null;
    created_at?: string | null;
    updated_at?: string | null;
}

export interface DREYearSummaryItem {
    year: number;
    month: number;
    month_name: string;
    status: DREClosingStatus;
    net_revenue?: number | null;
    net_income?: number | null;
    profit_margin?: number | null;
    closing?: DREPeriodClosing | null;
}


