import {
    DollarSign,
    FileText,
    Clock,
    AlertCircle,
    TrendingUp,
    TrendingDown,
    Minus
} from "lucide-react"
import { cn } from "@/lib/utils"

interface RefundsMetrics {
    volume: number
    volumeTrend: number
    requests: number
    pending: number
    ticket: number
}

interface RefundsKPICardsProps {
    metrics: RefundsMetrics
}

function KPICard({
    title,
    value,
    subtext,
    icon: Icon,
    iconColorClass,
    iconBgClass,
    trend,
    trendLabel
}: {
    title: string
    value: string | number
    subtext?: string
    icon: any
    iconColorClass: string
    iconBgClass: string
    trend?: number
    trendLabel?: string
}) {
    const isPositive = trend && trend > 0
    const isNeutral = trend === 0

    return (
        <div className="group bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 transition-all duration-300 p-5 relative overflow-visible flex flex-col justify-between min-h-[140px]">
            <div className="flex justify-between items-start mb-2">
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

            {trend !== undefined && (
                <div className="flex items-center mt-2">
                    <div className={cn("flex items-center text-xs font-medium px-2 py-1 rounded-full",
                        isNeutral ? "bg-slate-100 text-slate-600" : isPositive ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                    )}>
                        {isNeutral ? (
                            <Minus className="w-3 h-3 mr-1" />
                        ) : isPositive ? (
                            <TrendingUp className="w-3 h-3 mr-1" />
                        ) : (
                            <TrendingDown className="w-3 h-3 mr-1" />
                        )}
                        <span>{isNeutral ? "Estável" : `${trend > 0 ? '+' : ''}${trend}%`}</span>
                    </div>
                    {trendLabel && <span className="ml-2 text-xs text-slate-400">{trendLabel}</span>}
                </div>
            )}
        </div>
    )
}

export function RefundsKPICards({ metrics }: RefundsKPICardsProps) {
    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <KPICard
                title="Volume Estornado (30d)"
                value={formatCurrency(metrics.volume)}
                icon={DollarSign}
                iconBgClass="bg-rose-50 dark:bg-rose-900/20"
                iconColorClass="text-rose-600 dark:text-rose-400"
                trend={metrics.volumeTrend}
                trendLabel="vs. mês anterior"
            />

            <KPICard
                title="Solicitações"
                value={metrics.requests}
                icon={FileText}
                iconBgClass="bg-blue-50 dark:bg-blue-900/20"
                iconColorClass="text-blue-600 dark:text-blue-400"
                subtext="total"
            />

            <KPICard
                title="Em Análise"
                value={metrics.pending}
                icon={Clock}
                iconBgClass="bg-orange-50 dark:bg-orange-900/20"
                iconColorClass="text-orange-600 dark:text-orange-400"
                subtext="pendentes"
            />

            <KPICard
                title="Ticket Médio"
                value={formatCurrency(metrics.ticket)}
                icon={AlertCircle} // Using AlertCircle as placeholder for generic metric or replace with other
                iconBgClass="bg-slate-50 dark:bg-slate-800"
                iconColorClass="text-slate-600 dark:text-slate-400"
            />
        </div>
    )
}
