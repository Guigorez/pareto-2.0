import { describe, expect, it } from "vitest";
import type { AdSpendDailyGrid, AdSpendWeeklyGrid } from "@/hooks/use-ads";
import {
  buildExcelColumnName,
  consolidateAdsRangeRows,
  enumerateDatesInRange,
  getAcosDisplay,
  getRowId,
  getWeekdayFull,
  getWeekdayShort,
  groupAdsProducts,
  isSingleMonSunWeek,
  summarizeAdsRange,
} from "../ads-utils";

function row(channel: string, spent: number, reported: number, total: number): AdSpendWeeklyGrid {
  return {
    ads_group_id: 1, product_sku: "127V", product_name: "Air Fryer",
    member_skus: ["127V", "220V"], channel, marketplace: channel,
    week_start_date: "2026-11-09", weekly_budget: 0, weekly_spent: spent,
    weekly_impressions: 0, weekly_clicks: 0, weekly_revenue: reported,
    weekly_total_sales_revenue: total, weekly_items_sold: 0,
    total_orders: 1, total_orders_with_ads: 1, days: [],
  };
}

describe("ADS consolidated product metrics", () => {
  it("includes revenue from a channel with zero ad spend", () => {
    const [group] = groupAdsProducts([row("SHOPEE", 100, 800, 1000), row("AMAZON", 0, 200, 1000)]);
    expect(group.weekly_spent).toBe(100);
    expect(group._adsRevenue).toBe(1000);
    expect(group._totalRevenue).toBe(2000);
    expect(group.weekly_acos).toBe(10);
    expect(group.weekly_tacos).toBe(5);
    expect(group.member_skus).toEqual(["127V", "220V"]);
  });

  it("calculates from monetary bases even when incoming ratios are rounded to zero", () => {
    const input = row("SHOPEE", 0.01, 1000, 2000);
    input.weekly_acos = input.weekly_tacos = 0;
    const [group] = groupAdsProducts([input]);
    expect(group.weekly_acos).toBeCloseTo(0.001);
    expect(group.weekly_tacos).toBeCloseTo(0.0005);
  });

  it("keeps an unavailable denominator unavailable when merging channels", () => {
    const missing = row("AMAZON", 100, 1000, 0);
    delete missing.weekly_total_sales_revenue;
    const [group] = groupAdsProducts([row("SHOPEE", 100, 800, 1000), missing]);
    expect(group.weekly_tacos).toBeUndefined();
  });

  it("does not display undefined ACOS as zero", () => {
    expect(getAcosDisplay(null)).toBe("--");
    expect(getAcosDisplay(0)).toBe("0%");
  });

  it("gives different products of a shared campaign distinct selection IDs", () => {
    const fryer = row("SHOPEE", 100, 800, 1000);
    const mixer = { ...fryer, product_sku: "MIXER", member_skus: ["MIXER"] };
    expect(getRowId(fryer)).not.toBe(getRowId(mixer));
    expect(groupAdsProducts([fryer, mixer])).toHaveLength(2);
  });

  it("consolidates Shopee campaign and TikTok daily rows for the same product SKU", () => {
    const shopee = { ...row("SHOPEE", 50, 500, 1000), ads_group_id: 34, ads_category: "CAMPANHA" };
    const tiktokFromGroup = { ...row("TIKTOK", 40, 400, 500), ads_group_id: 14, ads_category: "DIARIO" };
    const tiktokFromSku = { ...row("TIKTOK", 10, 100, 500), ads_group_id: null, ads_category: "DIARIO" };

    const merged = groupAdsProducts([shopee, tiktokFromGroup]);
    expect(merged).toHaveLength(1);
    expect(merged[0].marketplaces.map((m) => m.channel)).toEqual(["SHOPEE", "TIKTOK"]);
    expect(merged[0].weekly_spent).toBe(90);
    expect(merged[0].weekly_acos).toBe(10);
    expect(merged[0].weekly_tacos).toBe(6);

    expect(groupAdsProducts([shopee, tiktokFromSku])).toHaveLength(1);
  });

  it("consolidates multi-week range slices, clips out-of-range days, and reconciles spillover", () => {
    const mkDay = (
      date: string,
      spent: number,
      revenue: number,
      totalSalesRev: number,
      ordersWithAds: number,
      totalOrders: number,
    ): AdSpendDailyGrid => ({
      date,
      budget: 50,
      spent,
      orders_with_ads: ordersWithAds,
      total_orders: totalOrders,
      impressions: 100,
      clicks: 10,
      revenue,
      total_sales_revenue: totalSalesRev,
      items_sold: ordersWithAds,
      add_to_cart: 1,
      acos: revenue > 0 ? (spent / revenue) * 100 : null,
      tacos: totalSalesRev > 0 ? (spent / totalSalesRev) * 100 : null,
    });

    const week1Slice: AdSpendWeeklyGrid = {
      ...row("SHOPEE", 200, 0, 0),
      week_start_date: "2026-11-09",
      days: [
        mkDay("2026-11-14", 999, 9999, 9999, 5, 5), // before range start (must be clipped)
        mkDay("2026-11-15", 100, 0, 0, 1, 0),       // Sunday inside range, order arrives Monday
      ],
    };

    const week2Slice: AdSpendWeeklyGrid = {
      ...row("SHOPEE", 150, 1000, 1000),
      week_start_date: "2026-11-16",
      days: [
        mkDay("2026-11-16", 50, 0, 1000, 0, 1),    // Monday inside range, invoice for Sunday's ad order
        mkDay("2026-11-17", 888, 8888, 8888, 4, 4), // after range end (must be clipped)
      ],
    };

    const consolidated = consolidateAdsRangeRows([week1Slice, week2Slice], "2026-11-15", "2026-11-16");
    expect(consolidated).toHaveLength(1);
    const merged = consolidated[0];
    expect(merged.days.map((d) => d.date)).toEqual(["2026-11-15", "2026-11-16"]);
    expect(merged.weekly_spent).toBe(150);
    expect(merged.weekly_budget).toBe(100);
    expect(merged.total_orders_with_ads).toBe(1);
    expect(merged.total_orders).toBe(1);
    expect(merged.weekly_total_sales_revenue).toBe(1000);
    expect(merged.weekly_revenue).toBe(1000);
    expect(merged.weekly_acos).toBe(15);
    expect(merged.weekly_tacos).toBe(15);
  });

  it("enumerates dates, weekdays, single-week checks, and Excel column letters for 31+ day exports", () => {
    expect(enumerateDatesInRange("2026-11-16", "2026-11-19")).toEqual([
      "2026-11-16",
      "2026-11-17",
      "2026-11-18",
      "2026-11-19",
    ]);
    expect(getWeekdayShort("2026-11-16")).toBe("Seg");
    expect(getWeekdayShort("2026-11-19")).toBe("Qui");
    expect(getWeekdayFull("2026-11-19")).toBe("Quinta-feira");
    expect(isSingleMonSunWeek("2026-11-16", "2026-11-22")).toBe(true);
    expect(isSingleMonSunWeek("2026-11-16", "2026-11-19")).toBe(false);
    expect(buildExcelColumnName(1)).toBe("A");
    expect(buildExcelColumnName(78)).toBe("BZ");
    expect(buildExcelColumnName(2 + 31 * 7)).toBe("HK");
  });
});

describe("ADS range summary", () => {
  const reference = new Date("2026-12-14T12:00:00");

  it("explicita a semana de destino quando o filtro é de um dia", () => {
    const summary = summarizeAdsRange({ start: "2026-12-10", end: "2026-12-10" }, reference);
    expect(summary.isWeek).toBe(false);
    expect(summary.isSingleDay).toBe(true);
    expect(summary.badgeLabel).toBe("1 dia");
    expect(summary.weekStart).toBe("2026-12-07");
    expect(summary.weekEnd).toBe("2026-12-13");
    expect(summary.weekLabel).toBe("07/12 – 13/12");
  });

  it("usa a semana que contém o fim do filtro de 30 dias", () => {
    const summary = summarizeAdsRange({ start: "2026-11-15", end: "2026-12-14" }, reference);
    expect(summary.isWeek).toBe(false);
    expect(summary.badgeLabel).toBe("30 dias");
    expect(summary.weekStart).toBe("2026-12-14");
    expect(summary.weekEnd).toBe("2026-12-20");
  });

  it("reconhece a semana atual e uma semana passada", () => {
    const current = summarizeAdsRange({ start: "2026-12-14", end: "2026-12-20" }, reference);
    expect(current.isWeek).toBe(true);
    expect(current.isCurrentWeek).toBe(true);
    expect(current.badgeLabel).toBe("Semana atual");

    const past = summarizeAdsRange({ start: "2026-12-07", end: "2026-12-13" }, reference);
    expect(past.isWeek).toBe(true);
    expect(past.isCurrentWeek).toBe(false);
    expect(past.badgeLabel).toBe("Semana");
  });
});
