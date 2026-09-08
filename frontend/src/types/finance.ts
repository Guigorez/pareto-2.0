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
    date_basis?: "due_date" | "competence_date" | "payment_date";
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



