import { Card, CardContent } from "@/components/ui/card"
import { DashboardKPIs } from "@/types/dashboard"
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
import { Area, AreaChart, ResponsiveContainer } from "recharts"

interface KPICardsProps {
    data: DashboardKPIs
}

interface Trend {
    value: number
    label: string
    positive: boolean
    neutral?: boolean
}

// Mock Data generator for sparklines
const generateMockData = (type: 'up' | 'down' | 'stable') => {
    const data = []
    let val = 50
    for (let i = 0; i < 15; i++) {
        if (type === 'up') val += Math.random() * 10 - 3
        else if (type === 'down') val -= Math.random() * 10 - 3
        else val += Math.random() * 6 - 3
        data.push({ value: Math.max(10, val) })
    }
    return data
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
    chartColor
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
}) {
    return (
        <div className="group bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 transition-all duration-300 p-5 relative overflow-hidden">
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
                    <div className="w-24 h-10 opacity-50">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData}>
                                <Area
                                    type="monotone"
                                    dataKey="value"
                                    stroke={chartColor}
                                    fill="transparent"
                                    strokeWidth={2}
                                    dot={false}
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

export function KPICards({ data }: KPICardsProps) {
    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
            <KPICard
                title="Receita Total"
                value={formatCurrency(data.total_revenue)}
                icon={DollarSign}
                iconBgClass="bg-primary/10"
                iconColorClass="text-primary"
                trend={{ value: 12.5, label: "vs. ontem", positive: true }}
                chartData={generateMockData('up')}
                chartColor="#006dbd"
            />

            <KPICard
                title="Pedidos"
                value={data.total_orders}
                subtext="vendas"
                icon={ShoppingBag}
                iconBgClass="bg-primary/10"
                iconColorClass="text-primary"
                trend={{ value: 2, label: "pedidos", positive: true }}
                chartData={generateMockData('up')}
                chartColor="#006dbd"
            />

            <KPICard
                title="Ticket Médio"
                value={formatCurrency(data.average_ticket)}
                icon={ReceiptText}
                iconBgClass="bg-purple-50 dark:bg-purple-900/20"
                iconColorClass="text-purple-600 dark:text-purple-400"
                trend={{ value: 1.2, label: "vs. meta", positive: false }}
                chartData={generateMockData('down')}
                chartColor="#A855F7" // Purple 500
            />

            <KPICard
                title="Custo Médio"
                value={formatCurrency(data.average_cost)}
                icon={CircleDollarSign}
                iconBgClass="bg-orange-50 dark:bg-orange-900/20"
                iconColorClass="text-orange-600 dark:text-orange-400"
                trend={{ value: 0, label: "", positive: true, neutral: true }}
                chartData={generateMockData('stable')}
                chartColor="#F97316" // Orange 500
            />

            <MarginCard value={data.gross_margin_percent} />
        </div>
    )
}
