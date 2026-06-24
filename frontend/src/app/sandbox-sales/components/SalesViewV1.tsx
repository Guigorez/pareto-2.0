import { formatCurrency, formatNumber } from "@/lib/utils"

export function SalesViewV1({ data, ads }: { data: any; ads: any }) {
    if (!data) return null;

    const { kpis, top_products, channel_performance } = data;

    return (
        <div className="min-h-screen bg-[#000000] p-4 text-[#ededed] font-mono selection:bg-white/30">
            
            {/* The Terminal Header */}
            <div className="border border-white/20 p-4 mb-4 flex flex-col md:flex-row justify-between items-start md:items-center bg-[#050505]">
                <div>
                    <h1 className="text-2xl font-bold tracking-tighter uppercase">Terminal // Sales Data</h1>
                    <p className="text-white/40 text-xs mt-1 uppercase">Sys.Status: <span className="text-[#4ade80] animate-pulse">OPTIMAL</span></p>
                </div>
                <div className="text-right mt-4 md:mt-0 flex gap-6">
                    <div>
                        <p className="text-white/40 text-[10px] uppercase">Latency</p>
                        <p className="text-[#ededed] text-sm tabular-nums">12ms</p>
                    </div>
                    <div>
                        <p className="text-white/40 text-[10px] uppercase">Connection</p>
                        <p className="text-[#4ade80] text-sm tabular-nums">SECURE</p>
                    </div>
                </div>
            </div>

            {/* Top Grid: Core Financials */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-0 border border-white/20 mb-4 bg-[#0a0a0a]">
                <div className="border-r border-b md:border-b-0 border-white/20 p-6">
                    <p className="text-white/40 text-[10px] uppercase mb-2">Total Revenue</p>
                    <p className="text-3xl font-bold text-[#ededed] tabular-nums">
                        {formatCurrency(kpis?.total_revenue || 0)}
                    </p>
                    <p className="text-[#4ade80] text-xs mt-2 tabular-nums">▲ +12.4%</p>
                </div>
                
                <div className="border-r border-b md:border-b-0 border-white/20 p-6">
                    <p className="text-white/40 text-[10px] uppercase mb-2">Order Volume</p>
                    <p className="text-3xl font-bold text-[#ededed] tabular-nums">
                        {formatNumber(kpis?.total_orders || 0)}
                    </p>
                    <p className="text-white/40 text-xs mt-2 uppercase">Units Processed</p>
                </div>
                
                <div className="border-r border-b md:border-b-0 border-white/20 p-6">
                    <p className="text-white/40 text-[10px] uppercase mb-2">Net Margin</p>
                    <p className="text-3xl font-bold text-[#f5a623] tabular-nums">
                        {kpis?.gross_margin_percent?.toFixed(2) || '0.00'}%
                    </p>
                    <p className="text-[#f5a623] text-xs mt-2 uppercase">Warning: Sub 15%</p>
                </div>
                
                <div className="p-6">
                    <p className="text-white/40 text-[10px] uppercase mb-2">ACOS / TACOS</p>
                    <p className="text-3xl font-bold text-[#0070f3] tabular-nums">
                        {ads?.acos?.toFixed(1) || '0.0'} <span className="text-white/20">|</span> {ads?.tacos?.toFixed(1) || '0.0'}
                    </p>
                    <p className="text-[#0070f3] text-xs mt-2 uppercase">Ad Spend Ratio</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                
                {/* Left Column: Channels & States */}
                <div className="lg:col-span-4 flex flex-col gap-4">
                    {/* Channels */}
                    <div className="border border-white/20 bg-[#0a0a0a] flex-1">
                        <div className="border-b border-white/20 p-3 bg-white/5">
                            <h2 className="text-xs uppercase text-white/50 tracking-widest">Channel Dist.</h2>
                        </div>
                        <div className="p-0">
                            {(channel_performance || []).map((c: any, i: number) => {
                                const share = ((c.revenue / (kpis?.total_revenue || 1)) * 100).toFixed(1)
                                return (
                                    <div key={i} className="flex items-center justify-between p-3 border-b border-white/10 last:border-0 hover:bg-white/5">
                                        <span className="text-xs uppercase text-[#ededed]">{c.channel_name}</span>
                                        <div className="flex items-center gap-4">
                                            <span className="text-xs text-white/50 tabular-nums">[{share}%]</span>
                                            <span className="text-xs text-[#ededed] tabular-nums">{formatCurrency(c.revenue)}</span>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>

                    {/* States */}
                    <div className="border border-white/20 bg-[#0a0a0a] flex-1">
                        <div className="border-b border-white/20 p-3 bg-white/5">
                            <h2 className="text-xs uppercase text-white/50 tracking-widest">Geo Data</h2>
                        </div>
                        <div className="p-0">
                            {['SP', 'MG', 'RJ', 'PR', 'SC'].map((state, idx) => (
                                <div key={idx} className="flex items-center justify-between p-3 border-b border-white/10 last:border-0 hover:bg-white/5">
                                    <span className="text-xs uppercase text-white/50">{String(idx + 1).padStart(2, '0')}</span>
                                    <span className="text-xs uppercase text-[#ededed]">{state}</span>
                                    <span className="text-xs text-white/80 tabular-nums">{(12.4 - idx * 1.2).toFixed(1)}K BRL</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Right Column: Deep Product Data Grid */}
                <div className="lg:col-span-8 border border-white/20 bg-[#0a0a0a]">
                    <div className="border-b border-white/20 p-3 bg-white/5 flex justify-between">
                        <h2 className="text-xs uppercase text-white/50 tracking-widest">Product Matrix</h2>
                        <span className="text-[#4ade80] text-[10px] animate-pulse">LIVE</span>
                    </div>
                    
                    <div className="w-full overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-white/20 text-xs text-white/40 bg-[#050505]">
                                    <th className="p-3 font-normal uppercase">ID</th>
                                    <th className="p-3 font-normal uppercase">SKU / Designation</th>
                                    <th className="p-3 font-normal uppercase text-right">Vol</th>
                                    <th className="p-3 font-normal uppercase text-right">Revenue</th>
                                    <th className="p-3 font-normal uppercase text-right">Marg</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(top_products || []).map((p: any, i: number) => (
                                    <tr key={i} className="border-b border-white/10 hover:bg-white/5 transition-colors text-sm">
                                        <td className="p-3 text-white/30">{String(i + 1).padStart(2, '0')}</td>
                                        <td className="p-3 text-[#ededed]">
                                            {p.product_name}
                                            <div className="text-[10px] text-white/40 mt-1">{p.product_sku || `SKU-00${i}`}</div>
                                        </td>
                                        <td className="p-3 text-right tabular-nums text-white/80">{formatNumber(p.orders_count)}</td>
                                        <td className="p-3 text-right tabular-nums text-[#ededed]">{formatCurrency(p.total_revenue)}</td>
                                        <td className="p-3 text-right tabular-nums">
                                            <span className={p.margin_percent >= 15 ? 'text-[#4ade80]' : 'text-[#f5a623]'}>
                                                {(p.margin_percent || 0).toFixed(1)}%
                                            </span>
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
