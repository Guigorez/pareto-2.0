'use client'

import React, { useMemo, useState } from 'react'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Badge } from '@/components/ui/badge'
import { type LunetaProduct, type LunetaPeriod } from './LunetaTable'
import { distributeVolume } from './goal-utils'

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

        return periods.map((period, periodIndex) => {
            let totalPlanVol = 0
            let totalRealVol = 0
            let totalPlanRev = 0
            let totalRealRev = 0

            products.forEach((p) => {
                const pVolumes = distributeVolume(p.targetVolume || 0, periods.length)
                const volPerPeriod = pVolumes[periodIndex] ?? 0
                const planPrice = p.weeklyTargetPrices?.[periodIndex] || (p.cost ? p.cost * 1.5 : 0)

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

    const isVolume = viewMode === 'volume'
    const hasPerformance = Boolean(performanceData?.products)
    const formatValue = (value: number) => isVolume ? `${fmtNumber(value)} un` : fmtMoney(value)
    const targetTotal = isVolume ? totals.totalTargetVol : totals.totalTargetRev
    const actualTotal = isVolume ? totals.totalRealVol : totals.totalRealRev
    const overallPct = isVolume ? totals.overallVolPct : totals.overallRevPct
    const maxValue = Math.max(1, ...chartData.flatMap((item) => isVolume
        ? [item.planVol, item.realVol]
        : [item.planRev, item.realRev]))

    return (
        <section className="card-surface-elevated border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl bg-white dark:bg-[#131316] overflow-hidden w-full mb-5 sm:mb-6" aria-label="Ritmo de vendas por período">
            <div className="px-4 py-4 sm:px-6 flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
                <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-semibold tracking-tight text-foreground">Ritmo de vendas</h3>
                        {currentPeriodNumber && chartData.some((item) => item.isCurrent) ? (
                            <Badge variant="indigo" size="xs">P{currentPeriodNumber} em andamento</Badge>
                        ) : null}
                    </div>
                    <div className="flex items-baseline gap-x-2 gap-y-1 flex-wrap mt-2 text-xs text-muted-foreground tabular-nums">
                        <strong className="text-xl font-semibold tracking-tight text-foreground">{hasPerformance ? formatValue(actualTotal) : '—'}</strong>
                        <span>de {formatValue(targetTotal)}</span>
                        {hasPerformance && targetTotal > 0 && (
                            <Badge variant="indigo" size="xs">{overallPct}% da meta</Badge>
                        )}
                    </div>
                </div>
                <SegmentedControl
                    size="xs"
                    layoutId="luneta-chart-view-mode"
                    value={viewMode}
                    onChange={(val) => setViewMode(val as 'volume' | 'revenue')}
                    items={[
                        { id: 'volume', label: 'Volume (un)' },
                        { id: 'revenue', label: 'Faturamento (R$)' },
                    ]}
                />
            </div>

            <div className="px-4 pt-5 pb-4 sm:px-6">
                {!hasPerformance && <p className="text-xs text-muted-foreground mb-3">Dados de vendas indisponíveis.</p>}
                <div className="overflow-x-auto">
                    <div className="flex gap-3 min-w-[440px]">
                        <div className="flex flex-col justify-between h-32 mt-8 pt-0.5 text-[11px] text-muted-foreground font-mono tabular-nums text-right shrink-0" aria-hidden="true">
                            <span>{formatValue(maxValue)}</span>
                            <span>0</span>
                        </div>
                        <div className="grid flex-1 gap-2" style={{ gridTemplateColumns: `repeat(${chartData.length}, minmax(90px, 1fr))` }}>
                            {chartData.map((item) => {
                                const planned = isVolume ? item.planVol : item.planRev
                                const actual = isVolume ? item.realVol : item.realRev
                                return (
                                    <div key={item.periodNumber} className="min-w-0 text-center text-xs">
                                        <div className="h-8 flex items-start justify-center gap-1 flex-wrap font-mono tabular-nums">
                                            <span className="font-semibold text-foreground">{hasPerformance ? formatValue(actual) : '—'}</span>
                                            <span className="text-muted-foreground">/ {formatValue(planned)}</span>
                                        </div>
                                        <div className="relative h-32 flex items-end justify-center border-b border-zinc-200 dark:border-zinc-700" aria-label={`${item.periodLabel}, ${item.fullLabel}: realizado ${hasPerformance ? formatValue(actual) : 'indisponível'}, meta ${formatValue(planned)}`}>
                                            {hasPerformance && (
                                                <div className="w-8 max-w-[45%] rounded-t bg-indigo-500 transition-[height] duration-300 motion-reduce:transition-none" style={{ height: `${(actual / maxValue) * 100}%` }} />
                                            )}
                                            <div className="absolute w-12 max-w-[65%] h-0.5 rounded bg-zinc-500 dark:bg-zinc-400" style={{ bottom: `${(planned / maxValue) * 100}%` }} />
                                        </div>
                                        <div className="pt-2 font-semibold text-foreground">{item.periodLabel}{item.isCurrent ? ' · Atual' : ''}</div>
                                        <div className="mt-0.5 text-[11px] text-muted-foreground">{item.fullLabel}</div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" /> Vendas realizadas</span>
                    <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-zinc-500 dark:bg-zinc-400" /> Meta planejada</span>
                </div>
            </div>
        </section>
    )
}
