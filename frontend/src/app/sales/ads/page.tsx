'use client'

import { useMemo } from 'react'
import {
    TrendingUp,
    Zap,
    Target,
    BarChart3,
    DollarSign,
    RefreshCcw,
    Loader2
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AdsWeeklyPlanner } from '@/components/modules/sales/AdsWeeklyPlanner'
import {
    useAdsDailySnapshots,
    useAdsSafetyProfiles,
} from '@/hooks/use-ads'
import { cn } from '@/lib/utils'

const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)
const formatPct = (val: number) => `${val.toFixed(1)}%`

export default function AdsPage() {
    const today = new Date()
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
    const filters = {
        start_date: monthStart.toISOString().split('T')[0],
        end_date: today.toISOString().split('T')[0],
    }

    const {
        data: snapshots = [],
        isLoading: loadingSnapshots,
        refetch: refetchSnapshots,
        isFetching: fetchingSnapshots,
    } = useAdsDailySnapshots(filters)

    const {
        data: safetyProfiles = [],
        isLoading: loadingSafety,
        refetch: refetchSafety,
        isFetching: fetchingSafety,
    } = useAdsSafetyProfiles({ window_days: 90 })

    const isLoading = loadingSnapshots || loadingSafety
    const isRefreshing = fetchingSnapshots || fetchingSafety

    const summary = useMemo(() => {
        if (snapshots.length === 0) return { spent: 0, revenue: 0, orders: 0, budget: 0, tacos: 0 }
        const spent = snapshots.reduce((acc, s) => acc + s.spent_amount, 0)
        const revenue = snapshots.reduce((acc, s) => acc + s.valid_revenue, 0)
        const orders = snapshots.reduce((acc, s) => acc + s.valid_orders, 0)
        const budget = snapshots.reduce((acc, s) => acc + s.budget_amount, 0)
        const tacos = revenue > 0 ? (spent / revenue) * 100 : 0
        return { spent, revenue, orders, budget, tacos }
    }, [snapshots])

    if (isLoading) {
        return (
            <div className="flex h-[60vh] items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="h-8 w-8 animate-spin text-[#171717]" />
                    <p className="text-sm font-medium text-[#666666]">Building your operational desk...</p>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-white font-sans text-[#171717] selection:bg-[#f2f2f2]">
            <main className="mx-auto max-w-[1400px] px-6 py-12 space-y-12">
                {/* Header Section */}
                <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
                    <div className="space-y-4">
                        <div className="flex items-center gap-4">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#fafafa] shadow-[0_0_0_1px_rgba(0,0,0,0.08)] text-[10px] font-bold uppercase tracking-[0.2em] text-[#666666]">
                                <Zap className="h-3 w-3 text-[#0a72ef]" />
                                Operational Protagonist
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 rounded-full text-[10px] font-bold uppercase tracking-widest text-[#999999] hover:bg-[#fafafa]"
                                onClick={() => {
                                    void refetchSnapshots()
                                    void refetchSafety()
                                }}
                                disabled={isRefreshing}
                            >
                                {isRefreshing ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <RefreshCcw className="mr-2 h-3 w-3" />}
                                Sync Data
                            </Button>
                        </div>
                        <h1 className="text-5xl font-semibold tracking-tighter text-[#171717] lg:text-6xl">
                            Mesa Semanal ADS.
                        </h1>
                        <p className="max-w-[600px] text-lg text-[#666666] leading-relaxed">
                            O centro de comando da sua operação. Planeje a semana e execute o dia em uma única grade de alta performance.
                        </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                        {[
                            { label: 'TACOS', value: formatPct(summary.tacos), icon: BarChart3, color: 'text-[#0a72ef]' },
                            { label: 'SPEND', value: formatCurrency(summary.spent), icon: DollarSign, color: 'text-[#171717]' },
                            { label: 'REVENUE', value: formatCurrency(summary.revenue), icon: TrendingUp, color: 'text-[#de1d8d]' },
                            { label: 'BUDGET', value: formatPct(summary.budget > 0 ? (summary.spent / summary.budget) * 100 : 0), icon: Target, color: 'text-[#666666]' },
                        ].map((m) => (
                            <div key={m.label} className="rounded-xl bg-white p-4 shadow-[0_0_0_1px_rgba(0,0,0,0.08)] space-y-1">
                                <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-widest text-[#999999]">
                                    <m.icon className="h-3 w-3" />
                                    {m.label}
                                </div>
                                <div className={`text-lg font-bold tracking-tight ${m.color}`}>
                                    {m.value}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* THE PROTAGONIST: THE TABLE */}
                <div className="rounded-[24px] bg-white p-2 shadow-[0_0_0_1px_rgba(0,0,0,0.08),0_24px_48px_-12px_rgba(0,0,0,0.08)]">
                    <div className="overflow-hidden rounded-[18px]">
                        <AdsWeeklyPlanner />
                    </div>
                </div>

            </main>
        </div>
    )
}
