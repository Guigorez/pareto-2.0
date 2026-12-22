import { describe, expect, it } from "vitest";
import type { AdSpendDailyGrid, AdSpendWeeklyGrid } from "@/hooks/use-ads";
import { aggregateAdStats, consolidateCampaignRows } from "../central-ads.types";

const RANGE = { start: "2026-01-05", end: "2026-01-05" };

function makeDay(overrides: Partial<AdSpendDailyGrid> = {}): AdSpendDailyGrid {
  return {
    date: "2026-01-05",
    budget: 0,
    spent: 0,
    orders_with_ads: 0,
    total_orders: 0,
    impressions: 0,
    clicks: 0,
    revenue: 0,
    items_sold: 0,
    add_to_cart: 0,
    ...overrides,
  };
}

function makeRow(overrides: Partial<AdSpendWeeklyGrid> = {}): AdSpendWeeklyGrid {
  return {
    member_skus: ["SKU-1"],
    product_sku: "SKU-1",
    product_name: "Produto Teste",
    channel: "SHOPEE",
    marketplace: "SHOPEE",
    week_start_date: "2026-01-05",
    weekly_budget: 0,
    weekly_spent: 0,
    weekly_impressions: 0,
    weekly_clicks: 0,
    weekly_revenue: 0,
    weekly_items_sold: 0,
    total_orders_with_ads: 0,
    total_orders: 0,
    days: [],
    ...overrides,
  };
}

describe("central-ads.types · ACOS e TACOS", () => {
  it("calcula TACOS menor que ACOS quando há venda orgânica no total de vendas", () => {
    const [campaign] = consolidateCampaignRows(
      [
        makeRow({
          days: [
            makeDay({
              spent: 100,
              revenue: 500,
              total_sales_revenue: 1000,
              orders_with_ads: 10,
              total_orders: 20,
            }),
          ],
        }),
      ],
      RANGE,
    );

    expect(campaign.spend).toBe(100);
    expect(campaign.revenue).toBe(500);
    expect(campaign.acos).toBeCloseTo(20);
    expect(campaign.tacos).toBeCloseTo(10);
    expect(campaign.tacos!).toBeLessThan(campaign.acos!);
  });

  it("retorna ACOS nulo e TACOS preenchido quando não há receita de anúncios mas há vendas totais", () => {
    const [campaign] = consolidateCampaignRows(
      [
        makeRow({
          days: [
            makeDay({
              spent: 50,
              revenue: 0,
              total_sales_revenue: 500,
            }),
          ],
        }),
      ],
      RANGE,
    );

    expect(campaign.revenue).toBe(0);
    expect(campaign.acos).toBeNull();
    expect(campaign.tacos).toBeCloseTo(10);
  });

  it("não duplica total_sales_revenue quando duas linhas caem no mesmo dia e campanha", () => {
    const [campaign] = consolidateCampaignRows(
      [
        makeRow({
          days: [
            makeDay({
              spent: 50,
              revenue: 200,
              total_sales_revenue: 1000,
            }),
          ],
        }),
        makeRow({
          days: [
            makeDay({
              spent: 50,
              revenue: 200,
              total_sales_revenue: 1000,
            }),
          ],
        }),
      ],
      RANGE,
    );

    expect(campaign.spend).toBe(100);
    expect(campaign.revenue).toBe(400);
    expect(campaign.days[0].total_sales_revenue).toBe(1000);
    expect(campaign.tacos).toBeCloseTo(10);
  });

  it("agrega TACOS usando o faturamento filtrado do canal selecionado", () => {
    const campaigns = consolidateCampaignRows(
      [
        makeRow({
          channel: "SHOPEE",
          marketplace: "SHOPEE",
          days: [
            makeDay({
              spent: 100,
              revenue: 400,
              total_sales_revenue: 1000,
            }),
          ],
        }),
        makeRow({
          product_sku: "SKU-2",
          member_skus: ["SKU-2"],
          product_name: "Outro Produto",
          channel: "MERCADO LIVRE",
          marketplace: "MERCADO LIVRE",
          days: [
            makeDay({
              spent: 50,
              revenue: 200,
              total_sales_revenue: 500,
            }),
          ],
        }),
      ],
      RANGE,
    );

    const shopeeCampaigns = campaigns.filter((campaign) => campaign.channelId === "SHOPEE");
    const stats = aggregateAdStats(shopeeCampaigns, 1000, 20);

    expect(stats.spend).toBe(100);
    expect(stats.adsRevenue).toBe(400);
    expect(stats.salesRevenue).toBe(1000);
    expect(stats.acos).toBeCloseTo(25);
    expect(stats.tacos).toBeCloseTo(10);
  });
});
