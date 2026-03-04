'use client'

import { useState, useMemo, useCallback } from 'react'
import {
    Megaphone,
    DollarSign,
    TrendingUp,
    Target,
    ShoppingCart,
    Loader2,
    BarChart3,
    ArrowUpRight,
    ArrowDownRight,
    Calendar,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { cn, getMarginColorClass } from '@/lib/utils'
import {
    useAdsDashboard,
    useAdsByProduct,
} from '@/hooks/use-ads'

const formatCurrency = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

const formatPct = (v: number) => `${v.toFixed(1)}%`

import { AdsWeeklyPlanner } from '@/components/modules/sales/AdsWeeklyPlanner'

export default function AdsPage() {
    const today = new Date()
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
    const filters = {
        start_date: monthStart.toISOString().split('T')[0],
        end_date: today.toISOString().split('T')[0],
    }

    const { data: dashboard, isLoading: loadingDash } = useAdsDashboard(filters)
    const { data: byProduct, isLoading: loadingProducts } = useAdsByProduct(filters)

    const kpis = useMemo(() => {
        if (!dashboard) return []
        return [
            {
                label: 'Orçamento',
                value: formatCurrency(dashboard.total_budget),
                icon: Target,
                color: 'text-blue-600',
                bgColor: 'bg-blue-50 dark:bg-blue-500/10',
                borderColor: 'border-blue-200 dark:border-blue-500/20',
            },
            {
                label: 'Gasto Real',
                value: formatCurrency(dashboard.total_spent),
                icon: DollarSign,
                sub: `${formatPct(dashboard.budget_utilization)} utilizado`,
                color: 'text-orange-600',
                bgColor: 'bg-orange-50 dark:bg-orange-500/10',
                borderColor: 'border-orange-200 dark:border-orange-500/20',
            },
            {
                label: 'ROAS',
                value: `${dashboard.roas.toFixed(1)}x`,
                icon: TrendingUp,
                sub: 'Receita / Gasto',
                color: 'text-emerald-600',
                bgColor: 'bg-emerald-50 dark:bg-emerald-500/10',
                borderColor: 'border-emerald-200 dark:border-emerald-500/20',
            },
            {
                label: 'TACoS',
                value: formatPct(dashboard.tacos),
                icon: BarChart3,
                sub: 'Ads / Receita Total',
                color: 'text-violet-600',
                bgColor: 'bg-violet-50 dark:bg-violet-500/10',
                borderColor: 'border-violet-200 dark:border-violet-500/20',
            },
            {
                label: 'CPA',
                value: formatCurrency(dashboard.cpa),
                icon: ShoppingCart,
                sub: 'Custo por pedido',
                color: 'text-rose-600',
                bgColor: 'bg-rose-50 dark:bg-rose-500/10',
                borderColor: 'border-rose-200 dark:border-rose-500/20',
            },
            {
                label: 'Margem c/ Ads',
                value: formatPct(dashboard.margin_with_ads),
                icon: dashboard.margin_with_ads >= dashboard.margin_without_ads ? ArrowUpRight : ArrowDownRight,
                sub: `Sem ads: ${formatPct(dashboard.margin_without_ads)}`,
                color: dashboard.margin_with_ads >= 10 ? 'text-emerald-600' : 'text-rose-600',
                bgColor: dashboard.margin_with_ads >= 10 ? 'bg-emerald-50 dark:bg-emerald-500/10' : 'bg-rose-50 dark:bg-rose-500/10',
                borderColor: dashboard.margin_with_ads >= 10 ? 'border-emerald-200' : 'border-rose-200',
            },
        ]
    }, [dashboard])

    const isLoading = loadingDash || loadingProducts

    if (isLoading) {
        return (
            <div className="flex h-[60vh] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
        )
    }

    return (
        <div className="space-y-6 p-6 max-w-[1600px] mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-gradient-to-br from-orange-500 to-amber-500 rounded-xl text-white shadow-lg shadow-orange-500/20">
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
                                            {formatPct(item.acos)}
                                        </TableCell>
                                        <TableCell className="text-center">
                                            <span className={cn(
                                                "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold",
                                                getMarginColorClass(item.margin_percent)
                                            )}>
                                                {formatPct(item.margin_percent)}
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
