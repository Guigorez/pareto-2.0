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

export interface BankAccount {
    id: number;
    bankId?: string;
    bankName: string;
    accountNumber: string;
    balance: number;
    color: string;
    logo: string;
    logoUrl?: string;
    brand?: string;
    description?: string;
}

export interface BankDefinition {
    id: string;
    name: string;
    color: string;
    logo: string;
    logoUrl: string;
}

export interface MetricOverrides {
    bankBalance?: number | null;
    marketplaceReceivables?: number | null;
    devedoresAnimoshop?: number | null;
    devedoresSocio?: number | null;
    stock?: number | null;
    containers?: number | null;
    debtSocioAngelo?: number | null;
    debtFinimp?: number | null;
    // Conciliação Histórica de Capital ("Dinheiro Sumido")
    totalAporteHistorico?: number | null;
    lucroHistorico?: number | null;
    // Ativos próprios de alimentação manual (Especificação 06/11/2026)
    inmetrosEmAndamento?: number | null;
    equipamentosEscritorio?: number | null;
    // Abertura dos recebíveis de marketplaces
    marketplaceReceivablesPending?: number | null;
    marketplaceReceivablesAvailable?: number | null;
    // Compatibilidade reversa
    futureReceivables?: number | null;
    overdueReceivables?: number | null;
}

export const AVAILABLE_BANKS: BankDefinition[] = [
    { id: 'santander', name: 'Santander', color: '#c00000', logo: 'S', logoUrl: '/logos/santander.svg' },
    { id: 'caixa', name: 'Caixa Econômica', color: '#004f93', logo: 'CEF', logoUrl: '/logos/caixa.svg' },
    { id: 'nubank', name: 'Nubank', color: '#7706a5', logo: 'NU', logoUrl: '/logos/nubank.svg' },
    { id: 'itau', name: 'Itaú', color: '#e05900', logo: 'I', logoUrl: '' },
    { id: 'bradesco', name: 'Bradesco', color: '#b30829', logo: 'B', logoUrl: '' },
    { id: 'inter', name: 'Banco Inter', color: '#ea6400', logo: 'IN', logoUrl: '' },
    { id: 'c6', name: 'C6 Bank', color: '#1f1f1f', logo: 'C6', logoUrl: '' },
    { id: 'bb', name: 'Banco do Brasil', color: '#002f73', logo: 'BB', logoUrl: '' },
    { id: 'btg', name: 'BTG Pactual', color: '#0f2033', logo: 'BTG', logoUrl: '' },
    { id: 'sicoob', name: 'Sicoob', color: '#003641', logo: 'SCB', logoUrl: '' },
    { id: 'sicredi', name: 'Sicredi', color: '#006837', logo: 'SIC', logoUrl: '' },
];

export const INITIAL_BANK_ACCOUNTS: BankAccount[] = [
    { id: 1, bankId: 'santander', bankName: 'Santander', accountNumber: '•••• •••• •••• 7788', balance: 180000, color: '#c00000', logo: '', logoUrl: '/logos/santander.svg', description: 'Conta Matriz' },
    { id: 2, bankId: 'caixa', bankName: 'Caixa Econômica', accountNumber: '•••• •••• •••• 9876', balance: 15000, color: '#004f93', logo: '', logoUrl: '/logos/caixa.svg', description: 'Reserva Operacional' },
];

export const CONTAINER_ACTIVE_STATUSES = ['fabricacao', 'estufagem', 'embarcado', 'transporte', 'aduana'];

export interface PostingComment {
    id: number;
    company_id: number;
    posting_id: number;
    user_id: string;
    user_name: string;
    user_avatar?: string | null;
    content: string;
    created_at: string;
    updated_at: string;
}

export interface PostingAuditChanges {
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    diff?: Record<string, unknown> | null;
    [key: string]: unknown;
}

export interface PostingAuditItem {
    id: number;
    occurred_at: string;
    action: string;
    actor_id?: string | null;
    actor_name?: string | null;
    changes?: PostingAuditChanges | null;
    outcome?: string | null;
    reason?: string | null;
}
