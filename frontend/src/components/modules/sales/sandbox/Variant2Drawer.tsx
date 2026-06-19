'use client'

import { useState } from 'react'
import { Loader2, Pencil } from 'lucide-react'
import { useAdsWeeklyGrid, type AdSpendWeeklyGrid } from '@/hooks/use-ads'
import { cn } from '@/lib/utils'
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet'

const formatCurrency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
const formatPct = (value: number) => `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(value)}%`
const getMonday = (date: Date) => { const d = new Date(date); const day = d.getDay(); d.setDate(d.getDate() - day + (day === 0 ? -6 : 1)); d.setHours(0, 0, 0, 0); return d }
const formatDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export function Variant2Drawer() {
    const weekStartStr = formatDate(getMonday(new Date()))
    const { data: grid = [], isLoading } = useAdsWeeklyGrid(weekStartStr)
    const [selectedMarketplace, setSelectedMarketplace] = useState<AdSpendWeeklyGrid | null>(null)

    if (isLoading) return <div className="flex h-48 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>

    return (
        <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-[#f0f0f0] bg-white">
                <table className="w-full border-collapse text-left">
                    <thead>
                        <tr className="bg-[#fafafa] border-b border-[#f0f0f0]">
                            <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999]">Produto / Marketplace</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999]">Orcamento</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999]">Gasto</th>
                            <th className="px-4 py-4 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999]">Uso</th>
                            <th className="px-6 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999]">Editar Dia a Dia</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f0f0]">
                        {grid.slice(0, 15).map((row) => {
                            const rowId = row.ads_group_id ? `group-${row.ads_group_id}-${row.marketplace ?? row.channel}` : `sku-${row.product_sku.trim()}-${row.marketplace ?? row.channel}`
                            const rowBudgetUsage = row.weekly_budget > 0 ? (row.weekly_spent / row.weekly_budget) * 100 : 0
                            
                            return (
                                <tr key={rowId} className="group hover:bg-[#fafafa]/50 transition-colors">
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-xs font-bold text-[#171717]">{row.product_name || row.product_sku}</span>
                                            <span className="text-[10px] font-medium text-[#999999] uppercase tracking-wider">{row.marketplace ?? row.channel}</span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-4 text-right text-xs font-bold text-[#666666]">{formatCurrency(row.weekly_budget)}</td>
                                    <td className="px-4 py-4 text-right text-xs font-bold text-[#171717]">{formatCurrency(row.weekly_spent)}</td>
                                    <td className="px-4 py-4 text-center">
                                        <span className={cn(
                                            'inline-flex px-2 py-0.5 rounded-full text-[10px] font-black tracking-tight',
                                            rowBudgetUsage >= 100 ? 'bg-rose-50 text-rose-600' : 'bg-[#fafafa] text-[#666666]'
                                        )}>
                                            {formatPct(rowBudgetUsage)}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <button 
                                            onClick={() => setSelectedMarketplace(row)}
                                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-white border border-[#e5e5e5] text-[10px] font-bold uppercase tracking-widest text-[#171717] hover:bg-[#fafafa] hover:border-[#d4d4d4] transition-all shadow-sm group-hover:shadow"
                                        >
                                            <Pencil className="h-3 w-3 text-[#999999]" />
                                            Detalhes Diários
                                        </button>
                                    </td>
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
            </div>

            <Sheet open={selectedMarketplace !== null} onOpenChange={(open) => !open && setSelectedMarketplace(null)}>
                <SheetContent className="sm:max-w-[450px] overflow-y-auto p-0 border-l border-slate-200">
                    {selectedMarketplace && (
                        <div className="flex flex-col min-h-full bg-[#f8fafc]">
                            <div className="p-6 bg-white border-b border-slate-200">
                                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-[9px] font-bold uppercase tracking-widest mb-3">
                                    Execução Diária
                                </div>
                                <SheetTitle className="text-2xl font-bold tracking-tight text-[#171717]">
                                    {selectedMarketplace.marketplace ?? selectedMarketplace.channel}
                                </SheetTitle>
                                <SheetDescription className="text-sm font-medium text-[#666666] mt-1">
                                    {selectedMarketplace.product_name || selectedMarketplace.product_sku}
                                </SheetDescription>

                                <div className="grid grid-cols-2 gap-4 mt-6 p-4 rounded-xl bg-[#fafafa] border border-slate-100">
                                    <div>
                                        <div className="text-[9px] font-bold uppercase tracking-widest text-[#999999]">Orçamento Semanal</div>
                                        <div className="text-base font-black text-[#171717] mt-1">{formatCurrency(selectedMarketplace.weekly_budget)}</div>
                                    </div>
                                    <div>
                                        <div className="text-[9px] font-bold uppercase tracking-widest text-[#999999]">Gasto Atual</div>
                                        <div className="text-base font-black text-[#171717] mt-1">{formatCurrency(selectedMarketplace.weekly_spent)}</div>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="p-6 space-y-4">
                                <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#171717] mb-4">Dias da Semana</h3>
                                <div className="space-y-3">
                                    {selectedMarketplace.days.map((day: any, i: number) => (
                                        <div key={day.date} className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm space-y-3">
                                            <div className="flex items-center justify-between border-b border-[#f0f0f0] pb-2">
                                                <div className="text-xs font-bold text-[#171717] uppercase">
                                                    {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom'][i]}
                                                </div>
                                                <div className="text-[10px] text-[#999999] font-bold tracking-wide">
                                                    {new Date(`${day.date}T00:00:00`).toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit'})}
                                                </div>
                                            </div>
                                            
                                            <div className="grid grid-cols-2 gap-4">
                                                <div>
                                                    <label className="text-[9px] font-bold uppercase tracking-widest text-[#999999] block mb-1">Orçamento</label>
                                                    <input type="text" defaultValue={day.budget} className="w-full h-9 rounded-md border border-[#e5e5e5] px-3 text-xs font-bold text-right focus:border-[#0a72ef] focus:ring-1 focus:ring-[#0a72ef] outline-none" />
                                                </div>
                                                <div>
                                                    <label className="text-[9px] font-bold uppercase tracking-widest text-[#999999] block mb-1">Gasto</label>
                                                    <input type="text" defaultValue={day.spent} className="w-full h-9 rounded-md border border-[#e5e5e5] px-3 text-xs font-bold text-right focus:border-[#0a72ef] focus:ring-1 focus:ring-[#0a72ef] outline-none" />
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </SheetContent>
            </Sheet>
        </div>
    )
}
