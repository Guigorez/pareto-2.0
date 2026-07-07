"use client"

import { AdsWeeklyPlanner } from "@/components/modules/sales/AdsWeeklyPlanner"
import { useAdsDashboard, useAdsByProduct } from "@/hooks/use-ads"
import { Megaphone, TrendingUp, DollarSign, Target, Calendar } from "lucide-react"
import { cn } from "@/lib/utils"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatCurrency, formatPercent, getMarginColorClass } from "@/lib/utils"

export default function AdsPage() {
    const { data: dashboard } = useAdsDashboard()
    const { data: byProduct } = useAdsByProduct()

    const kpis = dashboard ? [
        {
            label: "Gasto Total",
            value: formatCurrency(dashboard.total_spent),
            icon: DollarSign,
            color: "text-rose-600 dark:text-rose-400",
            bgColor: "bg-rose-50/50 dark:bg-rose-950/20",
            borderColor: "border-rose-100 dark:border-rose-900/50"
        },
        {
            label: "Receita via Ads",
            value: formatCurrency(dashboard.total_spent * dashboard.roas),
            icon: TrendingUp,
            color: "text-emerald-600 dark:text-emerald-400",
            bgColor: "bg-emerald-50/50 dark:bg-emerald-950/20",
            borderColor: "border-emerald-100 dark:border-emerald-900/50"
        },
        {
            label: "ROAS Médio",
            value: `${dashboard.roas.toFixed(2)}x`,
            icon: Target,
            color: "text-blue-600 dark:text-blue-400",
            bgColor: "bg-blue-50/50 dark:bg-blue-950/20",
            borderColor: "border-blue-100 dark:border-blue-900/50"
        },
        {
            label: "ACoS",
            value: formatPercent(dashboard.acos),
            sub: "Gasto / Receita Ads",
            icon: Megaphone,
            color: "text-amber-600 dark:text-amber-400",
            bgColor: "bg-amber-50/50 dark:bg-amber-950/20",
            borderColor: "border-amber-100 dark:border-amber-900/50"
        },
        {
            label: "TACoS",
            value: formatPercent(dashboard.tacos),
            sub: "Gasto / Receita Total",
            icon: DollarSign,
            color: "text-indigo-600 dark:text-indigo-400",
            bgColor: "bg-indigo-50/50 dark:bg-indigo-950/20",
            borderColor: "border-indigo-100 dark:border-indigo-900/50"
        },
        {
            label: "Margem Final",
            value: formatPercent(dashboard.margin_with_ads),
            sub: `Sem ads: ${formatPercent(dashboard.margin_without_ads)}`,
            icon: TrendingUp,
            color: "text-slate-700 dark:text-slate-300",
            bgColor: "bg-slate-50/50 dark:bg-slate-900/50",
            borderColor: "border-slate-200 dark:border-slate-800"
        }
    ] : []

    return (
        <div className="space-y-6 max-w-[1400px]">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-100 text-orange-600 dark:bg-orange-500/10 dark:text-orange-500">
                        <Megaphone className="h-6 w-6" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">ADS & Marketing</h1>
                        <p className="text-sm text-muted-foreground">Controle de investimento em publicidade por produto e marketplace</p>
                    </div>
                </div>
            </div>

            {/* KPI Cards */}
            {dashboard && (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                    {kpis.map((kpi) => (
                        <div
                            key={kpi.label}
                            className={cn(
                                "rounded-xl border p-4 transition-all hover:shadow-md",
                                kpi.borderColor,
                                kpi.bgColor
                            )}
                        >
                            <div className="flex items-center gap-2 mb-2">
                                <kpi.icon className={cn("h-4 w-4", kpi.color)} />
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    {kpi.label}
                                </span>
                            </div>
                            <div className={cn("text-xl font-bold", kpi.color)}>
                                {kpi.value}
                            </div>
                            {kpi.sub && (
                                <div className="text-[10px] text-muted-foreground mt-1">
                                    {kpi.sub}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* Weekly Planner Section */}
            <div className="space-y-4">
                <div className="flex items-center gap-2 px-1">
                    <Calendar className="h-5 w-5 text-orange-500" />
                    <h2 className="text-lg font-bold tracking-tight text-slate-800 dark:text-slate-100">Planejador Semanal</h2>
                </div>
                <AdsWeeklyPlanner />
            </div>

            {/* Product Breakdown (Analytics) */}
            {byProduct && byProduct.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 dark:border-slate-800">
                        <h2 className="text-lg font-bold tracking-tight">Performance por Produto × Marketplace</h2>
                        <p className="text-xs text-muted-foreground">Análise de retorno real sobre investimento publicitário</p>
                    </div>

                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-slate-50/50 dark:bg-slate-800/30 hover:bg-transparent">
                                    <TableHead className="text-xs uppercase font-bold text-slate-500 py-3 px-4">Produto</TableHead>
                                    <TableHead className="text-xs uppercase font-bold text-slate-500 py-3">Canal</TableHead>
                                    <TableHead className="text-xs uppercase font-bold text-slate-500 py-3 text-right">Orçamento</TableHead>
                                    <TableHead className="text-xs uppercase font-bold text-slate-500 py-3 text-right">Gasto</TableHead>
                                    <TableHead className="text-xs uppercase font-bold text-slate-500 py-3 text-right">Receita</TableHead>
                                    <TableHead className="text-xs uppercase font-bold text-slate-500 py-3 text-center">Pedidos</TableHead>
                                    <TableHead className="text-xs uppercase font-bold text-slate-500 py-3 text-center">ROAS</TableHead>
                                    <TableHead className="text-xs uppercase font-bold text-slate-500 py-3 text-center">ACoS</TableHead>
                                    <TableHead className="text-xs uppercase font-bold text-slate-500 py-3 text-center">Margem</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {byProduct.map((item, i) => (
                                    <TableRow key={`${item.product_sku}-${item.channel}`} className="border-b border-slate-50 dark:border-slate-800 hover:bg-slate-50/50">
                                        <TableCell className="py-3 px-4">
                                            <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                                                {item.product_name || item.product_sku}
                                            </div>
                                            <span className="text-[10px] text-muted-foreground font-mono">{item.product_sku}</span>
                                        </TableCell>
                                        <TableCell>
                                            <span className="text-xs font-bold uppercase px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                                {item.channel}
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-right text-sm">{formatCurrency(item.total_budget)}</TableCell>
                                        <TableCell className="text-right text-sm font-medium">{formatCurrency(item.total_spent)}</TableCell>
                                        <TableCell className="text-right text-sm font-bold text-slate-900 dark:text-slate-100">
                                            {formatCurrency(item.revenue)}
                                        </TableCell>
                                        <TableCell className="text-center text-sm">{item.orders_count}</TableCell>
                                        <TableCell className="text-center">
                                            <span className={cn(
                                                "text-xs font-bold px-2 py-0.5 rounded",
                                                item.roas >= 5 ? "bg-emerald-100 text-emerald-700" :
                                                    item.roas >= 3 ? "bg-blue-100 text-blue-700" :
                                                        item.roas >= 1 ? "bg-amber-100 text-amber-700" :
                                                            "bg-rose-100 text-rose-700"
                                            )}>
                                                {item.roas.toFixed(1)}x
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-center text-sm text-muted-foreground">
                                            {formatPercent(item.acos)}
                                        </TableCell>
                                        <TableCell className="text-center">
                                            <span className={cn(
                                                "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold",
                                                getMarginColorClass(item.margin_percent)
                                            )}>
                                                {formatPercent(item.margin_percent)}
                                            </span>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </div>
            )}
        </div>
    )
}
