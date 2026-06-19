'use client'

import { useMemo } from 'react'
import { Loader2, Plus } from 'lucide-react'
import { useAdsWeeklyGrid } from '@/hooks/use-ads'

const formatCurrency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

export function Variant5Dense() {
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
        <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                <div className="flex items-center gap-2">
                    <span className="font-bold uppercase text-slate-500">Tipo:</span>
                    <select className="h-7 rounded border border-slate-200 px-2 bg-white outline-none">
                        <option>Orçamento Diário</option>
                        <option>Campanha GMV</option>
                    </select>
                </div>
                <div className="flex items-center gap-2 ml-4">
                    <span className="font-bold uppercase text-slate-500">Produto:</span>
                    <input type="text" placeholder="Buscar..." className="h-7 w-48 rounded border border-slate-200 px-2 bg-white outline-none" />
                </div>
                <button className="h-7 px-3 ml-2 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-700">
                    Add
                </button>
            </div>

            <div className="overflow-x-auto rounded border border-slate-200 bg-white">
                <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                        <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 uppercase font-bold tracking-wider">
                            <th className="p-2 border-r border-slate-200 w-48">Produto / Mktplace</th>
                            <th className="p-2 border-r border-slate-200 text-center w-24">Orç / Gst</th>
                            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom'].map(day => (
                                <th key={day} className="p-2 border-r border-slate-200 text-center">{day}</th>
                            ))}
                            <th className="p-2 text-center w-16">Ações</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                        {groupedProducts.map(group => (
                            <optgroup key={group.id} className="contents">
                                {/* Linha do Produto Pai */}
                                <tr className="bg-slate-50/80 font-bold text-slate-800 border-b-2 border-slate-200">
                                    <td className="p-2 border-r border-slate-200 truncate" title={group.product_name}>
                                        {group.product_name}
                                    </td>
                                    <td className="p-2 border-r border-slate-200 text-center">
                                        <div className="flex flex-col">
                                            <span className="text-slate-500">{formatCurrency(group.total_budget)}</span>
                                            <span className="text-slate-800">{formatCurrency(group.total_spent)}</span>
                                        </div>
                                    </td>
                                    <td colSpan={7} className="p-2 border-r border-slate-200 text-slate-400 font-medium">
                                        {group.marketplaces.length} marketplaces ativos
                                    </td>
                                    <td className="p-2 text-center">
                                        <button className="p-1 rounded hover:bg-slate-200 text-blue-600 transition-colors" title="Adicionar Marketplace">
                                            <Plus className="h-4 w-4 mx-auto" />
                                        </button>
                                    </td>
                                </tr>
                                
                                {/* Linhas dos Marketplaces */}
                                {group.marketplaces.map((m: any) => (
                                    <tr key={m.marketplace ?? m.channel} className="group hover:bg-blue-50/30 transition-colors">
                                        <td className="p-2 border-r border-slate-200 pl-6 text-slate-600 font-semibold flex items-center gap-2">
                                            <div className="w-1 h-full bg-slate-200 rounded-full" />
                                            {m.marketplace ?? m.channel}
                                        </td>
                                        <td className="p-2 border-r border-slate-200 text-center">
                                            <div className="flex flex-col gap-1">
                                                <span className="text-slate-400">{formatCurrency(m.weekly_budget)}</span>
                                                <span className="text-slate-700">{formatCurrency(m.weekly_spent)}</span>
                                            </div>
                                        </td>
                                        {m.days.map((day: any) => (
                                            <td key={day.date} className="p-1 border-r border-slate-200 align-top">
                                                <div className="flex flex-col gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                                                    <input 
                                                        type="text" 
                                                        defaultValue={day.budget} 
                                                        placeholder="Orç"
                                                        className="w-16 h-5 rounded-[2px] border border-transparent hover:border-slate-300 focus:border-blue-500 bg-transparent hover:bg-white focus:bg-white text-[10px] px-1 text-right outline-none transition-all" 
                                                        title="Orçamento" 
                                                    />
                                                    <input 
                                                        type="text" 
                                                        defaultValue={day.spent} 
                                                        placeholder="Gst"
                                                        className="w-16 h-5 rounded-[2px] border border-transparent hover:border-slate-300 focus:border-blue-500 bg-transparent hover:bg-white focus:bg-white text-[10px] px-1 text-right outline-none transition-all" 
                                                        title="Gasto" 
                                                    />
                                                </div>
                                            </td>
                                        ))}
                                        <td className="p-2 text-center text-slate-300">...</td>
                                    </tr>
                                ))}
                            </optgroup>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    )
}
