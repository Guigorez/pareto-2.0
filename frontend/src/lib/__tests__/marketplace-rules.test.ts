import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_MARKETPLACE_DIFAL,
  DEFAULT_ML_FREIGHT_RULES,
  DEFAULT_STATE_PE_DIFAL,
  DEFAULT_TAX_PERCENT,
  estimateMarketplaceTargetPrice,
  normalizeMarketplaceKey,
  parseMarketplaceCommissionRules,
  resolveBilledWeightKg,
  resolveChannelConfig,
  resolveChannelDifalPercent,
  resolveEffectiveTaxPercent,
  resolveMarketplaceFreight,
  serializeMarketplaceCommissionRules,
  simulateChannelEconomics,
} from "../marketplace-rules";
import { calcMarketplacePrices, type GlobalConfigsShape } from "@/components/modules/sales/goals/goal-utils";

describe("marketplace-rules tax & DIFAL defaults", () => {
  it("normalizes channel keys across ERP/Luneta aliases", () => {
    expect(normalizeMarketplaceKey("MERCADO LIVRE")).toBe("ML");
    expect(normalizeMarketplaceKey("MELI")).toBe("ML");
    expect(normalizeMarketplaceKey("SHOPEE ANIMO SHOP")).toBe("SHOPEE");
    expect(normalizeMarketplaceKey("SHOP")).toBe("SHOPEE");
    expect(normalizeMarketplaceKey("MGL")).toBe("MAGALU");
    expect(normalizeMarketplaceKey("AMZN")).toBe("AMAZON");
  });

  it("applies 8.50% general + 1.00% Shopee + 1.50% ML DIFAL by default", () => {
    expect(DEFAULT_TAX_PERCENT).toBe(8.5);
    expect(DEFAULT_STATE_PE_DIFAL).toBe(5.0);
    expect(DEFAULT_MARKETPLACE_DIFAL).toEqual({ SHOPEE: 1.0, ML: 1.5 });

    expect(resolveChannelDifalPercent("SHOPEE")).toBe(1.0);
    expect(resolveChannelDifalPercent("ML")).toBe(1.5);
    expect(resolveChannelDifalPercent("MAGALU")).toBe(0);
    expect(resolveChannelDifalPercent("GERAL")).toBe(0);

    expect(resolveEffectiveTaxPercent(undefined, "SHOPEE")).toBeCloseTo(9.5);
    expect(resolveEffectiveTaxPercent(undefined, "ML")).toBeCloseTo(10.0);
    expect(resolveEffectiveTaxPercent(undefined, "MAGALU")).toBeCloseTo(8.5);
    expect(resolveEffectiveTaxPercent(undefined, "GERAL")).toBeCloseTo(8.5);
  });

  it("respects custom marketplace difal overrides", () => {
    const custom = {
      SHOPEE: { difal: 2.0 },
      ML: { difal: 0 },
    };
    expect(resolveEffectiveTaxPercent(8.5, "SHOPEE", custom)).toBeCloseTo(10.5);
    expect(resolveEffectiveTaxPercent(8.5, "ML", custom)).toBeCloseTo(8.5);
  });

  it("calcMarketplacePrices uses per-channel DIFAL for Luneta pricing", () => {
    const globalConfigs: GlobalConfigsShape = {
      tax_percent: 8.5,
      commission_percent: 0,
      ads_percent: 0,
      logistics_fixed_per_order: 0,
      logistics_fixed_per_item: 0,
      freight_percent: 0,
    };
    const mkpConfigs = {
      SHOPEE: { commission: 20, freight: 0, difal: 1.0 },
      ML: { commission: 16, freight: 0, difal: 1.5 },
      MAGALU: { commission: 13, freight: 0, difal: 0 },
    };

    const prices = calcMarketplacePrices(20, 40, 0, globalConfigs, mkpConfigs);
    const shopee = prices.find((p) => p.id === "sho")!;
    const ml = prices.find((p) => p.id === "ml")!;
    const magalu = prices.find((p) => p.id === "mgl")!;

    // Shopee: 40 / (1 - (0.20 + 0.095 + 0.20)) = 40 / 0.505
    expect(shopee.price).toBeCloseTo(40 / 0.505, 1);
    // ML: 40 / (1 - (0.16 + 0.10 + 0.20)) = 40 / 0.54
    expect(ml.price).toBeCloseTo(40 / 0.54, 1);
    // Magalu: 40 / (1 - (0.13 + 0.085 + 0.20)) = 40 / 0.585
    expect(magalu.price).toBeCloseTo(40 / 0.585, 1);
  });

  it("resolves ML billed weight with >= 5kg cubic threshold", () => {
    // 33*10*33 / 6000 = 1.815 kg (< 5 kg) => physical weight wins
    expect(resolveBilledWeightKg(1.5, 33, 10, 33)).toBe(1.5);
    // 60*27*60 / 6000 = 16.2 kg (>= 5 kg) => max(physical, cubic)
    expect(resolveBilledWeightKg(1.1, 60, 27, 60)).toBeCloseTo(16.2, 2);
    // Missing weight and dimensions => null
    expect(resolveBilledWeightKg(null, null, null, null)).toBeNull();
  });

  it("calculates ML freight by weight × price tier, exempt below R$79, and falls back when weight missing", () => {
    const mlCfg = {
      commission: 16,
      freight: 15.5,
      difal: 1.5,
      freightRules: DEFAULT_ML_FREIGHT_RULES,
    };

    // Under R$ 79 -> R$ 0.00
    const under79 = resolveMarketplaceFreight(75, mlCfg, 15.5, 1.5);
    expect(under79.isRuleApplied).toBe(true);
    expect(under79.belowFreeShippingMinPrice).toBe(true);
    expect(under79.amount).toBe(0);

    // 1.5 kg at R$ 110 (tier 100-119.99) -> R$ 16.85
    const tier100 = resolveMarketplaceFreight(110, mlCfg, 15.5, 1.5);
    expect(tier100.isRuleApplied).toBe(true);
    expect(tier100.amount).toBeCloseTo(16.85, 2);

    // 2.1 kg at R$ 220 (tier 200+, weight row 2) -> R$ 26.25
    const tier200 = resolveMarketplaceFreight(220, mlCfg, 15.5, 2.1);
    expect(tier200.isRuleApplied).toBe(true);
    expect(tier200.amount).toBeCloseTo(26.25, 2);

    // Missing weight -> falls back to 15.5%
    const fallback = resolveMarketplaceFreight(100, mlCfg, 15.5, null);
    expect(fallback.isRuleApplied).toBe(false);
    expect(fallback.amount).toBeCloseTo(15.5, 2);
  });

  it("solves ML target price using fixed weight freight instead of % fallback", () => {
    const mlCfg = {
      commission: 16,
      freight: 15.5,
      difal: 1.5,
      freightRules: DEFAULT_ML_FREIGHT_RULES,
    };
    // Fixed cost = 50, tax = 10%, comm = 16%, targetMargin = 20% -> variable = 46% -> denom = 0.54
    // With weight 1.5 kg in tier R$120-149.99 (19.25): (50 + 19.25) / 0.54 = 128.24 (stays in R$120-149.99!)
    const price = estimateMarketplaceTargetPrice({
      seedPrice: 110,
      fixedUnitCosts: 50,
      freightRate: 0.155,
      taxRate: 0.1,
      logisticsRate: 0,
      adsRate: 0,
      targetMarginPct: 0.2,
      marketplaceConfig: mlCfg,
      fallbackCommissionPercent: 16,
      weightKg: 1.5,
    });
    expect(price).toBeCloseTo((50 + 19.25) / 0.54, 1);
  });
});

interface GoldenEconomicsCase {
  name: string;
  channel: string;
  unit_price: number;
  volume: number;
  cmv: number;
  tax_credit_per_unit?: number;
  weight_kg?: number;
  physical_weight_kg?: number;
  length_cm?: number;
  width_cm?: number;
  height_cm?: number;
  use_default_ml_freight_rules?: boolean;
  global_configs: GlobalConfigsShape;
  marketplace_config: {
    commission?: number;
    freight?: number;
    difal?: number;
    commissionRules?: Array<{
      id: string;
      minPrice: number | null;
      maxPrice: number | null;
      percent: number;
      fixedFee: number;
      pixSubsidyPercent: number;
    }>;
  };
  expected: {
    commission: number;
    freight: number;
    taxes: number;
    net_profit: number;
    margin_pct: number;
  };
}

interface GoldenTargetPriceCase {
  name: string;
  channel: string;
  seed_price: number;
  cmv: number;
  tax_credit_per_unit?: number;
  target_margin_pct: number;
  weight_kg?: number;
  use_default_ml_freight_rules?: boolean;
  global_configs: GlobalConfigsShape;
  marketplace_config: GoldenEconomicsCase["marketplace_config"];
  expected_target_price: number;
}

describe("golden parity contract with backend margin_engine", () => {
  const fixturePath = resolve(__dirname, "../../../../docs/contracts/margin_parity_golden.json");
  const golden = JSON.parse(readFileSync(fixturePath, "utf-8")) as {
    economics_cases: GoldenEconomicsCase[];
    target_price_cases: GoldenTargetPriceCase[];
  };

  it("matches every backend economics golden case identically", () => {
    for (const c of golden.economics_cases) {
      const cfgKey = normalizeMarketplaceKey(c.channel);
      const mkpConfigs = {
        [cfgKey]: {
          ...c.marketplace_config,
          ...(c.use_default_ml_freight_rules ? { freightRules: DEFAULT_ML_FREIGHT_RULES } : {}),
        },
      };
      const weightKg =
        c.physical_weight_kg !== undefined
          ? resolveBilledWeightKg(c.physical_weight_kg, c.length_cm, c.width_cm, c.height_cm)
          : c.weight_kg ?? null;

      const res = simulateChannelEconomics({
        price: c.unit_price,
        volume: c.volume,
        cmv: c.cmv,
        channel: c.channel,
        marketplaceConfigs: mkpConfigs,
        globalConfigs: c.global_configs,
        taxCreditPerUnit: c.tax_credit_per_unit ?? 0,
        weightKg,
      });

      expect(res.commissionCost, c.name).toBeCloseTo(c.expected.commission, 2);
      expect(res.freightCost, c.name).toBeCloseTo(c.expected.freight, 2);
      expect(res.taxCost, c.name).toBeCloseTo(c.expected.taxes, 2);
      expect(res.netProfit, c.name).toBeCloseTo(c.expected.net_profit, 2);
      expect(res.marginPct, c.name).toBeCloseTo(c.expected.margin_pct, 2);
    }
  });

  it("matches every backend target price golden case identically", () => {
    for (const tc of golden.target_price_cases) {
      const cfgKey = normalizeMarketplaceKey(tc.channel);
      const mkpConfigs = {
        [cfgKey]: {
          ...tc.marketplace_config,
          ...(tc.use_default_ml_freight_rules ? { freightRules: DEFAULT_ML_FREIGHT_RULES } : {}),
        },
      };
      const chCfg = resolveChannelConfig(tc.channel, mkpConfigs, tc.global_configs);
      const targetPrice = estimateMarketplaceTargetPrice({
        seedPrice: tc.seed_price,
        fixedUnitCosts: tc.cmv - (tc.tax_credit_per_unit ?? 0),
        freightRate: chCfg.freightRate,
        taxRate: chCfg.taxRate,
        logisticsRate: 0,
        adsRate: 0,
        targetMarginPct: tc.target_margin_pct / 100,
        marketplaceConfig: chCfg.config,
        fallbackCommissionPercent: chCfg.fallbackCommission,
        weightKg: tc.weight_kg ?? null,
      });

      expect(targetPrice, tc.name).toBeCloseTo(tc.expected_target_price, 2);
    }
  });

  it("parses and serializes optional per-bracket erpSubsidyPercent cleanly", () => {
    const raw = JSON.stringify([
      { id: "r1", minPrice: 0, maxPrice: 79.99, percent: 20, fixedFee: 4.5, pixSubsidyPercent: 0, erpSubsidyPercent: 0.82 },
      { id: "r2", minPrice: 80, maxPrice: 99.99, percent: 14, fixedFee: 16, pixSubsidyPercent: 0, erpSubsidyPercent: 0 },
      { id: "r3", minPrice: 100, maxPrice: null, percent: 14, fixedFee: 20, pixSubsidyPercent: 0 },
    ]);

    const parsed = parseMarketplaceCommissionRules(raw);
    expect(parsed).toHaveLength(3);
    expect(parsed[0].erpSubsidyPercent).toBe(0.82);
    expect(parsed[1].erpSubsidyPercent).toBe(0);
    expect(parsed[2].erpSubsidyPercent).toBeNull();

    const reserialized = JSON.parse(serializeMarketplaceCommissionRules(parsed));
    expect(reserialized[0].erpSubsidyPercent).toBe(0.82);
    expect(reserialized[1].erpSubsidyPercent).toBe(0);
    expect("erpSubsidyPercent" in reserialized[2]).toBe(false);
  });
});
