export type PostingType = 'payable' | 'receivable';
export type PostingStatus = 'pending' | 'paid' | 'overdue';

// Valid DRE subcategory keys (must match backend DRE_SUBCATEGORIES)
export type DRESubcategory =
    | 'salarios'
    | 'pagamento_terceiros'
    | 'tecnologia_sistemas'
    | 'lisa_fixo'
    | 'lisa_variavel'
    | 'outras_despesas_admin'
    | 'juros_pronampe_caixa'
    | 'juros_pronampe_santander'
    | 'juros_bndes_santander'
    | 'juros_emprestimo_caixa_fgi'
    | 'juros_pronampe'
    | 'outras_despesas_financeiras'
    | 'impostos_real';

export const DRE_SUBCATEGORY_LABELS: Record<DRESubcategory, string> = {
    salarios: 'Pessoal: Salários Animoshop',
    pagamento_terceiros: 'Pagamento de Terceiros',
    tecnologia_sistemas: 'Tecnologia e Sistemas',
    lisa_fixo: 'Logística: Lisa Fixo',
    lisa_variavel: 'Logistica: Lisa Variavel',
    outras_despesas_admin: 'Outras Despesas Admin',
    juros_pronampe_caixa: 'Juros Pronampe Caixa',
    juros_pronampe_santander: 'Juros Pronampe Santander',
    juros_bndes_santander: 'Juros BNDES Santander',
    juros_emprestimo_caixa_fgi: 'Juros Empréstimo Caixa FGI',
    juros_pronampe: 'Juros Pronampe (Legado)',
    outras_despesas_financeiras: 'Outros custos financeiros',
    impostos_real: 'Impostos (Real Pago)',
};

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
    competence_date?: string | null; // ISO Date
    due_date: string; // ISO Date
    payment_date?: string | null; // ISO Date
    amount: number;
    fines?: number;
    interest?: number;
    status: PostingStatus;
    barcode?: string | null;
    beneficiary: string;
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

// ─── DRE (Income Statement) Types ───────────────────────────────────────────

export interface DRELineItem {
    key: string;
    label: string;
    value: number;
    display_mode: "currency" | "percent";
    is_deduction: boolean;
    is_result: boolean;
    is_subitem: boolean;
    pct_gross: number | null;
}

export interface DREBlock {
    id: string;
    label: string;
    items: DRELineItem[];
    result_value: number;
    result_label: string;
    result_key: string;
    pct_gross: number | null;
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
    taxes_mode: "estimated" | "actual";
    blocks: DREBlock[];
}

export interface DREMonthColumn {
    year: number;
    month: number;
    period_label: string;
    value: number;
    pct_gross: number | null;
}

export interface DRELineComparative {
    key: string;
    label: string;
    display_mode: "currency" | "percent";
    is_deduction: boolean;
    is_result: boolean;
    is_subitem: boolean;
    months: DREMonthColumn[];
}

export interface DREBlockComparative {
    id: string;
    label: string;
    result_label: string;
    result_key: string;
    items: DRELineComparative[];
    result_months: DREMonthColumn[];
}

export interface DREComparativeResponse {
    year: number;
    month_start: number;
    month_end: number;
    period_labels: string[];
    blocks: DREBlockComparative[];
}
