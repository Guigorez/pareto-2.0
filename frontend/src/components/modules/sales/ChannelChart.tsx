import { useState } from "react"
import { ChannelPerformance } from "@/types/dashboard"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, LabelList } from "recharts"
import { PieChart as PieIcon, BarChart3 as BarIcon } from "lucide-react"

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
        if (lowerName.includes("shopee")) return "#ff4721" // Laranja Shopee
        if (lowerName.includes("mercado") || lowerName.includes("ml")) return "#fff000" // Amarelo ML
        if (lowerName.includes("madeira")) return "#f5821f" // Laranja Madeira
        if (lowerName.includes("magalu")) return "#0086ff" // Azul Magalu
        if (lowerName.includes("amazon")) return "#232f3e" // Navy Amazon
        if (lowerName.includes("olist")) return "#00c3b0" // Olist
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

    // Calculate total for relative share in Volume mode (since backend sends revenue share)
    const totalVolume = channels.reduce((acc, curr) => acc + curr.volume, 0)

    const CustomTooltip = ({ active, payload }: any) => {
        if (active && payload && payload.length) {
            const data = payload[0].payload
            const displayValue = metric === 'revenue'
                ? formatCurrency(data.value)
                : `${formatNumber(data.value)} itens`

            // Recalculate share for volume if needed
            const share = metric === 'revenue'
                ? data.share_percent
                : ((data.value / totalVolume) * 100).toFixed(2)

            return (
                <div className="bg-white dark:bg-slate-800 p-3 border border-slate-100 dark:border-slate-700 rounded-lg shadow-lg">
                    <p className="text-[12px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        {data.channel_name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {displayValue}
                    </p>
                    <p className="text-[10px] font-semibold text-primary mt-1">
                        {share}% Share
                    </p>
                </div>
            )
        }
        return null
    }

    return (
        <Card className="h-full bg-card border border-slate-100 dark:border-border shadow-sm rounded-xl overflow-hidden flex flex-col">
            <CardHeader className="flex flex-col gap-3 pb-2">
                <div className="flex flex-row items-center justify-between w-full">
                    <div className="flex items-center gap-2">
                        <CardTitle className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                            Marketplaces
                        </CardTitle>
                    </div>
                    {/* View Toggle */}
                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                        <Button
                            variant={viewMode === 'donut' ? 'secondary' : 'ghost'}
                            size="icon"
                            className="h-6 w-6 rounded-md"
                            onClick={() => setViewMode('donut')}
                            title="Gráfico de Rosca"
                        >
                            <PieIcon className="h-3 w-3" />
                        </Button>
                        <Button
                            variant={viewMode === 'bar' ? 'secondary' : 'ghost'}
                            size="icon"
                            className="h-6 w-6 rounded-md"
                            onClick={() => setViewMode('bar')}
                            title="Gráfico de Barras"
                        >
                            <BarIcon className="h-3 w-3" />
                        </Button>
                    </div>
                </div>

                {/* Metric Toggle */}
                <div className="flex items-center gap-2 self-start">
                    <Badge
                        variant={metric === 'revenue' ? "default" : "outline"}
                        className="cursor-pointer text-[10px] px-2 py-0.5 h-5 hover:bg-primary/90"
                        onClick={() => setMetric('revenue')}
                    >
                        $ Faturamento
                    </Badge>
                    <Badge
                        variant={metric === 'volume' ? "default" : "outline"}
                        className="cursor-pointer text-[10px] px-2 py-0.5 h-5 hover:bg-primary/90"
                        onClick={() => setMetric('volume')}
                    >
                        # Volume
                    </Badge>
                </div>
            </CardHeader>

            <CardContent className="flex-1 flex flex-col min-h-0">
                {viewMode === 'donut' ? (
                    <>
                        {/* Donut Chart */}
                        <div className="h-[200px] w-full -ml-2">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={chartData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={55}
                                        outerRadius={80}
                                        paddingAngle={2}
                                        dataKey="value"
                                        stroke="none"
                                    >
                                        {chartData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.fill} />
                                        ))}
                                    </Pie>
                                    <Tooltip content={<CustomTooltip />} />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>

                        {/* Layout Compacto Lista */}
                        <div className="flex-1 overflow-y-auto pr-1 space-y-3 mt-2">
                            {sortedData.map((channel) => (
                                <div key={channel.channel_name} className="flex items-center justify-between group">
                                    <div className="flex items-center gap-2.5">
                                        <div
                                            className="w-2 h-2 rounded-full shadow-sm"
                                            style={{ backgroundColor: getChannelColor(channel.channel_name) }}
                                        />
                                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide group-hover:text-primary transition-colors line-clamp-1">
                                            {channel.channel_name}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                            {metric === 'revenue'
                                                ? formatCurrency(channel.value)
                                                : formatNumber(channel.value)}
                                        </span>
                                        <span className="text-[10px] font-bold text-slate-300 dark:text-slate-600 min-w-[35px] text-right">
                                            {metric === 'revenue'
                                                ? `${channel.share_percent}%`
                                                : `${((channel.value / totalVolume) * 100).toFixed(1)}%`}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                ) : (
                    <div className="h-full w-full pt-4">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                layout="vertical"
                                data={sortedData}
                                margin={{ top: 5, right: 60, left: 40, bottom: 5 }}
                            >
                                <XAxis
                                    type="number"
                                    hide
                                    domain={[0, (dataMax: number) => dataMax * 1.15]}
                                />
                                <YAxis
                                    type="category"
                                    dataKey="channel_name"
                                    tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 600 }}
                                    width={70}
                                    interval={0}
                                />
                                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'transparent' }} />
                                <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={18}>
                                    {sortedData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.fill} />
                                    ))}
                                    <LabelList
                                        dataKey="value"
                                        position="right"
                                        formatter={(val: any) => metric === 'revenue'
                                            ? formatCompactCurrency(Number(val))
                                            : formatNumber(Number(val))}
                                        style={{ fontSize: '10px', fill: '#64748b', fontWeight: 'bold' }}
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
