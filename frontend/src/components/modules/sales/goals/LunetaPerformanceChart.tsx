'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
    CalendarDays,
    CalendarRange,
    Check,
    ChevronDown,
    Target
} from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import styles from './LunetaPerformanceChart.module.css'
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
    viewMode?: 'volume' | 'revenue'
    onViewModeChange?: (mode: 'volume' | 'revenue') => void
    selectedPeriod?: number | null
    onSelectedPeriodChange?: (period: number | null) => void
}

const SHORT_MONTHS = [
    'jan', 'fev', 'mar', 'abr', 'mai', 'jun',
    'jul', 'ago', 'set', 'out', 'nov', 'dez'
]

const moneyFormatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
})

const numberFormatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
})

const percentFormatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1
})

const fmtMoney = (val: number) => 'R$ ' + moneyFormatter.format(val)

const fmtNumber = (val: number) => numberFormatter.format(val)

const fmtPercent = (val: number) => `${percentFormatter.format(val)}%`

function parseDateParts(value?: string): { day: string; month: number } | null {
    if (!value) return null
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
    if (iso) {
        const month = Number(iso[2]) - 1
        if (month < 0 || month > 11) return null
        return { day: iso[3], month }
    }
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) return null
    return { day: String(parsed.getDate()).padStart(2, '0'), month: parsed.getMonth() }
}

function fmtPeriodDates(start?: string, end?: string, fallback?: string): string {
    const startParts = parseDateParts(start)
    const endParts = parseDateParts(end)
    if (startParts && endParts) {
        if (startParts.month === endParts.month) {
            return `${startParts.day} – ${endParts.day} ${SHORT_MONTHS[startParts.month]}`
        }
        return `${startParts.day} ${SHORT_MONTHS[startParts.month]} – ${endParts.day} ${SHORT_MONTHS[endParts.month]}`
    }
    if (startParts) return `${startParts.day} ${SHORT_MONTHS[startParts.month]}`
    return fallback ?? ''
}

const DIAL_TICK_COUNT = 64
const DIAL_ANIMATION_MS = 520

function clampDialTicks(percentage: number | null): number {
    return Math.min(
        DIAL_TICK_COUNT,
        Math.max(0, ((percentage ?? 0) * DIAL_TICK_COUNT) / 100)
    )
}

function GoalDial({ percentage }: { percentage: number | null }) {
    const prefersReducedMotion = typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const [dialState, setDialState] = useState(() => ({
        pct: percentage ?? 0,
        ticks: clampDialTicks(percentage),
    }))
    const dialStateRef = useRef(dialState)
    const frameRef = useRef<number | null>(null)

    useEffect(() => {
        const targetPct = percentage ?? 0
        const targetTicks = clampDialTicks(percentage)
        const fromPct = percentage === null ? 0 : dialStateRef.current.pct
        const fromTicks = percentage === null ? 0 : dialStateRef.current.ticks

        if (frameRef.current !== null) {
            cancelAnimationFrame(frameRef.current)
            frameRef.current = null
        }

        if (percentage === null || prefersReducedMotion || (fromPct === targetPct && fromTicks === targetTicks)) {
            dialStateRef.current = { pct: targetPct, ticks: targetTicks }
            return
        }

        const start = performance.now()
        const step = (now: number) => {
            const elapsed = Math.min(1, (now - start) / DIAL_ANIMATION_MS)
            if (elapsed >= 1) {
                const done = { pct: targetPct, ticks: targetTicks }
                dialStateRef.current = done
                setDialState(done)
                frameRef.current = null
                return
            }
            const eased = 1 - Math.pow(1 - elapsed, 3)
            const next = {
                pct: fromPct + (targetPct - fromPct) * eased,
                ticks: fromTicks + (targetTicks - fromTicks) * eased,
            }
            dialStateRef.current = next
            setDialState(next)
            frameRef.current = requestAnimationFrame(step)
        }

        frameRef.current = requestAnimationFrame(step)

        return () => {
            if (frameRef.current !== null) {
                cancelAnimationFrame(frameRef.current)
                frameRef.current = null
            }
        }
    }, [percentage, prefersReducedMotion])

    const displayPct = percentage === null || prefersReducedMotion ? (percentage ?? 0) : dialState.pct
    const ticks = Math.round(percentage === null || prefersReducedMotion ? clampDialTicks(percentage) : dialState.ticks)

    return (
        <div className={styles.dial}>
            <svg viewBox="0 0 192 167" aria-hidden="true">
                {Array.from({ length: DIAL_TICK_COUNT }, (_, i) => (
                    <path
                        key={i}
                        transform={`rotate(${-135 + i * 270 / 63} 96 96)`}
                        d={`M96 11V${i % 7 === 0 ? 31 : 25}`}
                        stroke={i < ticks ? `color-mix(in srgb, var(--aurora-purple) ${100 - i * 0.68}%, #ff9166)` : 'var(--aurora-line)'}
                        strokeWidth="3.85"
                        strokeLinecap="round"
                    />
                ))}
            </svg>
            <div>
                <Target size={21} aria-hidden="true" />
                <strong>{percentage === null ? '—' : fmtPercent(displayPct)}</strong>
                <small>{percentage === null ? 'sem leitura' : 'da meta'}</small>
            </div>
        </div>
    )
}

const NUMBER_ANIMATION_MS = DIAL_ANIMATION_MS

function usePrefersReducedMotion(): boolean {
    const [reduced, setReduced] = useState(false)

    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
        const query = window.matchMedia('(prefers-reduced-motion: reduce)')
        const update = () => setReduced(query.matches)
        update()
        query.addEventListener?.('change', update)
        return () => query.removeEventListener?.('change', update)
    }, [])

    return reduced
}

/**
 * Interpola números em cubic ease-out (520 ms), no mesmo ritmo do GoalDial.
 * Mudanças feitas durante uma animação partem do valor intermediário atual.
 */
function useAnimatedNumber(value: number): number {
    const reduced = usePrefersReducedMotion()
    const safeTarget = Number.isFinite(value) ? value : 0
    const [display, setDisplay] = useState(safeTarget)
    const displayRef = useRef(safeTarget)
    const frameRef = useRef<number | null>(null)

    useEffect(() => {
        const target = Number.isFinite(value) ? value : 0
        if (frameRef.current !== null) {
            cancelAnimationFrame(frameRef.current)
            frameRef.current = null
        }

        const from = displayRef.current
        if (reduced || from === target) {
            return
        }

        const start = performance.now()
        const step = (now: number) => {
            const elapsed = Math.min(1, (now - start) / NUMBER_ANIMATION_MS)
            if (elapsed >= 1) {
                displayRef.current = target
                setDisplay(target)
                frameRef.current = null
                return
            }
            const eased = 1 - Math.pow(1 - elapsed, 3)
            const next = from + (target - from) * eased
            displayRef.current = next
            setDisplay(next)
            frameRef.current = requestAnimationFrame(step)
        }

        frameRef.current = requestAnimationFrame(step)

        return () => {
            if (frameRef.current !== null) {
                cancelAnimationFrame(frameRef.current)
                frameRef.current = null
            }
        }
    }, [value, reduced])

    return reduced ? safeTarget : display
}

function SummaryNumbers({
    hasPerformance,
    isVolume,
    dateLabel,
    actual,
    planned,
}: {
    hasPerformance: boolean
    isVolume: boolean
    dateLabel: string
    actual: number
    planned: number
}) {
    const animatedActual = useAnimatedNumber(hasPerformance ? actual : 0)
    const animatedPlanned = useAnimatedNumber(planned)
    const formatValue = (value: number) => isVolume ? `${fmtNumber(value)} un.` : fmtMoney(value)
    const animatedGap = Math.abs(animatedActual - animatedPlanned)
    const targetGap = actual - planned

    return (
        <div className={styles.numbers}>
            <small>{dateLabel}</small>
            <b>{hasPerformance ? formatValue(animatedActual) : '—'}</b>
            <span>de {formatValue(animatedPlanned)}</span>
            <strong>
                {!hasPerformance ? 'Dados de vendas indisponíveis.' :
                    planned <= 0 ? 'Sem meta definida' :
                    Math.abs(targetGap) < 0.005 ? 'Meta atingida' :
                    targetGap > 0 ? `${formatValue(animatedGap)} acima da meta` :
                    `Faltam ${formatValue(animatedGap)}`}
            </strong>
        </div>
    )
}

export function LunetaPerformanceChart({
    periods,
    products,
    performanceData,
    currentPeriodNumber,
    viewMode: controlledViewMode,
    onViewModeChange,
    selectedPeriod: controlledSelectedPeriod,
    onSelectedPeriodChange,
}: LunetaPerformanceChartProps) {
    const [internalViewMode, setInternalViewMode] = useState<'volume' | 'revenue'>('volume')
    const [periodMenuOpen, setPeriodMenuOpen] = useState(false)

    const viewMode = controlledViewMode ?? internalViewMode
    const setViewMode = (mode: 'volume' | 'revenue') => {
        if (controlledViewMode === undefined) setInternalViewMode(mode)
        onViewModeChange?.(mode)
    }

    const periodsKey = useMemo(
        () => periods.map((period) => `${period.number}:${period.start}:${period.end}`).join('|'),
        [periods]
    )

    const currentDefaultPeriod = currentPeriodNumber && periods.some((period) => period.number === currentPeriodNumber)
        ? currentPeriodNumber
        : null

    const [periodSelection, setPeriodSelection] = useState<{ key: string; period: number | null }>(
        () => ({ key: periodsKey, period: currentDefaultPeriod })
    )
    const internalSelectedPeriod = periodSelection.key === periodsKey
        ? periodSelection.period
        : currentDefaultPeriod
    const selectedPeriod = controlledSelectedPeriod !== undefined
        ? controlledSelectedPeriod
        : internalSelectedPeriod
    const setSelectedPeriod = (period: number | null) => {
        if (controlledSelectedPeriod === undefined) {
            setPeriodSelection({ key: periodsKey, period })
        }
        onSelectedPeriodChange?.(period)
    }

    const performanceLookup = useMemo(() => {
        const map = new Map<string, Map<number, { real_vol: number; real_price?: number }>>()
        for (const product of performanceData?.products ?? []) {
            const key = product.product_code?.trim()
            if (!key || map.has(key)) continue
            const periodMap = new Map<number, { real_vol: number; real_price?: number }>()
            for (const periodPerf of product.periods ?? []) {
                if (!periodMap.has(periodPerf.period)) periodMap.set(periodPerf.period, periodPerf)
            }
            map.set(key, periodMap)
        }
        return map
    }, [performanceData])

    const chartData = useMemo(() => {
        if (!periods || periods.length === 0) return []

        return periods.map((period, periodIndex) => {
            let totalPlanVol = 0
            let totalRealVol = 0
            let totalPlanRev = 0
            let totalRealRev = 0

            products.forEach((p) => {
                // The editable weekly distribution is authoritative; products from
                // older contracts without per-week volumes keep the uniform split.
                const pVolumes = p.weeklyTargetVolumes && p.weeklyTargetVolumes.length > 0
                    ? p.weeklyTargetVolumes
                    : distributeVolume(p.targetVolume || 0, periods.length)
                const volPerPeriod = pVolumes[periodIndex] ?? 0
                const planPrice = p.weeklyTargetPrices?.[periodIndex] || (p.cost ? p.cost * 1.5 : 0)

                totalPlanVol += volPerPeriod
                totalPlanRev += volPerPeriod * planPrice

                const pPerf = performanceLookup.get(p.sku?.trim() ?? '')?.get(period.number)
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
                dateLabel: fmtPeriodDates(period.start, period.end, period.label || `Período ${period.number}`),
                isCurrent,
                isPast,
                isFuture,
                planVol: totalPlanVol,
                realVol: totalRealVol,
                planRev: totalPlanRev,
                realRev: totalRealRev,
                volPct,
                revPct
            }
        })
    }, [periods, products, performanceLookup, currentPeriodNumber])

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
            overallVolPct,
            overallRevPct
        }
    }, [chartData])

    if (periods.length === 0 || products.length === 0) return null

    const isVolume = viewMode === 'volume'
    const hasPerformance = Boolean(performanceData?.products)
    const formatRowValue = (value: number) => isVolume ? fmtNumber(value) : fmtMoney(value)
    const targetTotal = isVolume ? totals.totalTargetVol : totals.totalTargetRev
    const actualTotal = isVolume ? totals.totalRealVol : totals.totalRealRev
    const overallPct = isVolume ? totals.overallVolPct : totals.overallRevPct
    const planValues = chartData.map((item) => isVolume ? item.planVol : item.planRev)
    const maxPlanBase = Math.max(1, ...planValues)
    const maxPlan = planValues.some((value) => value > 0)
        ? maxPlanBase
        : Math.max(1, ...chartData.map((item) => isVolume ? item.realVol : item.realRev))

    const selected = chartData.find((item) => item.periodNumber === selectedPeriod)
    const planned = selected ? (isVolume ? selected.planVol : selected.planRev) : targetTotal
    const actual = selected ? (isVolume ? selected.realVol : selected.realRev) : actualTotal
    const percentage = selected ? (isVolume ? selected.volPct : selected.revPct) : overallPct

    return (
        <section className={styles.chart} aria-label="Ritmo de vendas por período">
            <div className={styles.tracking}>
                <div className={styles.summary}>
                    <div className={styles.heading}>
                        <h3>{selected ? 'Meta do período' : 'Meta do mês'}</h3>
                        <Popover open={periodMenuOpen} onOpenChange={setPeriodMenuOpen}>
                            <PopoverTrigger asChild>
                                <button
                                    type="button"
                                    className={styles.periodButton}
                                    aria-label="Período da meta"
                                    aria-haspopup="listbox"
                                    aria-expanded={periodMenuOpen}
                                >
                                    {selected ? selected.periodLabel : 'Mês inteiro'}
                                    <ChevronDown
                                        size={14}
                                        aria-hidden="true"
                                        className={periodMenuOpen ? styles.chevronOpen : undefined}
                                    />
                                </button>
                            </PopoverTrigger>
                            <PopoverContent
                                align="end"
                                sideOffset={6}
                                className={`${styles.periodPopover} w-auto min-w-[260px] max-w-[calc(100vw-1.5rem)] gap-0 rounded-[14px] border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-1.5 text-[var(--aurora-ink)] shadow-lg shadow-black/[0.06] dark:shadow-black/30`}
                            >
                                <div className={styles.periodMenuHeader}>Acompanhar período</div>
                                <div className={styles.periodMenuList} role="listbox" aria-label="Período da meta">
                                    <button
                                        type="button"
                                        role="option"
                                        aria-selected={!selected}
                                        className={`${styles.periodOption} ${!selected ? styles.periodOptionActive : ''}`}
                                        style={{ '--period-index': 0 } as React.CSSProperties}
                                        onClick={() => {
                                            setSelectedPeriod(null)
                                            setPeriodMenuOpen(false)
                                        }}
                                    >
                                        {!selected
                                            ? <Check size={16} aria-hidden="true" className={styles.periodOptionIcon} />
                                            : <CalendarDays size={16} aria-hidden="true" className={styles.periodOptionIcon} />}
                                        <span className={styles.periodOptionText}>Mês inteiro</span>
                                    </button>
                                    {chartData.map((item, index) => {
                                        const active = selected?.periodNumber === item.periodNumber
                                        return (
                                            <button
                                                key={item.periodNumber}
                                                type="button"
                                                role="option"
                                                aria-selected={active}
                                                className={`${styles.periodOption} ${active ? styles.periodOptionActive : ''}`}
                                                style={{ '--period-index': index + 1 } as React.CSSProperties}
                                                onClick={() => {
                                                    setSelectedPeriod(item.periodNumber)
                                                    setPeriodMenuOpen(false)
                                                }}
                                            >
                                                {active
                                                    ? <Check size={16} aria-hidden="true" className={styles.periodOptionIcon} />
                                                    : <CalendarRange size={16} aria-hidden="true" className={styles.periodOptionIcon} />}
                                                <span className={styles.periodOptionText}>
                                                    <b>{item.periodLabel}</b>
                                                    <span>· {item.dateLabel}</span>
                                                </span>
                                                {item.isCurrent && !active && (
                                                    <span className={styles.periodCurrent}>atual</span>
                                                )}
                                            </button>
                                        )
                                    })}
                                </div>
                            </PopoverContent>
                        </Popover>
                    </div>
                    <div className={styles.figures} aria-live="polite">
                        <GoalDial percentage={hasPerformance && planned > 0 ? percentage : null} />
                        <SummaryNumbers
                            hasPerformance={hasPerformance}
                            isVolume={isVolume}
                            dateLabel={selected?.dateLabel ?? 'Realizado no mês'}
                            actual={actual}
                            planned={planned}
                        />
                    </div>
                </div>
                <div className={styles.rhythm}>
                    <div className={styles.heading}>
                        <h3>Ritmo de vendas</h3>
                        <div className={styles.choice} role="group" aria-label="Métrica do ritmo de vendas">
                            <button
                                type="button"
                                className={`${styles.choiceButton} ${isVolume ? styles.chosen : ''}`}
                                aria-pressed={isVolume}
                                onClick={() => setViewMode('volume')}
                            >
                                Unidades
                            </button>
                            <button
                                type="button"
                                className={`${styles.choiceButton} ${!isVolume ? styles.chosen : ''}`}
                                aria-pressed={!isVolume}
                                onClick={() => setViewMode('revenue')}
                            >
                                Faturamento
                            </button>
                        </div>
                    </div>
                    <div className={`${styles.weekList} ${isVolume ? '' : styles.money}`}>
                        {chartData.map((item) => {
                            const plan = isVolume ? item.planVol : item.planRev
                            const done = isVolume ? item.realVol : item.realRev
                            const active = selected === item
                            const showDone = hasPerformance && done > 0
                            const planWidth = maxPlan > 0 ? Math.min(100, Math.max(0, (plan / maxPlan) * 100)) : 0
                            const doneWidth = maxPlan > 0 ? Math.min(100, Math.max(0, (done / maxPlan) * 100)) : 0
                            return (
                                <button
                                    key={item.periodNumber}
                                    type="button"
                                    className={styles.row}
                                    aria-pressed={active}
                                    aria-current={item.isCurrent ? 'date' : undefined}
                                    onClick={() => setSelectedPeriod(active ? null : item.periodNumber)}
                                >
                                    <b>{item.periodLabel}</b>
                                    <span className={styles.dates}>{item.dateLabel}</span>
                                    <span className={styles.track} aria-hidden="true">
                                        <span className={styles.plan} style={{ width: `${planWidth}%` }} />
                                        {hasPerformance && <span className={styles.done} style={{ width: `${doneWidth}%` }} />}
                                    </span>
                                    <span className={styles.values}>
                                        {showDone
                                            ? <><b>{formatRowValue(done)}</b> / {formatRowValue(plan)}</>
                                            : formatRowValue(plan)}
                                    </span>
                                </button>
                            )
                        })}
                    </div>
                    <div className={styles.legend}>
                        <span><i className={styles.swatchDone} aria-hidden="true" />Realizado</span>
                        <span><i className={styles.swatchPlan} aria-hidden="true" />Planejado</span>
                    </div>
                </div>
            </div>
        </section>
    )
}
