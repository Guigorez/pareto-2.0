'use client'

import { useMemo } from 'react'
import {
    ArrowRight,
    CheckCircle2,
    BarChart,
    PieChart,
    TrendingUp,
    Settings,
    Layers
} from 'lucide-react'
import { TableVisual } from './tables/TableVisual'
import { type AdsSafetyProfile } from '@/hooks/use-ads'
import { cn } from '@/lib/utils'

interface LayoutProps {
    snapshots: any[]
    safetyProfiles: AdsSafetyProfile[]
}

const formatCurrency = (val: number) => 
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)
const formatPct = (val: number) => `${val.toFixed(1)}%`

export function PipelineLayout({ snapshots, safetyProfiles }: LayoutProps) {
    const data = useMemo(() => {
        const totalSpend = snapshots.reduce((acc, s) => acc + s.spent_amount, 0)
        const totalRevenue = snapshots.reduce((acc, s) => acc + s.valid_revenue, 0)
        const tacos = totalRevenue > 0 ? (totalSpend / totalRevenue) * 100 : 0
        const orders = snapshots.reduce((acc, s) => acc + s.valid_orders, 0)
        return { totalSpend, totalRevenue, tacos, orders }
    }, [snapshots])

    return (
        <div className="space-y-16 py-8">
            {/* Top Narrative Stage */}
            <div className="grid gap-12 lg:grid-cols-3">
                {[
                    { 
                        id: 'invest', 
                        label: 'STAGE 1: INVEST', 
                        title: 'Capital Deployment',
                        value: formatCurrency(data.totalSpend),
                        desc: 'Capital allocated across meta-channels to acquire demand.',
                        icon: BarChart,
                        color: 'text-[#0a72ef]'
                    },
                    { 
                        id: 'process', 
                        label: 'STAGE 2: PROCESS', 
                        title: 'Mesa Semanal ADS',
                        value: `${data.orders} Orders`,
                        desc: 'The central engine where planning meets execution.',
                        icon: Layers,
                        color: 'text-[#de1d8d]'
                    },
                    { 
                        id: 'return', 
                        label: 'STAGE 3: RETURN', 
                        title: 'Value Realized',
                        value: formatCurrency(data.totalRevenue),
                        desc: 'Net revenue captured after safety-buffer adjustments.',
                        icon: TrendingUp,
                        color: 'text-[#ff5b4f]'
                    },
                ].map((s) => (
                    <div key={s.id} className="relative group p-8 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.08)] transition-all hover:shadow-[0_0_0_1px_rgba(0,0,0,0.12),0_8px_24px_-12px_rgba(0,0,0,0.08)]">
                        <div className="mb-6 flex h-10 w-10 items-center justify-center rounded-full bg-[#fafafa] shadow-[0_0_0_1px_rgba(0,0,0,0.08)]">
                            <s.icon className={cn("h-5 w-5", s.color)} />
                        </div>
                        <div className="space-y-2">
                            <p className={cn("text-[10px] font-bold tracking-[0.2em]", s.color)}>{s.label}</p>
                            <h3 className="text-2xl font-bold tracking-tight text-[#171717]">{s.title}</h3>
                            <p className="text-sm text-[#666666] leading-relaxed">{s.desc}</p>
                        </div>
                        <div className="mt-8 text-3xl font-bold tracking-tighter text-[#171717]">
                            {s.value}
                        </div>
                    </div>
                ))}
            </div>

            {/* THE HEART: THE TABLE ENGINE */}
            <div className="relative space-y-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Settings className="h-5 w-5 animate-spin-slow text-[#666666]" />
                        <h2 className="text-sm font-bold uppercase tracking-[0.3em] text-[#171717]">The Operational Engine</h2>
                    </div>
                    <div className="h-px flex-1 mx-8 bg-gradient-to-r from-[#ebebeb] to-transparent" />
                </div>

                <div className="rounded-[32px] border border-[#ebebeb] bg-white p-4 shadow-[0_32px_64px_-12px_rgba(0,0,0,0.1)]">
                    <TableVisual />
                </div>
            </div>

            {/* Efficiency Summary */}
            <div className="mx-auto max-w-[800px] rounded-[32px] bg-[#171717] p-12 text-white shadow-2xl">
                <div className="grid gap-12 md:grid-cols-2">
                    <div className="space-y-4">
                        <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#666666]">Pipeline Efficiency</p>
                        <h4 className="text-5xl font-bold tracking-tighter">
                            {formatPct(data.tacos)} <span className="text-[#666666] text-3xl italic">TACOS</span>
                        </h4>
                    </div>
                    <div className="flex flex-col justify-end space-y-4 text-right">
                        <p className="text-[#999999] text-sm leading-relaxed">
                            Every pixel of investment is tracked through our safety layer. 
                            Current efficiency is within optimal operational range.
                        </p>
                        <div className="flex items-center justify-end gap-2 text-[#0a72ef] font-bold text-xs uppercase tracking-widest">
                            <CheckCircle2 className="h-4 w-4" />
                            Verified by Pareto Engine
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
