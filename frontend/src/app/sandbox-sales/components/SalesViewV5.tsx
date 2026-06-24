import { formatCurrency, formatNumber, cn } from "@/lib/utils"
import { XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, AreaChart } from 'recharts'
import { useState } from "react"

export function SalesViewV5({ data, ads }: { data: any; ads: any }) {
    const [dateFilter, setDateFilter] = useState<'hoje' | 'ontem' | 'mes'>('mes')

    if (!data) return null;

    const { kpis, top_products, channel_performance, kpi_series } = data;

    const topByRevenue = [...(top_products || [])].sort((a: any, b: any) => b.total_revenue - a.total_revenue).slice(0, 10)

    const revenueSeries = kpi_series?.total_revenue || [
        { date: '01', value: 1200 }, { date: '02', value: 1800 }, { date: '03', value: 1500 },
        { date: '04', value: 2200 }, { date: '05', value: 2800 }, { date: '06', value: 2400 },
        { date: '07', value: 3100 }
    ]

    const CustomTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            return (
                <div className="bg-[#000000] border border-white/10 rounded-lg p-3 shadow-2xl">
                    <p className="text-white/40 text-[10px] font-mono mb-1">{label}</p>
                    <p className="text-[#ededed] font-mono text-sm font-bold tabular-nums">
                        R$ {formatCurrency(payload[0].value).replace('R$', '').trim()}
                    </p>
                </div>
            )
        }
        return null
    }

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed]">
            
            {/* Fixed Top: KPI Bar with Filters */}
            <div className="border-b border-white/[0.08] bg-[#0a0a0a] sticky top-[57px] z-20">
                <div className="px-8 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-6">
                        <h1 className="text-lg font-bold tracking-tight">Visão Consolidada</h1>
                        <div className="flex bg-[#050505] border border-white/[0.08] rounded-md p-0.5">
                            {(['hoje', 'ontem', 'mes'] as const).map((f) => (
                                <button
                                    key={f}
                                    onClick={() => setDateFilter(f)}
                                    className={cn(
                                        "px-3 py-1 rounded text-[10px] font-mono uppercase tracking-wider transition-all",
                                        dateFilter === f ? "bg-white/10 text-white" : "text-white/40 hover:text-white/70"
                                    )}
                                >
                                    {f === 'mes' ? 'Mês' : f}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="flex gap-8">
                        <div>
                            <p className="text-white/30 text-[10px] font-mono uppercase">Receita</p>
                            <p className="text-xl font-bold tabular-nums tracking-tighter">{formatCurrency(kpis?.total_revenue || 0)}</p>
                        </div>
                        <div>
                            <p className="text-white/30 text-[10px] font-mono uppercase">Pedidos</p>
                            <p className="text-xl font-bold tabular-nums tracking-tighter">{formatNumber(kpis?.total_orders || 0)}</p>
                        </div>
                        <div>
                            <p className="text-white/30 text-[10px] font-mono uppercase">Margem</p>
                            <p className="text-xl font-bold tabular-nums tracking-tighter text-[#f5a623]">{kpis?.gross_margin_percent?.toFixed(2) || '0.00'}%</p>
                        </div>
                        <div>
                            <p className="text-white/30 text-[10px] font-mono uppercase">ACOS / TACOS</p>
                            <p className="text-xl font-bold tabular-nums tracking-tighter">{ads?.acos?.toFixed(1) || '0.0'} <span className="text-white/20">/</span> {ads?.tacos?.toFixed(1) || '0.0'}</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Content: Single wide table + sidebar */}
            <div className="flex flex-col xl:flex-row">

                {/* Main: Full Product Table (Wide) */}
                <div className="flex-1 border-r border-white/[0.08]">
                    <div className="px-8 py-4 border-b border-white/[0.08] bg-[#050505] flex items-center justify-between">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Ranking Completo de Produtos</h3>
                        <span className="text-[#4ade80] text-[9px] font-mono animate-pulse">SYNC</span>
                    </div>
                    
                    <div className="w-full overflow-x-auto">
                        <table className="w-full text-left border-collapse font-sans">
                            <thead>
                                <tr className="border-b border-white/[0.08] text-[10px] text-white/30 bg-[#0a0a0a] uppercase font-mono tracking-widest">
                                    <th className="px-8 py-3 font-normal w-12">#</th>
                                    <th className="px-4 py-3 font-normal">Produto / SKU</th>
                                    <th className="px-4 py-3 font-normal text-right">Volume</th>
                                    <th className="px-4 py-3 font-normal text-right">Faturamento</th>
                                    <th className="px-4 py-3 font-normal text-right">Margem</th>
                                    <th className="px-8 py-3 font-normal text-right">Ticket Médio</th>
                                </tr>
                            </thead>
                            <tbody>
                                {topByRevenue.map((p: any, i: number) => (
                                    <tr key={i} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                                        <td className="px-8 py-4 text-[10px] font-mono text-white/20">{String(i+1).padStart(2,'0')}</td>
                                        <td className="px-4 py-4">
                                            <p className="text-sm font-bold text-[#ededed]">{p.product_name}</p>
                                            <p className="text-[10px] font-mono text-white/30 mt-1">{p.product_sku || `SKU-00${i}`}</p>
                                        </td>
                                        <td className="px-4 py-4 text-right text-sm font-mono text-white/80 tabular-nums">{formatNumber(p.orders_count)}</td>
                                        <td className="px-4 py-4 text-right text-sm font-mono font-bold text-[#ededed] tabular-nums">{formatCurrency(p.total_revenue)}</td>
                                        <td className="px-4 py-4 text-right text-sm font-mono tabular-nums">
                                            <span className={(p.margin_percent || 0) >= 15 ? 'text-[#4ade80]' : 'text-[#f5a623]'}>
                                                {(p.margin_percent || 0).toFixed(1)}%
                                            </span>
                                        </td>
                                        <td className="px-8 py-4 text-right text-sm font-mono text-white/60 tabular-nums">
                                            {p.orders_count > 0 ? formatCurrency(p.total_revenue / p.orders_count) : '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Sidebar Right: Chart + Channels + States */}
                <div className="xl:w-[420px] shrink-0 flex flex-col bg-[#050505]">
                    
                    {/* Chart */}
                    <div className="p-6 border-b border-white/[0.08]">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">Tendência de Receita</h3>
                        <div className="h-[180px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={revenueSeries} margin={{ top: 0, left: 0, right: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="colorRevV5" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#ededed" stopOpacity={0.08}/>
                                            <stop offset="95%" stopColor="#ededed" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.04)" />
                                    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 10, fontFamily: 'monospace' }} dy={8} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 10, fontFamily: 'monospace' }} tickFormatter={(v) => `${v >= 1000 ? (v/1000).toFixed(0) + 'k' : v}`} dx={-8} />
                                    <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.08)' }} />
                                    <Area type="monotone" dataKey="value" stroke="#ededed" strokeWidth={1.5} fillOpacity={1} fill="url(#colorRevV5)" activeDot={{ r: 3, fill: '#000', stroke: '#ededed', strokeWidth: 2 }} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Channels */}
                    <div className="p-6 border-b border-white/[0.08]">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">Distribuição por Canal</h3>
                        {(channel_performance || []).map((c: any) => {
                            const share = ((c.revenue / (kpis?.total_revenue || 1)) * 100).toFixed(1)
                            return (
                                <div key={c.channel_name} className="flex items-center justify-between py-2.5 border-b border-white/5 last:border-0">
                                    <span className="text-xs font-bold text-[#ededed] uppercase">{c.channel_name}</span>
                                    <div className="flex items-center gap-3">
                                        <div className="w-16 h-1 bg-white/5 rounded-full overflow-hidden">
                                            <div className="h-full bg-white/30" style={{ width: `${share}%` }} />
                                        </div>
                                        <span className="text-[10px] font-mono text-white/40 tabular-nums w-10 text-right">{share}%</span>
                                    </div>
                                </div>
                            )
                        })}
                    </div>

                    {/* States */}
                    <div className="p-6">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">Principais Estados</h3>
                        {['SP', 'MG', 'RJ', 'PR', 'SC'].map((state, idx) => {
                            const val = 12000 - (idx * 2000)
                            return (
                                <div key={state} className="flex items-center justify-between py-2.5 border-b border-white/5 last:border-0">
                                    <div className="flex items-center gap-3">
                                        <span className="text-[10px] font-mono text-white/20">{idx+1}</span>
                                        <span className="text-xs font-bold text-[#ededed]">{state}</span>
                                    </div>
                                    <span className="text-xs font-mono text-white/50 tabular-nums">R$ {(val/1000).toFixed(1)}k</span>
                                </div>
                            )
                        })}
                    </div>
                </div>

            </div>
        </div>
    )
}
