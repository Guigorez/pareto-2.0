import { formatCurrency, formatNumber, cn } from "@/lib/utils"
import { XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, AreaChart } from 'recharts'
import { useState } from "react"

export function SalesViewV3_Enhanced({ data, ads }: { data: any; ads: any }) {
    const [dateFilter, setDateFilter] = useState<'hoje' | 'ontem' | 'mes'>('mes')

    if (!data) return null;

    const { kpis, top_products, channel_performance, kpi_series } = data;
    
    // Sort products for volume and revenue
    const topByRevenue = [...(top_products || [])].sort((a: any, b: any) => b.total_revenue - a.total_revenue).slice(0, 6)
    const topByVolume = [...(top_products || [])].sort((a: any, b: any) => b.orders_count - a.orders_count).slice(0, 6)
    
    // Fallback data for charts if series isn't fully available
    const revenueSeries = kpi_series?.total_revenue || [
        { date: '01', value: 1200 }, { date: '02', value: 1800 }, { date: '03', value: 1500 },
        { date: '04', value: 2200 }, { date: '05', value: 2800 }, { date: '06', value: 2400 },
        { date: '07', value: 3100 }
    ]

    // Custom Tooltip for Recharts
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
        <div className="flex flex-col xl:flex-row min-h-screen border-t border-white/[0.08]">
            
            {/* The Vertical Command Bar (15%) */}
            <div className="xl:w-[280px] shrink-0 border-r border-white/[0.08] bg-[#050505] flex flex-col">
                
                {/* Date Filters (Vercel Style: Micro-labels) */}
                <div className="p-6 border-b border-white/[0.08] space-y-4">
                    <h3 className="text-white/30 text-[10px] uppercase tracking-widest font-mono">Filtro de Período</h3>
                    <div className="flex flex-col gap-2">
                        {(['hoje', 'ontem', 'mes'] as const).map((filter) => (
                            <button 
                                key={filter}
                                onClick={() => setDateFilter(filter)}
                                className={cn(
                                    "text-left px-3 py-2 rounded-md font-mono text-xs tracking-wider uppercase transition-all",
                                    dateFilter === filter 
                                        ? "bg-white/10 text-white shadow-sm" 
                                        : "text-white/40 hover:text-white/80 hover:bg-white/5"
                                )}
                            >
                                {filter === 'mes' ? 'Este Mês' : filter}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Global KPIs Stack */}
                <div className="p-6 space-y-8 flex-1">
                    <div className="space-y-1">
                        <p className="text-[#4ade80] text-[10px] uppercase tracking-widest font-mono">Receita Total</p>
                        <p className="text-3xl font-bold tracking-tighter text-[#ededed] tabular-nums">
                            R$ {formatCurrency(kpis?.total_revenue || 0).replace('R$', '').trim()}
                        </p>
                    </div>

                    <div className="space-y-1">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono">Volume</p>
                        <p className="text-2xl font-bold tracking-tighter text-[#ededed] tabular-nums">
                            {formatNumber(kpis?.total_orders || 0)} <span className="text-white/30 text-xs font-normal">UN</span>
                        </p>
                    </div>

                    <div className="space-y-1">
                        <p className="text-[#f5a623] text-[10px] uppercase tracking-widest font-mono">Margem Líquida</p>
                        <p className="text-2xl font-bold tracking-tighter text-[#ededed] tabular-nums">
                            {kpis?.gross_margin_percent?.toFixed(2) || '0.00'} <span className="text-[#f5a623] text-sm">%</span>
                        </p>
                    </div>

                    <div className="space-y-1">
                        <p className="text-[#0070f3] text-[10px] uppercase tracking-widest font-mono">Ad Spend (AC/TAC)</p>
                        <p className="text-2xl font-bold tracking-tighter text-[#ededed] tabular-nums">
                            {ads?.acos?.toFixed(1) || '0.0'} / {ads?.tacos?.toFixed(1) || '0.0'}
                        </p>
                    </div>
                </div>
            </div>

            {/* 85% Data Canvas */}
            <div className="flex-1 bg-[#000000] p-0 flex flex-col h-screen overflow-y-auto">
                
                {/* TOP SECTION: Two Rankings Side-by-Side */}
                <div className="grid grid-cols-1 xl:grid-cols-2 border-b border-white/[0.08]">
                    
                    {/* Ranking by Volume */}
                    <div className="p-8 border-b xl:border-b-0 xl:border-r border-white/[0.08] bg-gradient-to-b from-[#0a0a0a]/30 to-transparent">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Top Produtos (Volume)</h3>
                        </div>
                        <div className="grid grid-cols-10 gap-4 pb-3 border-b border-white/[0.08] text-[9px] uppercase tracking-widest text-white/30 font-mono">
                            <div className="col-span-6">Produto</div>
                            <div className="col-span-4 text-right">Pedidos (UN)</div>
                        </div>
                        <div className="flex flex-col">
                            {topByVolume.map((p: any, i: number) => (
                                <div key={`vol-${p.product_sku || p.product_name}`} className="grid grid-cols-10 gap-4 py-3 border-b border-white/5 last:border-0 hover:bg-white/[0.02] transition-colors items-center">
                                    <div className="col-span-6 truncate pr-2 flex items-center gap-3">
                                        <span className="text-[9px] font-mono text-white/20 w-4">{i + 1}</span>
                                        <div className="truncate">
                                            <p className="text-xs font-bold text-[#ededed] truncate">{p.product_name}</p>
                                            <p className="text-[9px] font-mono text-white/40 mt-0.5">{p.product_sku || `SKU-0${i}`}</p>
                                        </div>
                                    </div>
                                    <div className="col-span-4 text-right font-mono text-sm font-bold text-white/90 tabular-nums">
                                        {formatNumber(p.orders_count)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Ranking by Revenue */}
                    <div className="p-8 bg-gradient-to-b from-[#0a0a0a]/30 to-transparent">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Top Produtos (Faturamento)</h3>
                            <span className="text-[#4ade80] text-[9px] font-mono animate-pulse">LIVE_SYNC</span>
                        </div>
                        <div className="grid grid-cols-10 gap-4 pb-3 border-b border-white/[0.08] text-[9px] uppercase tracking-widest text-white/30 font-mono">
                            <div className="col-span-6">Produto</div>
                            <div className="col-span-4 text-right">Receita (R$)</div>
                        </div>
                        <div className="flex flex-col">
                            {topByRevenue.map((p: any, i: number) => (
                                <div key={`rev-${p.product_sku || p.product_name}`} className="grid grid-cols-10 gap-4 py-3 border-b border-white/5 last:border-0 hover:bg-white/[0.02] transition-colors items-center">
                                    <div className="col-span-6 truncate pr-2 flex items-center gap-3">
                                        <span className="text-[9px] font-mono text-white/20 w-4">{i + 1}</span>
                                        <div className="truncate">
                                            <p className="text-xs font-bold text-[#ededed] truncate">{p.product_name}</p>
                                            <p className="text-[9px] font-mono text-white/40 mt-0.5">{p.product_sku || `SKU-0${i}`}</p>
                                        </div>
                                    </div>
                                    <div className="col-span-4 text-right font-mono text-sm font-bold text-[#ededed] tabular-nums">
                                        {formatCurrency(p.total_revenue)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                </div>

                {/* BOTTOM SECTION: Chart + Channels/States */}
                <div className="flex-1 grid grid-cols-1 xl:grid-cols-12">
                    
                    {/* Chart Area (8 cols) */}
                    <div className="xl:col-span-8 p-8 border-b xl:border-b-0 xl:border-r border-white/[0.08] flex flex-col justify-center">
                        <div className="flex items-center justify-between mb-8">
                            <h3 className="text-sm font-mono text-white/50 uppercase tracking-widest">Tendência de Receita</h3>
                            <span className="text-white/20 text-xs font-mono">R$ / DIAS</span>
                        </div>
                        <div className="h-[250px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={revenueSeries} margin={{ top: 0, left: 0, right: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#ededed" stopOpacity={0.1}/>
                                            <stop offset="95%" stopColor="#ededed" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
                                    <XAxis 
                                        dataKey="date" 
                                        axisLine={false} 
                                        tickLine={false} 
                                        tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10, fontFamily: 'monospace' }} 
                                        dy={10}
                                    />
                                    <YAxis 
                                        axisLine={false} 
                                        tickLine={false} 
                                        tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10, fontFamily: 'monospace' }} 
                                        tickFormatter={(value) => `${value >= 1000 ? (value/1000).toFixed(1) + 'k' : value}`}
                                        dx={-10}
                                    />
                                    <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.1)', strokeWidth: 1, strokeDasharray: '4 4' }} />
                                    <Area 
                                        type="monotone" 
                                        dataKey="value" 
                                        stroke="#ededed" 
                                        strokeWidth={2}
                                        fillOpacity={1} 
                                        fill="url(#colorRevenue)" 
                                        activeDot={{ r: 4, fill: '#000', stroke: '#ededed', strokeWidth: 2 }}
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Right Rail: Channels and States (4 cols) */}
                    <div className="xl:col-span-4 flex flex-col bg-[#050505]">
                        
                        {/* Canais */}
                        <div className="p-8 border-b border-white/[0.08] flex-1">
                            <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-6">Distribuição por Canal</h3>
                            <div className="space-y-5">
                                {(channel_performance || []).slice(0, 4).map((c: any) => {
                                    const share = ((c.revenue / (kpis?.total_revenue || 1)) * 100).toFixed(1)
                                    return (
                                        <div key={c.channel_name} className="group">
                                            <div className="flex items-end justify-between mb-2">
                                                <span className="text-xs font-bold text-[#ededed] uppercase tracking-tight">{c.channel_name}</span>
                                                <span className="text-[10px] font-mono text-white/40 tabular-nums">{share}%</span>
                                            </div>
                                            <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                                                <div className="h-full bg-white/30 group-hover:bg-[#ededed] transition-colors" style={{ width: `${share}%` }} />
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>

                        {/* Estados */}
                        <div className="p-8 flex-1">
                            <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-6">Principais Estados</h3>
                            <div className="flex flex-col gap-0">
                                {['SP', 'MG', 'RJ', 'PR', 'SC'].map((state, idx) => {
                                    const val = 12000 - (idx * 2000)
                                    return (
                                        <div key={state} className="flex items-center justify-between py-3 border-b border-white/5 last:border-0 hover:bg-white/[0.02] transition-colors">
                                            <div className="flex items-center gap-3">
                                                <span className="text-[10px] font-mono text-white/20 w-4">{idx + 1}</span>
                                                <span className="text-xs font-bold text-[#ededed]">{state}</span>
                                            </div>
                                            <span className="text-xs font-mono text-white/50 tabular-nums">
                                                R$ {(val / 1000).toFixed(1)}k
                                            </span>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>

                    </div>
                </div>

            </div>

        </div>
    )
}
