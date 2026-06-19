'use client'

import { useMemo } from 'react'
import { Loader2, Plus, Store } from 'lucide-react'
import { useAdsWeeklyGrid } from '@/hooks/use-ads'
import { cn } from '@/lib/utils'

const formatCurrency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

export function Variant4Cards() {
    const { data: grid = [], isLoading } = useAdsWeeklyGrid('2026-06-15')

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
                    marketplaces: [] 
                })
            }
            const group = map.get(key)
            group.total_budget += row.weekly_budget
            group.total_spent += row.weekly_spent
            group.marketplaces.push(row)
        })
        return Array.from(map.values())
    }, [grid])

    if (isLoading) return <div className="flex h-48 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>

    return (
        <div className="space-y-6">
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
                        Adicionar Produto
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {groupedProducts.map(group => (
                    <div key={group.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                        <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex items-start justify-between">
                            <div>
                                <h3 className="text-lg font-bold text-slate-900">{group.product_name}</h3>
                                <div className="flex items-center gap-4 mt-2">
                                    <div>
                                        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Orçamento:</span>
                                        <span className="text-sm font-bold text-slate-900 ml-1">{formatCurrency(group.total_budget)}</span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Gasto:</span>
                                        <span className="text-sm font-bold text-slate-900 ml-1">{formatCurrency(group.total_spent)}</span>
                                    </div>
                                </div>
                            </div>
                            <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold uppercase tracking-widest hover:bg-blue-100 transition-colors shrink-0">
                                <Plus className="h-3 w-3" /> Mktplace
                            </button>
                        </div>
                        
                        <div className="p-5 flex-1 bg-white space-y-6">
                            {group.marketplaces.map((m: any) => (
                                <div key={m.marketplace ?? m.channel} className="space-y-3">
                                    <div className="flex items-center gap-2">
                                        <Store className="h-4 w-4 text-slate-400" />
                                        <h4 className="text-sm font-bold text-slate-700">{m.marketplace ?? m.channel}</h4>
                                    </div>
                                    
                                    <div className="grid grid-cols-7 gap-1.5">
                                        {m.days.map((day: any, i: number) => (
                                            <div key={day.date} className="border border-slate-100 rounded-md p-1.5 flex flex-col gap-1.5 bg-slate-50/50">
                                                <div className="text-center text-[9px] font-bold uppercase text-slate-400">
                                                    {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom'][i]}
                                                </div>
                                                <input type="text" placeholder="Orç" defaultValue={day.budget} className="w-full h-6 rounded border border-slate-200 text-[10px] px-1 text-center outline-none focus:border-blue-500" title="Orçamento" />
                                                <input type="text" placeholder="Gst" defaultValue={day.spent} className="w-full h-6 rounded border border-slate-200 text-[10px] px-1 text-center outline-none focus:border-blue-500" title="Gasto" />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}
