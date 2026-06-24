import { formatCurrency, formatNumber, cn } from "@/lib/utils"
import { XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, AreaChart } from 'recharts'
import { useState } from "react"

export function SalesViewV5B({ data, ads }: { data: any; ads: any }) {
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

            {/* Content: Left Sidebar + Wide Table */}
            <div className="flex flex-col xl:flex-row min-h-screen">

                {/* LEFT Sidebar: Filters + KPIs + Chart + Channels + States */}
                <div className="xl:w-[320px] shrink-0 border-r border-white/[0.08] bg-[#050505] flex flex-col">
                    
                    {/* Date Filters */}
                    <div className="p-6 border-b border-white/[0.08]">
                        <h3 className="text-white/30 text-[10px] uppercase tracking-widest font-mono mb-3">Período</h3>
                        <div className="flex bg-[#000] border border-white/[0.08] rounded-md p-0.5">
                            {(['hoje', 'ontem', 'mes'] as const).map((f) => (
                                <button
                                    key={f}
                                    onClick={() => setDateFilter(f)}
                                    className={cn(
                                        "flex-1 px-3 py-1.5 rounded text-[10px] font-mono uppercase tracking-wider transition-all",
                                        dateFilter === f ? "bg-white/10 text-white" : "text-white/40 hover:text-white/70"
                                    )}
                                >
                                    {f === 'mes' ? 'Mês' : f}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* KPIs */}
                    <div className="p-6 border-b border-white/[0.08] space-y-5">
                        <div>
                            <p className="text-[#4ade80] text-[10px] uppercase tracking-widest font-mono mb-1">Receita Total</p>
                            <p className="text-2xl font-bold tracking-tighter tabular-nums">{formatCurrency(kpis?.total_revenue || 0)}</p>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono mb-1">Pedidos</p>
                                <p className="text-lg font-bold tracking-tighter tabular-nums">{formatNumber(kpis?.total_orders || 0)}</p>
                            </div>
                            <div>
                                <p className="text-[#f5a623] text-[10px] uppercase tracking-widest font-mono mb-1">Margem</p>
                                <p className="text-lg font-bold tracking-tighter tabular-nums">{kpis?.gross_margin_percent?.toFixed(2) || '0.00'}%</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono mb-1">ACOS</p>
                                <p className="text-lg font-bold tracking-tighter tabular-nums">{ads?.acos?.toFixed(1) || '0.0'}%</p>
                            </div>
                            <div>
                                <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono mb-1">TACOS</p>
                                <p className="text-lg font-bold tracking-tighter tabular-nums">{ads?.tacos?.toFixed(1) || '0.0'}%</p>
                            </div>
                        </div>
                    </div>

                    {/* Chart */}
                    <div className="p-6 border-b border-white/[0.08]">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">Tendência</h3>
                        <div className="h-[140px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={revenueSeries} margin={{ top: 0, left: -20, right: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="colorRevV5B" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#ededed" stopOpacity={0.08}/>
                                            <stop offset="95%" stopColor="#ededed" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.04)" />
                                    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.2)', fontSize: 9, fontFamily: 'monospace' }} dy={8} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.2)', fontSize: 9, fontFamily: 'monospace' }} tickFormatter={(v) => `${v >= 1000 ? (v/1000).toFixed(0) + 'k' : v}`} />
                                    <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.08)' }} />
                                    <Area type="monotone" dataKey="value" stroke="#ededed" strokeWidth={1.5} fillOpacity={1} fill="url(#colorRevV5B)" />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Channels */}
                    <div className="p-6 border-b border-white/[0.08]">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">Canais</h3>
                        {(channel_performance || []).slice(0, 4).map((c: any) => {
                            const share = ((c.revenue / (kpis?.total_revenue || 1)) * 100).toFixed(1)
                            return (
                                <div key={c.channel_name} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
                                    <span className="text-xs font-bold text-[#ededed] uppercase">{c.channel_name}</span>
                                    <span className="text-[10px] font-mono text-white/40 tabular-nums">{share}%</span>
                                </div>
                            )
                        })}
                    </div>

                    {/* States */}
                    <div className="p-6 flex-1">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">Estados</h3>
                        {['SP', 'MG', 'RJ', 'PR', 'SC'].map((state, idx) => (
                            <div key={state} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
                                <span className="text-xs font-bold text-[#ededed]">{state}</span>
                                <span className="text-xs font-mono text-white/50 tabular-nums">R$ {(12 - idx*2).toFixed(1)}k</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Main: Wide Table */}
                <div className="flex-1 flex flex-col">
                    <div className="px-8 py-4 border-b border-white/[0.08] bg-[#0a0a0a] flex items-center justify-between sticky top-[57px] z-10">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Ranking de Produtos</h3>
                        <span className="text-[#4ade80] text-[9px] font-mono animate-pulse">SYNC</span>
                    </div>

                    <div className="w-full overflow-x-auto flex-1">
                        <table className="w-full text-left border-collapse font-sans">
                            <thead>
                                <tr className="border-b border-white/[0.08] text-[10px] text-white/30 bg-[#050505] uppercase font-mono tracking-widest sticky top-[105px] z-10">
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
                                            <span className={(p.margin_percent || 0) >= 15 ? 'text-[#4ade80]' : 'text-[#f5a623]'}>{(p.margin_percent || 0).toFixed(1)}%</span>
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

            </div>
        </div>
    )
}
