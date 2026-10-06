"use client"

import { memo } from "react"
import { Loader2 } from "lucide-react"
import {
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts"
import { formatCurrency, cn } from "@/lib/utils"
import type { SalesChartPoint } from "@/lib/sales-chart-series"

interface SalesTooltipPayload {
    dataKey?: string
    value?: number | string
    payload?: SalesChartPoint
}

function CustomLineTooltip({
    active,
    payload,
    label,
    isComparing,
    primaryColor,
}: {
    active?: boolean
    payload?: SalesTooltipPayload[]
    label?: string | number
    isComparing: boolean
    primaryColor: string
}) {
    if (!active || !payload?.length) return null

    const dataPoint = payload[0]?.payload
    const headerDate = dataPoint?.fullDateLabel || dataPoint?.formattedDate || String(label)

    if (isComparing) {
        const revenue = dataPoint?.revenue ?? 0
        const orders = dataPoint?.orders ?? 0
        const comparedRevenue = dataPoint?.compareRevenue ?? 0
        const comparedOrders = dataPoint?.compareOrders ?? 0
        const differencePercent = comparedRevenue > 0
            ? ((revenue - comparedRevenue) / comparedRevenue) * 100
            : (revenue > 0 ? 100 : 0)
        const isPositive = differencePercent >= 0

        return (
            <div className="bg-card border border-border text-foreground rounded-lg p-3 shadow-xl text-xs min-w-[230px]">
                <div className="flex items-center justify-between pb-1.5 border-b border-border mb-2">
                    <span className="text-muted-foreground text-[11px] font-mono">{headerDate}</span>
                    <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded", isPositive ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" : "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400")}>
                        {differencePercent >= 0 ? '+' : ''}{differencePercent.toFixed(1)}%
                    </span>
                </div>
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <span className="text-foreground font-medium flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: primaryColor }} />
                            Atual ({dataPoint?.currDateLabel}):
                        </span>
                        <span className="font-bold tabular-nums">{formatCurrency(revenue)} <span className="text-[10px] text-muted-foreground font-normal">({orders} ped.)</span></span>
                    </div>
                    <div className="flex items-center justify-between text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full inline-block border border-dashed border-muted-foreground" />
                            Comparado ({dataPoint?.prevDateLabel}):
                        </span>
                        <span className="font-semibold tabular-nums text-foreground">{formatCurrency(comparedRevenue)} <span className="text-[10px] text-muted-foreground font-normal">({comparedOrders} ped.)</span></span>
                    </div>
                </div>
            </div>
        )
    }

    const revenue = Number(payload.find(item => item.dataKey === 'revenue')?.value ?? 0)
    const orders = Number(payload.find(item => item.dataKey === 'orders')?.value ?? 0)

    return (
        <div className="bg-card border border-border text-foreground rounded-lg p-3 text-xs min-w-[190px] shadow-lg">
            <p className="text-muted-foreground text-[11px] font-mono mb-1">{headerDate}</p>
            <p className="font-bold text-sm" style={{ color: primaryColor }}>
                Faturamento: {formatCurrency(revenue)}
            </p>
            <p className="text-muted-foreground mt-0.5 font-medium">Pedidos: {orders} un.</p>
        </div>
    )
}

interface SalesTrendChartProps {
    chartSeries: SalesChartPoint[]
    chartPalette: string[]
    formattedCompareDateRange: string
    formattedDateRange: string
    isComparing: boolean
    isUpdating?: boolean
}

export const SalesTrendChart = memo(function SalesTrendChart({
    chartSeries,
    chartPalette,
    formattedCompareDateRange,
    formattedDateRange,
    isComparing,
    isUpdating = false,
}: SalesTrendChartProps) {
    const primaryColor = chartPalette?.[0] || "var(--chart-1)"
    const secondaryColor = chartPalette?.[1] || chartPalette?.[2] || "var(--chart-2)"

    // When chart has more than 31 points (e.g. > 1 month, 1 year, 2 years), hide SVG dots
    // to prevent overlapping "blob" / thick black line artifact. Active dot is shown on hover.
    const isDense = chartSeries.length > 31
    const strokeWidth = chartSeries.length > 120 ? 1.75 : 2.5
    const dotProp = isDense ? false : { fill: primaryColor, r: 3 }

    return (
        <div className={cn("flex flex-col justify-between border border-border rounded-lg bg-card overflow-hidden min-w-0 w-full mb-6 relative transition-colors duration-200", isUpdating && "border-primary/30 shadow-xs")}>
            {isUpdating && (
                <div className="absolute top-0 inset-x-0 h-0.5 bg-primary/10 overflow-hidden pointer-events-none z-10">
                    <div className="w-full h-full bg-gradient-to-r from-transparent via-primary to-transparent animate-shimmer" />
                </div>
            )}
            <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-border bg-muted/20 flex-wrap">
                <div>
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                        {isComparing ? 'Comparativo de Faturamento' : 'Curva de Faturamento & Volume'}
                    </span>
                    <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xl font-bold tracking-tight text-foreground font-display">
                            {isComparing ? 'Evolução Comparativa' : 'Evolução Diária'}
                        </span>
                        {isUpdating && (
                            <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0 opacity-80" />
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium">
                    {isComparing ? (
                        <>
                            <div className="flex items-center gap-1.5 text-foreground">
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: primaryColor }} />
                                <span>Atual ({formattedDateRange})</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-muted-foreground">
                                <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-dashed border-muted-foreground" />
                                <span>Comparado ({formattedCompareDateRange})</span>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="flex items-center gap-1.5 text-foreground">
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: primaryColor }} />
                                <span>Faturamento (BRL)</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-muted-foreground">
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: secondaryColor }} />
                                <span>Volume de Pedidos</span>
                            </div>
                        </>
                    )}
                </div>
            </div>

            <div className={cn("p-6 flex-1 flex flex-col justify-center min-w-0 transition-opacity duration-200", isUpdating && "opacity-60")}>
                <div className="h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartSeries} margin={{ top: 10, left: 0, right: 0, bottom: 0 }}>
                            <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" opacity={0.6} />
                            <XAxis
                                dataKey="date"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: 'var(--muted-foreground)', fontSize: 11, fontFamily: 'monospace' }}
                                dy={8}
                                minTickGap={32}
                                interval="preserveStartEnd"
                                tickFormatter={(dateVal) => {
                                    const point = chartSeries.find((p) => p.date === dateVal)
                                    return point?.formattedDate || dateVal
                                }}
                            />
                            <YAxis
                                yAxisId="revenue"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: 'var(--muted-foreground)', fontSize: 11, fontFamily: 'monospace' }}
                                tickFormatter={(value) => `R$${value >= 1000 ? (value / 1000).toFixed(0) + 'k' : value}`}
                                dx={-8}
                            />
                            <YAxis yAxisId="orders" orientation="right" hide />
                            <Tooltip
                                content={(
                                    <CustomLineTooltip
                                        isComparing={isComparing}
                                        primaryColor={primaryColor}
                                    />
                                )}
                                cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
                            />
                            {isComparing ? (
                                <>
                                    <Line
                                        yAxisId="revenue"
                                        type="monotone"
                                        dataKey="revenue"
                                        name="Faturamento Atual"
                                        stroke={primaryColor}
                                        strokeWidth={strokeWidth}
                                        dot={dotProp}
                                        activeDot={{ r: 5 }}
                                    />
                                    <Line
                                        yAxisId="revenue"
                                        type="monotone"
                                        dataKey="compareRevenue"
                                        name="Faturamento Comparado"
                                        stroke="#a1a1aa"
                                        strokeWidth={strokeWidth}
                                        strokeDasharray="4 4"
                                        dot={isDense ? false : { fill: "#a1a1aa", r: 2.5 }}
                                        activeDot={{ r: 4 }}
                                    />
                                </>
                            ) : (
                                <>
                                    <Line
                                        yAxisId="revenue"
                                        type="monotone"
                                        dataKey="revenue"
                                        name="Faturamento"
                                        stroke={primaryColor}
                                        strokeWidth={strokeWidth}
                                        dot={dotProp}
                                        activeDot={{ r: 5 }}
                                    />
                                    <Line
                                        yAxisId="orders"
                                        type="monotone"
                                        dataKey="orders"
                                        name="Pedidos"
                                        stroke={secondaryColor}
                                        strokeWidth={2}
                                        strokeDasharray="4 4"
                                        dot={false}
                                        activeDot={{ r: 4 }}
                                    />
                                </>
                            )}
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </div>
        </div>
    )
})
