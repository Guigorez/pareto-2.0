"use client"

import { memo } from "react"
import { ArrowDownRight, ArrowUpRight } from "lucide-react"
import { formatCurrencyWithCents, formatNumber, cn } from "@/lib/utils"
import styles from "@/features/sales-dashboard/sales-dashboard.module.css"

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
}

function GrowthText({ growth, comparisonLabel }: { growth: SalesGrowth; comparisonLabel: string }) {
    return <>
        <span className={cn(styles.growth, growth.isZero ? styles.neutral : !growth.isPositive && styles.decline)}>
            {!growth.isZero && (growth.isPositive ? <ArrowUpRight className="size-3" aria-hidden="true" /> : <ArrowDownRight className="size-3" aria-hidden="true" />)}
            {growth.formatted.replace(".", ",")}
        </span>
        <span>{comparisonLabel}</span>
    </>
}

export const SalesKpiGrid = memo(function SalesKpiGrid({
    currentItems, avgOrdersPerDay, avgTicket, comparisonLabel, currentMargin, currentOrders,
    firstCardSubtitle, isComparing, netProfitCalc, ordersGrowth, prevMargin,
    revenue, revenueGrowth, ticketGrowth, isUpdating = false,
}: SalesKpiGridProps) {
    const marginDifference = currentMargin - prevMargin
    const marginChange: SalesGrowth = {
        isPositive: marginDifference >= 0,
        isZero: Math.abs(marginDifference) < 0.05,
        formatted: `${marginDifference > 0 ? "+" : ""}${marginDifference.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} p.p.`,
    }
    const metrics = [
        { label: "Faturamento", value: formatCurrencyWithCents(revenue), growth: revenueGrowth, context: firstCardSubtitle || "No período selecionado" },
        { label: "Vendas", value: <><span className={styles.salesCountNumber}>{formatNumber(currentItems)}</span>{" "}<span className={styles.salesCountContext}>{currentItems === 1 ? "item" : "itens"} de <span className={styles.salesCountNumber}>{formatNumber(currentOrders)}</span> {currentOrders === 1 ? "pedido" : "pedidos"}</span></>, growth: ordersGrowth, context: `${avgOrdersPerDay.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} pedidos/dia no período` },
        { label: "Ticket médio", value: formatCurrencyWithCents(avgTicket), growth: ticketGrowth, context: "Por pedido" },
        { label: "Margem", value: `${currentMargin.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`, growth: marginChange, context: `Lucro: ${formatCurrencyWithCents(netProfitCalc)}` },
    ]

    return (
        <section className={cn(styles.metrics, "card-surface-elevated")} aria-label="Resumo comercial do período" aria-busy={isUpdating}>
            {metrics.map((metric) => (
                <div className={styles.metric} key={metric.label}>
                    <h2 className={styles.metricLabel}>{metric.label}</h2>
                    <p className={cn(styles.metricValue, metric.label === "Vendas" && styles.salesCount)}>{metric.value}</p>
                    {(isComparing || metric.context) && <div className={styles.metricContext}>
                        {isComparing ? <GrowthText growth={metric.growth} comparisonLabel={metric.label === "Vendas" ? `em pedidos ${comparisonLabel}` : comparisonLabel} /> : metric.context}
                    </div>}
                </div>
            ))}
        </section>
    )
})
