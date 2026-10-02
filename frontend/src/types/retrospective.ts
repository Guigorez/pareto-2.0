export interface HeatmapCell {
  weekday: number; // 0=Domingo, 1=Segunda, ..., 6=Sábado
  weekday_name: string;
  hour: number; // 0 a 23
  hour_label: string;
  orders_count: number;
  revenue: number;
  intensity_level: number; // 0 (sem vendas) a 4 (pico)
}

export interface HeatmapData {
  matrix: HeatmapCell[][]; // 7 linhas x 24 colunas
  max_orders_in_slot: number;
  total_orders_analyzed: number;
  peak_slot: {
    weekday: number;
    weekday_name: string;
    hour: number;
    hour_label: string;
    orders: number;
    revenue: number;
  } | null;
  peak_day: {
    weekday: number;
    name: string;
    orders: number;
    share_pct: number;
  } | null;
  night_orders_pct: number;
  weekend_orders_pct: number;
  dayparting_insight: string;
}

export interface PeriodInfo {
  year: number;
  month: number;
  month_name: string;
  days_in_month: number;
  start_date: string;
  end_date: string;
}

export interface BestDayInfo {
  date: string;
  day_of_month: number;
  weekday: string;
  revenue: number;
  orders_count: number;
}

export interface SummaryMetrics {
  total_revenue: number;
  total_orders: number;
  total_items: number;
  avg_ticket: number;
  previous_month_revenue: number;
  revenue_growth_pct: number | null;
  target_revenue: number | null;
  target_orders: number | null;
  target_achievement_pct: number | null;
  best_day: BestDayInfo | null;
}

export interface SkuPodiumItem {
  sku: string;
  name: string;
  metric_label: string;
  metric_value: string;
  secondary_info?: string | null;
}

export interface ChannelBreakdownItem {
  channel: string;
  revenue: number;
  orders_count: number;
  share_pct: number;
  avg_ticket: number;
}

export interface StateGeoItem {
  uf: string;
  name: string;
  revenue: number;
  orders_count: number;
  share_pct: number;
}

export interface GeographyMetrics {
  top_states: StateGeoItem[];
  total_freight: number;
  total_difal: number;
  states_count: number;
}

export interface AdsMetrics {
  has_ads_data: boolean;
  total_spend: number;
  roas: number;
  acos_pct: number;
  attributed_revenue: number;
}

export interface PostSalesMetrics {
  has_refund_data: boolean;
  total_refunds_count: number;
  total_refunds_value: number;
  refund_rate_pct: number;
  top_reason?: string | null;
}

export interface VerdictMetrics {
  operational_score: number;
  score_label: string;
  recommendations: string[];
}

export interface MonthlyRetrospectiveResponse {
  period: PeriodInfo;
  summary: SummaryMetrics;
  heatmap: HeatmapData;
  podium: SkuPodiumItem[];
  channels: ChannelBreakdownItem[];
  geography: GeographyMetrics;
  ads: AdsMetrics;
  post_sales: PostSalesMetrics;
  verdict: VerdictMetrics;
}
