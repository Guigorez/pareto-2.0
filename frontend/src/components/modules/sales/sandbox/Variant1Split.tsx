'use client'

import { useMemo, useState } from 'react'
import { ChevronRight, Loader2, Calendar } from 'lucide-react'
import { useAdsWeeklyGrid, type AdSpendWeeklyGrid } from '@/hooks/use-ads'
import { cn } from '@/lib/utils'

const formatCurrency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
const formatPct = (value: number) => `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(value)}%`
const getMonday = (date: Date) => { const d = new Date(date); const day = d.getDay(); d.setDate(d.getDate() - day + (day === 0 ? -6 : 1)); d.setHours(0, 0, 0, 0); return d }
const formatDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export function Variant1Split() {
    const weekStartStr = formatDate(getMonday(new Date()))
    const { data: grid = [], isLoading } = useAdsWeeklyGrid(weekStartStr)
    const [selectedMarketplace, setSelectedMarketplace] = useState<AdSpendWeeklyGrid | null>(null)

    const groupedProducts = useMemo(() => {
        const map = new Map<string, any>()
        grid.forEach((row) => {
            const key = row.ads_group_id ? `group-${row.ads_group_id}` : `sku-${row.product_sku.trim()}`
            if (!map.has(key)) {
                map.set(key, { 
                    id: key, 
                    product_name: row.product_name || row.product_sku, 
                    marketplaces: [] 
                })
            }
            map.get(key).marketplaces.push(row)
        })
        return Array.from(map.values())
    }, [grid])

    if (isLoading) return <div className="flex h-48 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>

    return (
        <div className="flex flex-col lg:flex-row h-[700px] border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
            {/* Left Column: Master List */}
            <div className="w-full lg:w-[350px] border-r border-slate-200 bg-[#fafafa] flex flex-col overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-white">
                    <h2 className="text-[10px] font-bold text-[#171717] uppercase tracking-[0.2em]">Meus Marketplaces</h2>
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-6">
                    {groupedProducts.map(group => (
                        <div key={group.id} className="space-y-2">
                            <div className="text-[10px] font-bold uppercase tracking-widest text-[#999999] px-1">
                                {group.product_name}
                            </div>
                            <div className="space-y-1">
                                {group.marketplaces.map((m: any) => {
                                    const rowId = m.ads_group_id ? `group-${m.ads_group_id}-${m.marketplace ?? m.channel}` : `sku-${m.product_sku.trim()}-${m.marketplace ?? m.channel}`
                                    const isActive = selectedMarketplace && (selectedMarketplace.ads_group_id === m.ads_group_id && selectedMarketplace.product_sku === m.product_sku && selectedMarketplace.marketplace === m.marketplace)
                                    
                                    return (
                                        <button
                                            key={rowId}
                                            onClick={() => setSelectedMarketplace(m)}
                                            className={cn(
                                                "w-full text-left px-3 py-3 rounded-xl flex items-center justify-between transition-all",
                                                isActive ? "bg-white shadow-[0_2px_8px_-2px_rgba(0,0,0,0.08)] border border-slate-200 text-[#0a72ef]" : "hover:bg-slate-100 text-slate-700 border border-transparent"
                                            )}
                                        >
                                            <div>
                                                <div className={cn("text-xs font-bold", isActive ? "text-[#0a72ef]" : "text-[#171717]")}>
                                                    {m.marketplace ?? m.channel}
                                                </div>
                                                <div className="text-[10px] text-slate-500 font-medium tracking-wide mt-0.5">
                                                    Orç: {formatCurrency(m.weekly_budget)}
                                                </div>
                                            </div>
                                            <ChevronRight className={cn("h-4 w-4 transition-transform", isActive ? "text-[#0a72ef] translate-x-1" : "text-slate-300")} />
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Right Column: Detail View */}
            <div className="flex-1 bg-white overflow-y-auto relative">
                {selectedMarketplace ? (
                    <div className="p-8 max-w-3xl mx-auto space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
                        <div>
                            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 text-[9px] font-bold uppercase tracking-widest mb-4">
                                Execução Diária
                            </div>
                            <h2 className="text-3xl font-semibold tracking-tight text-[#171717]">
                                {selectedMarketplace.marketplace ?? selectedMarketplace.channel}
                            </h2>
                            <p className="text-[#666666] text-sm mt-1">
                                {selectedMarketplace.product_name || selectedMarketplace.product_sku}
                            </p>
                        </div>
                        
                        <div className="grid grid-cols-3 gap-4 p-5 rounded-2xl bg-[#fafafa] border border-slate-100 shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]">
                            <div>
                                <div className="text-[10px] font-bold uppercase tracking-widest text-[#999999]">Orçamento Semanal</div>
                                <div className="text-xl font-black text-[#171717] mt-1">{formatCurrency(selectedMarketplace.weekly_budget)}</div>
                            </div>
                            <div>
                                <div className="text-[10px] font-bold uppercase tracking-widest text-[#999999]">Gasto Atual</div>
                                <div className="text-xl font-black text-[#171717] mt-1">{formatCurrency(selectedMarketplace.weekly_spent)}</div>
                            </div>
                            <div>
                                <div className="text-[10px] font-bold uppercase tracking-widest text-[#999999]">ACOS</div>
                                <div className="text-xl font-black text-[#0a72ef] mt-1">{(selectedMarketplace.weekly_acos && selectedMarketplace.weekly_acos > 0) ? formatPct(selectedMarketplace.weekly_acos) : '--'}</div>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#171717] border-b border-[#f0f0f0] pb-2">Dias da Semana</h3>
                            <div className="space-y-3">
                                {selectedMarketplace.days.map((day: any, i: number) => (
                                    <div key={day.date} className="flex items-center gap-6 p-4 rounded-xl border border-slate-100 hover:border-blue-200 hover:shadow-sm transition-all bg-white group cursor-default">
                                        <div className="w-16">
                                            <div className="text-xs font-bold text-[#171717] uppercase">
                                                {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom'][i]}
                                            </div>
                                            <div className="text-[10px] text-[#999999] font-medium tracking-wide mt-0.5">{new Date(`${day.date}T00:00:00`).toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit'})}</div>
                                        </div>
                                        
                                        <div className="flex-1 grid grid-cols-3 gap-6">
                                            <div>
                                                <label className="text-[9px] font-bold uppercase tracking-widest text-[#999999] block mb-1">Orçamento</label>
                                                <input type="text" defaultValue={day.budget} className="w-full h-10 rounded-lg border border-[#e5e5e5] px-3 text-xs font-bold text-right focus:border-[#0a72ef] focus:ring-1 focus:ring-[#0a72ef] outline-none transition-all group-hover:bg-[#fafafa]" />
                                            </div>
                                            <div>
                                                <label className="text-[9px] font-bold uppercase tracking-widest text-[#999999] block mb-1">Gasto</label>
                                                <input type="text" defaultValue={day.spent} className="w-full h-10 rounded-lg border border-[#e5e5e5] px-3 text-xs font-bold text-right focus:border-[#0a72ef] focus:ring-1 focus:ring-[#0a72ef] outline-none transition-all group-hover:bg-[#fafafa]" />
                                            </div>
                                            <div>
                                                <label className="text-[9px] font-bold uppercase tracking-widest text-[#999999] block mb-1">Pedidos Ads</label>
                                                <input type="text" defaultValue={day.orders_with_ads} className="w-full h-10 rounded-lg border border-[#e5e5e5] px-3 text-xs font-bold text-right focus:border-[#0a72ef] focus:ring-1 focus:ring-[#0a72ef] outline-none transition-all group-hover:bg-[#fafafa]" />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center h-full text-slate-300 space-y-4">
                        <Calendar className="h-16 w-16 opacity-30" />
                        <p className="font-medium text-sm text-[#999999]">Selecione um marketplace na lista lateral para editar a grade diária.</p>
                    </div>
                )}
            </div>
        </div>
    )
}
