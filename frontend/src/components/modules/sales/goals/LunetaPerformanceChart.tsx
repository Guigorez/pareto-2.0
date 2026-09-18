'use client'

import React, { useMemo, useState } from 'react'
import {
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Cell,
    ComposedChart
} from 'recharts'
import { TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type LunetaProduct, type LunetaPeriod } from './LunetaTable'

interface LunetaPerformanceChartProps {
    periods: LunetaPeriod[]
    products: LunetaProduct[]
    performanceData?: {
        products?: Array<{
            product_code: string
            target_volume: number
            periods: Array<{
                period: number
                plan_vol: number
                plan_price?: number
                real_vol: number
                real_price?: number
                margin_percent?: number
                status?: string
            }>
        }>
    }
    currentPeriodNumber?: number
}

const fmtMoney = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(val)

const fmtNumber = (val: number) =>
    new Intl.NumberFormat('pt-BR').format(val)

export function LunetaPerformanceChart({
    periods,
    products,
    performanceData,
    currentPeriodNumber
}: LunetaPerformanceChartProps) {
    const [viewMode, setViewMode] = useState<'volume' | 'revenue'>('volume')

    const chartData = useMemo(() => {
        if (!periods || periods.length === 0) return []

        return periods.map((period) => {
            let totalPlanVol = 0
            let totalRealVol = 0
            let totalPlanRev = 0
            let totalRealRev = 0

            products.forEach((p) => {
                const volPerPeriod = Math.floor((p.targetVolume || 0) / periods.length)
                const planPrice = p.weeklyTargetPrices?.[period.number - 1] || (p.cost ? p.cost * 1.5 : 0)

                totalPlanVol += volPerPeriod
                totalPlanRev += volPerPeriod * planPrice

                const perfProduct = performanceData?.products?.find(
                    (pr) => pr.product_code?.trim() === p.sku?.trim()
                )
                const pPerf = perfProduct?.periods?.find((per) => per.period === period.number)
                const realVol = pPerf?.real_vol || 0
                const realPrice = pPerf?.real_price || planPrice

                totalRealVol += realVol
                totalRealRev += realVol * realPrice
            })

            const isCurrent = period.number === currentPeriodNumber
            const isPast = currentPeriodNumber ? period.number < currentPeriodNumber : false
            const isFuture = currentPeriodNumber ? period.number > currentPeriodNumber : false

            const volPct = totalPlanVol > 0 ? (totalRealVol / totalPlanVol) * 100 : 0
            const revPct = totalPlanRev > 0 ? (totalRealRev / totalPlanRev) * 100 : 0

            return {
                periodNumber: period.number,
                periodLabel: `P${period.number}`,
                fullLabel: period.label || `Período ${period.number}`,
                isCurrent,
                isPast,
                isFuture,
                planVol: totalPlanVol,
                realVol: totalRealVol,
                planRev: Math.round(totalPlanRev),
                realRev: Math.round(totalRealRev),
                volPct: Math.round(volPct),
                revPct: Math.round(revPct)
            }
        })
    }, [periods, products, performanceData, currentPeriodNumber])

    const totals = useMemo(() => {
        const totalTargetVol = chartData.reduce((acc, d) => acc + d.planVol, 0)
        const totalRealVol = chartData.reduce((acc, d) => acc + d.realVol, 0)
        const totalTargetRev = chartData.reduce((acc, d) => acc + d.planRev, 0)
        const totalRealRev = chartData.reduce((acc, d) => acc + d.realRev, 0)

        const overallVolPct = totalTargetVol > 0 ? (totalRealVol / totalTargetVol) * 100 : 0
        const overallRevPct = totalTargetRev > 0 ? (totalRealRev / totalTargetRev) * 100 : 0

        return {
            totalTargetVol,
            totalRealVol,
            totalTargetRev,
            totalRealRev,
            overallVolPct: Math.round(overallVolPct),
            overallRevPct: Math.round(overallRevPct)
        }
    }, [chartData])

    if (periods.length === 0 || products.length === 0) return null

    return (
        <div className="border border-border rounded-lg bg-card overflow-hidden w-full mb-5 sm:mb-6">
            {/* Header & Controls */}
            <div className="px-4 py-3 sm:px-6 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border bg-muted/20">
                <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-md bg-muted/60 border border-border shrink-0">
                        <TrendingUp className="w-3.5 h-3.5 text-primary" />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                Ritmo de Vendas
                            </span>
                            {currentPeriodNumber && chartData.some(d => d.isCurrent) && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-600 border border-blue-500/20">
                                    P{currentPeriodNumber} em andamento
                                </span>
                            )}
                        </div>
                        <h3 className="text-sm font-semibold tracking-tight text-foreground font-display">
                            Comparativo Semanal por Período
                        </h3>
                    </div>
                </div>

                {/* View Mode Toggle */}
                <div className="flex h-8 items-center rounded-lg border border-border bg-muted/40 p-1 shrink-0 self-start sm:self-auto">
                    <button
                        type="button"
                        onClick={() => setViewMode('volume')}
                        className={cn(
                            "h-full px-2.5 text-xs font-medium rounded-md flex items-center justify-center transition-all cursor-pointer",
                            viewMode === 'volume'
                                ? "bg-card text-foreground font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        Volume (un)
                    </button>
                    <button
                        type="button"
                        onClick={() => setViewMode('revenue')}
                        className={cn(
                            "h-full px-2.5 text-xs font-medium rounded-md flex items-center justify-center transition-all cursor-pointer",
                            viewMode === 'revenue'
                                ? "bg-card text-foreground font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        Faturamento (R$)
                    </button>
                </div>
            </div>

            {/* Content Area */}
            <div className="p-4 sm:p-6 space-y-4">
                {/* Chart Area */}
                <div className="h-[230px] w-full pt-1">
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                        data={chartData}
                        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        barGap={6}
                        barCategoryGap="28%"
                    >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.4} />
                        <XAxis
                            dataKey="periodLabel"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 11, fill: 'var(--muted-foreground)', fontWeight: 600 }}
                        />
                        <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 10, fill: 'var(--muted-foreground)', fontFamily: 'monospace' }}
                            tickFormatter={(val) => (viewMode === 'volume' ? fmtNumber(val) : `${(val / 1000).toFixed(0)}k`)}
                        />
                        <Tooltip
                            content={({ active, payload }) => {
                                if (active && payload && payload.length) {
                                    const data = payload[0].payload
                                    return (
                                        <div className="bg-popover border border-border p-3 rounded-lg shadow-xl text-xs space-y-1.5 min-w-[170px]">
                                            <div className="flex items-center justify-between border-b border-border pb-1">
                                                <span className="font-semibold text-foreground">{data.fullLabel}</span>
                                                {data.isCurrent && (
                                                    <span className="text-[10px] bg-blue-100 text-blue-700 font-bold px-1.5 py-0.2 rounded">
                                                        Atual
                                                    </span>
                                                )}
                                            </div>
                                            <div className="space-y-1 font-mono text-[11px]">
                                                <div className="flex items-center justify-between text-muted-foreground">
                                                    <span>Meta Planejada:</span>
                                                    <span className="font-semibold text-foreground">
                                                        {viewMode === 'volume' ? `${fmtNumber(data.planVol)} un` : fmtMoney(data.planRev)}
                                                    </span>
                                                </div>
                                                <div className="flex items-center justify-between text-foreground">
                                                    <span>Realizado:</span>
                                                    <span className="font-bold">
                                                        {viewMode === 'volume' ? `${fmtNumber(data.realVol)} un` : fmtMoney(data.realRev)}
                                                    </span>
                                                </div>
                                                <div className="flex items-center justify-between text-muted-foreground pt-1 border-t border-border/60">
                                                    <span>Atingimento:</span>
                                                    <span className={cn(
                                                        "font-bold font-mono",
                                                        data.volPct >= 100 ? "text-emerald-600" : data.volPct >= 70 ? "text-amber-600" : "text-zinc-500"
                                                    )}>
                                                        {viewMode === 'volume' ? `${data.volPct}%` : `${data.revPct}%`}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                }
                                return null
                            }}
                        />
                        {/* Target Bar (Clean neutral light gray) */}
                        <Bar
                            dataKey={viewMode === 'volume' ? 'planVol' : 'planRev'}
                            fill="#e4e4e7"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={38}
                        />
                        {/* Real Bar (Sleek dark zinc or blue if current) */}
                        <Bar
                            dataKey={viewMode === 'volume' ? 'realVol' : 'realRev'}
                            radius={[4, 4, 0, 0]}
                            maxBarSize={38}
                        >
                            {chartData.map((entry, index) => {
                                const barColor = entry.isCurrent ? '#2563eb' : '#18181b'
                                return <Cell key={`cell-${index}`} fill={barColor} />
                            })}
                        </Bar>
                    </ComposedChart>
                </ResponsiveContainer>
            </div>

            {/* Legend & Period Summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border text-xs text-muted-foreground">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded bg-zinc-200 border border-zinc-300 shrink-0" />
                        <span>Meta Planejada</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded bg-zinc-900 shrink-0" />
                        <span>Vendas Realizadas</span>
                    </div>
                    {chartData.some(d => d.isCurrent) && (
                        <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded bg-blue-600 shrink-0" />
                            <span>Período Atual</span>
                        </div>
                    )}
                </div>

                <div className="font-mono text-xs text-foreground font-medium">
                    Total: <strong className="text-foreground">{viewMode === 'volume' ? `${fmtNumber(totals.totalRealVol)} un` : fmtMoney(totals.totalRealRev)}</strong> / {viewMode === 'volume' ? `${fmtNumber(totals.totalTargetVol)} un` : fmtMoney(totals.totalTargetRev)} <span className="text-muted-foreground font-normal">({totals.overallVolPct}%)</span>
                </div>
            </div>
            </div>
        </div>
    )
}
