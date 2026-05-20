'use client'

import { useMemo } from 'react'
import {
    Command,
    Cpu,
    Database,
    Layers,
    ShieldCheck,
    Terminal as TerminalIcon,
    Activity
} from 'lucide-react'
import { TableConsole } from './tables/TableConsole'
import { type AdsSafetyProfile } from '@/hooks/use-ads'

interface LayoutProps {
    snapshots: any[]
    safetyProfiles: AdsSafetyProfile[]
}

const formatCurrency = (val: number) => 
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

export function TerminalLayout({ snapshots, safetyProfiles }: LayoutProps) {
    const metrics = useMemo(() => {
        return {
            lastSync: new Date().toLocaleTimeString(),
            latency: '24ms',
            database: 'Neon/Postgres',
            schema: 'ads_v2_operational',
            revenue: snapshots.reduce((acc, s) => acc + s.valid_revenue, 0),
            spend: snapshots.reduce((acc, s) => acc + s.spent_amount, 0),
        }
    }, [snapshots])

    return (
        <div className="font-mono text-[#171717] selection:bg-[#0a72ef] selection:text-white">
            {/* Console Header */}
            <div className="mb-8 flex items-center justify-between border-b border-[#ebebeb] pb-6">
                <div className="flex items-center gap-6">
                    <div className="flex items-center gap-3">
                        <div className="h-2 w-2 rounded-full bg-[#de1d8d]" />
                        <span className="text-xs font-bold uppercase tracking-[0.2em]">Mesa_Semanal_ADS.exe</span>
                    </div>
                    <div className="hidden items-center gap-4 border-l border-[#ebebeb] pl-6 md:flex">
                        <div className="flex items-center gap-2 text-[10px] text-[#999999]">
                            <Database className="h-3 w-3" />
                            {metrics.database}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-[#999999]">
                            <Layers className="h-3 w-3" />
                            {metrics.schema}
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-4 text-[10px] font-bold text-[#999999]">
                    <span className="text-[#0a72ef]">LATENCY: {metrics.latency}</span>
                    <span>SYNC: {metrics.lastSync}</span>
                </div>
            </div>

            <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
                {/* Main Action Area */}
                <div className="space-y-8">
                    {/* The Protagonist Terminal */}
                    <div className="rounded-xl border border-[#ebebeb] bg-white shadow-2xl overflow-hidden">
                        <div className="flex items-center gap-2 border-b border-[#ebebeb] bg-[#fafafa] px-4 py-2">
                            <TerminalIcon className="h-3 w-3 text-[#666666]" />
                            <span className="text-[9px] font-bold uppercase tracking-widest text-[#666666]">Main_Operational_Grid</span>
                        </div>
                        <div className="p-1">
                            <TableConsole />
                        </div>
                    </div>

                    <div className="grid gap-6 md:grid-cols-2">
                        <div className="rounded-xl bg-[#171717] p-6 text-white shadow-xl">
                            <div className="mb-4 flex items-center gap-2 text-[#666666]">
                                <Activity className="h-4 w-4" />
                                <span className="text-[10px] font-bold uppercase tracking-[0.2em]">Live Stream</span>
                            </div>
                            <div className="space-y-4">
                                <div>
                                    <p className="text-[10px] uppercase text-[#666666]">Aggregate Spend</p>
                                    <p className="text-2xl font-bold tracking-tight">{formatCurrency(metrics.spend)}</p>
                                </div>
                                <div className="h-1 w-full bg-[#333] rounded-full overflow-hidden">
                                    <div className="h-full bg-[#0a72ef]" style={{ width: '65%' }} />
                                </div>
                            </div>
                        </div>

                        <div className="rounded-xl border border-[#ebebeb] bg-[#fafafa] p-6 shadow-sm">
                            <div className="mb-4 flex items-center gap-2 text-[#999999]">
                                <ShieldCheck className="h-4 w-4" />
                                <span className="text-[10px] font-bold uppercase tracking-[0.2em]">Guardrails</span>
                            </div>
                            <div className="space-y-2">
                                {[
                                    { label: 'Safety Buffer', status: 'ACTIVE' },
                                    { label: 'OOM Prevention', status: 'READY' },
                                    { label: 'Cache Sync', status: 'STABLE' },
                                ].map((g) => (
                                    <div key={g.label} className="flex justify-between text-[11px]">
                                        <span className="text-[#666666]">{g.label}</span>
                                        <span className="font-bold text-[#de1d8d]">{g.status}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Technical Sidebar */}
                <div className="space-y-6">
                    <div className="rounded-xl border border-[#ebebeb] p-6 space-y-6">
                        <div className="flex items-center gap-2 text-[#171717]">
                            <Cpu className="h-4 w-4" />
                            <span className="text-[10px] font-bold uppercase tracking-[0.2em]">Compute Summary</span>
                        </div>
                        <div className="space-y-6">
                            {safetyProfiles.slice(0, 5).map((p) => (
                                <div key={p.product_sku} className="space-y-1">
                                    <div className="flex justify-between text-[11px] font-bold">
                                        <span>{p.product_sku}</span>
                                        <span className="text-[#0a72ef]">+{p.suggested_buffer_percent}%</span>
                                    </div>
                                    <div className="h-0.5 w-full bg-[#ebebeb] rounded-full">
                                        <div 
                                            className="h-full bg-[#0a72ef]" 
                                            style={{ width: `${Math.min(p.suggested_buffer_percent * 2, 100)}%` }} 
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                        <div className="pt-6 border-t border-[#ebebeb]">
                            <p className="text-[10px] leading-relaxed text-[#999999] uppercase tracking-wider">
                                Risk analysis derived from 90D rolling cancel rates. 
                                Updates every 24h.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
