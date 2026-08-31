"use client"

import { memo } from "react"
import { ArrowDownRight, ArrowUpRight } from "lucide-react"
import { formatCurrency, formatCurrencyWithCents, formatNumber } from "@/lib/utils"

export interface SalesGrowth {
    isPositive: boolean
    formatted: string
    isZero: boolean
}

function GrowthBadge({ growth, comparisonLabel }: { growth: SalesGrowth; comparisonLabel: string }) {
    if (growth.isZero) {
        return (
            <span className="inline-flex items-center text-[10px] font-bold text-muted-foreground bg-muted/40 px-1.5 py-0.5 rounded-md border border-border" title={`Comparado ao período anterior (${comparisonLabel})`}>
                0.0%
            </span>
        )
    }

    if (growth.isPositive) {
        return (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded-md border border-emerald-200/60 dark:border-emerald-800/40" title={`Crescimento de ${growth.formatted} ${comparisonLabel}`}>
                <ArrowUpRight className="w-3 h-3" />
                {growth.formatted}
            </span>
        )
    }

    return (
        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded-md border border-rose-200/60 dark:border-rose-800/40" title={`Queda de ${growth.formatted} ${comparisonLabel}`}>
            <ArrowDownRight className="w-3 h-3" />
            {growth.formatted}
        </span>
    )
}

interface SalesKpiGridProps {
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
}

export const SalesKpiGrid = memo(function SalesKpiGrid({
    avgOrdersPerDay,
    avgTicket,
    comparisonLabel,
    currentMargin,
    currentOrders,
    dateFilter,
    firstCardSubtitle,
    isComparing,
    marginGrowth,
    netProfitCalc,
    ordersGrowth,
    prevAvgTicket,
    prevKpisOrders,
    prevMargin,
    revenue,
    revenueGrowth,
    ticketGrowth,
}: SalesKpiGridProps) {
    return (
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3.5 w-full items-stretch mb-5 sm:mb-6">
            <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-start justify-between gap-1 shrink-0">
                    <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Faturamento Total</span>
                    <GrowthBadge growth={revenueGrowth} comparisonLabel={comparisonLabel} />
                </div>
                <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between">
                    <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
                        {formatCurrencyWithCents(revenue)}
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">{firstCardSubtitle}</p>
                </div>
            </div>

            <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-start justify-between gap-1 shrink-0">
                    <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Pedidos Consolidados</span>
                    <GrowthBadge growth={ordersGrowth} comparisonLabel={comparisonLabel} />
                </div>
                <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between">
                    <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
                        {formatNumber(currentOrders)} <span className="text-sm font-normal text-muted-foreground">ped.</span>
                    </div>
                    {isComparing ? (
                        <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                            vs. {formatNumber(prevKpisOrders)} ped. ({comparisonLabel})
                        </p>
                    ) : (
                        <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                            {dateFilter === 'hoje' || dateFilter === 'ontem' ? 'Média do mês: ' : 'Média: '}
                            {avgOrdersPerDay || 0} ped./dia
                        </p>
                    )}
                </div>
            </div>

            <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-start justify-between gap-1 shrink-0">
                    <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Ticket Médio</span>
                    <GrowthBadge growth={ticketGrowth} comparisonLabel={comparisonLabel} />
                </div>
                <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between">
                    <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
                        {formatCurrencyWithCents(avgTicket)}
                    </div>
                    {isComparing ? (
                        <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                            vs. {formatCurrency(prevAvgTicket)} ({comparisonLabel})
                        </p>
                    ) : (
                        <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">Por pedido pago</p>
                    )}
                </div>
            </div>

            <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-start justify-between gap-1 shrink-0">
                    <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Margem Líquida</span>
                    <GrowthBadge growth={marginGrowth} comparisonLabel={comparisonLabel} />
                </div>
                <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between">
                    <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
                        {currentMargin.toFixed(1)}%
                    </div>
                    {isComparing ? (
                        <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                            vs. {prevMargin.toFixed(1)}% ({comparisonLabel})
                        </p>
                    ) : (
                        <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                            Lucro líq: {formatCurrency(netProfitCalc)}
                        </p>
                    )}
                </div>
            </div>
        </div>
    )
})
