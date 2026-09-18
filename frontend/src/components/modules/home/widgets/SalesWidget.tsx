'use client'

import React, { useMemo } from 'react'
import { startOfMonth, endOfMonth } from 'date-fns'
import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import { TrendingUp, ShoppingBag, DollarSign, Percent } from 'lucide-react'
import { useSalesDashboard } from '@/hooks/use-sales'
import { useThemeCustomizer } from '@/providers/ThemeCustomizerProvider'
import { formatCurrency } from '@/lib/utils'
import { WidgetShell } from '../WidgetShell'
import { WidgetSkeleton } from '../WidgetSkeleton'
import { WidgetErrorCard } from '../WidgetErrorCard'
import { WidgetSize } from '../types'

interface SalesWidgetProps {
    size?: WidgetSize
    isDraggable?: boolean
    dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>
}

export function SalesWidget({
    size = 'half',
    isDraggable = true,
    dragHandleProps,
}: SalesWidgetProps) {
    const { chartPalette } = useThemeCustomizer()
    const primaryChartColor = chartPalette?.[0] || '#10b981'

    const today = useMemo(() => new Date(), [])
    const startDate = useMemo(() => startOfMonth(today), [today])
    const endDate = useMemo(() => endOfMonth(today), [today])

    const {
        data,
        isLoading,
        isError,
        error,
        refetch,
        isFetching,
    } = useSalesDashboard({ startDate, endDate })

    const mtdRevenue = data?.kpis?.total_revenue ?? 0
    const ordersCount = data?.kpis?.total_orders ?? 0
    const averageTicket = data?.kpis?.average_ticket || (ordersCount > 0 ? mtdRevenue / ordersCount : 0)
    const grossMargin = data?.kpis?.gross_margin_percent

    const chartData = data?.kpi_series?.total_revenue || []
    const hasChartData = chartData.length > 0

    return (
        <WidgetShell
            id="sales_mtd"
            title="Vendas & Faturamento MTD"
            subtitle="Ritmo de faturamento acumulado no mês"
            size={size}
            isDraggable={isDraggable}
            dragHandleProps={dragHandleProps}
            href="/vendas"
        >
            {isLoading && !data ? (
                <WidgetSkeleton type="sales_mtd" />
            ) : isError && !data ? (
                <WidgetErrorCard
                    error={error}
                    widgetTitle="Vendas"
                    onRetry={() => void refetch()}
                    isRetrying={isFetching}
                />
            ) : (
                <div className="space-y-3.5">
                    {/* Main KPI Row */}
                    <div className="flex items-baseline justify-between">
                        <div>
                            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                                Faturamento MTD
                            </span>
                            <div className="flex items-center gap-2 mt-0.5">
                                <p className="text-2xl font-bold font-mono text-foreground tabular-nums">
                                    {formatCurrency(mtdRevenue)}
                                </p>
                                {grossMargin !== undefined && grossMargin > 0 && (
                                    <span className="inline-flex items-center gap-0.5 text-xs font-mono font-medium px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                        <TrendingUp className="h-3 w-3" />
                                        {(grossMargin * 100).toFixed(1)}% mg
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="text-right">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                                Pedidos
                            </span>
                            <p className="text-base font-bold font-mono text-foreground tabular-nums mt-0.5">
                                {ordersCount.toLocaleString('pt-BR')}
                            </p>
                        </div>
                    </div>

                    {/* Chart Trend */}
                    {hasChartData ? (
                        <div className="h-[100px] w-full pt-1">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartData} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor={primaryChartColor} stopOpacity={0.3} />
                                            <stop offset="95%" stopColor={primaryChartColor} stopOpacity={0.0} />
                                        </linearGradient>
                                    </defs>
                                    <XAxis dataKey="date" hide />
                                    <YAxis hide domain={['auto', 'auto']} />
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: 'var(--card)',
                                            color: 'var(--card-foreground)',
                                            border: '1px solid var(--border)',
                                            borderRadius: 'var(--radius)',
                                            fontSize: '11px',
                                        }}
                                        formatter={(val: number | string | undefined) => [
                                            typeof val === 'number' ? formatCurrency(val) : String(val ?? ''),
                                            'Receita',
                                        ]}
                                        labelStyle={{ display: 'none' }}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="value"
                                        stroke={primaryChartColor}
                                        strokeWidth={2}
                                        fillOpacity={1}
                                        fill="url(#salesGradient)"
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <div className="h-[80px] w-full flex items-center justify-center border border-dashed border-border rounded-lg text-[11px] text-muted-foreground">
                            Sem vendas registradas no período atual
                        </div>
                    )}

                    {/* Bottom Metrics Bar */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/60 text-xs">
                        <div className="flex items-center gap-1.5">
                            <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="text-muted-foreground">Ticket Médio:</span>
                            <span className="font-mono font-medium text-foreground">
                                {formatCurrency(averageTicket)}
                            </span>
                        </div>
                        <div className="flex items-center gap-1.5 justify-end">
                            <ShoppingBag className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="text-muted-foreground">Média Diária:</span>
                            <span className="font-mono font-medium text-foreground">
                                {formatCurrency(today.getDate() > 0 ? mtdRevenue / today.getDate() : 0)}
                            </span>
                        </div>
                    </div>
                </div>
            )}
        </WidgetShell>
    )
}
