'use client'

import { 
    LayoutGrid, 
    ShieldAlert, 
    TrendingUp, 
    Zap,
    Target,
    BarChart3,
    AlertTriangle,
    DollarSign
} from 'lucide-react'
import { TableMaster } from './tables/TableMaster'
import { type AdsSafetyProfile } from '@/hooks/use-ads'

interface LayoutProps {
    snapshots: any[]
    safetyProfiles: AdsSafetyProfile[]
}

const formatCurrency = (val: number) => 
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)
const formatPct = (val: number) => `${val.toFixed(1)}%`

export function GalleryLayout({ snapshots, safetyProfiles }: LayoutProps) {
    const summary = snapshots.length > 0 ? {
        spent: snapshots.reduce((acc, s) => acc + s.spent_amount, 0),
        revenue: snapshots.reduce((acc, s) => acc + s.valid_revenue, 0),
        orders: snapshots.reduce((acc, s) => acc + s.valid_orders, 0),
        budget: snapshots.reduce((acc, s) => acc + s.budget_amount, 0),
    } : { spent: 0, revenue: 0, orders: 0, budget: 0 }

    const tacos = summary.revenue > 0 ? (summary.spent / summary.revenue) * 100 : 0

    return (
        <div className="space-y-12">
            {/* Header Section */}
            <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
                <div className="space-y-4">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#fafafa] shadow-[0_0_0_1px_rgba(0,0,0,0.08)] text-[10px] font-bold uppercase tracking-[0.2em] text-[#666666]">
                        <Zap className="h-3 w-3 text-[#0a72ef]" />
                        Operational Protagonist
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
                        { label: 'TACOS', value: formatPct(tacos), icon: BarChart3, color: 'text-[#0a72ef]' },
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
                    <TableMaster />
                </div>
            </div>

            {/* Supporting Content */}
            <div className="grid gap-8 lg:grid-cols-2">
                <div className="rounded-2xl bg-[#fafafa] p-8 shadow-[0_0_0_1px_rgba(0,0,0,0.08)]">
                    <div className="flex items-center gap-3 mb-6">
                        <ShieldAlert className="h-5 w-5 text-[#ff5b4f]" />
                        <h2 className="text-sm font-bold uppercase tracking-widest text-[#171717]">Safety Protocols</h2>
                    </div>
                    <div className="space-y-4">
                        {safetyProfiles.slice(0, 3).map((p) => (
                            <div key={p.product_sku} className="flex items-center justify-between border-b border-[#ebebeb] pb-4 last:border-0 last:pb-0">
                                <div>
                                    <p className="font-mono text-sm font-bold">{p.product_sku}</p>
                                    <p className="text-xs text-[#999999]">Cancel rate: {formatPct(p.cancel_rate_revenue)}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-sm font-bold text-[#ff5b4f]">+{formatPct(p.suggested_buffer_percent)}</p>
                                    <p className="text-[10px] uppercase text-[#999999]">Suggested Buffer</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="rounded-2xl border border-[#171717] bg-[#171717] p-8 text-white">
                    <div className="flex items-center gap-3 mb-6">
                        <AlertTriangle className="h-5 w-5 text-[#de1d8d]" />
                        <h2 className="text-sm font-bold uppercase tracking-widest">Operational Alert</h2>
                    </div>
                    <p className="text-lg leading-relaxed text-[#999999]">
                        Sua mesa semanal detectou <span className="text-white font-bold">12 SKUs</span> operando acima do orçamento planejado. 
                        Ajuste o buffer de segurança ou redistribua o capital nos marketplaces de menor ACOS.
                    </p>
                    <div className="mt-8 pt-8 border-t border-[#333333]">
                        <button className="text-sm font-bold underline decoration-[#de1d8d] underline-offset-4 hover:text-[#de1d8d] transition-colors">
                            Ver análise detalhada de risco
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}
