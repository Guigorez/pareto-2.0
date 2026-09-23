"use client"

import { memo } from "react"
import { ArrowDownRight, ArrowUpRight } from "lucide-react"
import { formatCurrency, formatCurrencyWithCents, formatNumber } from "@/lib/utils"
import { KpiCard, KpiGrid } from "@/components/layout/page/KpiCard"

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
    isUpdating?: boolean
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
    isUpdating = false,
}: SalesKpiGridProps) {
    return (
        <KpiGrid>
            <KpiCard
                title="Faturamento Total"
                value={formatCurrencyWithCents(revenue)}
                numericValue={revenue}
                prefix="R$ "
                decimals={2}
                duration={600}
                badge={<GrowthBadge growth={revenueGrowth} comparisonLabel={comparisonLabel} />}
                subtitle={firstCardSubtitle}
                isUpdating={isUpdating}
            />
            <KpiCard
                title="Pedidos Consolidados"
                value={<>{formatNumber(currentOrders)} <span className="text-sm font-normal text-muted-foreground">ped.</span></>}
                numericValue={currentOrders}
                suffix=" ped."
                duration={500}
                badge={<GrowthBadge growth={ordersGrowth} comparisonLabel={comparisonLabel} />}
                subtitle={isComparing
                    ? <>vs. {formatNumber(prevKpisOrders)} ped. ({comparisonLabel})</>
                    : <>{dateFilter === 'hoje' || dateFilter === 'ontem' ? 'Média do mês: ' : 'Média: '}{(avgOrdersPerDay || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ped./dia</>}
                isUpdating={isUpdating}
            />
            <KpiCard
                title="Ticket Médio"
                value={formatCurrencyWithCents(avgTicket)}
                numericValue={avgTicket}
                prefix="R$ "
                decimals={2}
                duration={550}
                badge={<GrowthBadge growth={ticketGrowth} comparisonLabel={comparisonLabel} />}
                subtitle={isComparing ? <>vs. {formatCurrency(prevAvgTicket)} ({comparisonLabel})</> : 'Por pedido pago'}
                isUpdating={isUpdating}
            />
            <KpiCard
                title="Margem Líquida"
                value={`${currentMargin.toFixed(1)}%`}
                numericValue={currentMargin}
                decimals={1}
                suffix="%"
                duration={600}
                badge={<GrowthBadge growth={marginGrowth} comparisonLabel={comparisonLabel} />}
                subtitle={isComparing ? <>vs. {prevMargin.toFixed(1)}% ({comparisonLabel})</> : <>Lucro líq: {formatCurrency(netProfitCalc)}</>}
                isUpdating={isUpdating}
            />
        </KpiGrid>
    )
})
