export interface DateRange {
  start: string;
  end: string;
}

export interface DayData {
  date: string;
  budget?: number;
  spent?: number;
  revenue?: number;
  total_sales_revenue?: number;
  orders_with_ads?: number;
  acos?: number | null;
  tacos?: number | null;
}

export interface AdSpendWeeklyGrid {
  days: DayData[];
}

export interface MarketingKpis {
  budget: number;
  spend: number;
  orders: number;
  adsRevenue: number;
  reportedAdsRevenue: number;
  totalRevenue: number;
  acos: number | null;
  tacos: number | null;
  hasComparableTotalRevenue: boolean;
}

export function calculateMarketingKpis(
  grid: AdSpendWeeklyGrid[],
  range: DateRange,
  externalSalesRevenue?: number | null,
): MarketingKpis {
  const totals = { budget: 0, spend: 0, orders: 0, adsRevenue: 0, reportedAdsRevenue: 0, totalRevenue: 0 };

  for (const row of grid) {
    for (const day of row.days) {
      if (day.date < range.start || day.date > range.end) continue;

      totals.budget += day.budget || 0;
      const spent = day.spent || 0;
      totals.spend += spent;
      totals.orders += day.orders_with_ads || 0;
      totals.reportedAdsRevenue += day.revenue || 0;

      totals.adsRevenue += day.revenue ?? 0;
      totals.totalRevenue += day.total_sales_revenue ?? 0;
    }
  }

  // ACOS: Calculado estritamente sobre receita reportada Shopee Ads (sem substituição silenciosa)
  const acos = totals.reportedAdsRevenue > 0 ? (totals.spend / totals.reportedAdsRevenue) * 100 : null;

  // TACOS: Requer faturamento total auditado da operação (/sales/dashboard).
  // Sem faturamento total comparável, TACOS fica indisponível (null), evitando mascarar com estimativas.
  const hasComparableTotalRevenue = typeof externalSalesRevenue === "number" && Number.isFinite(externalSalesRevenue) && externalSalesRevenue > 0;
  const tacos = hasComparableTotalRevenue && externalSalesRevenue! > 0
    ? (totals.spend / externalSalesRevenue!) * 100
    : null;

  return {
    ...totals,
    acos,
    tacos,
    hasComparableTotalRevenue,
  };
}
