'use client'

import React, { useState } from "react"
import { Trash2, ChevronDown, ChevronUp, Pencil } from "lucide-react"
import { GoalMarginSimulator } from "./GoalMarginSimulator"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { resolveMarketplaceCommission, estimateMarketplaceTargetPrice, type MarketplaceConfig } from "@/lib/marketplace-rules"
import { marketplaces, type GlobalConfigsShape, calcMarketplacePrices } from "./goal-utils"
import { ParetoDelete } from "@/components/ui/pareto-delete"

export interface LunetaProduct {
    materialId: string
    name: string
    sku: string
    stock: number
    cost: number
    taxCredit: number
    targetVolume: number
    weeklyTargetMargins: number[]
    weeklySpendMargins: number[]
    weeklyTargetPrices: number[]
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
    onMarginChange: (productIndex: number, periodIndex: number, value: number) => void
    onSpendMarginChange: (productIndex: number, periodIndex: number, value: number) => void
    onTargetPriceChange: (productIndex: number, periodIndex: number, value: number) => void
    onRemoveProduct: (productIndex: number) => void
    performanceData?: { products: ProductPerformance[] } | null
    calculationMode: 'margin' | 'price'
    onCalculationModeChange: (mode: 'margin' | 'price') => void
}



const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function distributeVolume(total: number, count: number): number[] {
    if (count <= 0) return []
    const base = Math.floor(total / count)
    const remainder = total % count
    return Array.from({ length: count }, (_, i) =>
        i === count - 1 ? base + remainder : base
    )
}



export function calcMarketplaceMargins(
    price: number,
    cost: number,
    taxCredit: number = 0,
    globalConfigs: GlobalConfigsShape,
    marketplaceConfigs: Record<string, MarketplaceConfig>
) {
    if (price <= 0) return marketplaces.map(mp => ({ ...mp, marginPct: 0 }))
    
    const KEY_MAP: Record<string, string> = {
        'AMZN': 'AMAZON',
        'MELI': 'ML',
        'SHOP': 'SHOPEE',
        'MGL': 'MAGALU',
    }

    return marketplaces.map(mp => {
        const configKey = KEY_MAP[mp.name] || mp.name
        const mkpConfig = marketplaceConfigs[configKey] || {}
        const resolvedComm = resolveMarketplaceCommission(price, mkpConfig, mp.commission || globalConfigs.commission_percent)
        
        const tax = price * ((globalConfigs.tax_percent || 0) / 100)
        const freightRate = mkpConfig.freight ?? globalConfigs.freight_percent ?? 0
        const freight = price * (freightRate / 100)
        const ads = price * ((globalConfigs.ads_percent || 0) / 100)
        const logistics = (globalConfigs.logistics_fixed_per_order || 0) + (globalConfigs.logistics_fixed_per_item || 0)
        const profit = price - cost - tax - resolvedComm.totalFeeAmount - freight - logistics - ads + taxCredit
        return { ...mp, marginPct: (profit / price) * 100 }
    })
}



interface ProductCompactRowProps {
    product: LunetaProduct
    productIndex: number
    isExpanded: boolean
    onExpand: () => void
    onRemove: (productIndex: number) => void
    onVolumeChange: (productIndex: number, value: number) => void
    totalRealVol: number
}

function ProductCompactRow({ product, productIndex, isExpanded, onExpand, onRemove, onVolumeChange, totalRealVol }: ProductCompactRowProps) {
    const [deleteOpen, setDeleteOpen] = useState(false)
    
    return (
        <div 
            className={`flex flex-col md:flex-row md:items-center justify-between p-4 md:p-5 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors group/row ${isExpanded ? 'bg-slate-50 dark:bg-white/[0.02]' : ''}`}
            onClick={onExpand}
        >
            <div className="flex items-center gap-4 md:gap-6 flex-1 mb-4 md:mb-0">
                <div className="w-7 h-7 rounded bg-white dark:bg-[#050505] border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-400 dark:text-white/50 shrink-0 shadow-sm">
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
                <div className="min-w-0 pr-4">
                    <h3 className="font-semibold text-slate-900 dark:text-[#ededed] text-[15px] md:text-base truncate group-hover/row:text-blue-700 dark:group-hover/row:text-white transition-colors">{product.name}</h3>
                    <div className="text-[10px] font-mono text-slate-400 dark:text-white/30 uppercase mt-0.5 tracking-widest truncate">{product.sku}</div>
                </div>
            </div>

            <div className="flex items-center justify-between md:justify-end gap-6 md:gap-8 shrink-0 ml-[44px] md:ml-0">
                <div className="text-right">
                    <div className="text-[9px] font-bold uppercase text-slate-400 dark:text-white/40 mb-1">Estoque</div>
                    <div className="font-mono text-xs md:text-sm text-slate-900 dark:text-[#ededed] font-medium">{product.stock} un</div>
                </div>
                <div className="text-right">
                    <div className="text-[9px] font-bold uppercase text-slate-400 dark:text-white/40 mb-1">Meta Mensal</div>
                    <div className="flex items-center gap-2 justify-end">
                        <input 
                            type="number" 
                            value={product.targetVolume || 0}
                            onChange={(e) => onVolumeChange(productIndex, Number(e.target.value))}
                            onClick={(e) => e.stopPropagation()}
                            className="w-16 text-right font-mono text-base md:text-lg bg-transparent border-b border-slate-200 dark:border-white/20 text-slate-900 dark:text-[#ededed] font-bold focus:outline-none focus:border-blue-500 dark:focus:border-white/60 transition-colors hover:border-slate-300 dark:hover:border-white/40"
                        />
                    </div>
                </div>
                <div className="w-24 md:w-32">
                    <div className="text-[9px] font-bold uppercase text-slate-400 dark:text-white/40 mb-1.5 flex justify-between">
                        <span>Progresso</span>
                        <span className="text-slate-900 dark:text-[#ededed]">{totalRealVol}/{product.targetVolume}</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500 dark:bg-[#0070f3] transition-all duration-500" style={{ width: `${Math.min((totalRealVol / Math.max(product.targetVolume, 1)) * 100, 100)}%`}} />
                    </div>
                </div>
                
                <div onClick={(e) => e.stopPropagation()}>
                    <ParetoDelete
                        severity="medium"
                        open={deleteOpen}
                        onOpenChange={setDeleteOpen}
                        onConfirm={() => onRemove(productIndex)}
                        itemName="este produto da meta"
                        title="Remover Produto?"
                        trigger={
                            <button 
                                className="p-1.5 md:p-2 -mr-2 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 dark:text-white/10 dark:hover:text-[#f43f5e] dark:hover:bg-[#f43f5e]/10 transition-colors md:opacity-0 md:group-hover/row:opacity-100"
                                title="Excluir Produto"
                            >
                                <Trash2 className="w-4 h-4" />
                            </button>
                        }
                    />
                </div>
            </div>
        </div>
    )
}

export function LunetaTable({
    products, periods, currentPeriodNumber,
    onVolumeChange, onMarginChange, onSpendMarginChange, onTargetPriceChange, onRemoveProduct,
    performanceData, calculationMode, onCalculationModeChange
}: LunetaTableProps) {
    const [expandedRows, setExpandedRows] = useState<string[]>([])
    const [simulatingPeriod, setSimulatingPeriod] = useState<{
        productIndex: number;
        periodIndex: number;
        marketplaceId?: string;
        productName: string;
        sku: string;
        weekNumber: number;
        volumeGoal: number;
        currentMargin: number;
        cost: number;
        taxCredit: number;
    } | null>(null)
    const configs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()

    const toggleRow = (id: string) => {
        setExpandedRows(prev =>
            prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]
        )
    }

    if (products.length === 0) return null

    return (
        <div className="space-y-4">
            <div className="flex justify-end">
                <div className="bg-slate-100 dark:bg-white/[0.04] p-1 rounded-lg inline-flex items-center">
                    <button
                        onClick={() => onCalculationModeChange('margin')}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${calculationMode === 'margin' ? 'bg-white dark:bg-[#1a1a1a] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-white/50 hover:text-slate-700 dark:hover:text-white/80'}`}
                    >
                        Modo: Margem (%)
                    </button>
                    <button
                        onClick={() => onCalculationModeChange('price')}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${calculationMode === 'price' ? 'bg-white dark:bg-[#1a1a1a] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-white/50 hover:text-slate-700 dark:hover:text-white/80'}`}
                    >
                        Modo: Preço (R$)
                    </button>
                </div>
            </div>

        <div className="border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0a0a0a] rounded-2xl overflow-hidden shadow-sm">
            <div className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                {products.map((product, pi) => {
                    const isExpanded = expandedRows.includes(product.sku)
                    const volumes = distributeVolume(product.targetVolume, periods.length)
                    const perf = performanceData?.products?.find(p => p.product_code?.trim() === product.sku?.trim())
                    const totalRealVol = perf?.periods.reduce((sum, p) => sum + (p.real_vol || 0), 0) || 0

                    return (
                        <div key={product.materialId + pi} className="transition-colors group/row">
                            <ProductCompactRow 
                                product={product} 
                                productIndex={pi}
                                isExpanded={isExpanded} 
                                onExpand={() => toggleRow(product.sku)}
                                onRemove={onRemoveProduct}
                                onVolumeChange={onVolumeChange}
                                totalRealVol={totalRealVol}
                            />
                            
                            {isExpanded && (
                                <div className="bg-slate-50/50 dark:bg-[#050505] border-t border-slate-100 dark:border-white/[0.04] animate-in slide-in-from-top-2 duration-300">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-sm whitespace-nowrap">
                                            <thead>
                                                <tr className="border-b border-slate-200 dark:border-white/10 text-[10px] uppercase tracking-wider text-slate-500 dark:text-white/40 bg-slate-100/50 dark:bg-white/[0.02]">
                                                    <th className="px-6 py-3 font-bold">Período</th>
                                                    <th className="px-2 py-3 font-bold w-16 text-center">Vendas</th>
                                                    <th className="px-2 py-3 font-bold w-16 text-center">Meta</th>
                                                    {calculationMode === 'margin' ? (
                                                        <>
                                                            <th className="px-6 py-3 font-bold w-32 text-center">Margem Alvo</th>
                                                            <th className="px-6 py-3 font-bold w-32 text-center">Margem p/ Gastar</th>
                                                            <th className="px-6 py-3 font-bold">Preço por Marketplace (R$)</th>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <th className="px-6 py-3 font-bold w-32 text-center">Preço Venda</th>
                                                            <th className="px-6 py-3 font-bold w-32 text-center">Margem p/ Gastar</th>
                                                            <th className="px-6 py-3 font-bold">Margem Resultante (%)</th>
                                                        </>
                                                    )}
                                                    <th className="px-6 py-3 font-bold w-20 text-center">Ações</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                                                {periods.map((period, wi) => {
                                                    const isCurrent = period.number === currentPeriodNumber
                                                    const planVol = volumes[wi]
                                                    const targetMargin = product.weeklyTargetMargins?.[wi] || 0
                                                    const targetSpendMargin = product.weeklySpendMargins?.[wi] || 0
                                                    const targetPrice = product.weeklyTargetPrices?.[wi] || 0
                                                    
                                                    const finalMinMargin = targetMargin - targetSpendMargin
                                                    
                                                    const calculatedPrices = calculationMode === 'margin' 
                                                        ? calcMarketplacePrices(targetMargin, product.cost, product.taxCredit, configs, marketplaceConfigs)
                                                        : []
                                                        
                                                    const calculatedMinPrices = calculationMode === 'margin' && targetSpendMargin > 0
                                                        ? calcMarketplacePrices(finalMinMargin, product.cost, product.taxCredit, configs, marketplaceConfigs)
                                                        : []
                                                        
                                                    const calculatedMargins = calculationMode === 'price'
                                                        ? calcMarketplaceMargins(targetPrice, product.cost, product.taxCredit, configs, marketplaceConfigs)
                                                        : []

                                                    const pPerf = perf?.periods.find(p => p.period === period.number)

                                                    return (
                                                        <tr key={period.number} className={`hover:bg-slate-100/50 dark:hover:bg-white/[0.02] transition-colors ${isCurrent ? 'bg-blue-50/30 dark:bg-[#0070f3]/10' : ''}`}>
                                                            <td className="px-6 py-3">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-medium text-sm text-slate-700 dark:text-white/50">{period.label.split(' - ')[0]} (P{period.number})</span>
                                                                    {isCurrent && <span className="text-[9px] uppercase text-blue-700 dark:text-[#3291ff] font-bold dark:bg-transparent">Atual</span>}
                                                                </div>
                                                            </td>
                                                            <td className="px-2 py-3 text-center">
                                                                <div className="flex items-center justify-center gap-1.5">
                                                                    <span className="font-mono font-bold text-slate-900 dark:text-[#ededed]">{pPerf?.real_vol || 0}</span>
                                                                    {pPerf && (
                                                                        <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: pPerf.status === 'success' ? '#10b981' : pPerf.status === 'danger' ? '#ef4444' : '#f59e0b' }} />
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="px-2 py-3 text-center font-medium text-sm text-slate-500 dark:text-[#ededed]">
                                                                {planVol} un
                                                            </td>
                                                            
                                                            {calculationMode === 'margin' ? (
                                                                <td className="px-4 py-2">
                                                                    <div className="relative flex items-center max-w-[100px] mx-auto">
                                                                        <input 
                                                                            type="number"
                                                                            value={targetMargin || ''}
                                                                            onChange={(e) => onMarginChange(pi, wi, Number(e.target.value))}
                                                                            className={`w-full font-mono text-slate-900 dark:text-[#ededed] font-semibold bg-white dark:bg-transparent border border-slate-200 dark:border-white/20 hover:border-slate-300 dark:hover:border-white/40 rounded pr-6 pl-2 py-1.5 focus:outline-none focus:border-blue-500 dark:focus:border-white/50 focus:ring-1 focus:ring-blue-500 dark:focus:ring-white/50 disabled:opacity-50 disabled:bg-slate-50 dark:disabled:bg-white/[0.02] transition-colors text-right`}
                                                                        />
                                                                        <span className="absolute right-2 text-[11px] font-bold text-slate-400 dark:text-white/40 pointer-events-none">%</span>
                                                                    </div>
                                                                </td>
                                                            ) : (
                                                                <td className="px-4 py-2">
                                                                    <div className="relative flex items-center max-w-[110px] mx-auto">
                                                                        <span className="absolute left-2 text-[11px] font-bold text-slate-400 dark:text-white/40 pointer-events-none">R$</span>
                                                                        <input 
                                                                            type="number"
                                                                            value={targetPrice || ''}
                                                                            onChange={(e) => onTargetPriceChange(pi, wi, Number(e.target.value))}
                                                                            className={`w-full font-mono text-slate-900 dark:text-[#ededed] font-semibold bg-white dark:bg-transparent border border-slate-200 dark:border-white/20 hover:border-slate-300 dark:hover:border-white/40 rounded pl-7 pr-2 py-1.5 focus:outline-none focus:border-blue-500 dark:focus:border-white/50 focus:ring-1 focus:ring-blue-500 dark:focus:ring-white/50 disabled:opacity-50 disabled:bg-slate-50 dark:disabled:bg-white/[0.02] transition-colors text-right`}
                                                                        />
                                                                    </div>
                                                                </td>
                                                            )}
                                                            
                                                            <td className="px-4 py-2">
                                                                <div className="relative flex items-center max-w-[100px] mx-auto">
                                                                    <input 
                                                                        type="number"
                                                                        value={targetSpendMargin || ''}
                                                                        onChange={(e) => onSpendMarginChange(pi, wi, Number(e.target.value))}
                                                                        className={`w-full font-mono text-slate-900 dark:text-[#ededed] font-semibold bg-white dark:bg-transparent border border-slate-200 dark:border-white/20 hover:border-slate-300 dark:hover:border-white/40 rounded pr-6 pl-2 py-1.5 focus:outline-none focus:border-blue-500 dark:focus:border-white/50 focus:ring-1 focus:ring-blue-500 dark:focus:ring-white/50 disabled:opacity-50 disabled:bg-slate-50 dark:disabled:bg-white/[0.02] transition-colors text-right text-amber-600 dark:text-amber-500`}
                                                                    />
                                                                    <span className="absolute right-2 text-[11px] font-bold text-amber-500/50 pointer-events-none">%</span>
                                                                </div>
                                                            </td>

                                                            <td className="px-6 py-2">
                                                                {calculationMode === 'margin' ? (
                                                                    <div className="flex items-start gap-1.5 flex-wrap">
                                                                        {calculatedPrices.map(m => {
                                                                            const minPrice = calculatedMinPrices.find(mp => mp.id === m.id)?.price || 0
                                                                            return (
                                                                                <button 
                                                                                    key={m.id} 
                                                                                    type="button"
                                                                                    onClick={() => setSimulatingPeriod({ productIndex: pi, periodIndex: wi, marketplaceId: m.id, productName: product.name, sku: product.sku, weekNumber: period.number, volumeGoal: planVol, currentMargin: targetMargin, cost: product.cost, taxCredit: product.taxCredit || 0 })}
                                                                                    className="flex flex-col bg-white dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.04] shadow-sm hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md transition-all rounded overflow-hidden text-[10px] text-left"
                                                                                >
                                                                                    <div className="flex items-center gap-1.5 px-2 py-1 w-full justify-between">
                                                                                        <span className={`font-medium ${m.color}`}>{m.name}</span>
                                                                                        <span className="font-mono font-bold text-slate-900 dark:text-white/80">
                                                                                            {fmt.format(m.price)}
                                                                                        </span>
                                                                                    </div>
                                                                                    {targetSpendMargin > 0 && (
                                                                                        <div className="flex items-center gap-1 w-full bg-slate-50 dark:bg-white/[0.02] px-2 py-0.5 border-t border-slate-100 dark:border-white/[0.04] justify-center">
                                                                                            <span className="text-[9px] text-slate-400 dark:text-white/40">Mín</span>
                                                                                            <span className="font-mono text-[9px] font-medium text-amber-600 dark:text-amber-500/80">
                                                                                                {fmt.format(minPrice)}
                                                                                            </span>
                                                                                        </div>
                                                                                    )}
                                                                                </button>
                                                                            )
                                                                        })}
                                                                    </div>
                                                                ) : (
                                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                                        {calculatedMargins.map(m => (
                                                                            <button 
                                                                                key={m.id} 
                                                                                type="button"
                                                                                onClick={() => setSimulatingPeriod({ productIndex: pi, periodIndex: wi, marketplaceId: m.id, productName: product.name, sku: product.sku, weekNumber: period.number, volumeGoal: planVol, currentMargin: targetMargin, cost: product.cost, taxCredit: product.taxCredit || 0 })}
                                                                                className="flex items-center gap-1.5 bg-white dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.04] shadow-sm hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md transition-all px-2 py-1 rounded text-[10px] text-left"
                                                                            >
                                                                                <span className={`font-medium ${m.color}`}>{m.name}</span>
                                                                                <span className={`font-mono font-bold ${m.marginPct < finalMinMargin ? 'text-red-500' : 'text-slate-900 dark:text-white/80'}`}>
                                                                                    {m.marginPct.toFixed(1)}%
                                                                                </span>
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td className="px-6 py-2 text-center">
                                                                <button
                                                                    onClick={() => setSimulatingPeriod({
                                                                        productIndex: pi,
                                                                        periodIndex: wi,
                                                                        productName: product.name,
                                                                        sku: product.sku,
                                                                        weekNumber: period.number,
                                                                        volumeGoal: planVol,
                                                                        currentMargin: targetMargin,
                                                                        cost: product.cost,
                                                                        taxCredit: product.taxCredit || 0
                                                                    })}
                                                                    className="p-1.5 rounded text-slate-400 dark:text-white/40 hover:text-blue-600 dark:hover:text-[#ededed] hover:bg-blue-50 dark:hover:bg-white/[0.04] transition-colors"
                                                                    title="Editar Margem / Ver Simulador"
                                                                >
                                                                    <Pencil className="w-3.5 h-3.5" />
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    )
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>
            {simulatingPeriod && (
                <GoalMarginSimulator
                    key={`${simulatingPeriod.sku}-${simulatingPeriod.weekNumber}-${simulatingPeriod.currentMargin}`}
                    isOpen={!!simulatingPeriod}
                    onOpenChange={(open) => !open && setSimulatingPeriod(null)}
                    productName={simulatingPeriod.productName}
                    sku={simulatingPeriod.sku}
                    weekNumber={simulatingPeriod.weekNumber}
                    volumeGoal={simulatingPeriod.volumeGoal}
                    currentMargin={simulatingPeriod.currentMargin}
                    cost={simulatingPeriod.cost}
                    taxCredit={simulatingPeriod.taxCredit}
                    initialMarketplaceId={simulatingPeriod.marketplaceId}
                    lockMarketplace={!!simulatingPeriod.marketplaceId}
                    onSave={(newMargin) => {
                        onMarginChange(simulatingPeriod.productIndex, simulatingPeriod.periodIndex, newMargin)
                        setSimulatingPeriod(null)
                    }}
                />
            )}
        </div>
        </div>
    )
}
