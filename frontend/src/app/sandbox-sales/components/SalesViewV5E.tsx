import { formatCurrency, formatNumber, cn } from "@/lib/utils"
import { XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, AreaChart } from 'recharts'
import { useState } from "react"
import { Camera } from "lucide-react"

export function SalesViewV5E({ data, ads }: { data: any; ads: any }) {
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

    const currentFilterLabel = dateFilter === 'hoje' ? 'HOJE' : dateFilter === 'ontem' ? 'ONTEM' : 'ESTE MÊS'
    const today = new Date().toLocaleDateString('pt-BR')
    
    // Fallback calculation for Ticket se não vier da API direto (ex: dados mockados)
    const avgTicket = kpis?.average_ticket || (kpis?.total_orders > 0 ? kpis.total_revenue / kpis.total_orders : 0)

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] p-4 lg:p-8">
            
            {/* The "Printable" Container */}
            <div className="max-w-[1400px] mx-auto bg-[#050505] border border-white/[0.08] rounded-2xl overflow-hidden shadow-2xl">
                
                {/* 1. Report Header */}
                <div className="p-6 md:p-8 border-b border-white/[0.08] bg-[#0a0a0a] flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <h1 className="text-2xl font-bold tracking-tighter">Report de Vendas</h1>
                            <span className="bg-white/10 text-[#ededed] px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-widest border border-white/10">
                                {currentFilterLabel}
                            </span>
                        </div>
                        <p className="text-white/40 text-xs font-mono">Gerado em: {today} | Fonte: Pareto OS</p>
                    </div>

                    {/* Interactive Filters */}
                    <div className="flex items-center gap-3">
                        <div className="flex bg-[#000] border border-white/[0.08] rounded-md p-0.5">
                            {(['hoje', 'ontem', 'mes'] as const).map((f) => (
                                <button
                                    key={f}
                                    onClick={() => setDateFilter(f)}
                                    className={cn(
                                        "px-4 py-1.5 rounded text-[10px] font-mono uppercase tracking-wider transition-all",
                                        dateFilter === f ? "bg-white/10 text-white shadow-sm" : "text-white/40 hover:text-white/70"
                                    )}
                                >
                                    {f}
                                </button>
                            ))}
                        </div>
                        <button className="flex items-center gap-2 bg-[#ededed] text-black px-4 py-1.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider hover:bg-white/90 transition-colors">
                            <Camera className="w-3 h-3" />
                            <span>Export</span>
                        </button>
                    </div>
                </div>

                {/* 2. Core KPIs (5 Columns for the exact requested metrics) */}
                <div className="grid grid-cols-2 md:grid-cols-5 border-b border-white/[0.08] bg-[#000]">
                    <div className="p-6 border-r border-b md:border-b-0 border-white/[0.08]">
                        <p className="text-white/40 text-[10px] font-mono uppercase mb-2">Faturamento</p>
                        <p className="text-3xl font-bold tabular-nums tracking-tighter text-[#4ade80]">
                            {formatCurrency(kpis?.total_revenue || 0)}
                        </p>
                    </div>
                    <div className="p-6 border-r border-b md:border-b-0 border-white/[0.08]">
                        <p className="text-white/40 text-[10px] font-mono uppercase mb-2">Ticket Médio</p>
                        <p className="text-3xl font-bold tabular-nums tracking-tighter text-[#ededed]">
                            {formatCurrency(avgTicket)}
                        </p>
                    </div>
                    <div className="p-6 border-r border-b md:border-b-0 border-white/[0.08]">
                        <p className="text-white/40 text-[10px] font-mono uppercase mb-2">Pedidos</p>
                        <p className="text-3xl font-bold tabular-nums tracking-tighter text-[#ededed]">
                            {formatNumber(kpis?.total_orders || 0)} <span className="text-white/30 text-base font-normal">UN</span>
                        </p>
                    </div>
                    <div className="p-6 border-r border-white/[0.08]">
                        <p className="text-white/40 text-[10px] font-mono uppercase mb-2">Margem Líquida</p>
                        <p className="text-3xl font-bold tabular-nums tracking-tighter text-[#f5a623]">
                            {kpis?.gross_margin_percent?.toFixed(2) || '0.00'}%
                        </p>
                    </div>
                    <div className="p-6">
                        <p className="text-white/40 text-[10px] font-mono uppercase mb-2">ACOS / TACOS</p>
                        <p className="text-3xl font-bold tabular-nums tracking-tighter text-[#0070f3]">
                            {ads?.acos?.toFixed(1) || '0.0'} <span className="text-white/20 text-xl font-light">/</span> {ads?.tacos?.toFixed(1) || '0.0'}
                        </p>
                    </div>
                </div>

                {/* 3. Middle Section: Chart + (Channels & Cities) */}
                <div className="grid grid-cols-1 lg:grid-cols-3 border-b border-white/[0.08]">
                    
                    {/* Chart (2/3 width) */}
                    <div className="lg:col-span-2 p-6 border-r border-b lg:border-b-0 border-white/[0.08] bg-gradient-to-b from-[#0a0a0a]/50 to-transparent">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Tendência de Receita ({currentFilterLabel})</h3>
                        </div>
                        <div className="h-[150px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={revenueSeries} margin={{ top: 0, left: 0, right: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="colorRevV5E" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#ededed" stopOpacity={0.08}/>
                                            <stop offset="95%" stopColor="#ededed" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.04)" />
                                    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 10, fontFamily: 'monospace' }} dy={8} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 10, fontFamily: 'monospace' }} tickFormatter={(v) => `${v >= 1000 ? (v/1000).toFixed(0) + 'k' : v}`} dx={-10} />
                                    <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.08)' }} />
                                    <Area type="monotone" dataKey="value" stroke="#ededed" strokeWidth={1.5} fillOpacity={1} fill="url(#colorRevV5E)" activeDot={{ r: 3, fill: '#000', stroke: '#ededed', strokeWidth: 2 }} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Meta Info (1/3 width): Split into two stacked blocks */}
                    <div className="flex flex-col">
                        <div className="p-6 border-b border-white/[0.08] flex-1 flex flex-col justify-center">
                            <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">Canais Principais</h3>
                            <div className="space-y-3">
                                {(channel_performance || []).slice(0, 3).map((c: any) => {
                                    const share = ((c.revenue / (kpis?.total_revenue || 1)) * 100).toFixed(1)
                                    return (
                                        <div key={c.channel_name} className="flex items-center justify-between">
                                            <span className="text-xs font-bold text-[#ededed] uppercase truncate">{c.channel_name}</span>
                                            <div className="flex items-center gap-3">
                                                <div className="w-16 h-1 bg-white/5 rounded-full overflow-hidden">
                                                    <div className="h-full bg-white/30" style={{ width: `${share}%` }} />
                                                </div>
                                                <span className="text-[10px] font-mono text-white/50 tabular-nums w-8 text-right">{share}%</span>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                        <div className="p-6 flex-1 flex flex-col justify-center">
                            <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">Top Cidades</h3>
                            <div className="space-y-3">
                                {['São Paulo, SP', 'Rio de Janeiro, RJ', 'Belo Horizonte, MG'].map((city, idx) => (
                                    <div key={city} className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-[#ededed] uppercase truncate">{city}</span>
                                        <span className="text-[10px] font-mono text-white/50 tabular-nums">R$ {(8 - idx*2).toFixed(1)}k</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* 4. The Wide Table (Bottom) */}
                <div className="bg-[#050505]">
                    <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
                        <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Top Produtos</h3>
                    </div>
                    
                    <div className="w-full overflow-x-auto">
                        <table className="w-full text-left border-collapse font-sans">
                            <thead>
                                <tr className="border-b border-white/[0.08] text-[10px] text-white/30 bg-[#0a0a0a] uppercase font-mono tracking-widest">
                                    <th className="px-6 py-3 font-normal w-10">#</th>
                                    <th className="px-4 py-3 font-normal">Produto / SKU</th>
                                    <th className="px-4 py-3 font-normal text-right">Volume</th>
                                    <th className="px-4 py-3 font-normal text-right">Faturamento</th>
                                    <th className="px-4 py-3 font-normal text-right">Margem</th>
                                </tr>
                            </thead>
                            <tbody>
                                {topByRevenue.map((p: any, i: number) => (
                                    <tr key={i} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                                        <td className="px-6 py-3.5 text-[10px] font-mono text-white/20">{String(i+1).padStart(2,'0')}</td>
                                        <td className="px-4 py-3.5">
                                            <p className="text-sm font-bold text-[#ededed] truncate max-w-[200px] md:max-w-[400px]">{p.product_name}</p>
                                            <p className="text-[10px] font-mono text-white/30 mt-0.5">{p.product_sku || `SKU-00${i}`}</p>
                                        </td>
                                        <td className="px-4 py-3.5 text-right text-sm font-mono text-white/80 tabular-nums">{formatNumber(p.orders_count)}</td>
                                        <td className="px-4 py-3.5 text-right text-sm font-mono font-bold text-[#ededed] tabular-nums">{formatCurrency(p.total_revenue)}</td>
                                        <td className="px-4 py-3.5 text-right text-sm font-mono tabular-nums">
                                            <span className={(p.margin_percent || 0) >= 15 ? 'text-[#4ade80]' : 'text-[#f5a623]'}>{(p.margin_percent || 0).toFixed(1)}%</span>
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
