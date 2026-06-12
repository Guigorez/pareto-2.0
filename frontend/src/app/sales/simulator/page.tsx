'use client'
 
import { useState, useMemo, useEffect } from "react"

import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import {
    AlertTriangle,
    TrendingUp,
    LineChart,
    ShoppingCart,
    ArrowUpRight,
    Store,
    ShoppingBag,
    Calculator,
    ChevronDown
} from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { cn } from "@/lib/utils"
import { estimateMarketplaceTargetPrice, resolveMarketplaceCommission } from "@/lib/marketplace-rules"

export default function SimulatorPage() {
    const [price, setPrice] = useState(100.00)
    const [volume, setVolume] = useState(100)
    const [cmv, setCmv] = useState(45.00)
    const [productName, setProductName] = useState("Produto Genérico")
    const [otherCosts, setOtherCosts] = useState(0)

    const configs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()
    const [adsValue, setAdsValue] = useState(0)
    const [expandedMkt, setExpandedMkt] = useState<number | null>(null)
    const [suggestionMode, setSuggestionMode] = useState<'compare' | 'suggest'>('suggest')

    // Sync adsValue with config if available and not yet set
    useEffect(() => {
        if (configs.ads_percent !== 0 && adsValue === 0) {
            setAdsValue(price * configs.ads_percent)
        }
    }, [configs.ads_percent, price, adsValue])

    // --- Mock Data: Context (Left Column) ---
    // In a generic simulator, these could also be editable, but we'll leave them as placeholders for the clone
    // --- DRE Logic (Right Column) ---
    const financial = useMemo(() => {
        const taxPct = configs.tax_percent / 100
        const commissionPct = configs.commission_percent / 100
        const freightPct = configs.freight_percent / 100
        const logisticsVal = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)
        
        // Unit values
        const unitTax = price * taxPct
        const unitCommission = price * commissionPct
        const unitFreight = price * freightPct
        
        // Total values
        const totalRevenue = price * volume
        const totalCmv = cmv * volume
        const totalTax = unitTax * volume
        const totalCommission = unitCommission * volume
        const totalFreight = unitFreight * volume
        const totalLogistics = logisticsVal * volume
        const totalAds = adsValue // adsValue is already Total
        const totalOther = otherCosts // otherCosts is already Total

        const totalCosts = totalCmv + totalTax + totalCommission + totalFreight + totalLogistics + totalAds + totalOther
        const totalProfit = totalRevenue - totalCosts
        const marginPct = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0

        return {
            totalRevenue,
            totalCmv,
            totalTax,
            totalCommission,
            totalFreight,
            totalLogistics,
            totalAds,
            totalOther,
            totalProfit,
            marginPct,
            // Unit values for reference if needed
            unitProfit: volume > 0 ? totalProfit / volume : 0
        }
    }, [price, volume, cmv, configs, adsValue, otherCosts])

    const isProfitable = financial.totalProfit > 0

    return (
        <div className="max-w-6xl mx-auto py-8 px-4 space-y-6">
            <div className="flex items-center gap-3 mb-8">
                <div className="h-12 w-12 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/20 text-white">
                    <Calculator className="w-6 h-6" />
                </div>
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                        Simulador de Metas & DRE
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        Faça simulações independentes de margem, preço e volume.
                    </p>
                </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
                <div className="grid grid-cols-12 items-stretch">

                    {/* --- LEFT COLUMN (CONTEXT & INPUTS) --- */}
                    <div className="col-span-12 md:col-span-5 bg-slate-50/80 border-r border-slate-200 p-6 lg:p-8 flex flex-col gap-6">

                        <div>
                            <Label className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-2 block">Parâmetros da Simulação</Label>
                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label>Nome do Produto / Cenário</Label>
                                    <Input
                                        value={productName}
                                        onChange={(e) => setProductName(e.target.value)}
                                        className="bg-white"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label>Volume Estimado (un)</Label>
                                        <Input
                                            type="number"
                                            value={volume}
                                            onChange={(e) => setVolume(Number(e.target.value))}
                                            className="bg-white"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Custo do Produto (CMV)</Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-2.5 text-slate-500 text-xs">R$</span>
                                            <Input
                                                type="number"
                                                step="0.10"
                                                value={cmv}
                                                onChange={(e) => setCmv(Number(e.target.value))}
                                                className="pl-9 bg-white"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label>Investimento ADS (Total)</Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-2.5 text-slate-500 text-xs">R$</span>
                                            <Input
                                                type="number"
                                                step="0.10"
                                                value={adsValue}
                                                onChange={(e) => setAdsValue(Number(e.target.value))}
                                                className="pl-9 bg-white"
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Outros Custos (Total)</Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-2.5 text-slate-500 text-xs">R$</span>
                                            <Input
                                                type="number"
                                                step="0.10"
                                                value={otherCosts}
                                                onChange={(e) => setOtherCosts(Number(e.target.value))}
                                                className="pl-9 bg-white"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Marketplace Suggestions */}
                        <div className="space-y-3 mt-auto">
                            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <Store className="w-3 h-3" />
                                Sugestão Marketplaces
                            </h4>
                                <div className="flex bg-slate-100 p-1 rounded-md mb-2">
                                    <button
                                        onClick={() => setSuggestionMode('suggest')}
                                        className={cn(
                                            "flex-1 text-[10px] font-bold uppercase tracking-wider py-1.5 rounded-sm transition-all",
                                            suggestionMode === 'suggest' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                                        )}
                                    >
                                        Manter Margem
                                    </button>
                                    <button
                                        onClick={() => setSuggestionMode('compare')}
                                        className={cn(
                                            "flex-1 text-[10px] font-bold uppercase tracking-wider py-1.5 rounded-sm transition-all",
                                            suggestionMode === 'compare' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                                        )}
                                    >
                                        Comparar
                                    </button>
                                </div>
                            <div className="bg-white rounded-lg border border-slate-100 shadow-sm overflow-hidden">
                                {[
                                    { name: 'Shopee', multiplier: 1.18, icon: ShoppingBag, color: 'text-orange-500', key: 'SHOPEE' },
                                    { name: 'Mercado Livre', multiplier: 1.16, icon: ShoppingCart, color: 'text-yellow-500', key: 'ML' },
                                    { name: 'Magalu', multiplier: 1.15, icon: ShoppingCart, color: 'text-blue-600', key: 'MAGALU' },
                                    { name: 'Amazon', multiplier: 1.12, icon: Store, color: 'text-slate-700', key: 'AMAZON' },
                                ].map((mkt, idx) => {
                                    // Get marketplace specific rates if available
                                    const mktConfig = marketplaceConfigs[mkt.key] || {}
                                        const resolvedCommission = resolveMarketplaceCommission(
                                            price,
                                            mktConfig,
                                            configs.commission_percent
                                        )
                                        const mktCommissionRate = resolvedCommission.commissionPercent / 100
                                        const mktFreightRate = (mktConfig.freight ?? configs.freight_percent) / 100
                                        const taxRate = configs.tax_percent / 100
                                        const mktPixRate = resolvedCommission.pixSubsidyPercent / 100
                                        const unitLogistics = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)

                                        const unitAds = volume > 0 ? adsValue / volume : 0
                                        const unitOther = volume > 0 ? otherCosts / volume : 0
                                        const fixedUnitCosts = cmv + unitAds + unitOther

                                        let mktPrice = 0
                                        let mktProfit = 0
                                        let mktMarginPct = 0
                                        let mktCommission = 0
                                        let mktFreight = 0
                                        let mktLogistics = 0
                                        let mktTax = 0
                                        let mktPixSubsidy = 0

                                        if (suggestionMode === 'compare') {
                                            mktPrice = price
                                            mktCommission = resolvedCommission.commissionAmount
                                            mktFreight = mktPrice * mktFreightRate
                                            mktLogistics = unitLogistics
                                            mktTax = mktPrice * taxRate
                                            mktPixSubsidy = resolvedCommission.pixSubsidyAmount
                                            mktProfit = mktPrice - mktCommission - mktFreight - mktLogistics - mktTax - mktPixSubsidy - fixedUnitCosts
                                            mktMarginPct = mktPrice > 0 ? (mktProfit / mktPrice) * 100 : 0
                                        } else {
                                            const targetMarginPct = financial.marginPct / 100
                                            const totalVariableRates = mktCommissionRate + mktFreightRate + taxRate + mktPixRate + targetMarginPct

                                            if (totalVariableRates >= 1) {
                                                // Handle edge case where cost is 100% or more
                                                mktPrice = (fixedUnitCosts + unitLogistics) > 0 ? (fixedUnitCosts + unitLogistics) * 2 : price // Fallback
                                                mktProfit = 0
                                                mktMarginPct = 0
                                                const fallbackResolvedCommission = resolveMarketplaceCommission(
                                                    mktPrice,
                                                    mktConfig,
                                                    configs.commission_percent
                                                )
                                                mktCommission = fallbackResolvedCommission.commissionAmount
                                                mktFreight = mktPrice * mktFreightRate
                                                mktLogistics = unitLogistics
                                                mktTax = mktPrice * taxRate
                                                mktPixSubsidy = fallbackResolvedCommission.pixSubsidyAmount
                                            } else {
                                                mktPrice = estimateMarketplaceTargetPrice({
                                                    seedPrice: price,
                                                    fixedUnitCosts: fixedUnitCosts + unitLogistics,
                                                    freightRate: mktFreightRate,
                                                    taxRate,
                                                    logisticsRate: 0,
                                                    adsRate: 0,
                                                    targetMarginPct,
                                                    marketplaceConfig: mktConfig,
                                                    fallbackCommissionPercent: configs.commission_percent,
                                                })
                                                const pricedResolvedCommission = resolveMarketplaceCommission(
                                                    mktPrice,
                                                    mktConfig,
                                                    configs.commission_percent
                                                )
                                                mktCommission = pricedResolvedCommission.commissionAmount
                                                mktFreight = mktPrice * mktFreightRate
                                                mktLogistics = unitLogistics
                                                mktTax = mktPrice * taxRate
                                                mktPixSubsidy = pricedResolvedCommission.pixSubsidyAmount
                                                mktProfit = mktPrice - mktCommission - mktFreight - mktLogistics - mktTax - mktPixSubsidy - fixedUnitCosts
                                                mktMarginPct = financial.marginPct
                                            }
                                        }

                                        const mktIsProfitable = mktProfit > 0
                                        const isExpanded = expandedMkt === idx

                                        const rawCommission = mktCommission
                                        const rawFreight = mktFreight
                                        const rawTax = mktTax
                                        const rawPixSubsidy = mktPixSubsidy

                                        return (
                                        <div key={idx} className="border-b border-slate-50 last:border-0">
                                            <button
                                                onClick={() => setExpandedMkt(isExpanded ? null : idx)}
                                                className="w-full flex justify-between items-center p-3 hover:bg-slate-50 transition-colors text-[11px] outline-none"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <mkt.icon className={cn("w-3 h-3", mkt.color)} />
                                                    <span className="font-bold text-slate-700 uppercase tracking-tight">{mkt.name}</span>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <span className="font-bold text-slate-900 tabular-nums">
                                                        R$ {mktPrice.toFixed(2)}
                                                    </span>
                                                    <ChevronDown className={cn("w-3 h-3 text-slate-400 transition-transform duration-300", isExpanded && "rotate-180")} />
                                                </div>
                                            </button>

                                            <AnimatePresence>
                                                {isExpanded && (
                                                    <motion.div
                                                        initial={{ height: 0, opacity: 0 }}
                                                        animate={{ height: 'auto', opacity: 1 }}
                                                        exit={{ height: 0, opacity: 0 }}
                                                        transition={{ duration: 0.3, ease: 'easeInOut' }}
                                                        className="overflow-hidden bg-slate-50/50"
                                                    >
                                                        <div className="p-3 pt-0 space-y-1.5 border-t border-slate-100/50">
                                                            <div className="flex justify-between items-center text-[10px] text-slate-500">
                                                                <span>Receita Bruta ({mkt.name})</span>
                                                                <span className="font-medium text-slate-700">R$ {mktPrice.toFixed(2)}</span>
                                                            </div>
                                                            <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                <span>(-) Comissão ({ (mktCommission * 100).toFixed(1) }%)</span>
                                                                <span>R$ {rawCommission.toFixed(2)}</span>
                                                            </div>
                                                            <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                <span>(-) Frete ({ (mktFreight * 100).toFixed(1) }%)</span>
                                                                <span>R$ {rawFreight.toFixed(2)}</span>
                                                            </div>
                                                            <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                <span>(-) Logística (Fixo)</span>
                                                                <span>R$ {mktLogistics.toFixed(2)}</span>
                                                            </div>
                                                            <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                <span>(-) Impostos ({ (configs.tax_percent).toFixed(2) }%)</span>
                                                                <span>R$ {rawTax.toFixed(2)}</span>
                                                            </div>
                                                            <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                <span>(-) CMV (Custo Produto)</span>
                                                                <span>R$ {cmv.toFixed(2)}</span>
                                                            </div>
                                                            <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                <span>(-) ADS (Investimento)</span>
                                                                <span>R$ {adsValue.toFixed(2)}</span>
                                                            </div>
                                                            {rawPixSubsidy > 0 && (
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                    <span>(-) SubsÃ­dio Pix ({resolvedCommission.pixSubsidyPercent.toFixed(1)}%)</span>
                                                                    <span>R$ {rawPixSubsidy.toFixed(2)}</span>
                                                                </div>
                                                            )}
                                                            <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                <span>(-) Outros Custos</span>
                                                                <span>R$ {otherCosts.toFixed(2)}</span>
                                                            </div>
                                                            <div className="pt-1.5 mt-1.5 border-t border-slate-200 flex justify-between items-center">
                                                                <span className="font-bold text-[10px] text-slate-600">Margem Líquida</span>
                                                                <span className={cn(
                                                                    "font-black text-[11px]",
                                                                    mktIsProfitable ? "text-emerald-600" : "text-red-600"
                                                                )}>
                                                                    R$ {mktProfit.toFixed(2)} ({mktMarginPct.toFixed(1)}%)
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>

                    </div>

                    {/* --- RIGHT COLUMN (DRE SIMULATOR) --- */}
                    <div className="col-span-12 md:col-span-7 flex flex-col bg-white">

                        {/* Header Compacto */}
                        <div className={cn(
                            "px-6 lg:px-8 py-4 flex items-center justify-between border-b transition-colors duration-300",
                            isProfitable ? "bg-white border-slate-100" : "bg-red-50/30 border-red-100"
                        )}>
                            <div>
                                <h3 className="text-xl font-bold text-slate-900 leading-none">
                                    Simulador DRE (Total)
                                </h3>
                                <p className="text-xs text-muted-foreground mt-1.5">
                                    Simulando: <span className="font-medium text-slate-700">{productName}</span>
                                    <span className="mx-2">•</span>
                                    Volume projetado: <span className="font-medium text-slate-700">{volume} un</span>
                                </p>
                            </div>
                            <div className={cn(
                                "flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-black tracking-tight transition-colors shadow-sm",
                                isProfitable ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"
                            )}>
                                {isProfitable ? "LUCRO" : "PREJUÍZO"}
                            </div>
                        </div>

                        <div className="p-6 lg:p-8 flex-1 space-y-8">

                            {/* Input de Preço */}
                            <div className="flex items-end gap-6 bg-slate-50/50 p-5 rounded-xl border border-slate-100 shadow-inner">
                                <div className="flex-1 space-y-1.5">
                                    <Label className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Qual Preço você quer praticar?</Label>
                                    <div className="relative group">
                                        <span className="absolute left-4 top-3 text-slate-400 font-bold text-lg group-focus-within:text-blue-600 transition-colors">R$</span>
                                        <Input
                                            type="number"
                                            className="pl-12 h-14 text-3xl font-black text-blue-600 border-slate-200 focus-visible:ring-blue-500 bg-white transition-all shadow-sm"
                                            value={price}
                                            onChange={(e) => setPrice(Number(e.target.value))}
                                            step="0.10"
                                        />
                                    </div>
                                </div>
                                <div className="text-right pb-1">
                                    <p className="text-[10px] text-muted-foreground uppercase font-bold mb-1">Margem Líquida</p>
                                    <div className={cn(
                                        "text-4xl font-black tracking-tighter tabular-nums drop-shadow-sm",
                                        isProfitable ? "text-emerald-500" : "text-red-500"
                                    )}>
                                        {financial.marginPct.toFixed(1)}%
                                    </div>
                                </div>
                            </div>

                            {/* DRE Lista */}
                            <div className="space-y-4">
                                <div className="flex justify-between items-baseline text-sm pb-2 border-b border-dashed border-slate-200">
                                    <span className="text-slate-500 font-medium tracking-tight">Receita Bruta Total ({volume} un)</span>
                                    <span className="font-bold text-slate-900">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalRevenue)}</span>
                                </div>

                                <div className="space-y-2.5 pl-4 border-l-2 border-slate-100 text-sm">
                                    {[
                                        { label: `(-) Comissão (${(configs.commission_percent || 0).toFixed(1)}%)`, value: financial.totalCommission },
                                        { label: `(-) Frete (${(configs.freight_percent || 0).toFixed(1)}%)`, value: financial.totalFreight },
                                        { label: `(-) Logística (Fixo)`, value: financial.totalLogistics },
                                        { label: `(-) Impostos (${(configs.tax_percent || 0).toFixed(2)}%)`, value: financial.totalTax },
                                        { label: "(-) CMV Total (Custo Produto)", value: financial.totalCmv },
                                        { label: `(-) ADS Total (Investimento)`, value: financial.totalAds },
                                        { label: "(-) Outros Custos Totais", value: financial.totalOther },
                                    ].map((item, idx) => (
                                        <div key={idx} className="flex justify-between group">
                                            <span className="text-slate-500 group-hover:text-slate-900 transition-colors">{item.label}</span>
                                            <span className="text-red-500 font-medium tabular-nums group-hover:bg-red-50 px-1 rounded transition-colors text-right">
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.value)}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                {/* Resultado Final */}
                                <div className="mt-6 p-4 bg-slate-900 rounded-xl text-white shadow-xl flex justify-between items-center group transition-all hover:bg-black">
                                    <div className="space-y-1">
                                        <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Resultado Líquido Total</span>
                                        <p className="text-sm text-slate-300 opacity-80 leading-none">Lucro Limpo para {volume} unidades</p>
                                    </div>
                                    <div className={cn(
                                        "text-3xl font-black tabular-nums drop-shadow-md",
                                        isProfitable ? "text-emerald-400" : "text-red-400"
                                    )}>
                                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalProfit)}
                                    </div>
                                </div>
                            </div>

                        </div>

                        {/* Footer (Faturamento Geral) */}
                        <div className="p-6 lg:p-8 bg-slate-50/50 border-t flex justify-between items-center mt-auto">
                            <div>
                                <p className="text-xs text-slate-500 font-medium">Você simulou um faturamento total de:</p>
                                <p className="text-2xl font-black text-slate-900 mt-1">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalRevenue)}</p>
                                <p className="text-[10px] text-muted-foreground mt-0.5">Vendendo {volume} unidades a R$ {price.toFixed(2)}</p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 font-medium text-right">Lucro Total Estimado:</p>
                                <p className={cn(
                                    "text-2xl font-black mt-1 text-right",
                                    isProfitable ? "text-emerald-600" : "text-red-600"
                                )}>
                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalProfit)}
                                </p>
                            </div>
                        </div>

                    </div>
                </div>
            </div>
        </div>
    )
}
