export interface MarketplaceCommissionRule {
  id: string
  minPrice: number | null
  maxPrice: number | null
  percent: number
  fixedFee: number
  pixSubsidyPercent: number
  erpSubsidyPercent?: number | null
}

export interface MarketplaceFreightPriceTier {
  minPrice: number
  maxPrice: number | null
  label: string
}

export interface MarketplaceFreightWeightRow {
  minWeightKg: number
  values: number[]
}

export interface MarketplaceFreightRules {
  priceTiers: MarketplaceFreightPriceTier[]
  weightRows: MarketplaceFreightWeightRow[]
}

export interface MarketplaceConfig {
  commission?: number
  freight?: number
  difal?: number
  erpSubsidy?: number
  multiplier?: number
  commissionRules?: MarketplaceCommissionRule[]
  freightRules?: MarketplaceFreightRules | null
}

export const DEFAULT_ML_FREIGHT_RULES: MarketplaceFreightRules = {
  priceTiers: [
    { minPrice: 79, maxPrice: 99.99, label: "R$79-99,99" },
    { minPrice: 100, maxPrice: 119.99, label: "R$100-119,99" },
    { minPrice: 120, maxPrice: 149.99, label: "R$120-149,99" },
    { minPrice: 150, maxPrice: 199.99, label: "R$150-199,99" },
    { minPrice: 200, maxPrice: null, label: "R$200+" },
  ],
  weightRows: [
    { minWeightKg: 0, values: [12.35, 14.35, 16.45, 18.45, 20.95] },
    { minWeightKg: 0.3, values: [13.25, 15.45, 17.65, 19.85, 22.55] },
    { minWeightKg: 0.5, values: [13.85, 16.15, 18.45, 20.75, 23.65] },
    { minWeightKg: 1, values: [14.15, 16.45, 18.85, 21.15, 24.65] },
    { minWeightKg: 1.5, values: [14.45, 16.85, 19.25, 21.65, 24.65] },
    { minWeightKg: 2, values: [15.75, 18.35, 21.05, 23.65, 26.25] },
    { minWeightKg: 3, values: [17.05, 19.85, 22.65, 25.55, 28.35] },
    { minWeightKg: 4, values: [18.45, 21.55, 24.65, 27.75, 30.75] },
    { minWeightKg: 5, values: [25.45, 28.55, 32.65, 35.75, 39.75] },
    { minWeightKg: 6, values: [27.05, 31.05, 36.05, 40.05, 44.05] },
    { minWeightKg: 7, values: [28.85, 33.65, 38.45, 43.25, 48.05] },
    { minWeightKg: 8, values: [29.65, 34.55, 39.55, 44.45, 49.35] },
    { minWeightKg: 9, values: [41.25, 48.05, 54.95, 61.75, 68.65] },
    { minWeightKg: 11, values: [42.15, 49.25, 56.25, 63.25, 70.25] },
    { minWeightKg: 13, values: [45.05, 52.45, 59.95, 67.45, 74.95] },
    { minWeightKg: 15, values: [48.55, 56.05, 63.55, 70.75, 78.65] },
    { minWeightKg: 17, values: [54.75, 63.85, 72.95, 82.05, 91.15] },
    { minWeightKg: 20, values: [64.05, 75.05, 84.75, 95.35, 105.95] },
    { minWeightKg: 25, values: [65.95, 75.45, 85.55, 96.25, 106.95] },
    { minWeightKg: 30, values: [67.75, 78.95, 88.95, 99.15, 107.05] },
  ],
}

export const DEFAULT_TAX_PERCENT = 8.5
export const DEFAULT_STATE_PE_DIFAL = 5.0
export const DEFAULT_MARKETPLACE_DIFAL: Record<string, number> = {
  SHOPEE: 1.0,
  ML: 1.5,
}
export const DEFAULT_MARKETPLACE_COMMISSION: Record<string, number> = {
  ML: 16,
  SHOPEE: 18,
  AMAZON: 13,
  MAGALU: 13,
  SITE: 5,
  TIKTOK: 10,
}

export interface GlobalFinancialConfigsLike {
  tax_percent: number
  commission_percent: number
  freight_percent: number
  ads_percent?: number
  logistics_fixed_per_order?: number
  logistics_fixed_per_item?: number
}

export interface ResolvedChannelConfig {
  canonicalKey: string
  config?: MarketplaceConfig
  fallbackCommission: number
  freightPercent: number
  freightRate: number
  baseTaxPercent: number
  channelDifalPercent: number
  effectiveTaxPercent: number
  taxRate: number
}

export function normalizeMarketplaceKey(channel: string | undefined | null): string {
  if (!channel) return ""
  const upper = channel
    .trim()
    .toUpperCase()
    .replace(" ANIMO SHOP", "")
    .replace(" ANIMO FILIAL", "")
    .trim()

  if (
    upper === "ML" ||
    upper === "MELI" ||
    upper.startsWith("MERCADO LIVRE") ||
    upper.startsWith("MERCADOLIVRE") ||
    upper.startsWith("MERCADO_LIVRE") ||
    upper === "MERCADO"
  ) {
    return "ML"
  }
  if (upper === "SHOP" || upper === "SHO" || upper.startsWith("SHOPEE")) {
    return "SHOPEE"
  }
  if (upper === "AMZN" || upper === "AMZ" || upper.startsWith("AMAZON")) {
    return "AMAZON"
  }
  if (upper === "MGL" || upper.startsWith("MAGALU") || upper.startsWith("MAGAZINE")) {
    return "MAGALU"
  }
  if (upper === "SITE" || upper === "TRAY" || upper.startsWith("SITE ")) {
    return "SITE"
  }
  if (upper.startsWith("TIKTOK") || upper.startsWith("TIK TOK")) {
    return "TIKTOK"
  }
  return upper
}

export function resolveChannelDifalPercent(
  channel: string | undefined | null,
  marketplaceConfigs?: Record<string, MarketplaceConfig>
): number {
  const key = normalizeMarketplaceKey(channel)
  if (!key || key === "GERAL") return 0

  const cfg = marketplaceConfigs?.[key]
  if (cfg?.difal !== undefined && Number.isFinite(cfg.difal)) {
    return cfg.difal
  }
  return DEFAULT_MARKETPLACE_DIFAL[key] ?? 0
}

export function resolveEffectiveTaxPercent(
  taxPercent: number | undefined,
  channel: string | undefined | null,
  marketplaceConfigs?: Record<string, MarketplaceConfig>
): number {
  const baseTax =
    taxPercent !== undefined && Number.isFinite(taxPercent)
      ? taxPercent
      : DEFAULT_TAX_PERCENT
  return baseTax + resolveChannelDifalPercent(channel, marketplaceConfigs)
}

export interface ResolvedMarketplaceCommission {
  appliedRule: MarketplaceCommissionRule | null
  commissionPercent: number
  fixedFee: number
  pixSubsidyPercent: number
  commissionAmount: number
  pixSubsidyAmount: number
  totalFeeAmount: number
  effectiveRatePercent: number
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function toNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function parseMarketplaceCommissionRules(value?: string | null): MarketplaceCommissionRule[] {
  if (!value) return []

  try {
    const parsed = JSON.parse(value)
    if (!Array.isArray(parsed)) return []

    return parsed.map((rule, index) => ({
      id: String(rule?.id ?? `rule-${index}`),
      minPrice: toNullableNumber(rule?.minPrice),
      maxPrice: toNullableNumber(rule?.maxPrice),
      percent: toNumber(rule?.percent),
      fixedFee: toNumber(rule?.fixedFee),
      pixSubsidyPercent: toNumber(rule?.pixSubsidyPercent),
      erpSubsidyPercent: toNullableNumber(rule?.erpSubsidyPercent),
    }))
  } catch {
    return []
  }
}

export function serializeMarketplaceCommissionRules(rules: MarketplaceCommissionRule[]): string {
  return JSON.stringify(
    rules.map((rule) => ({
      id: rule.id,
      minPrice: rule.minPrice,
      maxPrice: rule.maxPrice,
      percent: rule.percent,
      fixedFee: rule.fixedFee,
      pixSubsidyPercent: rule.pixSubsidyPercent,
      ...(rule.erpSubsidyPercent !== null && rule.erpSubsidyPercent !== undefined
        ? { erpSubsidyPercent: rule.erpSubsidyPercent }
        : {}),
    }))
  )
}

export function findMarketplaceCommissionRule(
  price: number,
  rules?: MarketplaceCommissionRule[]
): MarketplaceCommissionRule | null {
  if (!rules?.length || !Number.isFinite(price)) return null

  return (
    rules.find((rule) => {
      const aboveMin = rule.minPrice === null || price >= rule.minPrice
      const belowMax = rule.maxPrice === null || price <= rule.maxPrice
      return aboveMin && belowMax
    }) ?? null
  )
}

export function resolveMarketplaceCommission(
  price: number,
  marketplaceConfig: MarketplaceConfig | undefined,
  fallbackCommissionPercent: number
): ResolvedMarketplaceCommission {
  const appliedRule = findMarketplaceCommissionRule(price, marketplaceConfig?.commissionRules)
  const commissionPercent = appliedRule?.percent ?? marketplaceConfig?.commission ?? fallbackCommissionPercent
  const fixedFee = appliedRule?.fixedFee ?? 0
  const pixSubsidyPercent = appliedRule?.pixSubsidyPercent ?? 0

  const commissionAmount = price * (commissionPercent / 100) + fixedFee
  const pixSubsidyAmount = price * (pixSubsidyPercent / 100)
  const totalFeeAmount = commissionAmount + pixSubsidyAmount
  const effectiveRatePercent = price > 0 ? (totalFeeAmount / price) * 100 : 0

  return {
    appliedRule,
    commissionPercent,
    fixedFee,
    pixSubsidyPercent,
    commissionAmount,
    pixSubsidyAmount,
    totalFeeAmount,
    effectiveRatePercent,
  }
}

export interface ResolvedMarketplaceFreight {
  amount: number
  effectivePercent: number
  isRuleApplied: boolean
  belowFreeShippingMinPrice: boolean
}

export function resolveBilledWeightKg(
  weightKg?: number | null,
  lengthCm?: number | null,
  widthCm?: number | null,
  heightCm?: number | null
): number | null {
  const physical = Number(weightKg) > 0 && Number.isFinite(Number(weightKg)) ? Number(weightKg) : 0
  const l = Number(lengthCm) > 0 && Number.isFinite(Number(lengthCm)) ? Number(lengthCm) : 0
  const w = Number(widthCm) > 0 && Number.isFinite(Number(widthCm)) ? Number(widthCm) : 0
  const h = Number(heightCm) > 0 && Number.isFinite(Number(heightCm)) ? Number(heightCm) : 0

  if (l > 0 && w > 0 && h > 0) {
    const cubic = (l * w * h) / 6000
    if (cubic >= 5) {
      return Number(Math.max(physical, cubic).toFixed(4))
    }
  }
  return physical > 0 ? physical : null
}

export function parseMarketplaceFreightRules(value?: string | null): MarketplaceFreightRules | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(value)
    if (!parsed || typeof parsed !== "object") return null
    const priceTiers = Array.isArray(parsed.priceTiers) ? parsed.priceTiers : []
    const weightRows = Array.isArray(parsed.weightRows) ? parsed.weightRows : []
    if (!priceTiers.length || !weightRows.length) return null
    return {
      priceTiers: priceTiers.map((t: Record<string, unknown>, idx: number) => ({
        minPrice: toNumber(t?.minPrice),
        maxPrice: toNullableNumber(t?.maxPrice),
        label: String(t?.label ?? `Faixa ${idx + 1}`),
      })),
      weightRows: weightRows.map((r: Record<string, unknown>) => ({
        minWeightKg: toNumber(r?.minWeightKg),
        values: Array.isArray(r?.values) ? r.values.map((v) => toNumber(v)) : [],
      })),
    }
  } catch {
    return null
  }
}

export function serializeMarketplaceFreightRules(rules: MarketplaceFreightRules): string {
  return JSON.stringify({
    priceTiers: rules.priceTiers.map((t) => ({
      minPrice: t.minPrice,
      maxPrice: t.maxPrice,
      label: t.label,
    })),
    weightRows: rules.weightRows.map((r) => ({
      minWeightKg: r.minWeightKg,
      values: r.values.map((v) => Number(Number(v || 0).toFixed(2))),
    })),
  })
}

export function resolveMarketplaceFreight(
  price: number,
  marketplaceConfig: MarketplaceConfig | undefined,
  fallbackFreightPercent: number,
  weightKg?: number | null
): ResolvedMarketplaceFreight {
  const rules = marketplaceConfig?.freightRules
  if (
    rules &&
    rules.priceTiers.length > 0 &&
    rules.weightRows.length > 0 &&
    weightKg !== null &&
    weightKg !== undefined &&
    weightKg > 0 &&
    price > 0
  ) {
    const tiers = [...rules.priceTiers].sort((a, b) => a.minPrice - b.minPrice)
    const rows = [...rules.weightRows].sort((a, b) => a.minWeightKg - b.minWeightKg)
    if (price < tiers[0].minPrice) {
      return {
        amount: 0,
        effectivePercent: 0,
        isRuleApplied: true,
        belowFreeShippingMinPrice: true,
      }
    }

    let tierIdx = 0
    for (let i = 0; i < tiers.length; i += 1) {
      if (price >= tiers[i].minPrice) {
        tierIdx = i
      } else {
        break
      }
    }

    let matchedRow = rows[0]
    for (let i = 0; i < rows.length; i += 1) {
      if (weightKg >= rows[i].minWeightKg) {
        matchedRow = rows[i]
      } else {
        break
      }
    }

    const amount = toNumber(matchedRow?.values?.[tierIdx], 0)
    return {
      amount,
      effectivePercent: price > 0 ? (amount / price) * 100 : 0,
      isRuleApplied: true,
      belowFreeShippingMinPrice: false,
    }
  }

  const pct = marketplaceConfig?.freight ?? fallbackFreightPercent
  const amount = price > 0 ? price * (pct / 100) : 0
  return {
    amount,
    effectivePercent: pct,
    isRuleApplied: false,
    belowFreeShippingMinPrice: false,
  }
}

interface EstimateMarketplacePriceInput {
  seedPrice: number
  fixedUnitCosts: number
  freightRate: number
  taxRate: number
  logisticsRate: number
  adsRate: number
  targetMarginPct: number
  marketplaceConfig?: MarketplaceConfig
  fallbackCommissionPercent: number
  weightKg?: number | null
}

export function estimateMarketplaceTargetPrice({
  seedPrice,
  fixedUnitCosts,
  freightRate,
  taxRate,
  logisticsRate,
  adsRate,
  targetMarginPct,
  marketplaceConfig,
  fallbackCommissionPercent,
  weightKg,
}: EstimateMarketplacePriceInput): number {
  let guess = seedPrice > 0 ? seedPrice : Math.max(fixedUnitCosts * 2, 1)

  for (let index = 0; index < 16; index += 1) {
    const resolved = resolveMarketplaceCommission(guess, marketplaceConfig, fallbackCommissionPercent)
    const resolvedFreight = resolveMarketplaceFreight(
      guess,
      marketplaceConfig,
      freightRate * 100,
      weightKg
    )
    const effectiveFreightRate = resolvedFreight.isRuleApplied ? 0 : freightRate
    const fixedFreight = resolvedFreight.isRuleApplied ? resolvedFreight.amount : 0

    const totalVariableRates =
      resolved.commissionPercent / 100 +
      resolved.pixSubsidyPercent / 100 +
      effectiveFreightRate +
      taxRate +
      logisticsRate +
      adsRate +
      targetMarginPct

    if (totalVariableRates >= 1) {
      return guess
    }

    const nextGuess = (fixedUnitCosts + resolved.fixedFee + fixedFreight) / (1 - totalVariableRates)

    if (Math.abs(nextGuess - guess) < 0.01) {
      return nextGuess
    }

    guess = nextGuess
  }

  return guess
}

export function resolveChannelConfig(
  channel: string,
  marketplaceConfigs: Record<string, MarketplaceConfig> | undefined,
  globalConfigs: GlobalFinancialConfigsLike
): ResolvedChannelConfig {
  const canonicalKey = normalizeMarketplaceKey(channel)
  let config = marketplaceConfigs?.[canonicalKey]
  if (!config && marketplaceConfigs) {
    const matchedKey = Object.keys(marketplaceConfigs).find(
      (k) => normalizeMarketplaceKey(k) === canonicalKey
    )
    if (matchedKey) {
      config = marketplaceConfigs[matchedKey]
    }
  }

  let fallbackCommission = globalConfigs.commission_percent || 0
  if (config?.commission !== undefined) {
    fallbackCommission = config.commission
  } else if (canonicalKey && canonicalKey !== "GERAL" && DEFAULT_MARKETPLACE_COMMISSION[canonicalKey] !== undefined) {
    fallbackCommission = DEFAULT_MARKETPLACE_COMMISSION[canonicalKey]
  }

  const freightPercent = config?.freight ?? (globalConfigs.freight_percent || 0)
  const freightRate = freightPercent / 100
  const baseTaxPercent = globalConfigs.tax_percent ?? DEFAULT_TAX_PERCENT
  const channelDifalPercent = resolveChannelDifalPercent(canonicalKey, marketplaceConfigs)
  const effectiveTaxPercent = resolveEffectiveTaxPercent(baseTaxPercent, canonicalKey, marketplaceConfigs)
  const taxRate = effectiveTaxPercent / 100

  return {
    canonicalKey,
    config,
    fallbackCommission,
    freightPercent,
    freightRate,
    baseTaxPercent,
    channelDifalPercent,
    effectiveTaxPercent,
    taxRate,
  }
}

export interface ChannelSimulationInput {
  price: number
  volume?: number
  cmv: number
  channel: string
  marketplaceConfigs?: Record<string, MarketplaceConfig>
  globalConfigs: GlobalFinancialConfigsLike
  taxCreditPerUnit?: number
  weightKg?: number | null
  adsTotal?: number
  adsRatePercent?: number
  otherCostsTotal?: number
  customFreightPerUnit?: number | null
  logisticsPerUnit?: number
}

export interface ChannelSimulationResult {
  volume: number
  activePrice: number
  grossRevenue: number
  annualRevenue: number
  totalCmv: number
  commissionCost: number
  freightCost: number
  logisticsCost: number
  taxCost: number
  adsCost: number
  otherCostTotal: number
  totalTaxCredit: number
  totalCosts: number
  netProfit: number
  marginPct: number
  breakEven: number
  revenuePerUnit: number
  costPerUnit: number
  profitPerUnit: number
  resolvedComm: ResolvedMarketplaceCommission
  resolvedFreight: ResolvedMarketplaceFreight
  channelConfig: ResolvedChannelConfig
}

export function simulateChannelEconomics({
  price,
  volume = 1,
  cmv,
  channel,
  marketplaceConfigs,
  globalConfigs,
  taxCreditPerUnit = 0,
  weightKg,
  adsTotal = 0,
  adsRatePercent,
  otherCostsTotal = 0,
  customFreightPerUnit = null,
  logisticsPerUnit,
}: ChannelSimulationInput): ChannelSimulationResult {
  const channelConfig = resolveChannelConfig(channel, marketplaceConfigs, globalConfigs)
  const grossRevenue = volume * price
  const annualRevenue = grossRevenue * 12

  const resolvedComm = resolveMarketplaceCommission(
    price,
    channelConfig.config,
    channelConfig.fallbackCommission
  )
  const resolvedFreight = resolveMarketplaceFreight(
    price,
    channelConfig.config,
    channelConfig.freightPercent,
    weightKg
  )

  const unitLogistics =
    logisticsPerUnit !== undefined
      ? logisticsPerUnit
      : (globalConfigs.logistics_fixed_per_order || 0) + (globalConfigs.logistics_fixed_per_item || 0)

  const totalCmv = cmv * volume
  const commissionCost = resolvedComm.totalFeeAmount * volume
  const freightCost =
    customFreightPerUnit !== null && customFreightPerUnit !== undefined
      ? customFreightPerUnit * volume
      : resolvedFreight.amount * volume
  const logisticsCost = volume * unitLogistics
  const taxCost = grossRevenue * channelConfig.taxRate
  const adsCost = adsRatePercent !== undefined ? grossRevenue * (adsRatePercent / 100) : adsTotal
  const otherCostTotal = otherCostsTotal
  const totalTaxCredit = taxCreditPerUnit * volume

  const totalCosts =
    totalCmv + commissionCost + freightCost + logisticsCost + taxCost + adsCost + otherCostTotal
  const netProfit = grossRevenue - totalCosts + totalTaxCredit
  const marginPct = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0
  const breakEven = price > 0 ? Math.ceil((totalCosts - totalTaxCredit) / price) : 0

  const revenuePerUnit = price
  const costPerUnit = volume > 0 ? totalCosts / volume : 0
  const profitPerUnit = revenuePerUnit - costPerUnit + taxCreditPerUnit

  return {
    volume,
    activePrice: price,
    grossRevenue,
    annualRevenue,
    totalCmv,
    commissionCost,
    freightCost,
    logisticsCost,
    taxCost,
    adsCost,
    otherCostTotal,
    totalTaxCredit,
    totalCosts,
    netProfit,
    marginPct,
    breakEven,
    revenuePerUnit,
    costPerUnit,
    profitPerUnit,
    resolvedComm,
    resolvedFreight,
    channelConfig,
  }
}
