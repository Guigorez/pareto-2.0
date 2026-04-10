'use client'

import { useState, useMemo } from "react"
import { ChannelPerformance } from "@/types/dashboard"
import { Card } from "@/components/ui/card"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { DollarSign, Package, TrendingUp } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { cn } from "@/lib/utils"
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts'

interface ChannelMiniBarProps {
    channels: ChannelPerformance[]
}

const MARKETPLACE_COLORS: Record<string, { hex: string, dot: string }> = {
    shopee: { hex: "#FF5722", dot: "bg-[#FF5722]" },
    mercado: { hex: "#FFE600", dot: "bg-[#FFE600]" },
    ml: { hex: "#FFE600", dot: "bg-[#FFE600]" },
    madeira: { hex: "#E66212", dot: "bg-[#E66212]" },
    magalu: { hex: "#0086FF", dot: "bg-[#0086FF]" },
    amazon: { hex: "#232F3E", dot: "bg-[#232F3E]" },
    olist: { hex: "#14B8A6", dot: "bg-[#14B8A6]" },
    default: { hex: "#CBD5E1", dot: "bg-slate-300" }
}

export function ChannelMiniBar({ channels }: ChannelMiniBarProps) {
    const [metric, setMetric] = useState<'revenue' | 'volume'>('revenue')

    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(value)

    const formatNumber = (value: number) =>
        new Intl.NumberFormat('pt-BR').format(value)

    const getChannelTheme = (name: string) => {
        const lowerName = name.toLowerCase()
        for (const key in MARKETPLACE_COLORS) {
            if (lowerName.includes(key)) return MARKETPLACE_COLORS[key]
        }
        return MARKETPLACE_COLORS.default
    }

    const totalVolume = useMemo(() => channels.reduce((acc, curr) => acc + curr.volume, 0), [channels])
    const totalRevenue = useMemo(() => channels.reduce((acc, curr) => acc + curr.revenue, 0), [channels])

    const chartData = useMemo(() => {
        return [...channels]
            .map(c => {
                const percent = metric === 'revenue'
                    ? ((c.revenue / (totalRevenue || 1)) * 100)
                    : ((c.volume / (totalVolume || 1)) * 100)
                
                return {
                    name: c.channel_name,
                    value: metric === 'revenue' ? c.revenue : c.volume,
                    percent: percent.toFixed(1),
                    color: getChannelTheme(c.channel_name).hex
                }
            })
            .sort((a, b) => b.value - a.value)
    }, [channels, metric, totalRevenue, totalVolume])

    return (
        <Card className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-3xl overflow-hidden p-6 shadow-sm flex flex-col gap-6 h-full">
            
            {/* Header */}
            <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-primary" />
                        Market Share Real
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">
                        Distribuição por canal de venda
                    </p>
                </div>

                <div className="flex bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/50 dark:border-slate-700/50">
                    <button
                        onClick={() => setMetric('revenue')}
                        className={cn(
                            "flex-1 flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200",
                            metric === 'revenue' 
                                ? "bg-white dark:bg-slate-700 text-primary shadow-sm ring-1 ring-slate-200/50 dark:ring-slate-600" 
                                : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                        )}
                    >
                        <DollarSign className="h-3.5 w-3.5" />
                        <span>Faturamento</span>
                    </button>
                    <button
                        onClick={() => setMetric('volume')}
                        className={cn(
                            "flex-1 flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200",
                            metric === 'volume' 
                                ? "bg-white dark:bg-slate-700 text-primary shadow-sm ring-1 ring-slate-200/50 dark:ring-slate-600" 
                                : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                        )}
                    >
                        <Package className="h-3.5 w-3.5" />
                        <span>Volume</span>
                    </button>
                </div>
            </div>

            {/* Donut Chart Visualizer */}
            <div className="relative h-[220px] w-full mt-2">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={chartData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={85}
                            paddingAngle={4}
                            dataKey="value"
                            stroke="none"
                        >
                            {chartData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} className="outline-none" />
                            ))}
                        </Pie>
                        <RechartsTooltip 
                            content={({ active, payload }) => {
                                if (active && payload && payload.length) {
                                    const data = payload[0].payload;
                                    return (
                                        <div className="bg-white dark:bg-slate-800 border-none shadow-2xl p-3 rounded-2xl min-w-[140px] animate-in fade-in zoom-in duration-200">
                                            <div className="flex flex-col gap-2">
                                                <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-700 pb-1.5">
                                                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: data.color }} />
                                                    <span className="text-xs font-bold text-slate-900 dark:text-white">{data.name}</span>
                                                </div>
                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-[10px] text-slate-500 font-medium tracking-tight">Valor Total</span>
                                                    <span className="text-sm font-black text-primary">
                                                        {metric === 'revenue' ? formatCurrency(data.value) : `${formatNumber(data.value)} un`}
                                                    </span>
                                                </div>
                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-[10px] text-slate-500 font-medium tracking-tight">Participação</span>
                                                    <span className="text-xs font-bold text-slate-900 dark:text-white">{data.percent}%</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                }
                                return null;
                            }}
                        />
                    </PieChart>
                </ResponsiveContainer>

                {/* Central Info Overlay */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Total</span>
                    <span className="text-lg font-black text-slate-900 dark:text-white">
                        {metric === 'revenue' 
                            ? formatCurrency(totalRevenue).split(',')[0].replace('R$', '').trim() 
                            : formatNumber(totalVolume)}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                        {metric === 'revenue' ? 'BRL' : 'itens'}
                    </span>
                </div>
            </div>

            {/* Sidebar-Optimized Legend Grid */}
            <div className="flex flex-col gap-3 mt-2 overflow-y-auto max-h-[300px] pr-1 scrollbar-hide">
                <AnimatePresence mode="popLayout">
                    {chartData.map((channel, index) => {
                        const theme = getChannelTheme(channel.name)
                        return (
                            <motion.div
                                key={channel.name}
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: index * 0.05 }}
                                className="flex items-center justify-between group cursor-default p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                            >
                                <div className="flex items-center gap-3">
                                    <div className={cn("w-2.5 h-2.5 rounded-full shrink-0 shadow-sm transition-transform group-hover:scale-125", theme.dot)} />
                                    <div className="flex flex-col">
                                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-colors">
                                            {channel.name}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] text-primary font-black tracking-tighter">
                                                {metric === 'revenue' 
                                                    ? formatCurrency(channel.value).split(',')[0] 
                                                    : formatNumber(channel.value)}
                                            </span>
                                            <span className="text-[10px] text-slate-400 font-medium">
                                                {channel.percent}%
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        )
                    })}
                </AnimatePresence>
            </div>
        </Card>
    )
}
