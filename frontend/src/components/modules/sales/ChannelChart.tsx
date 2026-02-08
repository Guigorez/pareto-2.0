import { useState } from "react"
import { ChannelPerformance } from "@/types/dashboard"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, LabelList } from "recharts"
import { PieChart as PieIcon, BarChart3 as BarIcon, DollarSign, Package } from "lucide-react"

interface ChannelChartProps {
    channels: ChannelPerformance[]
}

export function ChannelChart({ channels }: ChannelChartProps) {
    const [viewMode, setViewMode] = useState<'donut' | 'bar'>('donut')
    const [metric, setMetric] = useState<'revenue' | 'volume'>('revenue')

    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

    const formatCompactCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { notation: "compact", style: 'currency', currency: 'BRL' }).format(value)

    const formatNumber = (value: number) =>
        new Intl.NumberFormat('pt-BR').format(value)

    const getChannelColor = (name: string) => {
        const lowerName = name.toLowerCase()
        if (lowerName.includes("shopee")) return "#f97316" // Orange 500
        if (lowerName.includes("mercado") || lowerName.includes("ml")) return "#eab308" // Yellow 500
        if (lowerName.includes("madeira")) return "#ea580c" // Orange 600
        if (lowerName.includes("magalu")) return "#0ea5e9" // Sky 500
        if (lowerName.includes("amazon")) return "#334155" // Slate 700
        if (lowerName.includes("olist")) return "#14b8a6" // Teal 500
        return "#cbd5e1" // Slate 300
    }

    // Dynamic Data Mapped
    const chartData = channels.map(c => ({
        ...c,
        value: metric === 'revenue' ? c.revenue : c.volume,
        fill: getChannelColor(c.channel_name)
    }))

    // Sort Dynamic (Higher value on top/left)
    const sortedData = [...chartData].sort((a, b) => b.value - a.value)

    // Calculate total for relative share in Volume mode
    const totalVolume = channels.reduce((acc, curr) => acc + curr.volume, 0)

    const CustomTooltip = ({ active, payload }: any) => {
        if (active && payload && payload.length) {
            const data = payload[0].payload
            const displayValue = metric === 'revenue'
                ? formatCurrency(data.value)
                : `${formatNumber(data.value)} itens`

            const share = metric === 'revenue'
                ? data.share_percent
                : ((data.value / totalVolume) * 100).toFixed(2)

            return (
                <div className="bg-white/95 dark:bg-slate-800/95 backdrop-blur-sm p-3 border border-slate-100 dark:border-slate-700 rounded-xl shadow-lg text-xs">
                    <p className="font-bold text-slate-800 dark:text-slate-100 mb-1">
                        {data.channel_name}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">
                        {displayValue} <span className="text-emerald-600 font-semibold ml-1">({share}%)</span>
                    </p>
                </div>
            )
        }
        return null
    }

    return (
        <Card className="bg-gradient-to-br from-white to-slate-50/50 dark:from-card dark:to-card border border-slate-100 dark:border-border rounded-xl overflow-hidden flex flex-col transition-all duration-300 shadow-sm !py-0 !gap-0">
            <CardHeader className="flex flex-row items-center justify-between px-4 pt-2.5 pb-1">
                <CardTitle className="text-[10px] font-bold uppercase text-slate-400 tracking-widest">
                    Canais
                </CardTitle>

                <div className="flex items-center gap-2">
                    {/* Metric Controls */}
                    <div className="flex bg-[#f1efea] dark:bg-slate-800/50 p-0.5 rounded-lg border border-slate-200/50 dark:border-slate-700">
                        <Button
                            variant="ghost"
                            size="icon"
                            className={`h-5 w-5 rounded-md transition-all ${metric === 'revenue' ? 'bg-white text-emerald-600' : 'text-slate-400 hover:text-slate-600'}`}
                            onClick={() => setMetric('revenue')}
                            title="Faturamento"
                        >
                            <DollarSign className="h-3 w-3" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            className={`h-5 w-5 rounded-md transition-all ${metric === 'volume' ? 'bg-white text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
                            onClick={() => setMetric('volume')}
                            title="Volume"
                        >
                            <Package className="h-3 w-3" />
                        </Button>
                    </div>

                    {/* View Controls */}
                    <div className="flex bg-[#f1efea] dark:bg-slate-800/50 p-0.5 rounded-lg border border-slate-200/50 dark:border-slate-700">
                        <Button
                            variant="ghost"
                            size="icon"
                            className={`h-5 w-5 rounded-md transition-all ${viewMode === 'donut' ? 'bg-white text-slate-700' : 'text-slate-400 hover:text-slate-600'}`}
                            onClick={() => setViewMode('donut')}
                        >
                            <PieIcon className="h-3 w-3" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            className={`h-5 w-5 rounded-md transition-all ${viewMode === 'bar' ? 'bg-white text-slate-700' : 'text-slate-400 hover:text-slate-600'}`}
                            onClick={() => setViewMode('bar')}
                        >
                            <BarIcon className="h-3 w-3" />
                        </Button>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="flex-1 flex flex-col min-h-0 p-4 pt-0">
                {viewMode === 'donut' ? (
                    <div className="flex flex-row items-center gap-8 py-1.5">
                        {/* Gráfico à Esquerda */}
                        <div className="w-[140px] h-[140px] flex-shrink-0 relative group">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={chartData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={48}
                                        outerRadius={65}
                                        paddingAngle={2}
                                        dataKey="value"
                                        stroke="none"
                                        animationDuration={1000}
                                    >
                                        {chartData.map((entry, index) => (
                                            <Cell
                                                key={`cell-${index}`}
                                                fill={entry.fill}
                                                className="hover:opacity-80 transition-opacity cursor-pointer"
                                            />
                                        ))}
                                    </Pie>
                                    <Tooltip content={<CustomTooltip />} />
                                </PieChart>
                            </ResponsiveContainer>

                            {/* Centro do Donut (Opcional: Valor Total) */}
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <span className="text-[10px] uppercase font-bold text-slate-400">Total</span>
                                <span className="text-xs font-bold text-slate-700">
                                    {metric === 'revenue'
                                        ? formatCompactCurrency(chartData.reduce((acc, c) => acc + c.value, 0))
                                        : formatNumber(chartData.reduce((acc, c) => acc + c.value, 0))}
                                </span>
                            </div>
                        </div>

                        {/* Legenda à Direita com Scroll se necessário */}
                        <div className="flex-1 overflow-y-auto max-h-[140px] pr-1 custom-scrollbar space-y-1 py-0">
                            {sortedData.map((channel) => (
                                <div key={channel.channel_name} className="flex items-center justify-between text-[11px] group cursor-default min-h-[1.25rem]">
                                    <div className="flex items-center gap-2 max-w-[120px]">
                                        <div
                                            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                                            style={{ backgroundColor: getChannelColor(channel.channel_name) }}
                                        />
                                        <span className="font-medium text-slate-500 group-hover:text-slate-900 transition-colors truncate">
                                            {channel.channel_name}
                                        </span>
                                    </div>
                                    <div className="text-right flex flex-col items-end leading-tight">
                                        <span className="font-bold text-slate-700 tracking-tight">
                                            {metric === 'revenue'
                                                ? formatCurrency(channel.value)
                                                : formatNumber(channel.value)}
                                        </span>
                                        <span className="text-[9px] text-emerald-600 font-semibold absolute -bottom-2 right-0 opacity-0 group-hover:opacity-100 transition-opacity bg-white/90 px-1 rounded shadow-sm">
                                            {metric === 'revenue'
                                                ? `${channel.share_percent}%`
                                                : `${((channel.value / totalVolume) * 100).toFixed(1)}%`}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="h-[140px] w-full pt-1">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                layout="vertical"
                                data={sortedData}
                                margin={{ top: 0, right: 35, left: 35, bottom: 0 }}
                            >
                                <XAxis type="number" hide domain={[0, (dataMax: number) => dataMax * 1.15]} />
                                <YAxis
                                    type="category"
                                    dataKey="channel_name"
                                    tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }}
                                    width={65}
                                    interval={0}
                                    tickLine={false}
                                    axisLine={false}
                                />
                                <Tooltip content={<CustomTooltip />} cursor={{ fill: '#f8fafc' }} />
                                <Bar dataKey="value" radius={4} barSize={12}>
                                    {sortedData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.fill} />
                                    ))}
                                    <LabelList
                                        dataKey="value"
                                        position="right"
                                        formatter={(val: any) => metric === 'revenue'
                                            ? formatCompactCurrency(Number(val))
                                            : formatNumber(Number(val))}
                                        style={{ fontSize: '9px', fill: '#94a3b8', fontWeight: 'bold' }}
                                    />
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
