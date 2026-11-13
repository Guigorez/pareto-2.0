import { describe, expect, it } from "vitest";
import type { AdSpendWeeklyGrid } from "@/hooks/use-ads";
import { getAcosDisplay, getRowId, groupAdsProducts } from "../ads-utils";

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
});
