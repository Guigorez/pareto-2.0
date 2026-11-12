export type MarketplaceKey =
  | "shopee"
  | "amazon"
  | "mercado_livre"
  | "magalu"
  | "olist"
  | "madeira_madeira"
  | "site"
  | "tiktok";

export const MARKETPLACE_LABELS: Record<MarketplaceKey, string> = {
  shopee: "Shopee",
  amazon: "Amazon",
  mercado_livre: "Mercado Livre",
  magalu: "Magalu",
  olist: "Olist",
  madeira_madeira: "MadeiraMadeira",
  site: "Site",
  tiktok: "TikTok",
};

export interface MarketplaceSalesRecord {
  order_id: string | null;
  product_name: string | null;
  sku: string | null;
  faturamento: number;
  frete: number;
  comissoes: number;
  lucro_liquido: number;
  contagem_pedidos: number;
  dia: number | null;
  mes: string | null;
  ano: number | null;
  empresa_tag: string;
  marketplace: string;
}

export interface SegregationSummary {
  empresa_tag: string;
  total_records: number;
  total_faturamento: number;
  total_frete: number;
  total_comissoes: number;
  total_lucro_liquido: number;
}

export interface MarketplaceUploadResponse {
  upload_id: number;
  marketplace: string;
  marketplace_label: string;
  original_filename: string;
  total_records: number;
  total_faturamento: number;
  total_frete: number;
  total_comissoes: number;
  total_lucro_liquido: number;
  segregation: SegregationSummary[];
  records: MarketplaceSalesRecord[];
  created_at: string;
}

export interface MarketplaceUploadListItem {
  upload_id: number;
  marketplace: string;
  marketplace_label: string;
  original_filename: string;
  total_records: number;
  total_faturamento: number;
  total_frete: number;
  total_comissoes: number;
  total_lucro_liquido: number;
  created_at: string;
  confirmed_count: number;
  consolidation_status: "none" | "partial" | "confirmed";
}

export interface MarketplaceSummaryItem {
  marketplace: string;
  marketplace_label: string;
  total_uploads: number;
  total_records: number;
  total_faturamento: number;
  total_frete: number;
  total_comissoes: number;
  total_lucro_liquido: number;
}

// ---------------------------------------------------------------------------
// Consolidation types (Fase 4/5/6)
// ---------------------------------------------------------------------------

export interface ConsolidationMatchItem {
  sale_item_id: number;
  sku: string | null;
  product_name: string | null;
  quantity: number;
  estimated_commission: number;
  real_commission: number;
  commission_delta: number;
}

export interface ConsolidationMatch {
  sale_id: number;
  erp_order_id: number;
  marketplace_record_id: number;
  upload_id: number;
  match_type: "exact";
  issue_date: string;
  channel: string;
  estimated_freight: number;
  real_freight: number;
  freight_delta: number;
  items: ConsolidationMatchItem[];
  is_ghost: boolean;
}

export interface ConsolidationUnmatchedSale {
  sale_id: number;
  erp_order_id: number;
  issue_date: string;
  channel: string;
  total_value: number;
  selected_for_cancellation: boolean;
}

export interface ConsolidationPreviewResponse {
  upload_id: number;
  marketplace: string;
  total_records: number;
  matched: ConsolidationMatch[];
  unmatched_sales: ConsolidationUnmatchedSale[];
  unmatched_records: MarketplaceSalesRecord[];
}

export interface ConsolidationConfirmRequest {
  upload_id: number;
  accepted_match_ids: number[];
  cancel_sale_ids: number[];
}

export interface ConsolidationConfirmResponse {
  sales_consolidated: number;
  items_consolidated: number;
  sales_cancelled: number;
  errors: string[];
}

export interface ConsolidationCoverageResponse {
  start_date: string;
  end_date: string;
  total_revenue: number;
  consolidated_revenue: number;
  coverage_pct: number;
  total_sales: number;
  consolidated_sales: number;
}

export interface GapReportItem {
  sale_id: number;
  erp_order_id: number;
  marketplace_order_id: string | null;
  issue_date: string;
  total_value: number;
  channel: string;
  status: string;
  posicao: string | null;
}

export interface GapReportResponse {
  marketplace: string;
  start_date: string;
  end_date: string;
  total_erp_sales: number;
  consolidated_sales: number;
  gap_sales: number;
  items: GapReportItem[];
}

