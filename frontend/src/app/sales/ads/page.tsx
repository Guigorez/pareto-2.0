'use client'

import { useMemo } from 'react'
import {
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight,
    BarChart3,
    DollarSign,
    Loader2,
    Megaphone,
    RefreshCcw,
    ShieldAlert,
    Target,
    TrendingUp,
} from 'lucide-react'

import { AdsWeeklyPlanner } from '@/components/modules/sales/AdsWeeklyPlanner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
    useAdsDailySnapshots,
    useAdsSafetyProfiles,
    type AdsSafetyProfile,
} from '@/hooks/use-ads'

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
})

const percentFormatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
})

const compactPercentFormatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
})

function formatCurrency(value: number) {
    return currencyFormatter.format(value)
}

function formatPct(value?: number | null, digits: 'compact' | 'default' = 'default') {
    if (value === undefined || value === null) return '--'
    const formatter = digits === 'compact' ? compactPercentFormatter : percentFormatter
    return `${formatter.format(value)}%`
}

function buildOperationalSummary(
    snapshots: {
        budget_amount: number
        spent_amount: number
        valid_revenue: number
        cancelled_revenue: number
        valid_orders: number
        cancelled_orders: number
        tacos_adjusted?: number | null
        safety_buffer_percent: number
        status: string
    }[],
    safetyProfiles: AdsSafetyProfile[]
) {
    const totals = snapshots.reduce(
        (acc, snapshot) => {
            acc.budget += snapshot.budget_amount
            acc.spent += snapshot.spent_amount
            acc.validRevenue += snapshot.valid_revenue
            acc.cancelledRevenue += snapshot.cancelled_revenue
            acc.validOrders += snapshot.valid_orders
            acc.cancelledOrders += snapshot.cancelled_orders
            acc.adjustedTacosSum += snapshot.tacos_adjusted ?? 0
            acc.bufferSum += snapshot.safety_buffer_percent
            if (snapshot.status === 'partial') acc.partialDays += 1
            return acc
        },
        {
            budget: 0,
            spent: 0,
            validRevenue: 0,
            cancelledRevenue: 0,
            validOrders: 0,
            cancelledOrders: 0,
            adjustedTacosSum: 0,
            bufferSum: 0,
            partialDays: 0,
        }
    )

    const rowCount = snapshots.length || 1
    const tacosReal = totals.validRevenue > 0 ? (totals.spent / totals.validRevenue) * 100 : 0
    const tacosAdjusted = snapshots.length > 0 ? totals.adjustedTacosSum / rowCount : 0
    const avgBuffer = snapshots.length > 0
        ? totals.bufferSum / rowCount
        : safetyProfiles.length > 0
            ? safetyProfiles.reduce((acc, profile) => acc + profile.suggested_buffer_percent, 0) / safetyProfiles.length
            : 0
    const cancelRateRevenue = totals.validRevenue + totals.cancelledRevenue > 0
        ? (totals.cancelledRevenue / (totals.validRevenue + totals.cancelledRevenue)) * 100
        : 0
    const cancelRateOrders = totals.validOrders + totals.cancelledOrders > 0
        ? (totals.cancelledOrders / (totals.validOrders + totals.cancelledOrders)) * 100
        : 0

    return {
        budget: totals.budget,
        spent: totals.spent,
        validRevenue: totals.validRevenue,
        cancelledRevenue: totals.cancelledRevenue,
        validOrders: totals.validOrders,
        cancelledOrders: totals.cancelledOrders,
        tacosReal,
        tacosAdjusted,
        avgBuffer,
        cancelRateRevenue,
        cancelRateOrders,
        partialDays: totals.partialDays,
    }
}

function topRiskProfiles(profiles: AdsSafetyProfile[]) {
    return [...profiles]
        .sort((a, b) => b.suggested_buffer_percent - a.suggested_buffer_percent)
        .slice(0, 5)
}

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

    const summary = useMemo(() => buildOperationalSummary(snapshots, safetyProfiles), [snapshots, safetyProfiles])
    const highRiskProfiles = useMemo(() => topRiskProfiles(safetyProfiles), [safetyProfiles])

    const isLoading = loadingSnapshots || loadingSafety
    const isRefreshing = fetchingSnapshots || fetchingSafety

    const executiveCards = [
        { label: 'Orçamento Mês', value: formatCurrency(summary.budget), icon: Target, tone: 'blue', sub: 'Planejamento consolidado' },
        { label: 'Gasto Real', value: formatCurrency(summary.spent), icon: DollarSign, tone: 'orange', sub: `${formatPct(summary.budget > 0 ? (summary.spent / summary.budget) * 100 : 0, 'compact')} do orçamento` },
        { label: 'Receita Válida', value: formatCurrency(summary.validRevenue), icon: TrendingUp, tone: 'emerald', sub: `${summary.validOrders} pedidos válidos` },
        { label: 'TACOS Real', value: formatPct(summary.tacosReal), icon: BarChart3, tone: 'violet', sub: 'Baseado na receita válida' },
        { label: 'TACOS Ajustado', value: formatPct(summary.tacosAdjusted), icon: ShieldAlert, tone: 'rose', sub: `Buffer médio ${formatPct(summary.avgBuffer)}` },
        { label: 'Cancelamentos', value: formatPct(summary.cancelRateRevenue), icon: AlertTriangle, tone: 'amber', sub: `${summary.cancelledOrders} pedidos / ${formatCurrency(summary.cancelledRevenue)}` },
    ] as const

    if (isLoading) {
        return (
            <div className="flex h-[60vh] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
        )
    }

    return (
        <div className="w-full space-y-6 px-4 py-6 xl:px-6 2xl:px-8">
            <div className="relative overflow-hidden rounded-[28px] border border-orange-200/70 bg-[radial-gradient(circle_at_top_left,_rgba(251,146,60,0.24),_transparent_34%),linear-gradient(135deg,_rgba(255,251,235,0.98),_rgba(255,255,255,0.94)_58%,_rgba(255,247,237,0.96))] p-6 shadow-[0_20px_60px_rgba(251,146,60,0.12)]">
                <div className="absolute right-0 top-0 h-44 w-44 rounded-full bg-orange-300/15 blur-3xl" />
                <div className="absolute bottom-0 left-0 h-36 w-36 rounded-full bg-amber-300/20 blur-3xl" />

                <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                    <div className="max-w-5xl space-y-3">
                        <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-orange-700">
                            <Megaphone className="h-3.5 w-3.5" />
                            Mesa semanal ADS
                        </div>
                        <div className="space-y-2">
                            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Uma única mesa para planejar a semana e executar o dia</h1>
                            <p className="max-w-2xl text-sm leading-6 text-slate-600">
                                A aba principal agora usa uma única grade mestre em linhas. Só entram os produtos planejados para a semana,
                                e o gasto real diário com pedidos ADS é atualizado inline na mesma linha do produto.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <Badge variant="outline" className="rounded-full border-orange-200 bg-white/80 px-3 py-1 text-orange-700">
                            {filters.start_date} até {filters.end_date}
                        </Badge>
                        <Badge variant="outline" className="rounded-full border-slate-200 bg-white/80 px-3 py-1 text-slate-600">
                            {summary.partialDays} dia(s) ainda em aberto
                        </Badge>
                        <Button
                            variant="outline"
                            className="rounded-full border-slate-200 bg-white/90 text-slate-700 hover:bg-white"
                            onClick={() => {
                                void refetchSnapshots()
                                void refetchSafety()
                            }}
                            disabled={isRefreshing}
                        >
                            {isRefreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCcw className="mr-2 h-4 w-4" />}
                            Atualizar visão
                        </Button>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-6">
                {executiveCards.map((card) => (
                    <div
                        key={card.label}
                        className={cn(
                            'rounded-2xl border p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md',
                            card.tone === 'blue' && 'border-blue-200 bg-blue-50/70',
                            card.tone === 'orange' && 'border-orange-200 bg-orange-50/70',
                            card.tone === 'emerald' && 'border-emerald-200 bg-emerald-50/70',
                            card.tone === 'violet' && 'border-violet-200 bg-violet-50/70',
                            card.tone === 'rose' && 'border-rose-200 bg-rose-50/70',
                            card.tone === 'amber' && 'border-amber-200 bg-amber-50/70',
                        )}
                    >
                        <div className="mb-3 flex items-center gap-2">
                            <card.icon className="h-4 w-4 text-slate-700" />
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                {card.label}
                            </span>
                        </div>
                        <div className="text-xl font-bold text-slate-900">{card.value}</div>
                        <p className="mt-1 text-[11px] text-slate-500">{card.sub}</p>
                    </div>
                ))}
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.45fr_0.95fr]">
                <Alert className="border-rose-200 bg-rose-50/70 text-rose-900">
                    <ShieldAlert className="h-4 w-4" />
                    <AlertTitle>Leitura ajustada para operação</AlertTitle>
                    <AlertDescription>
                        O sistema considera cancelamentos recentes para sugerir um buffer diário. Hoje a taxa de cancelamento por receita está em{' '}
                        <span className="font-semibold">{formatPct(summary.cancelRateRevenue)}</span> e a média de buffer aplicada está em{' '}
                        <span className="font-semibold">{formatPct(summary.avgBuffer)}</span>.
                    </AlertDescription>
                </Alert>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-semibold text-slate-900">Radar de risco</h2>
                            <p className="text-xs text-slate-500">SKUs com maior margem de segurança sugerida nos últimos 90 dias.</p>
                        </div>
                        <Badge variant="outline" className="rounded-full">
                            90 dias
                        </Badge>
                    </div>

                    <div className="mt-4 space-y-3">
                        {highRiskProfiles.length > 0 ? highRiskProfiles.map((profile) => (
                            <div key={`${profile.product_sku}-${profile.window_days}`} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                                <div className="flex items-center justify-between gap-3">
                                    <div>
                                        <div className="font-mono text-sm font-semibold text-slate-900">{profile.product_sku}</div>
                                        <div className="text-[11px] text-slate-500">
                                            Cancel. receita {formatPct(profile.cancel_rate_revenue)} · pedidos {formatPct(profile.cancel_rate_orders)}
                                        </div>
                                    </div>
                                    <Badge className="rounded-full bg-rose-600 px-2.5 py-1 text-white">
                                        +{formatPct(profile.suggested_buffer_percent)}
                                    </Badge>
                                </div>
                            </div>
                        )) : (
                            <div className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                                Nenhum perfil de risco materializado ainda.
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <section className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between">
                        <div>
                            <h2 className="text-lg font-bold tracking-tight text-slate-900">Mesa semanal ADS</h2>
                            <p className="text-xs text-slate-500">
                                O planejamento da semana e a atualização diária acontecem na mesma grade mestre, sem módulo duplicado.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <Badge variant="outline" className="rounded-full border-slate-200 bg-slate-50">
                                Visão em linhas
                            </Badge>
                            <Badge variant="outline" className="rounded-full border-slate-200 bg-slate-50">
                                Só produtos planejados
                            </Badge>
                            <Badge variant="outline" className="rounded-full border-slate-200 bg-slate-50">
                                Gasto diário inline
                            </Badge>
                        </div>
                    </div>
                    <AdsWeeklyPlanner />
                </div>
            </section>

            <section className="grid gap-4 xl:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="text-[11px] uppercase tracking-wider text-slate-500">Pedidos válidos vs cancelados</div>
                    <div className="mt-3 flex items-end justify-between">
                        <div className="text-2xl font-bold text-slate-900">{summary.validOrders}</div>
                        <div className="text-sm text-rose-600">{summary.cancelledOrders} cancelados</div>
                    </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="text-[11px] uppercase tracking-wider text-slate-500">Leitura de risco por pedidos</div>
                    <div className="mt-3 flex items-center justify-between">
                        <div className="text-2xl font-bold text-slate-900">{formatPct(summary.cancelRateOrders)}</div>
                        {summary.cancelRateOrders > 0 ? <ArrowUpRight className="h-4 w-4 text-amber-600" /> : <ArrowDownRight className="h-4 w-4 text-emerald-600" />}
                    </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="text-[11px] uppercase tracking-wider text-slate-500">Receita perdida em cancelamento</div>
                    <div className="mt-3 text-2xl font-bold text-slate-900">{formatCurrency(summary.cancelledRevenue)}</div>
                </div>
            </section>
        </div>
    )
}
