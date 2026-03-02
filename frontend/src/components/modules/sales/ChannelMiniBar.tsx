'use client'

import { useState } from "react"
import { ChannelPerformance } from "@/types/dashboard"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { DollarSign, Package } from "lucide-react"

interface ChannelMiniBarProps {
    channels: ChannelPerformance[]
}

export function ChannelMiniBar({ channels }: ChannelMiniBarProps) {
    const [metric, setMetric] = useState<'revenue' | 'volume'>('revenue')

    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

    const formatNumber = (value: number) =>
        new Intl.NumberFormat('pt-BR').format(value)

    const getChannelColor = (name: string) => {
        const lowerName = name.toLowerCase()
        if (lowerName.includes("shopee")) return "bg-[#f97316]" // Orange 500
        if (lowerName.includes("mercado") || lowerName.includes("ml")) return "bg-[#eab308]" // Yellow 500
        if (lowerName.includes("madeira")) return "bg-[#ea580c]" // Orange 600
        if (lowerName.includes("magalu")) return "bg-[#0ea5e9]" // Sky 500
        if (lowerName.includes("amazon")) return "bg-[#334155]" // Slate 700
        if (lowerName.includes("olist")) return "bg-[#14b8a6]" // Teal 500
        return "bg-slate-300" // Slate 300
    }

    const totalVolume = channels.reduce((acc, curr) => acc + curr.volume, 0)

    // Dynamic Data Mapped & Sorted
    const sortedData = [...channels]
        .map(c => ({
            ...c,
            displayValue: metric === 'revenue' ? c.revenue : c.volume,
            displayPercent: metric === 'revenue'
                ? c.share_percent
                : ((c.volume / totalVolume) * 100).toFixed(1)
        }))
        .sort((a, b) => (b.displayValue as number) - (a.displayValue as number))

    return (
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden p-4 shadow-sm flex flex-col gap-3 lg:gap-4">

            {/* Header: Title and Toggles */}
            <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-500 tracking-widest flex items-center gap-2">
                    Market Share Real
                    <span className="opacity-40 font-normal normal-case tracking-normal">({metric === 'revenue' ? "Faturamento" : "Volume"})</span>
                </span>

                <div className="flex bg-[#f1efea] dark:bg-slate-800/50 p-0.5 rounded-lg border border-slate-200/50 dark:border-slate-700 shrink-0">
                    <Button
                        variant="ghost"
                        size="icon"
                        className={`h-6 w-6 rounded-md transition-all ${metric === 'revenue' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                        onClick={() => setMetric('revenue')}
                        title="Ver por Faturamento"
                    >
                        <DollarSign className="h-3 w-3" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className={`h-6 w-6 rounded-md transition-all ${metric === 'volume' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                        onClick={() => setMetric('volume')}
                        title="Ver por Volume"
                    >
                        <Package className="h-3 w-3" />
                    </Button>
                </div>
            </div>

            {/* Progress Bar */}
            <TooltipProvider delayDuration={0}>
                <div className="w-full h-5 flex gap-0.5 rounded-full overflow-hidden shrink-0 items-center justify-start group cursor-crosshair">
                    {sortedData.map((channel) => (
                        <Tooltip key={channel.channel_name}>
                            <TooltipTrigger asChild>
                                <div
                                    className={`h-full transition-all duration-300 hover:opacity-100 opacity-90 ${getChannelColor(channel.channel_name)}`}
                                    style={{ width: `${channel.displayPercent}%` }}
                                />
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="text-xs p-2.5 font-sans border-0 shadow-xl" align="center">
                                <div className="font-bold mb-1 flex items-center gap-1">
                                    <div className={`w-1.5 h-1.5 rounded-full ${getChannelColor(channel.channel_name)}`} />
                                    {channel.channel_name}
                                </div>
                                <div className="flex justify-between gap-4">
                                    <span className="text-slate-500">Valor:</span>
                                    <span className="font-semibold">{metric === 'revenue' ? formatCurrency(channel.revenue) : `${formatNumber(channel.volume)} un`}</span>
                                </div>
                                <div className="flex justify-between gap-4">
                                    <span className="text-slate-500">Share:</span>
                                    <span className="font-semibold text-emerald-600">{channel.displayPercent}%</span>
                                </div>
                            </TooltipContent>
                        </Tooltip>
                    ))}
                    {sortedData.length === 0 && <div className="h-full w-full bg-slate-100 flex items-center justify-center text-[10px] text-slate-400">Sem dados</div>}
                </div>
            </TooltipProvider>

            {/* Legend Items */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-1">
                {sortedData.map((channel) => (
                    <div key={channel.channel_name} className="flex items-center gap-1.5 shrink-0">
                        <div className={`w-2.5 h-2.5 rounded-full ${getChannelColor(channel.channel_name)}`} />
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            {channel.channel_name} <span className="opacity-50 font-normal">({channel.displayPercent}%)</span>
                        </span>
                    </div>
                ))}
            </div>

        </Card>
    )
}
