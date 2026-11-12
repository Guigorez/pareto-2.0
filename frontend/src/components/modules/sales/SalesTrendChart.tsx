"use client"

import { memo } from "react"
import { Area, CartesianGrid, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { EmptyState } from "@/components/ui/empty-state"
import { Spinner } from "@/components/ui/spinner"
import { formatCurrencyWithCents, formatNumber, cn } from "@/lib/utils"
import type { SalesChartPoint } from "@/lib/sales-chart-series"
import styles from "@/features/sales-dashboard/sales-dashboard.module.css"

interface SalesTooltipPayload {
    payload?: SalesChartPoint
}

function SalesTooltip({ active, payload, isComparing }: {
    active?: boolean
    payload?: SalesTooltipPayload[]
    isComparing: boolean
}) {
    const point = payload?.[0]?.payload
    if (!active || !point) return null

    return (
        <div className={styles.tooltip}>
            <p className={styles.tooltipDate}>{point.fullDateLabel || point.formattedDate}</p>
            <div className={styles.tooltipRow}>
                <span>Faturamento · {point.currDateLabel || "atual"}</span>
                <strong>{formatCurrencyWithCents(point.revenue)}</strong>
            </div>
            {isComparing && (
                <div className={styles.tooltipRow}>
                    <span>Faturamento · {point.prevDateLabel || "comparado"}</span>
                    <strong>{formatCurrencyWithCents(point.compareRevenue ?? 0)}</strong>
                </div>
            )}
            <div className={styles.tooltipRow}>
                <span>Pedidos · {point.currDateLabel || "atual"}</span>
                <strong>{formatNumber(point.orders)}</strong>
            </div>
            {isComparing && (
                <div className={styles.tooltipRow}>
                    <span>Pedidos · {point.prevDateLabel || "comparado"}</span>
                    <strong>{formatNumber(point.compareOrders ?? 0)}</strong>
                </div>
            )}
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

function formatRevenueAxis(value: number) {
    const formatted = Math.abs(value) >= 1000
        ? `${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
        : formatNumber(value)
    return `R$ ${formatted}`
}

export const SalesTrendChart = memo(function SalesTrendChart({
    chartSeries, chartPalette, formattedCompareDateRange, formattedDateRange, isComparing, isUpdating = false,
}: SalesTrendChartProps) {
    const revenueColor = chartPalette[0] || "var(--sales-accent)"
    const ordersColor = chartPalette[1] || "var(--chart-2)"

    return (
        <section className={cn(styles.panel, styles.trend, "card-surface-elevated")} aria-label="Evolução diária de faturamento e pedidos" aria-busy={isUpdating}>
            <div className={cn(styles.panelHeading, styles.analysisHeading)}>
                <div className="flex items-center gap-2">
                    <h2 className={styles.panelTitle}>Evolução de vendas</h2>
                    {isUpdating && <Spinner size="xs" />}
                </div>
                <span className={styles.analysisPeriod}>{formattedDateRange}</span>
            </div>
            <div className={styles.chartLegend}>
                <span className={styles.legendKey}>
                    <span className={styles.legendSwatch} style={{ background: revenueColor }} aria-hidden="true" />
                    Faturamento
                </span>
                <span className={styles.legendKey}>
                    <span className={styles.legendSwatch} style={{ background: ordersColor }} aria-hidden="true" />
                    Pedidos
                </span>
                {isComparing && (
                    <span className={styles.legendKey}>
                        <span className={cn(styles.legendSwatch, styles.legendPrevious)} aria-hidden="true" />
                        Comparado · {formattedCompareDateRange}
                    </span>
                )}
            </div>
            <div className={styles.chart}>
                {chartSeries.length === 0 ? <EmptyState size="sm" title="Sem evolução disponível" description="Nenhum dado diário neste período." /> : (
                    <ResponsiveContainer width="100%" height="100%" minHeight={180} initialDimension={{ width: 320, height: 250 }}>
                        <ComposedChart data={chartSeries} margin={{ top: 16, right: 12, bottom: 8, left: 0 }} accessibilityLayer>
                            <CartesianGrid vertical={false} stroke="var(--sales-border)" strokeDasharray="3 5" />
                            <XAxis
                                dataKey="date"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: "var(--sales-muted)", fontSize: 11 }}
                                dy={8}
                                minTickGap={28}
                                interval="preserveStartEnd"
                                tickFormatter={(date: string) => chartSeries.find((point) => point.date === date)?.formattedDate || date}
                            />
                            <YAxis
                                yAxisId="revenue"
                                width={72}
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: "var(--sales-muted)", fontSize: 10 }}
                                tickFormatter={formatRevenueAxis}
                            />
                            <YAxis
                                yAxisId="orders"
                                orientation="right"
                                width={42}
                                axisLine={false}
                                tickLine={false}
                                allowDecimals={false}
                                tick={{ fill: "var(--sales-muted)", fontSize: 10 }}
                                tickFormatter={(value: number) => formatNumber(value)}
                            />
                            <Tooltip content={<SalesTooltip isComparing={isComparing} />} cursor={{ stroke: "var(--sales-border)", strokeDasharray: "4 4" }} />
                            {isComparing && (
                                <>
                                    <Line yAxisId="revenue" type="linear" dataKey="compareRevenue" name="Faturamento comparado" stroke={revenueColor} strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="4 5" dot={chartSeries.length === 1} activeDot={{ r: 4 }} isAnimationActive={false} />
                                    <Line yAxisId="orders" type="linear" dataKey="compareOrders" name="Pedidos comparados" stroke={ordersColor} strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="4 5" dot={chartSeries.length === 1} activeDot={{ r: 4 }} isAnimationActive={false} />
                                </>
                            )}
                            <Area
                                yAxisId="revenue"
                                type="linear"
                                dataKey="revenue"
                                name="Faturamento"
                                stroke={revenueColor}
                                fill={revenueColor}
                                fillOpacity={0.07}
                                strokeWidth={chartSeries.length > 120 ? 1.75 : 2.5}
                                dot={chartSeries.length === 1 ? { r: 3.5, fill: "var(--sales-surface)", strokeWidth: 2 } : false}
                                activeDot={{ r: 5, fill: "var(--sales-surface)", stroke: revenueColor, strokeWidth: 2 }}
                                isAnimationActive={false}
                            />
                            <Line
                                yAxisId="orders"
                                type="linear"
                                dataKey="orders"
                                name="Pedidos"
                                stroke={ordersColor}
                                strokeWidth={chartSeries.length > 120 ? 1.75 : 2.5}
                                dot={chartSeries.length === 1 ? { r: 3.5, fill: "var(--sales-surface)", strokeWidth: 2 } : false}
                                activeDot={{ r: 5, fill: "var(--sales-surface)", stroke: ordersColor, strokeWidth: 2 }}
                                isAnimationActive={false}
                            />
                        </ComposedChart>
                    </ResponsiveContainer>
                )}
            </div>
        </section>
    )
})
