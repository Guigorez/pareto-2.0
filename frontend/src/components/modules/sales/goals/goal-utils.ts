import { estimateMarketplaceTargetPrice, type MarketplaceConfig } from "@/lib/marketplace-rules"

export interface GlobalConfigsShape {
    tax_percent: number
    commission_percent: number
    ads_percent: number
    logistics_fixed_per_order: number
    logistics_fixed_per_item: number
    freight_percent: number
}

export const marketplaces = [
    { id: 'mgl', name: 'MGL', displayName: 'Magalu', commission: 13, color: 'text-[#0086ff]', bgSelected: 'bg-[#0086ff]/10 border-[#0086ff]' },
    { id: 'amz', name: 'AMZN', displayName: 'Amazon', commission: 11, color: 'text-[#f5a623]', bgSelected: 'bg-[#f5a623]/10 border-[#f5a623]' },
    { id: 'ml',  name: 'MELI', displayName: 'Meli', commission: 16, color: 'text-[#ffe600]', bgSelected: 'bg-[#ffe600]/10 border-[#ffe600]' },
    { id: 'sho', name: 'SHOP', displayName: 'Shopee', commission: 20, color: 'text-[#ee4d2d]', bgSelected: 'bg-[#ee4d2d]/10 border-[#ee4d2d]' },
    { id: 'site', name: 'SITE', displayName: 'Site', commission: 5, color: 'text-[#10b981]', bgSelected: 'bg-[#10b981]/10 border-[#10b981]' },
    { id: 'tiktok', name: 'TIKTOK', displayName: 'TikTok', commission: 10, color: 'text-zinc-900 dark:text-zinc-100', bgSelected: 'bg-zinc-500/10 border-zinc-500' },
]

export function calcMarketplacePrices(
    targetMargin: number,
    cost: number,
    taxCredit: number = 0,
    globalConfigs: GlobalConfigsShape,
    marketplaceConfigs: Record<string, MarketplaceConfig>
) {
    const targetMarginDec = targetMargin / 100
    const taxRate = (globalConfigs.tax_percent || 0) / 100
    const adsRate = (globalConfigs.ads_percent || 0) / 100
    const logistics = (globalConfigs.logistics_fixed_per_order || 0) + (globalConfigs.logistics_fixed_per_item || 0)
    const fixedUnitCosts = cost + logistics - taxCredit

    const KEY_MAP: Record<string, string> = {
        'AMZN': 'AMAZON',
        'MELI': 'ML',
        'SHOP': 'SHOPEE',
        'Magalu': 'MAGALU',
        'SITE': 'SITE',
        'TIKTOK': 'TIKTOK',
    }

    return marketplaces.map(mp => {
        const configKey = KEY_MAP[mp.name] || mp.name
        const mkpConfig = marketplaceConfigs[configKey] || {}
        const freightRate = (mkpConfig.freight ?? globalConfigs.freight_percent ?? 0) / 100
        
        const calculatedPrice = estimateMarketplaceTargetPrice({
            seedPrice: cost * 1.5,
            fixedUnitCosts,
            freightRate,
            taxRate,
            logisticsRate: 0,
            adsRate,
            targetMarginPct: targetMarginDec,
            marketplaceConfig: mkpConfig,
            fallbackCommissionPercent: mp.commission || globalConfigs.commission_percent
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
