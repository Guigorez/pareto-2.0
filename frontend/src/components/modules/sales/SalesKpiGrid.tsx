"use client"

import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { ArrowDownRight, ArrowUpRight } from "lucide-react"
import { formatCurrencyWithCents, formatNumber, cn } from "@/lib/utils"
import type { SalesChartMetric } from "@/lib/sales-chart-series"
import styles from "./SalesEditorial.module.css"

const VALUE_ANIMATION_MS = 520

function useReducedMotionPreference(): boolean {
    const [reduced, setReduced] = useState(false)

    useEffect(() => {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") return
        const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)")
        const update = () => setReduced(mediaQuery.matches)
        update()
        if (typeof mediaQuery.addEventListener === "function") {
            mediaQuery.addEventListener("change", update)
            return () => mediaQuery.removeEventListener("change", update)
        }
        return undefined
    }, [])

    return reduced
}

/**
 * Interpola números em cubic ease-out (520 ms), no mesmo ritmo do GoalDial.
 * Mudanças no meio da animação partem do valor intermediário atual.
 */
function useAnimatedNumber(value: number, reduced: boolean, duration = VALUE_ANIMATION_MS): number {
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
            const elapsed = Math.min(1, Math.max(0, (now - start) / duration))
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
    }, [value, duration, reduced])

    return reduced ? safeTarget : display
}

export interface SalesGrowth {
    isPositive: boolean
    formatted: string
    isZero: boolean
}

interface SalesKpiGridProps {
    currentItems: number
    avgOrdersPerDay: number
    avgTicket: number
    comparisonLabel: string
    currentMargin: number
    currentOrders: number
    dateFilter: string
    firstCardSubtitle: string
    isComparing: boolean
    marginGrowth: SalesGrowth
    netProfitCalc: number
    ordersGrowth: SalesGrowth
    prevAvgTicket: number
    prevKpisOrders: number
    prevMargin: number
    revenue: number
    revenueGrowth: SalesGrowth
    ticketGrowth: SalesGrowth
    isUpdating?: boolean
    chartMetric?: SalesChartMetric
    onChartMetricChange?: (metric: SalesChartMetric) => void
}

interface SalesKpiMetric {
    label: string
    value: ReactNode
    growth: SalesGrowth
    title: string
    chartMetric?: SalesChartMetric
}

function GrowthBadge({ growth }: { growth: SalesGrowth }) {
    const tone = growth.isZero ? styles.badgeNeutral : growth.isPositive ? styles.badgePositive : styles.badgeNegative
    const Icon = growth.isPositive ? ArrowUpRight : ArrowDownRight

    return (
        <span className={cn(styles.badge, tone)}>
            {!growth.isZero && <Icon size={12} strokeWidth={2.2} aria-hidden="true" />}
            {growth.formatted.replace(/(\d)\.(\d)/g, "$1,$2")}
        </span>
    )
}

export const SalesKpiGrid = memo(function SalesKpiGrid({
    currentItems, avgOrdersPerDay, avgTicket, comparisonLabel, currentMargin, currentOrders,
    firstCardSubtitle, isComparing, netProfitCalc, ordersGrowth, prevMargin,
    revenue, revenueGrowth, ticketGrowth, isUpdating = false,
    chartMetric, onChartMetricChange,
}: SalesKpiGridProps) {
    const marginDifference = currentMargin - prevMargin
    const marginChange: SalesGrowth = {
        isPositive: marginDifference >= 0,
        isZero: Math.abs(marginDifference) < 0.05,
        formatted: `${marginDifference > 0 ? "+" : ""}${marginDifference.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} p.p.`,
    }
    const ordersPerDay = `${avgOrdersPerDay.toFixed(1).replace(".", ",")}/dia`

    const reducedMotion = useReducedMotionPreference()
    const animatedRevenue = useAnimatedNumber(revenue, reducedMotion)
    const animatedOrders = useAnimatedNumber(currentOrders, reducedMotion)
    const animatedAvgTicket = useAnimatedNumber(avgTicket, reducedMotion)
    const animatedMargin = useAnimatedNumber(currentMargin, reducedMotion)

    const metrics: SalesKpiMetric[] = [
        {
            label: "Faturamento",
            value: formatCurrencyWithCents(animatedRevenue),
            growth: revenueGrowth,
            title: `${formatCurrencyWithCents(revenue)} · ${firstCardSubtitle || comparisonLabel}`,
            chartMetric: "revenue",
        },
        {
            label: "Pedidos",
            value: formatNumber(Math.round(animatedOrders)),
            growth: ordersGrowth,
            title: `${formatNumber(currentItems)} ${currentItems === 1 ? "item" : "itens"} · ${ordersPerDay}`,
            chartMetric: "orders",
        },
        {
            label: "Ticket médio",
            value: formatCurrencyWithCents(animatedAvgTicket),
            growth: ticketGrowth,
            title: `Por pedido · ${comparisonLabel}`,
            chartMetric: "ticket",
        },
        {
            label: "Margem",
            value: `${animatedMargin.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`,
            growth: marginChange,
            title: `Lucro líquido: ${formatCurrencyWithCents(netProfitCalc)}`,
        },
    ]

    return (
        <section className={styles.strip} aria-label="Resumo comercial do período" aria-busy={isUpdating}>
            {metrics.map((metric, index) => {
                const isSelected = metric.chartMetric !== undefined && metric.chartMetric === chartMetric
                const motionStyle = { "--kpi-index": index } as CSSProperties
                const content = <>
                    <span className={styles.label}>
                        {isSelected && <span className={styles.dot} aria-hidden="true" />}
                        {metric.label}
                    </span>
                    <span className={styles.number}>
                        {metric.value}
                        {isComparing && <GrowthBadge growth={metric.growth} />}
                    </span>
                </>

                if (metric.chartMetric && onChartMetricChange) {
                    const metricKey = metric.chartMetric
                    return (
                        <button
                            type="button"
                            key={metric.label}
                            className={cn(styles.metric, styles.metricAction, isSelected && styles.selected)}
                            style={motionStyle}
                            aria-pressed={isSelected}
                            aria-label={`Exibir ${metric.label.toLowerCase()} na evolução diária`}
                            title={`${metric.title} · Ver ${metric.label.toLowerCase()} por dia`}
                            data-kpi={metricKey}
                            data-selected={isSelected ? "true" : "false"}
                            onClick={() => onChartMetricChange(metricKey)}
                        >
                            {content}
                        </button>
                    )
                }

                return (
                    <div
                        className={styles.metric}
                        style={motionStyle}
                        key={metric.label}
                        title={metric.title}
                        data-kpi={metric.label.toLowerCase()}
                    >
                        {content}
                    </div>
                )
            })}
        </section>
    )
})
