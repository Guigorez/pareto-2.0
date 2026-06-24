import { formatCurrency, formatNumber } from "@/lib/utils"

export function SalesViewV2({ data, ads }: { data: any; ads: any }) {
    if (!data) return null;

    const { kpis, top_products, channel_performance } = data;

    return (
        <div className="relative min-h-screen bg-[#000000] p-6 md:p-12 flex items-center justify-center">
            
            {/* The Monolithic Core Glow */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-[800px] h-[600px] bg-white/5 rounded-full blur-[120px]" />
            </div>

            {/* The Monolith Container */}
            <div className="relative z-10 w-full max-w-6xl bg-[#0a0a0a]/80 backdrop-blur-3xl border border-white/[0.08] rounded-3xl shadow-2xl overflow-hidden flex flex-col md:flex-row min-h-[800px]">
                
                {/* Left Panel: The Index (1/3) */}
                <div className="w-full md:w-1/3 border-b md:border-b-0 md:border-r border-white/[0.08] p-8 flex flex-col justify-between">
                    <div>
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-white/20 to-white/5 flex items-center justify-center border border-white/10 mb-8 shadow-inner">
                            <div className="w-4 h-4 bg-white rounded-full" />
                        </div>
                        <h2 className="text-3xl font-bold tracking-tight text-[#ededed] mb-2">Monolith View</h2>
                        <p className="text-white/40 text-sm leading-relaxed mb-12">
                            A interface projetada como uma única peça de vidro temperado escuro. 
                            Tudo reside no núcleo.
                        </p>

                        {/* KPI List */}
                        <div className="space-y-6">
                            <div className="group cursor-default">
                                <p className="text-white/40 text-[10px] uppercase tracking-widest font-sans mb-1">Total Revenue</p>
                                <p className="text-3xl font-bold tracking-tighter text-[#ededed] tabular-nums group-hover:text-white transition-colors">
                                    <span className="text-white/30 text-lg mr-1 font-normal">R$</span>
                                    {formatCurrency(kpis?.total_revenue || 0).replace('R$', '').trim()}
                                </p>
                            </div>
                            
                            <div className="group cursor-default">
                                <p className="text-white/40 text-[10px] uppercase tracking-widest font-sans mb-1">Volume</p>
                                <p className="text-3xl font-bold tracking-tighter text-[#ededed] tabular-nums group-hover:text-white transition-colors">
                                    {formatNumber(kpis?.total_orders || 0)} <span className="text-white/30 text-base font-normal">un</span>
                                </p>
                            </div>

                            <div className="group cursor-default">
                                <p className="text-white/40 text-[10px] uppercase tracking-widest font-sans mb-1">Margin (Net)</p>
                                <p className="text-3xl font-bold tracking-tighter text-[#ededed] tabular-nums group-hover:text-[#4ade80] transition-colors">
                                    {kpis?.gross_margin_percent?.toFixed(2) || '0.00'} <span className="text-white/30 text-lg">%</span>
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="pt-8 mt-8 border-t border-white/[0.08]">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest font-sans mb-4">Ad Spend</p>
                        <div className="flex gap-4">
                            <div className="flex-1 bg-white/[0.02] border border-white/5 rounded-lg p-3">
                                <p className="text-white/40 text-[10px]">ACOS</p>
                                <p className="text-[#ededed] font-bold tabular-nums">{ads?.acos?.toFixed(1) || '0.0'}%</p>
                            </div>
                            <div className="flex-1 bg-white/[0.02] border border-white/5 rounded-lg p-3">
                                <p className="text-white/40 text-[10px]">TACOS</p>
                                <p className="text-[#ededed] font-bold tabular-nums">{ads?.tacos?.toFixed(1) || '0.0'}%</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Panel: The Data Surface (2/3) */}
                <div className="w-full md:w-2/3 bg-gradient-to-b from-white/[0.02] to-transparent p-8 md:p-12 flex flex-col">
                    
                    {/* Deep Channels */}
                    <div className="mb-12">
                        <h3 className="text-sm font-bold text-[#ededed] mb-6">Channel Vectors</h3>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            {(channel_performance || []).slice(0, 4).map((c: any, i: number) => {
                                const share = ((c.revenue / (kpis?.total_revenue || 1)) * 100).toFixed(1)
                                return (
                                    <div key={i} className="relative overflow-hidden rounded-xl bg-[#000] border border-white/[0.08] p-4 group">
                                        {/* Sparkline effect mock */}
                                        <div className="absolute bottom-0 left-0 right-0 h-1/2 bg-gradient-to-t from-white/[0.05] to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                                        
                                        <p className="text-[10px] uppercase tracking-widest text-white/40 mb-2 truncate">{c.channel_name}</p>
                                        <p className="text-lg font-bold text-[#ededed] tabular-nums mb-1">{share}%</p>
                                        <p className="text-[10px] text-white/30 tabular-nums">R$ {(c.revenue/1000).toFixed(1)}k</p>
                                    </div>
                                )
                            })}
                        </div>
                    </div>

                    {/* Ranking Table inside Glass */}
                    <div className="flex-1 flex flex-col">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="text-sm font-bold text-[#ededed]">Top Performance Sequence</h3>
                            <button className="text-xs text-white/40 hover:text-white transition-colors">View All →</button>
                        </div>

                        <div className="flex-1 bg-[#000]/50 rounded-xl border border-white/[0.08] p-2">
                            <div className="grid grid-cols-12 gap-4 px-4 py-3 border-b border-white/[0.05] text-[10px] uppercase tracking-widest text-white/30 font-sans">
                                <div className="col-span-1">#</div>
                                <div className="col-span-5">Product Target</div>
                                <div className="col-span-3 text-right">Volume</div>
                                <div className="col-span-3 text-right">Yield (R$)</div>
                            </div>
                            <div className="flex flex-col gap-1 mt-1">
                                {(top_products || []).slice(0, 6).map((p: any, i: number) => (
                                    <div key={i} className="grid grid-cols-12 gap-4 px-4 py-3 rounded-lg hover:bg-white/[0.04] transition-colors items-center group">
                                        <div className="col-span-1 text-[10px] text-white/20 group-hover:text-white/50 transition-colors">
                                            0{i + 1}
                                        </div>
                                        <div className="col-span-5">
                                            <p className="text-sm font-medium text-[#ededed] truncate">{p.product_name}</p>
                                        </div>
                                        <div className="col-span-3 text-right text-xs text-white/60 tabular-nums">
                                            {formatNumber(p.orders_count)}
                                        </div>
                                        <div className="col-span-3 text-right text-xs font-bold text-[#ededed] tabular-nums">
                                            {formatCurrency(p.total_revenue)}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </div>
    )
}
