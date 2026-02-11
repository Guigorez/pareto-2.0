import { Card, CardContent } from "@/components/ui/card"
import { DashboardKPIs, DailyMetricPoint, KPISeries } from "@/types/dashboard"
import {
    DollarSign,
    ShoppingBag,
    ReceiptText,
    CircleDollarSign,
    TrendingUp,
    TrendingDown,
    Minus,
    Verified
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Area, AreaChart, ResponsiveContainer, Tooltip as RechartsTooltip } from "recharts"

interface KPICardsProps {
    data: DashboardKPIs
    series: KPISeries
    comparison?: DashboardKPIs
    comparisonLabel?: string
}

interface Trend {
    value: number
    label: string
    positive: boolean
    neutral?: boolean
}

const toChartData = (series: DailyMetricPoint[]) =>
    series.map((point) => ({ value: point.value, date: point.date }))

const formatSparklineDate = (value: string) => {
    // Parse date without timezone issues by extracting parts directly
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (match) {
        const [, year, month, day] = match
        return `${day}/${month}`
    }
    return value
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

function KPICard({
    title,
    value,
    subtext,
    icon: Icon,
    iconColorClass,
    iconBgClass,
    trend,
    chartData,
    chartColor,
    chartValueFormatter,
}: {
    title: string
    value: React.ReactNode
    subtext?: string
    icon: any
    iconColorClass: string
    iconBgClass: string
    trend?: Trend
    chartData?: any[]
    chartColor?: string
    chartValueFormatter?: (value: number) => string
}) {
    return (
        <div className="group bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 transition-all duration-300 p-5 relative overflow-visible">
            <div className="flex justify-between items-start mb-4">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">{title}</p>
                    <div className="flex items-baseline gap-1">
                        <h3 className="text-2xl font-bold text-slate-900 dark:text-white">{value}</h3>
                        {subtext && <span className="text-sm text-slate-500 dark:text-slate-400">{subtext}</span>}
                    </div>
                </div>
                <div className={cn("p-2 rounded-lg flex items-center justify-center", iconBgClass, iconColorClass)}>
                    <Icon className="w-5 h-5" />
                </div>
            </div>

            <div className="flex items-center justify-between mt-2 h-8">
                {trend && (
                    <div className={cn("flex items-center text-xs font-medium",
                        trend.neutral ? "text-slate-500" : trend.positive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                    )}>
                        {trend.neutral ? (
                            <Minus className="w-4 h-4 mr-0.5" />
                        ) : trend.positive ? (
                            <TrendingUp className="w-4 h-4 mr-0.5" />
                        ) : (
                            <TrendingDown className="w-4 h-4 mr-0.5" />
                        )}
                        <span>{trend.neutral ? "Estável" : `${trend.positive ? '+' : '-'}${Math.abs(trend.value)}%`}</span>
                        {!trend.neutral && <span className="ml-1 text-slate-400 font-normal">{trend.label}</span>}
                    </div>
                )}

                {chartData && (
                    <div className="w-24 h-10 overflow-visible">
                        <ResponsiveContainer width="100%" height="100%" className="overflow-visible">
                            <AreaChart data={chartData}>
                                <Area
                                    type="monotone"
                                    dataKey="value"
                                    stroke={chartColor}
                                    fill="transparent"
                                    strokeWidth={2}
                                    dot={false}
                                />
                                <RechartsTooltip
                                    position={{ y: -55 }}
                                    cursor={{ stroke: chartColor, strokeWidth: 1, strokeDasharray: "3 3" }}
                                    formatter={(value) => [
                                        chartValueFormatter
                                            ? chartValueFormatter(Number(value))
                                            : Number(value).toLocaleString('pt-BR'),
                                        ""
                                    ]}
                                    labelFormatter={(label, payload) => {
                                        const entryDate = payload?.[0]?.payload?.date
                                        return formatSparklineDate(String(entryDate ?? label))
                                    }}
                                    contentStyle={{
                                        backgroundColor: "rgba(15, 23, 42, 0.95)",
                                        border: "none",
                                        borderRadius: "8px",
                                        padding: "8px 10px",
                                        color: "#fff",
                                        fontSize: "12px",
                                        boxShadow: "0 10px 20px rgba(15, 23, 42, 0.35)",
                                        position: 'relative',
                                        zIndex: 9999,
                                    }}
                                    separator=""
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </div>
        </div>
    )
}

function MarginCard({ value }: { value: number }) {
    return (
        <div className="group bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-900/20 dark:to-slate-900 rounded-xl border border-emerald-100 dark:border-emerald-800 transition-all duration-300 p-5 relative overflow-hidden">
            <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-emerald-100 dark:bg-emerald-800/30 rounded-full blur-2xl opacity-60"></div>

            <div className="relative z-10 flex justify-between items-start mb-4">
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 mb-1">Margem Líquida</p>
                    <h3 className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">{value}%</h3>
                </div>
                <div className="p-2 bg-emerald-100 dark:bg-emerald-900/40 rounded-lg text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Verified className="w-5 h-5" />
                </div>
            </div>

            <div className="relative z-10 w-full bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 mt-4 mb-2">
                <div
                    className="bg-emerald-500 h-1.5 rounded-full transition-all duration-1000 ease-out"
                    style={{ width: `${Math.min(value, 100)}%` }}
                ></div>
            </div>

            <div className="relative z-10 flex items-center justify-between text-xs">
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Excelente</span>
                <span className="text-emerald-600/70 dark:text-emerald-400/70">Meta: 80%</span>
            </div>
        </div>
    )
}

export function KPICards({ data, series, comparison, comparisonLabel }: KPICardsProps) {
    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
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

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
            <KPICard
                title="Receita Total"
                value={formatCurrency(data.total_revenue)}
                icon={DollarSign}
                iconBgClass="bg-primary/10"
                iconColorClass="text-primary"
                trend={revenueTrend}
                chartData={toChartData(revenueSeries)}
                chartColor="#006dbd"
                chartValueFormatter={formatCurrency}
            />

            <KPICard
                title="Pedidos"
                value={data.total_orders}
                subtext="vendas"
                icon={ShoppingBag}
                iconBgClass="bg-primary/10"
                iconColorClass="text-primary"
                trend={ordersTrend}
                chartData={toChartData(ordersSeries)}
                chartColor="#006dbd"
                chartValueFormatter={formatNumber}
            />

            <KPICard
                title="Ticket Médio"
                value={formatCurrency(data.average_ticket)}
                icon={ReceiptText}
                iconBgClass="bg-purple-50 dark:bg-purple-900/20"
                iconColorClass="text-purple-600 dark:text-purple-400"
                trend={ticketTrend}
                chartData={toChartData(ticketSeries)}
                chartColor="#A855F7" // Purple 500
                chartValueFormatter={formatCurrency}
            />

            <KPICard
                title="Custo Médio"
                value={formatCurrency(data.average_cost)}
                icon={CircleDollarSign}
                iconBgClass="bg-orange-50 dark:bg-orange-900/20"
                iconColorClass="text-orange-600 dark:text-orange-400"
                trend={costTrend}
                chartData={toChartData(costSeries)}
                chartColor="#F97316" // Orange 500
                chartValueFormatter={formatCurrency}
            />

            <MarginCard value={data.gross_margin_percent} />
        </div>
    )
}
