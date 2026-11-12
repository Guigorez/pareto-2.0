import { describe, expect, it } from "vitest";
import {
  calculateMarketingKpis,
  type AdSpendWeeklyGrid,
  type DateRange,
} from "../marketing-metrics";

describe("marketing-metrics: base separation & missing values", () => {
  const range: DateRange = { start: "2026-10-15", end: "2026-10-15" };

  it("calculates ACOS based strictly on reportedAdsRevenue, not estimated revenue", () => {
    const grid: AdSpendWeeklyGrid[] = [
      {
        days: [
          {
            date: "2026-10-15",
            budget: 50.0,
            spent: 40.0,
            revenue: 400.0, // reported revenue
            orders_with_ads: 5,
            acos: 10.0,
            tacos: 5.0,
          },
        ],
      },
    ];

    const kpis = calculateMarketingKpis(grid, range, 2000.0);
    expect(kpis.spend).toBe(40.0);
    expect(kpis.reportedAdsRevenue).toBe(400.0);
    expect(kpis.acos).toBe(10.0); // 40 / 400 * 100
  });

  it("marks ACOS as null when reportedAdsRevenue is 0, without fallback to estimation", () => {
    const grid: AdSpendWeeklyGrid[] = [
      {
        days: [
          {
            date: "2026-10-15",
            budget: 50.0,
            spent: 30.0,
            revenue: 0, // no revenue reported
            orders_with_ads: 0,
            acos: 15.0, // legacy estimated ratio present
            tacos: 3.0,
          },
        ],
      },
    ];

    const kpis = calculateMarketingKpis(grid, range, 1000.0);
    expect(kpis.spend).toBe(30.0);
    expect(kpis.reportedAdsRevenue).toBe(0);
    // Deve ser null para não forçar estimativa silenciosa
    expect(kpis.acos).toBeNull();
  });

  it("marks TACOS as null when totalSalesRevenue is unavailable or 0", () => {
    const grid: AdSpendWeeklyGrid[] = [
      {
        days: [
          {
            date: "2026-10-15",
            budget: 50.0,
            spent: 40.0,
            revenue: 400.0,
            orders_with_ads: 5,
          },
        ],
      },
    ];

    // externalSalesRevenue is undefined/null/0
    const kpisNoTotal = calculateMarketingKpis(grid, range, null);
    expect(kpisNoTotal.tacos).toBeNull();
    expect(kpisNoTotal.hasComparableTotalRevenue).toBe(false);

    const kpisZeroTotal = calculateMarketingKpis(grid, range, 0);
    expect(kpisZeroTotal.tacos).toBeNull();
    expect(kpisZeroTotal.hasComparableTotalRevenue).toBe(false);

    // Quando faturamento total real está disponível:
    const kpisWithTotal = calculateMarketingKpis(grid, range, 1000.0);
    expect(kpisWithTotal.tacos).toBe(4.0); // 40 / 1000 * 100
    expect(kpisWithTotal.hasComparableTotalRevenue).toBe(true);
  });

  it("filters out days outside the specified date range", () => {
    const grid: AdSpendWeeklyGrid[] = [
      {
        days: [
          {
            date: "2026-10-14", // outside
            spent: 100.0,
            revenue: 1000.0,
          },
          {
            date: "2026-10-15", // inside
            spent: 50.0,
            revenue: 500.0,
          },
          {
            date: "2026-10-16", // outside
            spent: 200.0,
            revenue: 2000.0,
          },
        ],
      },
    ];

    const kpis = calculateMarketingKpis(grid, range, 1000.0);
    expect(kpis.spend).toBe(50.0);
    expect(kpis.reportedAdsRevenue).toBe(500.0);
    expect(kpis.acos).toBe(10.0);
  });

  it("preserves explicit revenue bases with zero spend and rounded ratios", () => {
    const grid = [{ days: [{ date: range.start, spent: 0, revenue: 800, total_sales_revenue: 1000, acos: 0, tacos: 0 }] }];
    const kpis = calculateMarketingKpis(grid, range, 1000);
    expect(kpis.adsRevenue).toBe(800);
    expect(kpis.totalRevenue).toBe(1000);
    expect(kpis.acos).toBe(0);
    expect(kpis.tacos).toBe(0);
  });
});
