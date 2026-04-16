export type SalesDashboardResponse = {
  kpis: {
    total_revenue: number;
    total_orders: number;
    average_ticket: number;
    gross_margin_percent: number;
  };
  channel_performance: Array<{
    channel_name: string;
    revenue: number;
    volume: number;
    share_percent: number;
  }>;
  top_products: Array<{
    product_name: string;
    total_revenue: number;
    items_sold: number;
    margin_percent: number;
  }>;
};

export type SalesListItem = {
  date: string;
  channel: string;
  total_value: number;
  items_count?: number;
  uf?: string | null;
};

export type MarginItem = {
  product_name: string;
  total_revenue: number;
  margin_percent: number;
  margin_brl: number;
  volume_sold: number;
  category_quadrant: string;
  avg_cif_cost?: number;
  avg_sale_price?: number;
};

export type BuyerProfileResponse = {
  total_sales_gender_m: number;
  total_sales_gender_f: number;
  total_sales_gender_u: number;
  avg_freight_national: number;
  freight_share_national: number;
  top_states: Array<{
    uf: string;
    total_revenue: number;
    orders_count: number;
    share_percent: number;
  }>;
  regional_data: Array<{
    region_name: string;
    avg_ticket: number;
    avg_freight: number;
    freight_share: number;
    orders_volume: number;
  }>;
};

export type DreResponse = {
  gross_revenue: number;
  contribution_margin: number;
  ebitda: number;
  net_income: number;
};

export type DREMonthColumn = {
  year: number;
  month: number;
  period_label: string;
  value: number;
};

export type DREComparativeResponse = {
  blocks: Array<{
    result_key: string;
    result_months: DREMonthColumn[];
    items?: Array<{
      key: string;
      months: DREMonthColumn[];
    }>;
  }>;
};

export type InventoryAnalyticsResponse = {
  gmroi: { value: number };
  sell_through_rate: { value: number };
  opportunity_cost: number;
};

export type GenderProductRow = {
  product_name: string;
  channel: string;
  revenue: number;
  total_qty: number;
  male_qty: number;
  female_qty: number;
  unknown_qty: number;
  male_share: number;
  female_share: number;
  unknown_share: number;
};

export type CategoryMonthlyRow = {
  month_key: string;
  month_label: string;
  category: string;
  revenue: number;
  quantity: number;
  margin_brl: number;
  margin_percent: number;
};

export type MonthlyMeetingData = {
  salesDashboard: SalesDashboardResponse;
  salesList: SalesListItem[];
  salesHistory: SalesListItem[];
  marginAnalysis: MarginItem[];
  buyerProfile: BuyerProfileResponse;
  dre: DreResponse;
  dreComparative?: DREComparativeResponse;
  inventory: InventoryAnalyticsResponse;
  genderRows: GenderProductRow[];
  categoryMonthlyRows: CategoryMonthlyRow[];
  dreUnavailable: boolean;
};

export type MonthSeriesItem = {
  monthKey: string;
  monthLabel: string;
  revenue: number;
  orders: number;
  ticket: number;
};

export type DreEvolutionItem = {
  monthLabel: string;
  contribution: number;
  ebitda: number;
  netIncome: number;
};
