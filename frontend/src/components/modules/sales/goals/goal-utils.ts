import {
    DEFAULT_MARKETPLACE_COMMISSION,
    estimateMarketplaceTargetPrice,
    resolveChannelConfig,
    type MarketplaceConfig,
} from "@/lib/marketplace-rules"

export interface GlobalConfigsShape {
    tax_percent: number
    commission_percent: number
    ads_percent: number
    logistics_fixed_per_order: number
    logistics_fixed_per_item: number
    freight_percent: number
}

export const marketplaces = [
    { id: 'mgl', name: 'MGL', displayName: 'Magalu', commission: DEFAULT_MARKETPLACE_COMMISSION.MAGALU, color: 'text-[#0086ff]', bgSelected: 'bg-[#0086ff]/10 border-[#0086ff]' },
    { id: 'amz', name: 'AMZN', displayName: 'Amazon', commission: DEFAULT_MARKETPLACE_COMMISSION.AMAZON, color: 'text-[#f5a623]', bgSelected: 'bg-[#f5a623]/10 border-[#f5a623]' },
    { id: 'ml',  name: 'MELI', displayName: 'Meli', commission: DEFAULT_MARKETPLACE_COMMISSION.ML, color: 'text-[#ffe600]', bgSelected: 'bg-[#ffe600]/10 border-[#ffe600]' },
    { id: 'sho', name: 'SHOP', displayName: 'Shopee', commission: DEFAULT_MARKETPLACE_COMMISSION.SHOPEE, color: 'text-[#ee4d2d]', bgSelected: 'bg-[#ee4d2d]/10 border-[#ee4d2d]' },
    { id: 'site', name: 'SITE', displayName: 'Site', commission: DEFAULT_MARKETPLACE_COMMISSION.SITE, color: 'text-[#10b981]', bgSelected: 'bg-[#10b981]/10 border-[#10b981]' },
    { id: 'tiktok', name: 'TIKTOK', displayName: 'TikTok', commission: DEFAULT_MARKETPLACE_COMMISSION.TIKTOK, color: 'text-zinc-900 dark:text-zinc-100', bgSelected: 'bg-zinc-500/10 border-zinc-500' },
]

export function calcMarketplacePrices(
    targetMargin: number,
    cost: number,
    taxCredit: number = 0,
    globalConfigs: GlobalConfigsShape,
    marketplaceConfigs: Record<string, MarketplaceConfig>,
    weightKg?: number | null
) {
    const targetMarginDec = targetMargin / 100
    const adsRate = (globalConfigs.ads_percent || 0) / 100
    const logistics = (globalConfigs.logistics_fixed_per_order || 0) + (globalConfigs.logistics_fixed_per_item || 0)
    const fixedUnitCosts = cost + logistics - taxCredit

    return marketplaces.map(mp => {
        const chCfg = resolveChannelConfig(mp.name, marketplaceConfigs, globalConfigs)

        const calculatedPrice = estimateMarketplaceTargetPrice({
            seedPrice: cost * 1.5,
            fixedUnitCosts,
            freightRate: chCfg.freightRate,
            taxRate: chCfg.taxRate,
            logisticsRate: 0,
            adsRate,
            targetMarginPct: targetMarginDec,
            marketplaceConfig: chCfg.config,
            fallbackCommissionPercent: mp.commission || chCfg.fallbackCommission,
            weightKg,
        })

        return { ...mp, price: calculatedPrice }
    })
}

export function distributeVolume(total: number, count: number): number[] {
    if (count <= 0) return []
    const base = Math.floor(total / count)
    const remainder = total % count
    return Array.from({ length: count }, (_, i) =>
        i === count - 1 ? base + remainder : base
    )
}

/** Soma volumes semanais aceitando valores ausentes ou inválidos como zero. */
export function sumWeeklyVolumes(volumes: readonly number[] | null | undefined): number {
    if (!volumes || volumes.length === 0) return 0
    return volumes.reduce((sum, value) => sum + (Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0), 0)
}

/**
 * Ajusta a distribuição semanal para que a soma feche com a meta mensal.
 *
 * - Semana sem valores ou zerada recebe a divisão uniforme.
 * - Quando a soma difere do total, o formato da distribuição é preservado por
 *   rateio proporcional com arredondamento de maior resto, sem sobras.
 * - O resultado é sempre inteiro, não negativo e com soma exata.
 */
export function reconcileWeeklyVolumes(
    total: number,
    weeklyVolumes: readonly number[] | null | undefined,
    count: number,
): number[] {
    const safeCount = Math.max(0, Math.trunc(count))
    if (safeCount === 0) return []

    const numericTotal = Number(total)
    const targetTotal = Math.max(0, Math.round(Number.isFinite(numericTotal) ? numericTotal : 0))
    const source = Array.from({ length: safeCount }, (_, index) => {
        const value = Number(weeklyVolumes?.[index])
        return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0
    })

    const sourceTotal = source.reduce((sum, value) => sum + value, 0)
    if (sourceTotal === targetTotal) return source
    if (sourceTotal === 0 || targetTotal === 0) {
        return targetTotal === 0 ? Array.from({ length: safeCount }, () => 0) : distributeVolume(targetTotal, safeCount)
    }

    const quotas = source.map((value) => (value * targetTotal) / sourceTotal)
    const reconciled = quotas.map((quota) => Math.floor(quota))
    let remaining = targetTotal - reconciled.reduce((sum, value) => sum + value, 0)

    const byLargestRemainder = quotas
        .map((quota, index) => ({ index, remainder: quota - Math.floor(quota) }))
        .sort((a, b) => b.remainder - a.remainder || a.index - b.index)

    for (let cursor = 0; cursor < byLargestRemainder.length && remaining > 0; cursor += 1) {
        reconciled[byLargestRemainder[cursor].index] += 1
        remaining -= 1
    }

    return reconciled
}

/**
 * Lê `weekly_config[].volume` persistido e reconcilia com a meta mensal.
 * Configurações antigas sem volume caem na divisão uniforme.
 */
export function weeklyVolumesFromConfig(
    monthlyTarget: number,
    weeklyConfig: readonly unknown[] | null | undefined,
    periodCount: number,
): number[] {
    const saved = (weeklyConfig ?? []).map((week) => {
        const value = Number((week as { volume?: unknown } | null | undefined)?.volume)
        return Number.isFinite(value) ? value : 0
    })
    return reconcileWeeklyVolumes(monthlyTarget, saved, periodCount)
}
