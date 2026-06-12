'use client'

import React, { useMemo, useState } from "react"
import { Trash2, Lock, Target, ChevronDown, ChevronUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import { useFinancialConfigs } from "@/hooks/use-app-config"
import { PriceSimulatorDialog } from "./PriceSimulatorDialog"

export interface LunetaProduct {
    materialId: string
    name: string
    sku: string
    stock: number
    cost: number
    taxCredit: number
    targetVolume: number
    weeklyPrices: number[]
    channels?: Array<{
        name: string
        config: {
            tax_percent: number
            commission_percent: number
            freight_percent: number
            logistics_percent: number
            ads_percent: number
        }
    }>
}

export interface LunetaPeriod {
    number: number
    label: string
    start: string
    end: string
}

export interface ProductPerformance {
    product_code: string
    product_name: string
    target_volume: number
    periods: {
        period: number
        plan_vol: number
        plan_price: number
        real_vol: number
        real_price: number | null
        margin_brl: number | null
        margin_percent: number | null
        status: 'success' | 'warning' | 'danger' | null
        prev_perf?: {
            real_vol: number
            real_price: number
        } | null
    }[]
}

interface LunetaTableProps {
    products: LunetaProduct[]
    periods: LunetaPeriod[]
    currentPeriodNumber: number
    onVolumeChange: (productIndex: number, value: number) => void
    onPriceChange: (productIndex: number, periodIndex: number, value: number) => void
    onRemoveProduct: (productIndex: number) => void
    performanceData?: { products: ProductPerformance[] } | null
}

function distributeVolume(total: number, count: number): number[] {
    if (count <= 0) return []
    const base = Math.floor(total / count)
    const remainder = total % count
    return Array.from({ length: count }, (_, i) =>
        i === count - 1 ? base + remainder : base
    )
}

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function LunetaTable({
    products, periods, currentPeriodNumber,
    onVolumeChange, onPriceChange, onRemoveProduct,
    performanceData
}: LunetaTableProps) {

    const [expandedRows, setExpandedRows] = useState<string[]>([])
    const [activeSimulation, setActiveSimulation] = useState<{
        productIndex: number,
        periodIndex: number,
        product: LunetaProduct,
        price: number,
        volume: number
    } | null>(null)
    const configs = useFinancialConfigs()

    const toggleRow = (id: string) => {
        setExpandedRows(prev =>
            prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]
        )
    }

    const isPastPeriod = (num: number) => num < currentPeriodNumber
    const isCurrentPeriod = (num: number) => num === currentPeriodNumber

    // Per-product projected profit and revenue
    const productMetrics = useMemo(() => {
        return products.map(p => {
            const vols = distributeVolume(p.targetVolume, periods.length)
            let totalRevenue = 0
            let totalProfit = 0

            vols.forEach((vol, i) => {
                const price = p.weeklyPrices[i] || 0
                const cost = p.cost || 0
                const tax = price * ((configs.tax_percent || 0) / 100)
                const commission = price * ((configs.commission_percent || 0) / 100)
                const freight = price * ((configs.freight_percent || 0) / 100)
                const unitLogistics = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)
                const ads = price * ((configs.ads_percent || 0) / 100)
                
                const unitProfit = price - cost - tax - commission - freight - unitLogistics - ads + (p.taxCredit || 0)
                
                totalRevenue += vol * price
                totalProfit += vol * unitProfit
            })

            return { totalRevenue, totalProfit }
        })
    }, [products, periods, configs])

    // Period totals
    const periodTotals = useMemo(() => {
        return periods.map((_, pi) => {
            return products.reduce((sum, p) => {
                const vols = distributeVolume(p.targetVolume, periods.length)
                
                const price = p.weeklyPrices[pi] || 0
                const cost = p.cost || 0
                const tax = price * ((configs.tax_percent || 0) / 100)
                const commission = price * ((configs.commission_percent || 0) / 100)
                const freight = price * ((configs.freight_percent || 0) / 100)
                const unitLogistics = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)
                const ads = price * ((configs.ads_percent || 0) / 100)
                
                const unitProfit = price - cost - tax - commission - freight - unitLogistics - ads + (p.taxCredit || 0)
                
                return sum + (vols[pi] * unitProfit) // Change column totals to show profit instead of revenue
            }, 0)
        })
    }, [products, periods, configs])

    const grandTotalProfit = productMetrics.reduce((a, b) => a + b.totalProfit, 0)
    const grandTotalRevenue = productMetrics.reduce((a, b) => a + b.totalRevenue, 0)
    const totalVolume = products.reduce((a, p) => a + p.targetVolume, 0)

    if (products.length === 0) return null

    return (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Table Header Label */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <div>
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Tabela Luneta</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        {products.length} produto{products.length !== 1 ? 's' : ''} • {periods.length} período{periods.length !== 1 ? 's' : ''}
                    </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-500">
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Atual</span>
                    <span className="flex items-center gap-1"><Lock className="w-3 h-3" /> Passado/Bloqueado</span>
                </div>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="bg-slate-50/80 border-b border-slate-200">
                            <th className="sticky left-0 z-20 bg-slate-50/80 backdrop-blur-sm text-left px-4 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider min-w-[280px]">
                                Produto
                            </th>
                            <th className="text-center px-3 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider min-w-[100px]">
                                Meta Mês
                            </th>
                            {periods.map((period) => {
                                const past = isPastPeriod(period.number)
                                const current = isCurrentPeriod(period.number)
                                return (
                                    <th key={period.number} className={cn(
                                        "text-center px-3 py-3 min-w-[160px] transition-colors",
                                        current && "bg-emerald-50/60",
                                        past && "bg-slate-100/50"
                                    )}>
                                        <div className="flex flex-col items-center gap-0.5">
                                            <span className={cn(
                                                "text-xs font-bold",
                                                current ? "text-emerald-700" : past ? "text-slate-400" : "text-slate-600"
                                            )}>
                                                P{period.number}
                                            </span>
                                            <span className="text-[10px] text-slate-400 font-medium">{period.label}</span>
                                            {current && (
                                                <Badge className="text-[9px] px-1.5 py-0 bg-emerald-100 text-emerald-700 border-none font-bold mt-1">
                                                    ATUAL
                                                </Badge>
                                            )}
                                        </div>
                                    </th>
                                )
                            })}
                            <th className="w-10" />
                        </tr>
                    </thead>
                    <tbody>
                        {products.map((product, pi) => {
                            const volumes = distributeVolume(product.targetVolume, periods.length)
                            const isExpanded = expandedRows.includes(product.sku)
                            const perfData = performanceData?.products?.find(p => p.product_code === product.sku)

                            // Calculate month progress
                            const totalRealVol = perfData?.periods?.reduce((acc, p) => acc + (p.real_vol || 0), 0) || 0
                            const totalRealRev = perfData?.periods?.reduce((acc, p) => acc + ((p.real_vol || 0) * (p.real_price || 0)), 0) || 0
                            const totalRealMarginBrl = perfData?.periods?.reduce((acc, p) => acc + (p.margin_brl || 0) * (p.real_vol || 0), 0) || 0
                            const totalRealMarginPct = totalRealRev > 0 ? (totalRealMarginBrl / totalRealRev) * 100 : 0
                            const totalPlanRev = perfData?.periods?.reduce((acc, p) => acc + (p.plan_vol * p.plan_price), 0) || 0
                            const monthProgress = product.targetVolume > 0 ? (totalRealVol / product.targetVolume) * 100 : 0

                            return (
                                <React.Fragment key={product.materialId + pi}>
                                    <tr className={cn(
                                        "border-b border-slate-100 transition-colors group",
                                        isExpanded ? "bg-blue-50/20" : "hover:bg-slate-50/30"
                                    )}>
                                        {/* Product Info - Sticky */}
                                        <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50/30 backdrop-blur-sm px-4 py-3 border-r border-slate-100">
                                            <div className="flex items-start gap-2">
                                                <Button 
                                                    variant="ghost" 
                                                    size="icon" 
                                                    className="h-5 w-5 shrink-0 mt-0.5 -ml-1 text-slate-400 hover:text-blue-600 transition-colors"
                                                    onClick={() => toggleRow(product.sku)}
                                                >
                                                    {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                                </Button>
                                                <div className="flex flex-col cursor-pointer" onClick={() => toggleRow(product.sku)}>
                                                    <span className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors truncate max-w-[200px]">{product.name}</span>
                                                    <span className="text-[10px] text-muted-foreground mt-0.5">
                                                        SKU {product.sku} • Est: {product.stock} un • Custo: R$ {product.cost.toFixed(2)}
                                                    </span>
                                                </div>
                                            </div>
                                        </td>

                                        {/* Monthly Volume & Realized */}
                                        <td className="px-3 py-3 align-top min-w-[140px]">
                                            <div className="flex flex-col gap-1.5">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase">Meta:</span>
                                                    <Input
                                                        type="number"
                                                        min={0}
                                                        className="w-16 text-center font-bold text-xs h-7 bg-white"
                                                        value={product.targetVolume}
                                                        onChange={(e) => onVolumeChange(pi, Number(e.target.value))}
                                                    />
                                                </div>
                                                {totalRealVol > 0 && (
                                                    <div className="flex flex-col gap-0.5 border-t border-slate-100 pt-1.5">
                                                        <div className="flex items-center justify-between text-[10px]">
                                                            <span className="text-slate-500">Real:</span>
                                                            <span className="font-bold text-slate-900">{fmt.format(totalRealRev)}</span>
                                                        </div>
                                                        <div className="flex items-center justify-between text-[10px]">
                                                            <span className="text-slate-500">MC:</span>
                                                            <span className={cn(
                                                                "font-bold",
                                                                totalRealMarginPct >= 20 ? "text-emerald-600" : totalRealMarginPct > 0 ? "text-amber-500" : "text-red-500"
                                                            )}>
                                                                {totalRealMarginPct.toFixed(2).replace('.', ',')}%
                                                            </span>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </td>

                                        {/* Period Prices & Performance */}
                                        {periods.map((period, wi) => {
                                            const past = isPastPeriod(period.number)
                                            const current = isCurrentPeriod(period.number)
                                            const vol = volumes[wi] || 0
                                            const price = product.weeklyPrices[wi] || 0
                                            const periodPerf = perfData?.periods?.find(p => p.period === period.number)

                                            // Calculate simulated margin for planned price
                                            const cost = product.cost || 0
                                            const tax = price * ((configs.tax_percent || 0) / 100)
                                            const commission = price * ((configs.commission_percent || 0) / 100)
                                            const freight = price * ((configs.freight_percent || 0) / 100)
                                            const unitLogistics = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)
                                            const ads = price * ((configs.ads_percent || 0) / 100)
                                            const profit = price - cost - tax - commission - freight - unitLogistics - ads + (product.taxCredit || 0)
                                            const marginPercent = price > 0 ? (profit / price) * 100 : 0

                                            return (
                                                <td key={period.number} className={cn(
                                                    "text-center px-3 py-3 align-top",
                                                    current && "bg-emerald-50/40",
                                                    past && "bg-slate-50/50"
                                                )}>
                                                    <div className="flex flex-col gap-2">
                                                        {/* Performance Indicator (The "Inside" view) */}
                                                        {periodPerf && (
                                                            <div className="flex flex-col items-center justify-center p-1.5 rounded-md bg-white border border-slate-100 shadow-sm">
                                                                <div className="flex items-center gap-1.5 mb-1">
                                                                    <span className="font-bold text-slate-900 text-xs">{periodPerf.real_vol}</span>
                                                                    <span className="text-slate-400 text-[10px]">/ {vol}un</span>
                                                                </div>
                                                                
                                                                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                                                    <div 
                                                                        className={cn(
                                                                            "h-full rounded-full",
                                                                            periodPerf.status === 'success' ? "bg-emerald-500" : periodPerf.status === 'warning' ? "bg-amber-400" : "bg-red-500"
                                                                        )}
                                                                        style={{ width: `${Math.min(((periodPerf.real_vol || 0) / (vol || 1)) * 100, 100)}%` }}
                                                                    />
                                                                </div>
                                                                {periodPerf.real_price && (
                                                                    <div className="mt-1.5 flex flex-col w-full text-[9px] font-bold gap-0.5">
                                                                        <div className="flex items-center justify-between">
                                                                            <span className="text-slate-500">Praticado:</span>
                                                                            <span className="text-emerald-600">{fmt.format(periodPerf.real_price)}</span>
                                                                        </div>
                                                                        <div className="flex items-center justify-between">
                                                                             <span className="text-slate-500">Margem:</span>
                                                                             <span className={cn(
                                                                                 (periodPerf.margin_percent || 0) >= 20 ? "text-emerald-600" : (periodPerf.margin_percent || 0) > 0 ? "text-amber-500" : "text-red-500"
                                                                             )}>
                                                                                 {(periodPerf.margin_percent || 0).toFixed(2).replace('.', ',')}%
                                                                             </span>
                                                                         </div>
                                                                        {periodPerf.prev_perf && (
                                                                            <div className="flex flex-col text-[8px] text-slate-400 mt-1 border-t border-slate-50 pt-1">
                                                                                <div className="flex justify-between">
                                                                                    <span>Ant. Vol:</span>
                                                                                    <span className="font-medium">{periodPerf.prev_perf.real_vol} un</span>
                                                                                </div>
                                                                                <div className="flex justify-between">
                                                                                    <span>Ant. Preço:</span>
                                                                                    <span className="font-medium">{fmt.format(periodPerf.prev_perf.real_price)}</span>
                                                                                </div>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}

                                                        {/* Simulator Trigger */}
                                                        <div>
                                                            <div className="relative flex justify-center">
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className={cn(
                                                                        "w-24 font-bold text-xs h-7 px-2 justify-between group/sim",
                                                                        current ? "border-emerald-300 bg-emerald-50/50 hover:bg-emerald-100 text-emerald-800" : "bg-white hover:bg-slate-50 text-slate-700"
                                                                    )}
                                                                    onClick={() => setActiveSimulation({
                                                                        productIndex: pi,
                                                                        periodIndex: wi,
                                                                        product,
                                                                        price,
                                                                        volume: vol
                                                                    })}
                                                                >
                                                                    <span className="text-[10px] font-medium opacity-60">R$</span>
                                                                    <span>{price.toFixed(2)}</span>
                                                                </Button>
                                                            </div>
                                                            {/* Simulated Contribution Margin */}
                                                            <div className="mt-1 text-[9px] font-bold text-center flex items-center justify-center gap-1">
                                                                <span className="text-slate-400">MC:</span>
                                                                <span className={cn(
                                                                    marginPercent >= 20 ? "text-emerald-600" : marginPercent > 0 ? "text-amber-500" : "text-red-500"
                                                                )}>
                                                                    {marginPercent.toFixed(2).replace('.', ',')}%
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                            )
                                        })}

                                        {/* Remove Button Area */}

                                        {/* Remove */}
                                        <td className="px-2 py-3 align-top pt-4">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-7 w-7 p-0 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                                onClick={() => onRemoveProduct(pi)}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        </td>
                                    </tr>

                                    {/* EXPANDED DETAIL PANEL */}
                                    {isExpanded && (
                                        <tr className="bg-slate-50/50 border-b-2 border-slate-200">
                                            <td colSpan={periods.length + 3} className="p-0">
                                                <div className="p-6">
                                                    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                                                        {/* Panel Header */}
                                                        <div className="bg-slate-900 text-white p-4 flex flex-wrap items-center justify-between gap-4">
                                                            <div className="flex items-center gap-3">
                                                                <div className="p-2 bg-blue-500/20 rounded-lg">
                                                                    <Target className="w-5 h-5 text-blue-400" />
                                                                </div>
                                                                <div>
                                                                    <h4 className="font-bold text-sm">Resumo Acumulado do Mês</h4>
                                                                    <p className="text-xs text-slate-400">{product.name}</p>
                                                                </div>
                                                            </div>
                                                            
                                                            <div className="flex items-center gap-8">
                                                                <div className="flex flex-col">
                                                                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Volume Real / Meta</span>
                                                                    <div className="flex items-center gap-3 w-48">
                                                                        <span className="text-sm font-bold">{totalRealVol}/{product.targetVolume}</span>
                                                                        <Progress value={monthProgress} className="h-1.5 flex-1" />
                                                                        <span className="text-xs text-blue-400 font-medium">{monthProgress.toFixed(0)}%</span>
                                                                    </div>
                                                                </div>
                                                                <div className="flex flex-col">
                                                                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Fat. Realizado</span>
                                                                    <span className="text-sm font-bold text-emerald-400">{fmt.format(totalRealRev)} <span className="text-slate-500 text-xs font-normal">/ {fmt.format(totalPlanRev)}</span></span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Detailed Table */}
                                                        <table className="w-full text-sm">
                                                            <thead>
                                                                <tr className="bg-slate-50 border-b border-slate-100 text-xs text-slate-500">
                                                                    <th className="px-4 py-2 text-left font-medium">Período</th>
                                                                    <th className="px-4 py-2 text-right font-medium">Vol. Planejado</th>
                                                                    <th className="px-4 py-2 text-right font-medium">Vol. Realizado</th>
                                                                    <th className="px-4 py-2 text-right font-medium">Preço Planejado</th>
                                                                    <th className="px-4 py-2 text-right font-medium">Preço Praticado</th>
                                                                    <th className="px-4 py-2 text-right font-medium">Margem (%)</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-slate-100">
                                                                {periods.map((per, wi) => {
                                                                    const pPerf = perfData?.periods?.find(p => p.period === per.number)
                                                                    const isFuture = !isPastPeriod(per.number) && !isCurrentPeriod(per.number)
                                                                    
                                                                    const planVol = volumes[wi] || 0
                                                                    const planPrice = product.weeklyPrices[wi] || 0

                                                                    if (isFuture) {
                                                                        return (
                                                                            <tr key={per.number} className="text-slate-400 bg-slate-50/30">
                                                                                <td className="px-4 py-2 font-medium">P{per.number}</td>
                                                                                <td className="px-4 py-2 text-right">{planVol} un</td>
                                                                                <td className="px-4 py-2 text-right">—</td>
                                                                                <td className="px-4 py-2 text-right">{fmt.format(planPrice)}</td>
                                                                                <td className="px-4 py-2 text-right">—</td>
                                                                                <td className="px-4 py-2 text-right">—</td>
                                                                            </tr>
                                                                        )
                                                                    }

                                                                    const realVol = pPerf?.real_vol || 0
                                                                    const volDiff = realVol - planVol
                                                                    
                                                                    const realPrice = pPerf?.real_price || 0
                                                                    let realMarginPercent = 0
                                                                    if (realPrice > 0) {
                                                                        const cost = product.cost || 0
                                                                        const tax = realPrice * ((configs.tax_percent || 0) / 100)
                                                                        const commission = realPrice * ((configs.commission_percent || 0) / 100)
                                                                        const freight = realPrice * ((configs.freight_percent || 0) / 100)
                                                                        const unitLogistics = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)
                                                                        const ads = realPrice * ((configs.ads_percent || 0) / 100)
                                                                        const profit = realPrice - cost - tax - commission - freight - unitLogistics - ads
                                                                        realMarginPercent = (profit / realPrice) * 100
                                                                    }
                                                                    
                                                                    return (
                                                                        <tr key={per.number} className="hover:bg-slate-50/50">
                                                                            <td className="px-4 py-2 font-medium text-slate-700">P{per.number}</td>
                                                                            <td className="px-4 py-2 text-right text-slate-600">{planVol} un</td>
                                                                            <td className="px-4 py-2 text-right font-bold text-slate-900">
                                                                                {realVol} un 
                                                                                <span className={cn(
                                                                                    "ml-1.5 text-xs font-normal",
                                                                                    volDiff > 0 ? "text-emerald-600" : volDiff < 0 ? "text-red-500" : "text-slate-400"
                                                                                )}>
                                                                                    ({volDiff > 0 ? '+' : ''}{volDiff})
                                                                                </span>
                                                                            </td>
                                                                            <td className="px-4 py-2 text-right text-slate-500">{fmt.format(planPrice)}</td>
                                                                            <td className="px-4 py-2 text-right font-semibold text-slate-900">{fmt.format(realPrice)}</td>
                                                                            <td className="px-4 py-2 text-right">
                                                                                <Badge variant="outline" className={cn(
                                                                                    "font-bold",
                                                                                    realMarginPercent >= 20 ? "bg-emerald-50 text-emerald-700 border-emerald-200" : 
                                                                                    realMarginPercent > 0 ? "bg-amber-50 text-amber-700 border-amber-200" : 
                                                                                    "bg-red-50 text-red-700 border-red-200"
                                                                                )}>
                                                                                    {realMarginPercent.toFixed(2).replace('.', ',')}%
                                                                                </Badge>
                                                                            </td>
                                                                        </tr>
                                                                    )
                                                                })}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </React.Fragment>
                            )
                        })}
                    </tbody>

                    {/* Footer Totals */}
                    <tfoot>
                        <tr className="bg-slate-900 text-white">
                            <td className="sticky left-0 z-10 bg-slate-900 px-4 py-3 border-r border-slate-800">
                                <span className="font-bold text-xs uppercase tracking-wider text-slate-300">Totais Projetados</span>
                            </td>
                            <td className="text-center px-3 py-3">
                                <span className="font-black text-sm">{totalVolume} <span className="text-slate-400 text-[10px] font-normal">un</span></span>
                            </td>
                            {periods.map((period, wi) => (
                                <td key={period.number} className="text-center px-2 py-3">
                                    <span className="font-bold text-xs text-slate-200">
                                        {fmt.format(periodTotals[wi])}
                                    </span>
                                </td>
                            ))}
                            <td />
                        </tr>
                    </tfoot>
                </table>
            </div>

            {activeSimulation && (
                <PriceSimulatorDialog
                    open={!!activeSimulation}
                    onOpenChange={(open) => {
                        if (!open) setActiveSimulation(null)
                    }}
                    productName={activeSimulation.product.name}
                    sku={activeSimulation.product.sku}
                    stock={activeSimulation.product.stock}
                    initialPrice={activeSimulation.price}
                    volume={activeSimulation.volume}
                    cmv={activeSimulation.product.cost}
                    taxCredit={activeSimulation.product.taxCredit || 0}
                    periodStart={periods[activeSimulation.periodIndex]?.start}
                    configs={activeSimulation.product.channels?.[0]?.config || configs}
                    onSave={(newPrice) => {
                        onPriceChange(activeSimulation.productIndex, activeSimulation.periodIndex, newPrice)
                        setActiveSimulation(null)
                    }}
                />
            )}
        </div>
    )
}
