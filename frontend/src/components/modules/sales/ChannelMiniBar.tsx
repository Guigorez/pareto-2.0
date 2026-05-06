'use client'

import { useState, useMemo } from "react"
import { ChannelPerformance } from "@/types/dashboard"
import { cn, formatCurrency, formatNumber } from "@/lib/utils"

interface ChannelMiniBarProps {
    channels: ChannelPerformance[]
}

const MARKETPLACE_COLORS: Record<string, string> = {
    shopee: "bg-orange-500",
    mercado: "bg-yellow-400",
    ml: "bg-yellow-400",
    madeira: "bg-orange-600",
    magalu: "bg-blue-500",
    amazon: "bg-slate-800 dark:bg-slate-400",
    olist: "bg-teal-500",
    default: "bg-slate-300"
}

export function ChannelMiniBar({ channels }: ChannelMiniBarProps) {
    const [metric, setMetric] = useState<'revenue' | 'volume' | 'efficiency'>('revenue')

    const getChannelColor = (name: string) => {
        const lowerName = name.toLowerCase()
        for (const key in MARKETPLACE_COLORS) {
            if (lowerName.includes(key)) return MARKETPLACE_COLORS[key]
        }
        return MARKETPLACE_COLORS.default
    }

    const totalVolume = useMemo(() => channels.reduce((acc, curr) => acc + curr.volume, 0), [channels])
    const totalRevenue = useMemo(() => channels.reduce((acc, curr) => acc + curr.revenue, 0), [channels])

    const sortedData = useMemo(() => {
        return [...channels]
            .map(c => {
                let percent = 0
                if (metric === 'revenue') {
                    percent = (c.revenue / (totalRevenue || 1)) * 100
                } else if (metric === 'volume') {
                    percent = (c.volume / (totalVolume || 1)) * 100
                } else {
                    // For efficiency, we use TACOS to determine the bar width relative to 100% or just leave it for share?
                    // Actually, the bar usually represents share. Let's keep the bar as revenue share even in efficiency mode
                    // OR make it volume share. Let's stick to revenue share for the bar.
                    percent = (c.revenue / (totalRevenue || 1)) * 100
                }
                
                return {
                    ...c,
                    value: metric === 'revenue' ? c.revenue : c.volume,
                    percent: Number(percent.toFixed(1))
                }
            })
            .sort((a, b) => b.value - a.value)
    }, [channels, metric, totalRevenue, totalVolume])

    return (
        <div className="bg-white dark:bg-[#0a0a0a] rounded-[16px] shadow-sm ring-1 ring-slate-200 dark:ring-white/5 p-4 flex flex-col gap-4">
            
            {/* Header / Titulo */}
            <div className="flex flex-col gap-1 border-b border-slate-200 dark:border-white/10 pb-3">
                <div className="flex justify-between items-center">
                    <span className="text-[9px] uppercase font-bold tracking-widest text-slate-400">
                        {metric === 'efficiency' ? 'Marketplace Health' : 'Market Share Real'}
                    </span>
                    <div className="flex bg-slate-100 dark:bg-white/5 p-0.5 border border-slate-200 dark:border-white/10 rounded-lg">
                        <button
                            onClick={() => setMetric('revenue')}
                            className={cn(
                                "px-2 py-0.5 text-[8px] font-bold uppercase tracking-widest transition-all rounded-[4px]",
                                metric === 'revenue' 
                                    ? "bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm" 
                                    : "text-slate-400 hover:text-slate-600"
                            )}
                        >
                            R$
                        </button>
                        <button
                            onClick={() => setMetric('volume')}
                            className={cn(
                                "px-2 py-0.5 text-[8px] font-bold uppercase tracking-widest transition-all rounded-[4px]",
                                metric === 'volume' 
                                    ? "bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm" 
                                    : "text-slate-400 hover:text-slate-600"
                            )}
                        >
                            UN
                        </button>
                        <button
                            onClick={() => setMetric('efficiency')}
                            className={cn(
                                "px-2 py-0.5 text-[8px] font-bold uppercase tracking-widest transition-all rounded-[4px]",
                                metric === 'efficiency' 
                                    ? "bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm" 
                                    : "text-slate-400 hover:text-slate-600"
                            )}
                        >
                            EFF
                        </button>
                    </div>
                </div>
                <h3 className="text-[13px] font-bold uppercase tracking-tight text-slate-900 dark:text-white leading-none mt-0.5">
                    {metric === 'efficiency' ? 'Eficiência por Canal' : 'Distribuição por Canal'}
                </h3>
            </div>

            {/* Total Display */}
            <div className="flex items-center justify-between pb-1">
                <span className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">
                    {metric === 'revenue' ? 'Faturamento Total' : metric === 'volume' ? 'Volume Total' : 'Desempenho Médio'}
                </span>
                <span className="text-[16px] font-bold text-slate-900 dark:text-white tracking-tighter">
                    {metric === 'revenue' 
                        ? formatCurrency(totalRevenue) 
                        : metric === 'volume'
                        ? `${formatNumber(totalVolume)} UN`
                        : "ACOS / TACOS"}
                </span>
            </div>

            {/* Compact Composition Bar */}
            <div className="flex w-full h-2 rounded-full overflow-hidden gap-[1px] bg-slate-100 dark:bg-white/5">
                {sortedData.map((channel) => (
                    <div
                        key={channel.channel_name}
                        className={cn("h-full", getChannelColor(channel.channel_name))}
                        style={{ width: `${channel.percent}%` }}
                    />
                ))}
            </div>

            {/* List Items - High Density */}
            <div className="flex flex-col gap-1 mt-1">
                {sortedData.map((channel) => (
                    <div key={channel.channel_name} className="flex items-center justify-between py-1.5 group cursor-default">
                        <div className="flex items-center gap-2">
                            <div className={cn("w-1.5 h-1.5 rounded-full shrink-0", getChannelColor(channel.channel_name))} />
                            <span className="text-[11px] font-bold uppercase tracking-tight text-slate-700 dark:text-slate-300 truncate max-w-[120px]">
                                {channel.channel_name}
                            </span>
                        </div>
                        
                        {metric === 'efficiency' ? (
                            <div className="flex items-baseline gap-3 font-mono">
                                <div className="flex flex-col items-end">
                                    <span className="text-[8px] text-slate-400 uppercase tracking-tighter">ACOS</span>
                                    <span className={cn(
                                        "text-[12px] font-bold",
                                        channel.acos > 20 ? "text-red-500" : "text-green-500"
                                    )}>
                                        {channel.acos}%
                                    </span>
                                </div>
                                <div className="flex flex-col items-end border-l border-slate-200 dark:border-white/5 pl-3">
                                    <span className="text-[8px] text-slate-400 uppercase tracking-tighter">TACOS</span>
                                    <span className={cn(
                                        "text-[12px] font-bold",
                                        channel.tacos > 10 ? "text-red-500" : "text-slate-900 dark:text-white"
                                    )}>
                                        {channel.tacos}%
                                    </span>
                                </div>
                            </div>
                        ) : (
                            <div className="flex items-baseline gap-2 font-mono">
                                <span className="text-[9px] text-slate-400">{channel.percent}%</span>
                                <span className="text-[12px] font-bold text-slate-900 dark:text-white">
                                    {metric === 'revenue' 
                                        ? formatCurrency(channel.revenue).split(',')[0] 
                                        : formatNumber(channel.volume)}
                                </span>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    )
}
