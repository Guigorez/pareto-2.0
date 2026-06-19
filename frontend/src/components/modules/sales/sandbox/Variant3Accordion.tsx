'use client'

import { useMemo, useState } from 'react'
import { Loader2, Plus, ChevronDown, ChevronUp, Store } from 'lucide-react'
import { useAdsWeeklyGrid } from '@/hooks/use-ads'
import { cn } from '@/lib/utils'

const formatCurrency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
const formatPct = (value: number) => `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(value)}%`

export function Variant3Accordion() {
    const { data: grid = [], isLoading } = useAdsWeeklyGrid('2026-06-15')
    const [expandedProducts, setExpandedProducts] = useState<Set<string>>(new Set())
    const [activeMarketplaces, setActiveMarketplaces] = useState<Record<string, string>>({})

    const toggleProduct = (id: string) => {
        setExpandedProducts(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    const selectMarketplace = (groupId: string, mktId: string) => {
        setActiveMarketplaces(prev => ({ ...prev, [groupId]: mktId }))
    }

    const groupedProducts = useMemo(() => {
        const map = new Map<string, any>()
        grid.forEach((row) => {
            const key = row.ads_group_id ? `group-${row.ads_group_id}` : `sku-${row.product_sku.trim()}`
            if (!map.has(key)) {
                map.set(key, { 
                    id: key, 
                    product_name: row.product_name || row.product_sku,
                    total_budget: 0,
                    total_spent: 0,
                    total_orders_with_ads: 0,
                    total_orders: 0,
                    total_ads_revenue: 0,
                    total_revenue: 0,
                    marketplaces: [] 
                })
            }
            const group = map.get(key)
            group.total_budget += row.weekly_budget || 0
            group.total_spent += row.weekly_spent || 0
            group.total_orders_with_ads += row.total_orders_with_ads || 0
            group.total_orders += row.total_orders || 0
            
            const adsRev = (row.weekly_acos && row.weekly_acos > 0) ? (row.weekly_spent / (row.weekly_acos / 100)) : 0;
            const totRev = (row.weekly_tacos && row.weekly_tacos > 0) ? (row.weekly_spent / (row.weekly_tacos / 100)) : 0;
            group.total_ads_revenue += adsRev;
            group.total_revenue += totRev;

            group.marketplaces.push(row)
        })
        
        const groups = Array.from(map.values())
        groups.forEach(g => {
            g.acos = g.total_ads_revenue > 0 ? (g.total_spent / g.total_ads_revenue) * 100 : 0;
            g.tacos = g.total_revenue > 0 ? (g.total_spent / g.total_revenue) * 100 : 0;
        })
        
        return groups
    }, [grid])

    if (isLoading) return <div className="flex h-48 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>

    return (
        <div className="space-y-6">
            {/* NOVO TOPO: Sem marketplace */}
            <div className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex flex-col">
                    <label className="text-[10px] font-bold uppercase text-slate-500 mb-1">Tipo de Orçamento</label>
                    <select className="h-9 rounded-md border border-slate-200 px-3 text-sm bg-white outline-none focus:border-blue-500">
                        <option>Orçamento Diário</option>
                        <option>Campanha GMV</option>
                    </select>
                </div>
                <div className="flex flex-col">
                    <label className="text-[10px] font-bold uppercase text-slate-500 mb-1">Produto / Grupo</label>
                    <input type="text" placeholder="Buscar SKU ou Produto..." className="h-9 w-64 rounded-md border border-slate-200 px-3 text-sm bg-white outline-none focus:border-blue-500" />
                </div>
                <div className="flex flex-col justify-end h-full mt-5">
                    <button className="h-9 px-4 rounded-md bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors">
                        Adicionar Produto à Mesa
                    </button>
                </div>
            </div>

            {/* MESA: Linhas de produtos expansíveis */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="grid grid-cols-12 gap-4 p-4 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                    <div className="col-span-3">Produto</div>
                    <div className="col-span-1 text-right">Orçamento</div>
                    <div className="col-span-1 text-right">Gasto</div>
                    <div className="col-span-1 text-right">Uso</div>
                    <div className="col-span-1 text-right">Ads</div>
                    <div className="col-span-1 text-right">Total</div>
                    <div className="col-span-2 text-right">ACOS semana</div>
                    <div className="col-span-2 text-right">TACOS semana</div>
                </div>

                <div className="divide-y divide-slate-100">
                    {groupedProducts.map(group => {
                        const isExpanded = expandedProducts.has(group.id)
                        return (
                            <div key={group.id} className="flex flex-col">
                                {/* Linha do Produto Pai */}
                                <div 
                                    className="grid grid-cols-12 gap-4 p-4 items-center hover:bg-slate-50 cursor-pointer transition-colors"
                                    onClick={() => toggleProduct(group.id)}
                                >
                                    <div className="col-span-3 flex items-center gap-3 truncate">
                                        <div className="text-slate-400 shrink-0">
                                            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                        </div>
                                        <div className="truncate">
                                            <div className="text-sm font-bold text-slate-900 truncate">{group.product_name}</div>
                                            <div className="text-[10px] text-slate-500 font-medium tracking-wide mt-0.5">
                                                {group.marketplaces.length} Mktplaces
                                            </div>
                                        </div>
                                    </div>
                                    <div className="col-span-1 text-right text-sm font-bold text-slate-600">
                                        {formatCurrency(group.total_budget)}
                                    </div>
                                    <div className="col-span-1 text-right text-sm font-bold text-slate-900">
                                        {formatCurrency(group.total_spent)}
                                    </div>
                                    <div className="col-span-1 text-right text-sm font-bold text-slate-500">
                                        {group.total_budget > 0 ? formatPct((group.total_spent / group.total_budget) * 100) : '0%'}
                                    </div>
                                    <div className="col-span-1 text-right text-sm font-bold text-slate-600">
                                        {group.total_orders_with_ads}
                                    </div>
                                    <div className="col-span-1 text-right text-sm font-bold text-slate-600">
                                        {group.total_orders}
                                    </div>
                                    <div className="col-span-2 text-right text-sm font-bold text-blue-600">
                                        {group.acos > 0 ? formatPct(group.acos) : '--'}
                                    </div>
                                    <div className="col-span-2 text-right text-sm font-bold text-emerald-600">
                                        {group.tacos > 0 ? formatPct(group.tacos) : '--'}
                                    </div>
                                </div>

                                {/* Area Expandida (Accordian) -> Marketplaces e Dias */}
                                {isExpanded && (
                                    <div className="bg-slate-50/50 border-t border-slate-100 p-4 pl-12 space-y-4">
                                        
                                        {/* Horizontal Tabs for Marketplaces */}
                                        <div className="flex flex-wrap items-center gap-2">
                                            {group.marketplaces.map((m: any) => {
                                                const mktId = m.marketplace ?? m.channel;
                                                const isActive = activeMarketplaces[group.id] === mktId || (group.marketplaces[0] === m && !activeMarketplaces[group.id]);
                                                
                                                return (
                                                    <button 
                                                        key={mktId}
                                                        onClick={(e) => { e.stopPropagation(); selectMarketplace(group.id, mktId); }}
                                                        className={cn(
                                                            "flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-bold transition-all",
                                                            isActive 
                                                                ? "bg-white border-blue-200 text-blue-700 shadow-sm" 
                                                                : "bg-transparent border-slate-200 text-slate-500 hover:bg-white hover:border-slate-300"
                                                        )}
                                                    >
                                                        <Store className="h-4 w-4" />
                                                        {mktId}
                                                    </button>
                                                )
                                            })}
                                            
                                            <button 
                                                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-dashed border-slate-300 text-slate-500 text-xs font-bold uppercase tracking-widest hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition-all"
                                                onClick={(e) => { e.stopPropagation(); alert('Abre modal para escolher MKT Place') }}
                                            >
                                                <Plus className="h-4 w-4" /> Add Marketplace
                                            </button>
                                        </div>

                                        {group.marketplaces.map((m: any) => {
                                            const mktId = m.marketplace ?? m.channel;
                                            const isActive = activeMarketplaces[group.id] === mktId || (group.marketplaces[0] === m && !activeMarketplaces[group.id]);
                                            
                                            if (!isActive) return null;

                                            return (
                                                <div key={mktId} className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm animate-in fade-in slide-in-from-top-2 duration-200">
                                                    
                                                    {/* MARKETPLACE METRICS */}
                                                    <div className="flex items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-100">
                                                        <div className="grid grid-cols-6 gap-6 w-full">
                                                            <div>
                                                                <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Orçamento</div>
                                                                <div className="text-sm font-bold text-slate-700">{formatCurrency(m.weekly_budget)}</div>
                                                            </div>
                                                            <div>
                                                                <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Gasto</div>
                                                                <div className="text-sm font-bold text-slate-700">{formatCurrency(m.weekly_spent)}</div>
                                                            </div>
                                                            <div>
                                                                <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Ads (Peds)</div>
                                                                <div className="text-sm font-bold text-slate-700">{m.total_orders_with_ads || 0}</div>
                                                            </div>
                                                            <div>
                                                                <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Total (Peds)</div>
                                                                <div className="text-sm font-bold text-slate-700">{m.total_orders || 0}</div>
                                                            </div>
                                                            <div>
                                                                <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">ACOS</div>
                                                                <div className="text-sm font-bold text-blue-600">{(m.weekly_acos && m.weekly_acos > 0) ? formatPct(m.weekly_acos) : '--'}</div>
                                                            </div>
                                                            <div>
                                                                <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">TACOS</div>
                                                                <div className="text-sm font-bold text-emerald-600">{(m.weekly_tacos && m.weekly_tacos > 0) ? formatPct(m.weekly_tacos) : '--'}</div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="grid grid-cols-7 gap-2">
                                                        {m.days.map((day: any, i: number) => (
                                                            <div key={day.date} className="p-2 border border-slate-100 rounded bg-slate-50 space-y-2 flex flex-col">
                                                                <div className="text-center text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200 pb-1">
                                                                    {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom'][i]}
                                                                </div>
                                                                
                                                                <div className="grid grid-cols-2 gap-1.5 mb-1.5">
                                                                    <div>
                                                                        <label className="text-[8px] font-bold uppercase text-slate-400 block mb-0.5">Orç</label>
                                                                        <input type="text" defaultValue={day.budget} className="w-full h-7 rounded border border-slate-200 text-[10px] px-1 text-center outline-none focus:border-blue-500 bg-white" />
                                                                    </div>
                                                                    <div>
                                                                        <label className="text-[8px] font-bold uppercase text-slate-400 block mb-0.5">Gasto</label>
                                                                        <input type="text" defaultValue={day.spent} className="w-full h-7 rounded border border-slate-200 text-[10px] px-1 text-center outline-none focus:border-blue-500 bg-white" />
                                                                    </div>
                                                                </div>
                                                                
                                                                <div className="mb-1.5">
                                                                    <label className="text-[8px] font-bold uppercase text-slate-400 block mb-0.5">Ads (Peds)</label>
                                                                    <input type="text" defaultValue={day.orders_with_ads} className="w-full h-7 rounded border border-slate-200 text-[10px] px-1 text-center outline-none focus:border-blue-500 bg-white" />
                                                                </div>

                                                                <div className="grid grid-cols-1 gap-1 pt-1 mt-auto border-t border-slate-200">
                                                                    <div className="flex justify-between items-center">
                                                                        <span className="text-[8px] font-bold text-slate-400">TOT (PEDS)</span>
                                                                        <span className="text-[9px] font-bold text-slate-700">{day.total_orders || 0}</span>
                                                                    </div>
                                                                    <div className="flex justify-between items-center">
                                                                        <span className="text-[8px] font-bold text-slate-400">ACOS</span>
                                                                        <span className="text-[9px] font-bold text-blue-600">{day.acos ? formatPct(day.acos) : '--'}</span>
                                                                    </div>
                                                                    <div className="flex justify-between items-center">
                                                                        <span className="text-[8px] font-bold text-slate-400">TACOS</span>
                                                                        <span className="text-[9px] font-bold text-emerald-600">{day.tacos ? formatPct(day.tacos) : '--'}</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>
            </div>
        </div>
    )
}
