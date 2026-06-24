import { formatCurrency, formatNumber, cn } from "@/lib/utils"
import { XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, AreaChart } from 'recharts'
import { useState } from "react"

export function SalesViewV4_New({ data, ads }: { data: any; ads: any }) {
    const [dateFilter, setDateFilter] = useState<'hoje' | 'ontem' | 'mes'>('mes')

    if (!data) return null;

    const { kpis, top_products, channel_performance, kpi_series } = data;

    const topByRevenue = [...(top_products || [])].sort((a: any, b: any) => b.total_revenue - a.total_revenue).slice(0, 8)
    const topByVolume = [...(top_products || [])].sort((a: any, b: any) => b.orders_count - a.orders_count).slice(0, 8)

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
            
            {/* Top Bar: Title + Date Filters + KPIs inline */}
            <div className="border-b border-white/[0.08] bg-[#0a0a0a] px-8 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-6">
                    <h1 className="text-lg font-bold tracking-tight">Painel de Vendas</h1>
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
                <div className="flex gap-6">
                    <div className="text-right">
                        <p className="text-white/30 text-[10px] font-mono uppercase">Receita</p>
                        <p className="text-lg font-bold tabular-nums">{formatCurrency(kpis?.total_revenue || 0)}</p>
                    </div>
                    <div className="text-right">
                        <p className="text-white/30 text-[10px] font-mono uppercase">Pedidos</p>
                        <p className="text-lg font-bold tabular-nums">{formatNumber(kpis?.total_orders || 0)}</p>
                    </div>
                    <div className="text-right">
                        <p className="text-white/30 text-[10px] font-mono uppercase">Margem</p>
                        <p className="text-lg font-bold tabular-nums text-[#f5a623]">{kpis?.gross_margin_percent?.toFixed(2) || '0.00'}%</p>
                    </div>
                    <div className="text-right">
                        <p className="text-white/30 text-[10px] font-mono uppercase">ACOS</p>
                        <p className="text-lg font-bold tabular-nums">{ads?.acos?.toFixed(1) || '0.0'}%</p>
                    </div>
                </div>
            </div>

            {/* Main Grid: 2x2 Quadrants */}
            <div className="grid grid-cols-1 lg:grid-cols-2 h-[calc(100vh-72px)]">
                
                {/* Q1: Top Products by Volume */}
                <div className="border-b lg:border-b-0 border-r border-white/[0.08] flex flex-col overflow-hidden">
                    <div className="px-8 py-4 border-b border-white/[0.08] bg-[#050505] flex items-center justify-between shrink-0">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Top Produtos (Volume)</h3>
                    </div>
                    <div className="flex-1 overflow-y-auto">
                        {topByVolume.map((p: any, i: number) => (
                            <div key={`v-${i}`} className="flex items-center justify-between px-8 py-3.5 border-b border-white/5 last:border-0 hover:bg-white/[0.02] transition-colors">
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <span className="text-[10px] font-mono text-white/20 w-5 shrink-0">{String(i+1).padStart(2,'0')}</span>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-[#ededed] truncate">{p.product_name}</p>
                                        <p className="text-[9px] font-mono text-white/30 mt-0.5">{p.product_sku || `SKU-0${i}`}</p>
                                    </div>
                                </div>
                                <span className="text-sm font-mono font-bold text-white/90 tabular-nums shrink-0 ml-4">{formatNumber(p.orders_count)}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Q2: Top Products by Revenue */}
                <div className="border-b border-white/[0.08] flex flex-col overflow-hidden">
                    <div className="px-8 py-4 border-b border-white/[0.08] bg-[#050505] flex items-center justify-between shrink-0">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Top Produtos (Faturamento)</h3>
                        <span className="text-[#4ade80] text-[9px] font-mono animate-pulse">LIVE</span>
                    </div>
                    <div className="flex-1 overflow-y-auto">
                        {topByRevenue.map((p: any, i: number) => (
                            <div key={`r-${i}`} className="flex items-center justify-between px-8 py-3.5 border-b border-white/5 last:border-0 hover:bg-white/[0.02] transition-colors">
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <span className="text-[10px] font-mono text-white/20 w-5 shrink-0">{String(i+1).padStart(2,'0')}</span>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-[#ededed] truncate">{p.product_name}</p>
                                        <p className="text-[9px] font-mono text-white/30 mt-0.5">{p.product_sku || `SKU-0${i}`}</p>
                                    </div>
                                </div>
                                <span className="text-sm font-mono font-bold text-[#ededed] tabular-nums shrink-0 ml-4">{formatCurrency(p.total_revenue)}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Q3: Chart + Channels */}
                <div className="border-r border-white/[0.08] flex flex-col overflow-hidden">
                    <div className="px-8 py-4 border-b border-white/[0.08] bg-[#050505] shrink-0">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Tendência de Receita</h3>
                    </div>
                    <div className="p-8 flex-1 flex flex-col">
                        <div className="h-[180px] w-full mb-8">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={revenueSeries} margin={{ top: 0, left: 0, right: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="colorRevV4" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#ededed" stopOpacity={0.08}/>
                                            <stop offset="95%" stopColor="#ededed" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.04)" />
                                    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 10, fontFamily: 'monospace' }} dy={10} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 10, fontFamily: 'monospace' }} tickFormatter={(v) => `${v >= 1000 ? (v/1000).toFixed(0) + 'k' : v}`} dx={-10} />
                                    <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.08)' }} />
                                    <Area type="monotone" dataKey="value" stroke="#ededed" strokeWidth={1.5} fillOpacity={1} fill="url(#colorRevV4)" activeDot={{ r: 3, fill: '#000', stroke: '#ededed', strokeWidth: 2 }} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                        <div>
                            <h4 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">Distribuição por Canal</h4>
                            {(channel_performance || []).slice(0, 4).map((c: any) => {
                                const share = ((c.revenue / (kpis?.total_revenue || 1)) * 100).toFixed(1)
                                return (
                                    <div key={c.channel_name} className="flex items-center justify-between py-2.5 border-b border-white/5 last:border-0">
                                        <span className="text-xs font-bold text-[#ededed] uppercase">{c.channel_name}</span>
                                        <div className="flex items-center gap-3">
                                            <div className="w-20 h-1 bg-white/5 rounded-full overflow-hidden">
                                                <div className="h-full bg-white/30" style={{ width: `${share}%` }} />
                                            </div>
                                            <span className="text-[10px] font-mono text-white/40 tabular-nums w-10 text-right">{share}%</span>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>

                {/* Q4: States + Ads */}
                <div className="flex flex-col overflow-hidden">
                    <div className="px-8 py-4 border-b border-white/[0.08] bg-[#050505] shrink-0">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Geo & Ads</h3>
                    </div>
                    <div className="p-8 flex-1 flex flex-col justify-between">
                        <div>
                            <h4 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">Principais Estados</h4>
                            {['SP', 'MG', 'RJ', 'PR', 'SC'].map((state, idx) => {
                                const val = 12000 - (idx * 2000)
                                return (
                                    <div key={state} className="flex items-center justify-between py-3 border-b border-white/5 last:border-0">
                                        <div className="flex items-center gap-3">
                                            <span className="text-[10px] font-mono text-white/20">{idx+1}</span>
                                            <span className="text-xs font-bold text-[#ededed]">{state}</span>
                                        </div>
                                        <span className="text-xs font-mono text-white/50 tabular-nums">R$ {(val/1000).toFixed(1)}k</span>
                                    </div>
                                )
                            })}
                        </div>
                        
                        <div className="mt-8 pt-8 border-t border-white/[0.08]">
                            <h4 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-6">Eficiência de Ads</h4>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-[#050505] border border-white/[0.08] rounded-lg p-5">
                                    <p className="text-white/30 text-[10px] font-mono uppercase mb-2">ACOS</p>
                                    <p className="text-3xl font-bold tabular-nums tracking-tighter">{ads?.acos?.toFixed(1) || '0.0'}%</p>
                                </div>
                                <div className="bg-[#050505] border border-white/[0.08] rounded-lg p-5">
                                    <p className="text-white/30 text-[10px] font-mono uppercase mb-2">TACOS</p>
                                    <p className="text-3xl font-bold tabular-nums tracking-tighter">{ads?.tacos?.toFixed(1) || '0.0'}%</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    )
}
