export interface MarketplaceCommissionRule {
  id: string
  minPrice: number | null
  maxPrice: number | null
  percent: number
  fixedFee: number
  pixSubsidyPercent: number
}

export interface MarketplaceConfig {
  commission?: number
  freight?: number
  erpSubsidy?: number
  multiplier?: number
  commissionRules?: MarketplaceCommissionRule[]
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
}: EstimateMarketplacePriceInput): number {
  let guess = seedPrice > 0 ? seedPrice : Math.max(fixedUnitCosts * 2, 1)

  for (let index = 0; index < 8; index += 1) {
    const resolved = resolveMarketplaceCommission(guess, marketplaceConfig, fallbackCommissionPercent)
    const totalVariableRates =
      resolved.commissionPercent / 100 +
      resolved.pixSubsidyPercent / 100 +
      freightRate +
      taxRate +
      logisticsRate +
      adsRate +
      targetMarginPct

    if (totalVariableRates >= 1) {
      return guess
    }

    const nextGuess = (fixedUnitCosts + resolved.fixedFee) / (1 - totalVariableRates)

    if (Math.abs(nextGuess - guess) < 0.01) {
      return nextGuess
    }

    guess = nextGuess
  }

  return guess
}
