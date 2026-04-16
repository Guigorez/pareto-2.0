"use client"

import { formatCurrency, formatNumber } from "@/lib/utils"

interface StatePerformance {
    uf: string
    total_revenue: number
    orders_count: number
    share_percent: number
}

interface TopStatesCardProps {
    data: StatePerformance[]
}

export function TopStatesCard({ data }: TopStatesCardProps) {
    if (!data || data.length === 0) return null

    return (
        <div className="bg-white dark:bg-[#0a0a0a] rounded-[16px] shadow-sm ring-1 ring-slate-200 dark:ring-white/5 p-4 flex flex-col gap-3">
            
            {/* Header / Titulo */}
            <div className="flex flex-col gap-1 border-b border-slate-200 dark:border-white/10 pb-3">
                <span className="text-[9px] uppercase font-bold tracking-widest text-slate-400">
                    Top 5
                </span>
                <h3 className="text-[13px] font-black uppercase tracking-tight text-slate-900 dark:text-white leading-none mt-0.5">
                    Principais Estados
                </h3>
                <span className="text-[9px] text-slate-400 mt-1 uppercase">
                    Concentração Geográfica
                </span>
            </div>

            {/* Continuous List - High Density */}
            <div className="flex flex-col">
                {data.slice(0, 5).map((state, idx) => (
                    <div 
                        key={state.uf} 
                        className="group flex items-center justify-between py-2 border-b border-dashed border-slate-200 dark:border-slate-800 last:border-b-0"
                    >
                        <div className="flex items-center gap-3">
                            <span className="text-[10px] font-black text-slate-300 dark:text-slate-600 w-4 selection:bg-transparent">
                                {String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="flex flex-col">
                                <span className="text-[13px] font-black uppercase text-slate-900 dark:text-white tracking-tighter leading-none">
                                    {state.uf}
                                </span>
                                <span className="text-[9px] font-mono text-slate-400 mt-0.5 uppercase">
                                    {formatNumber(state.orders_count)} Pedidos
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-col items-end text-right">
                            <span className="text-[13px] font-black text-slate-900 dark:text-white tracking-tighter leading-none">
                                {formatCurrency(state.total_revenue).split(',')[0]}
                            </span>
                            <span className="text-[9px] text-slate-400 uppercase mt-0.5">
                                {state.share_percent.toFixed(1)}% Share
                            </span>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}
