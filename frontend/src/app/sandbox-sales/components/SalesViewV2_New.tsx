import { formatCurrency, formatNumber } from "@/lib/utils"
import { XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, AreaChart, BarChart, Bar } from 'recharts'

export function SalesViewV2_New({ data, ads }: { data: any; ads: any }) {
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
            
            {/* Horizontal KPI Strip */}
            <div className="border-b border-white/[0.08] bg-[#0a0a0a]">
                <div className="max-w-[1400px] mx-auto grid grid-cols-2 md:grid-cols-4 gap-0">
                    <div className="p-6 border-r border-white/[0.08]">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono mb-2">Receita Total</p>
                        <p className="text-2xl font-bold tracking-tighter tabular-nums">
                            {formatCurrency(kpis?.total_revenue || 0)}
                        </p>
                        <p className="text-[#4ade80] text-[10px] font-mono mt-2 tabular-nums">+12.4% vs ontem</p>
                    </div>
                    <div className="p-6 border-r border-white/[0.08]">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono mb-2">Pedidos</p>
                        <p className="text-2xl font-bold tracking-tighter tabular-nums">
                            {formatNumber(kpis?.total_orders || 0)} <span className="text-white/30 text-sm font-normal">un</span>
                        </p>
                        <p className="text-white/40 text-[10px] font-mono mt-2">Ticket: R$ {formatCurrency(kpis?.average_ticket || 0).replace('R$','').trim()}</p>
                    </div>
                    <div className="p-6 border-r border-white/[0.08]">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono mb-2">Margem Líquida</p>
                        <p className="text-2xl font-bold tracking-tighter tabular-nums text-[#f5a623]">
                            {kpis?.gross_margin_percent?.toFixed(2) || '0.00'}%
                        </p>
                        <p className="text-[#f5a623]/60 text-[10px] font-mono mt-2">Abaixo da meta</p>
                    </div>
                    <div className="p-6">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono mb-2">ACOS / TACOS</p>
                        <p className="text-2xl font-bold tracking-tighter tabular-nums">
                            {ads?.acos?.toFixed(1) || '0.0'}% <span className="text-white/20 mx-1">/</span> {ads?.tacos?.toFixed(1) || '0.0'}%
                        </p>
                        <p className="text-[#0070f3] text-[10px] font-mono mt-2">Custo de aquisição</p>
                    </div>
                </div>
            </div>

            {/* Full-Width Chart */}
            <div className="border-b border-white/[0.08] max-w-[1400px] mx-auto p-8">
                <div className="flex items-center justify-between mb-6">
                    <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Tendência de Receita</h3>
                    <span className="text-white/20 text-[10px] font-mono">R$ / Dias</span>
                </div>
                <div className="h-[220px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={revenueSeries} margin={{ top: 0, left: 0, right: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="colorRevV2" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#ededed" stopOpacity={0.08}/>
                                    <stop offset="95%" stopColor="#ededed" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.04)" />
                            <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 10, fontFamily: 'monospace' }} dy={10} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 10, fontFamily: 'monospace' }} tickFormatter={(v) => `${v >= 1000 ? (v/1000).toFixed(0) + 'k' : v}`} dx={-10} />
                            <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.08)' }} />
                            <Area type="monotone" dataKey="value" stroke="#ededed" strokeWidth={1.5} fillOpacity={1} fill="url(#colorRevV2)" activeDot={{ r: 3, fill: '#000', stroke: '#ededed', strokeWidth: 2 }} />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Two Rankings Side-by-Side */}
            <div className="max-w-[1400px] mx-auto grid grid-cols-1 lg:grid-cols-2 border-b border-white/[0.08]">
                {/* Volume */}
                <div className="p-8 border-b lg:border-b-0 lg:border-r border-white/[0.08]">
                    <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-6">Top Produtos por Volume</h3>
                    {topByVolume.map((p: any, i: number) => (
                        <div key={`v-${i}`} className="flex items-center justify-between py-3 border-b border-white/5 last:border-0 hover:bg-white/[0.02] transition-colors">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                <span className="text-[10px] font-mono text-white/20 w-5 shrink-0">{String(i+1).padStart(2,'0')}</span>
                                <div className="min-w-0">
                                    <p className="text-xs font-bold text-[#ededed] truncate">{p.product_name}</p>
                                    <p className="text-[9px] font-mono text-white/30 mt-0.5">{p.product_sku || `SKU-0${i}`}</p>
                                </div>
                            </div>
                            <span className="text-sm font-mono font-bold text-white/90 tabular-nums shrink-0 ml-4">{formatNumber(p.orders_count)} un</span>
                        </div>
                    ))}
                </div>
                {/* Revenue */}
                <div className="p-8">
                    <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-6">Top Produtos por Faturamento</h3>
                    {topByRevenue.map((p: any, i: number) => (
                        <div key={`r-${i}`} className="flex items-center justify-between py-3 border-b border-white/5 last:border-0 hover:bg-white/[0.02] transition-colors">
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

            {/* Bottom: Channels + States */}
            <div className="max-w-[1400px] mx-auto grid grid-cols-1 lg:grid-cols-2">
                <div className="p-8 border-b lg:border-b-0 lg:border-r border-white/[0.08]">
                    <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-6">Distribuição por Canal</h3>
                    {(channel_performance || []).map((c: any) => {
                        const share = ((c.revenue / (kpis?.total_revenue || 1)) * 100).toFixed(1)
                        return (
                            <div key={c.channel_name} className="flex items-center justify-between py-3 border-b border-white/5 last:border-0">
                                <span className="text-xs font-bold text-[#ededed] uppercase">{c.channel_name}</span>
                                <div className="flex items-center gap-4">
                                    <div className="w-24 h-1 bg-white/5 rounded-full overflow-hidden">
                                        <div className="h-full bg-white/30" style={{ width: `${share}%` }} />
                                    </div>
                                    <span className="text-xs font-mono text-white/50 tabular-nums w-12 text-right">{share}%</span>
                                </div>
                            </div>
                        )
                    })}
                </div>
                <div className="p-8">
                    <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-6">Principais Estados</h3>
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
            </div>

        </div>
    )
}
