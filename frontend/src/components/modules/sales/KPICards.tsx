import { DashboardKPIs, DailyMetricPoint, KPISeries } from "@/types/dashboard"
import { cn } from "@/lib/utils"

interface KPICardsProps {
    data: DashboardKPIs
    series: KPISeries
    comparison?: DashboardKPIs
    comparisonLabel?: string
    adsMetrics?: {
        acos: number
        tacos: number
    }
}

interface Trend {
    value: number
    label: string
    positive: boolean
    neutral?: boolean
}

const buildTrendFromValues = (current: number, previous: number, label: string): Trend => {
    if (previous === 0 && current === 0) {
        return { value: 0, label, positive: true, neutral: true }
    }
    if (previous === 0) {
        return { value: 100, label, positive: true }
    }
    const diffPercent = ((current - previous) / previous) * 100
    const rounded = Math.round(Math.abs(diffPercent) * 10) / 10

    return {
        value: rounded,
        label,
        positive: diffPercent >= 0,
        neutral: rounded === 0,
    }
}

const buildTrendFromSeries = (series: DailyMetricPoint[], label: string): Trend | undefined => {
    if (!series || series.length < 2) return undefined
    const current = series[series.length - 1].value
    const previous = series[series.length - 2].value
    return buildTrendFromValues(current, previous, label)
}

const getMarginColors = (value: number) => {
    if (value >= 14) return { container: "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-100 dark:border-emerald-900/50", label: "text-emerald-700 dark:text-emerald-500", val: "text-emerald-600 dark:text-emerald-400", status: "text-emerald-700/60 dark:text-emerald-500/60" }
    if (value >= 10) return { container: "bg-yellow-50 dark:bg-yellow-950/30 border-yellow-100 dark:border-yellow-900/50", label: "text-yellow-700 dark:text-yellow-500", val: "text-yellow-600 dark:text-yellow-400", status: "text-yellow-700/60 dark:text-yellow-500/60" }
    return { container: "bg-rose-50 dark:bg-rose-950/30 border-rose-100 dark:border-rose-900/50", label: "text-rose-700 dark:text-rose-500", val: "text-rose-600 dark:text-rose-400", status: "text-rose-700/60 dark:text-rose-500/60" }
}

export function KPICards({ data, series, comparison, comparisonLabel, adsMetrics }: KPICardsProps) {
    const formatCurrencyRaw = (value: number) => 
        new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
    
    const formatNumber = (value: number) =>
        new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(value)

    const revenueSeries = series?.total_revenue ?? []
    const ordersSeries = series?.total_orders ?? []
    const ticketSeries = series?.average_ticket ?? []
    const costSeries = series?.average_cost ?? []

    const trendLabel = comparisonLabel || "vs. ontem"
    const revenueTrend = comparison
        ? buildTrendFromValues(data.total_revenue, comparison.total_revenue, trendLabel)
        : buildTrendFromSeries(revenueSeries, trendLabel)
    const ordersTrend = comparison
        ? buildTrendFromValues(data.total_orders, comparison.total_orders, trendLabel)
        : buildTrendFromSeries(ordersSeries, trendLabel)
    const ticketTrend = comparison
        ? buildTrendFromValues(data.average_ticket, comparison.average_ticket, trendLabel)
        : buildTrendFromSeries(ticketSeries, trendLabel)
    const costTrend = comparison
        ? buildTrendFromValues(data.average_cost, comparison.average_cost, trendLabel)
        : buildTrendFromSeries(costSeries, trendLabel)

    // Margin setup
    const marginIndex = data.gross_margin_percent
    let marginLabel = "Horrível"
    if (marginIndex >= 20) marginLabel = "Excelente"
    else if (marginIndex >= 17) marginLabel = "Ótimo"
    else if (marginIndex >= 14) marginLabel = "Bom"
    else if (marginIndex >= 10) marginLabel = "OK"
    else if (marginIndex >= 5) marginLabel = "Ruim"
    else if (marginIndex >= 1) marginLabel = "Muito Ruim"

    const mc = getMarginColors(marginIndex)

    return (
        <div className="bg-white dark:bg-[#0a0a0a] rounded-[16px] shadow-sm ring-1 ring-slate-200 dark:ring-white/5 py-8 md:py-10 px-6 md:px-12 overflow-hidden relative w-full">
            {/* Subtle Top Accent Line */}
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-slate-300 dark:via-slate-700 to-transparent opacity-50" />
            
            <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-10 xl:gap-6 2xl:gap-8">
                
                {/* Metric 1: Receita Total */}
                <div className="relative z-10 space-y-1 shrink-0">
                    <div className="flex items-center gap-2 mb-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Receita Total</p>
                    </div>
                    <h3 className="text-[36px] md:text-[40px] leading-none font-black tracking-tighter text-slate-900 dark:text-white">
                        <span className="text-xl md:text-2xl font-bold text-slate-400 dark:text-slate-600 mr-1">R$</span>
                        {formatCurrencyRaw(data.total_revenue)}
                    </h3>
                    {revenueTrend && (
                        <p className={cn("text-sm font-medium inline-flex items-center px-2 py-0.5 rounded", 
                            revenueTrend.neutral ? "text-slate-500 bg-slate-100 dark:bg-slate-800" 
                            : revenueTrend.positive ? "text-emerald-500 bg-emerald-500/10" 
                            : "text-rose-500 bg-rose-500/10"
                        )}>
                            {revenueTrend.neutral ? 'Estável' : `${revenueTrend.positive ? '+' : '-'}${revenueTrend.value}%`} {trendLabel}
                        </p>
                    )}
                </div>
                
                {/* Divider Line */}
                <div className="hidden xl:block w-px h-20 bg-slate-200 dark:bg-slate-800" />

                {/* Motor Group (Linear) */}
                <div className="flex flex-col sm:flex-row gap-8 xl:gap-6 2xl:gap-10 shrink-0">
                    {/* Pedidos */}
                    <div className="space-y-1">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Pedidos</p>
                        <p className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                            {formatNumber(data.total_orders)} <span className="text-sm font-normal text-slate-400">vendas</span>
                        </p>
                        {ordersTrend && !ordersTrend.neutral && (
                            <p className={cn("text-xs font-semibold", ordersTrend.positive ? "text-emerald-500" : "text-rose-500")}>
                                {ordersTrend.positive ? '+' : '-'}{ordersTrend.value}%
                            </p>
                        )}
                        {ordersTrend?.neutral && <p className="text-xs font-semibold text-slate-400">Estável</p>}
                    </div>
                    
                    {/* Ticket */}
                    <div className="space-y-1">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Ticket Médio</p>
                        <p className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">R$ {formatCurrencyRaw(data.average_ticket)}</p>
                        {ticketTrend && !ticketTrend.neutral && (
                            <p className={cn("text-xs font-semibold", ticketTrend.positive ? "text-emerald-500" : "text-rose-500")}>
                                {ticketTrend.positive ? '+' : '-'}{ticketTrend.value}%
                            </p>
                        )}
                        {ticketTrend?.neutral && <p className="text-xs font-semibold text-slate-400">Estável</p>}
                    </div>

                    {/* Custo */}
                    <div className="space-y-1">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Custo Médio</p>
                        <p className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">R$ {formatCurrencyRaw(data.average_cost)}</p>
                        {costTrend && !costTrend.neutral && (
                            <p className={cn("text-xs font-semibold", costTrend.positive ? "text-emerald-500" : "text-rose-500")}>
                                {costTrend.positive ? '+' : '-'}{costTrend.value}%
                            </p>
                        )}
                        {costTrend?.neutral && <p className="text-xs font-semibold text-slate-400">Estável</p>}
                    </div>
                </div>

                <div className="hidden xl:block w-px h-20 bg-slate-200 dark:bg-slate-800" />

                <div className="flex flex-col sm:flex-row xl:flex-row gap-10 w-full xl:w-auto mt-4 xl:mt-0 justify-between">
                    {/* Ads */}
                    <div className="space-y-1 flex-1 xl:flex-none flex flex-col justify-center">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">ACOS / TACOS</p>
                        <div className="flex items-baseline gap-2">
                            <p className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{adsMetrics?.acos.toFixed(1) || "0.0"}%</p>
                            <span className="text-sm text-slate-300 dark:text-slate-700">|</span>
                            <p className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{adsMetrics?.tacos.toFixed(1) || "0.0"}%</p>
                        </div>
                    </div>

                    {/* Margem */}
                    <div className={cn(
                        "space-y-1 flex flex-col justify-center",
                        "xl:-my-10 xl:-mr-12 xl:ml-0 xl:p-10 xl:h-[160px] xl:border-l xl:border-t-0", // Desktop touches top, right, bottom
                        "-mx-6 -mb-8 mt-4 px-6 py-8 border-t md:-mx-12 md:-mb-10 md:px-12 md:py-8", // Mobile touches bottom, left, right
                        mc.container
                    )}>
                        <p className={cn("text-[10px] font-bold uppercase tracking-widest mb-2", mc.label)}>Margem Líquida</p>
                        <p className={cn("text-3xl lg:text-4xl font-black tracking-tight", mc.val)}>{data.gross_margin_percent.toFixed(2)}%</p>
                        <p className={cn("text-xs font-semibold", mc.status)}>Status: {marginLabel}</p>
                    </div>
                </div>
            </div>
        </div>
    )
}
