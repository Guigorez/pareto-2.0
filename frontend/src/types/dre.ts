/**
 * DRE (Demonstrativo de Resultado do Exercício) & Operações Types.
 * Matches backend schemas in `app.modules.finance.dre_schemas`
 * and extends them with operational rolling cash and UI models.
 */

export interface DRELineItem {
  key: string;
  label: string;
  value: number;
  display_mode: "currency" | "percent";
  is_deduction?: boolean;
  is_result?: boolean;
  is_subitem?: boolean;
  pct_gross?: number | null;
}

export interface DREBlock {
  id: string; // "revenue" | "cogs" | "variable" | "fixed" | "financial"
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
  taxes_mode: "auto" | "estimated" | "actual";
  blocks: DREBlock[];
}

export interface DREMonthColumn {
  year: number;
  month: number;
  period_label: string;
  value: number;
  pct_gross?: number | null;
}

export interface DRELineComparative {
  key: string;
  label: string;
  display_mode: "currency" | "percent";
  is_deduction?: boolean;
  is_result?: boolean;
  is_subitem?: boolean;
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

// ---------------------------------------------------------------------------
// DRE Period Closing & Approval Lifecycle
// ---------------------------------------------------------------------------

export type DREClosingStatus =
  | "draft"
  | "in_review"
  | "changes_requested"
  | "approved"
  | "presented";

export interface DREPeriodClosingResponse {
  id?: number | null;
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
  closing?: DREPeriodClosingResponse | null;
}

export interface DRESubmitReviewRequest {
  notes?: string;
}

export interface DREReviewDecisionRequest {
  decision: "approve" | "changes_requested" | "reopen";
  notes?: string;
}

export interface DREPresentRequest {
  notes?: string;
}

// ---------------------------------------------------------------------------
// DRE Subcategories
// ---------------------------------------------------------------------------

export interface DRESubcategoryDefinition {
  id: number;
  code: string;
  label: string;
  block: string;
  sort_order: number;
  is_active: boolean;
}

export interface DRESubcategoryCreate {
  code: string;
  label: string;
  block: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface DRESubcategoryUpdate {
  label?: string;
  block?: string;
  sort_order?: number;
  is_active?: boolean;
}

// ---------------------------------------------------------------------------
// Operational Rolling Cash Models (Weeks W1-W4)
// ---------------------------------------------------------------------------

export interface DREOperationalMonthRecord {
  monthKey: string;
  monthName: string;
  isRealized: boolean;
  grossRevenue: number;
  marketplaceCommission: number;
  freightCost: number;
  netRevenue: number;
  taxes: number;
  fixedCosts: number;
  adsSpend: number;
  lisaLogistics: number;
  cmv: number;
  grossMargin: number;
  grossMarginPct: number;
  netProfit: number;
  netProfitPct: number;
  withdrawalsWeeks: [number, number, number, number];
  expensesWeeks: [number, number, number, number];
  totalWithdrawals: number;
  totalExpenses: number;
  netOperatingCash: number;
  // Detalhamento DRE Gerencial Oficial (da planilha Novoon)
  virtualStoreRevenue?: number;
  marketplaceRevenue?: number;
  returns?: number;
  lisaVariable?: number;
  grossProfit?: number;
  contributionMargin?: number;
  contributionMarginPct?: number;
  lisaFixed?: number;
  salariesNovoon?: number;
  thirdPartyPayments?: number;
  techAndSystems?: number;
  otherAdminExpenses?: number;
  ebitda?: number;
  difalGeneral?: number;
  difalPaid?: number;
  difalPayable?: number;
  difalAccumulated?: number;
  netResultReal?: number;
  projectNovoonAccumulated?: number;
  projectNovoonAnnual?: number;
  projectNovoonAccumulatedNoDifal?: number;
  projectNovoonAnnualWithDifal?: number;
  taxBreakdown?: {
    difalShopee: number;
    difalMeli: number;
    difalPe: number;
    icms: number;
    icmsTtd: number;
    fundoSocial: number;
    pisCofins: number;
    csllIrpj: number;
    darfIpiFilial: number;
    irrfCsrf: number;
    sefazSc: number;
    outrasDarfs: number;
  };
  animoRepasse?: {
    accumulated: number;
    returned: number;
    pendingToReturn: number;
  };
  withdrawalsMarketplaces?: {
    shopee: number;
    meli: number;
    amazon: number;
    magalu: number;
    total: number;
  };
  operatingExpenses?: {
    simples: number;
    ads: number;
    midias: number;
    storage: number;
    motoboy: number;
    officeSalaries: number;
    finalBalance: number;
  };
  salesProfile?: {
    avgTicket: number;
    avgFreight: number;
    ordersCount: number;
    productsSold: number;
    markup: number;
    avgMarkup: number;
  };
  inventoryInvestments?: {
    cmvChinaAccum: number;
    chinaInvest: number;
    chinaInvestAccum: number;
  };
}

export type DREViewMode = "realized" | "planned" | "variance";
export type DREDensity = "synthetic" | "analytical";
export type DRETaxesMode = "auto" | "estimated" | "actual";
