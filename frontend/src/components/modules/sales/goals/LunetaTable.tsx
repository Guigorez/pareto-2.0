'use client'

import React, { useState } from "react"
import { Trash2, ChevronDown, ChevronUp, CheckCircle, Save } from "lucide-react"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { resolveMarketplaceCommission } from "@/lib/marketplace-rules"
import { cn } from "@/lib/utils"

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

const marketplaces = [
    { id: 'web', name: 'SITE', commission: 5, color: 'text-white' },
    { id: 'amz', name: 'AMZN', commission: 11, color: 'text-[#f5a623]' },
    { id: 'ml',  name: 'MELI', commission: 16, color: 'text-[#ffe600]' },
    { id: 'sho', name: 'SHOP', commission: 20, color: 'text-[#ee4d2d]' },
]

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function distributeVolume(total: number, count: number): number[] {
    if (count <= 0) return []
    const base = Math.floor(total / count)
    const remainder = total % count
    return Array.from({ length: count }, (_, i) =>
        i === count - 1 ? base + remainder : base
    )
}

function calcMarketplaceMargins(price: number, cost: number, taxCredit: number = 0, globalConfigs: any, marketplaceConfigs: Record<string, any>) {
    if (price <= 0) return marketplaces.map(mp => ({ ...mp, marginPct: 0 }))
    
    return marketplaces.map(mp => {
        const mkpConfig = marketplaceConfigs[mp.name] || {}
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

function ProductCompactRow({ product, productIndex, isExpanded, onExpand, onRemove, onVolumeChange, totalRealVol }: any) {
    return (
        <div 
            className={`flex flex-col md:flex-row md:items-center justify-between p-4 md:p-5 cursor-pointer hover:bg-slate-50 transition-colors group/row ${isExpanded ? 'bg-slate-50' : ''}`}
            onClick={onExpand}
        >
            <div className="flex items-center gap-4 md:gap-6 flex-1 mb-4 md:mb-0">
                <div className="w-7 h-7 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-400 shrink-0 shadow-sm">
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
                <div className="min-w-0 pr-4">
                    <h3 className="font-semibold text-slate-900 text-[15px] md:text-base truncate group-hover/row:text-blue-700 transition-colors">{product.name}</h3>
                    <div className="text-[10px] font-mono text-slate-400 uppercase mt-0.5 tracking-widest truncate">{product.sku}</div>
                </div>
            </div>

            <div className="flex items-center justify-between md:justify-end gap-6 md:gap-8 shrink-0 ml-[44px] md:ml-0">
                <div className="text-right">
                    <div className="text-[9px] font-bold uppercase text-slate-400 mb-1">Estoque</div>
                    <div className="font-mono text-xs md:text-sm text-slate-900 font-medium">{product.stock} un</div>
                </div>
                <div className="text-right">
                    <div className="text-[9px] font-bold uppercase text-slate-400 mb-1">Meta Mensal</div>
                    <div className="flex items-center gap-2 justify-end">
                        <input 
                            type="number" 
                            value={product.targetVolume || 0}
                            onChange={(e) => onVolumeChange(productIndex, Number(e.target.value))}
                            onClick={(e) => e.stopPropagation()}
                            className="w-16 text-right font-mono text-base md:text-lg bg-transparent border-b border-slate-200 text-slate-900 font-bold focus:outline-none focus:border-blue-500 transition-colors hover:border-slate-300"
                        />
                    </div>
                </div>
                <div className="w-24 md:w-32">
                    <div className="text-[9px] font-bold uppercase text-slate-400 mb-1.5 flex justify-between">
                        <span>Progresso</span>
                        <span className="text-slate-900">{totalRealVol}/{product.targetVolume}</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500 transition-all duration-500" style={{ width: `${Math.min((totalRealVol / Math.max(product.targetVolume, 1)) * 100, 100)}%`}} />
                    </div>
                </div>
                
                <button 
                    onClick={(e) => { e.stopPropagation(); onRemove(productIndex); }}
                    className="p-1.5 md:p-2 -mr-2 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors md:opacity-0 md:group-hover/row:opacity-100"
                    title="Excluir Produto"
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>
        </div>
    )
}

export function LunetaTable({
    products, periods, currentPeriodNumber,
    onVolumeChange, onPriceChange, onRemoveProduct,
    performanceData
}: LunetaTableProps) {
    const [expandedRows, setExpandedRows] = useState<string[]>([])
    const configs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()

    const toggleRow = (id: string) => {
        setExpandedRows(prev =>
            prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]
        )
    }

    if (products.length === 0) return null

    return (
        <div className="border border-slate-200 bg-white rounded-2xl overflow-hidden shadow-sm">
            <div className="divide-y divide-slate-100">
                {products.map((product, pi) => {
                    const isExpanded = expandedRows.includes(product.sku)
                    const volumes = distributeVolume(product.targetVolume, periods.length)
                    const perf = performanceData?.products?.find(p => p.product_code === product.sku)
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
                                <div className="bg-slate-50/50 border-t border-slate-100 animate-in slide-in-from-top-2 duration-300">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-sm whitespace-nowrap">
                                            <thead>
                                                <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500 bg-slate-100/50">
                                                    <th className="px-6 py-3 font-bold">Período</th>
                                                    <th className="px-6 py-3 font-bold text-right w-24">Vol. Alvo</th>
                                                    <th className="px-6 py-3 font-bold w-40">Preço Alvo (R$)</th>
                                                    <th className="px-6 py-3 font-bold min-w-[280px]">Margem por Marketplace (MC%)</th>
                                                    <th className="px-6 py-3 font-bold w-32">Realizado</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {periods.map((period, wi) => {
                                                    const isCurrent = period.number === currentPeriodNumber
                                                    const isPast = period.number < currentPeriodNumber
                                                    const planVol = volumes[wi]
                                                    const price = product.weeklyPrices[wi] || 0
                                                    const margins = calcMarketplaceMargins(price, product.cost, product.taxCredit, configs, marketplaceConfigs)
                                                    const pPerf = perf?.periods.find(p => p.period === period.number)

                                                    return (
                                                        <tr key={period.number} className={`hover:bg-slate-100/50 transition-colors ${isCurrent ? 'bg-blue-50/30' : ''}`}>
                                                            <td className="px-6 py-3">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-mono font-medium text-slate-700">{period.label.split(' - ')[0]} (P{period.number})</span>
                                                                    {isCurrent && <span className="text-[9px] uppercase text-blue-700 font-bold px-1.5 py-0.5 rounded bg-blue-100">Atual</span>}
                                                                </div>
                                                            </td>
                                                            <td className="px-6 py-3 text-right font-mono text-slate-500 font-medium">
                                                                {planVol} un
                                                            </td>
                                                            <td className="px-6 py-2">
                                                                <input 
                                                                    type="number"
                                                                    value={price || ''}
                                                                    onChange={(e) => onPriceChange(pi, wi, Number(e.target.value))}
                                                                    disabled={isPast}
                                                                    className={`w-full font-mono text-slate-900 font-semibold bg-white border border-slate-200 hover:border-slate-300 rounded px-2 py-1.5 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:opacity-50 disabled:bg-slate-50 transition-colors`}
                                                                />
                                                            </td>
                                                            <td className="px-6 py-2">
                                                                {/* Pílulas de Margem Horizontal na Planilha */}
                                                                <div className="flex items-center gap-1.5">
                                                                    {margins.map(m => (
                                                                        <div key={m.id} className="flex items-center gap-1.5 bg-white border border-slate-200 shadow-sm px-2 py-1 rounded text-[10px]">
                                                                            <span className="text-slate-500 font-medium">{m.name}</span>
                                                                            <span className={`font-mono font-bold ${m.marginPct >= 20 ? 'text-emerald-600' : m.marginPct > 0 ? 'text-amber-500' : 'text-red-500'}`}>
                                                                                {m.marginPct.toFixed(1)}%
                                                                            </span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </td>
                                                            <td className="px-6 py-3">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-mono font-bold text-slate-900">{pPerf?.real_vol || 0}</span>
                                                                    {pPerf && (
                                                                        <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: pPerf.status === 'success' ? '#10b981' : pPerf.status === 'danger' ? '#ef4444' : '#f59e0b' }} />
                                                                    )}
                                                                </div>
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
        </div>
    )
}
