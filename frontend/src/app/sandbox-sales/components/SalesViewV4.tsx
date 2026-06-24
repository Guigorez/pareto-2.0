import { formatCurrency, formatNumber } from "@/lib/utils"

export function SalesViewV4({ data, ads }: { data: any; ads: any }) {
    if (!data) return null;

    const { kpis, top_products, channel_performance } = data;

    return (
        <div className="min-h-screen bg-[#000000] p-8 md:p-16 relative overflow-hidden">
            
            {/* Ambient Background Noise/Glows */}
            <div className="absolute top-[-20%] right-[-10%] w-[800px] h-[800px] bg-white/5 blur-[150px] rounded-full pointer-events-none" />

            <div className="mb-20">
                <h1 className="text-4xl font-bold tracking-tighter text-[#ededed]">V4 Fragmented</h1>
                <p className="text-white/40 mt-2 text-sm max-w-sm">
                    Um mosaico de dados sem fluxo estruturado de grade (Anti-Grid). 
                    A informação flutua no espaço de forma orgânica.
                </p>
            </div>

            {/* The Masonry / Fragmented Canvas */}
            <div className="relative max-w-7xl mx-auto h-[1000px]">
                
                {/* Massive Revenue Block (Top Left) */}
                <div className="absolute top-0 left-0 w-[400px] bg-[#0a0a0a] border border-white/[0.08] p-8 rounded-2xl shadow-2xl z-10 hover:-translate-y-2 transition-transform duration-500">
                    <p className="text-white/30 text-[10px] uppercase font-mono tracking-widest mb-4">Total Revenue</p>
                    <p className="text-5xl font-bold tracking-tighter text-[#ededed] tabular-nums leading-none mb-6">
                        <span className="text-white/20 text-2xl">R$</span> {formatCurrency(kpis?.total_revenue || 0).replace('R$', '').trim()}
                    </p>
                    <div className="w-full h-px bg-white/10 mb-6" />
                    <p className="text-sm text-white/50">Fluxo de caixa principal consolidado. Crescimento contínuo na última janela móvel.</p>
                </div>

                {/* Overlapping Volume Widget (Mid Left) */}
                <div className="absolute top-[280px] left-[150px] w-[300px] bg-[#050505] border border-white/[0.05] p-6 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] z-20 hover:border-white/20 transition-all duration-500">
                    <div className="flex justify-between items-start mb-6">
                        <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
                            <div className="w-2 h-2 bg-[#ededed] rounded-full" />
                        </div>
                        <span className="bg-white/10 text-white px-2 py-1 rounded-md text-[10px] uppercase font-mono tracking-widest">
                            Volume
                        </span>
                    </div>
                    <p className="text-4xl font-bold text-[#ededed] tabular-nums tracking-tighter mb-1">
                        {formatNumber(kpis?.total_orders || 0)}
                    </p>
                    <p className="text-white/40 text-[10px] uppercase font-mono tracking-widest">Pedidos Processados</p>
                </div>

                {/* Long Product Ranking Strip (Top Right) */}
                <div className="absolute top-0 right-0 w-[600px] bg-[#0a0a0a] border border-white/[0.08] p-8 rounded-2xl shadow-2xl z-10">
                    <div className="flex justify-between items-center mb-8">
                        <p className="text-[#ededed] text-lg font-bold">Top Products Stream</p>
                        <p className="text-white/30 text-[10px] uppercase font-mono tracking-widest">Live Sync</p>
                    </div>
                    
                    <div className="space-y-4">
                        {(top_products || []).slice(0, 5).map((p: any, i: number) => (
                            <div key={i} className="flex items-center gap-4 group cursor-default">
                                <div className="text-[10px] font-mono text-white/20 group-hover:text-[#ededed] transition-colors">0{i+1}</div>
                                <div className="flex-1">
                                    <p className="text-sm font-bold text-white/80 group-hover:text-white transition-colors truncate pr-4">{p.product_name}</p>
                                </div>
                                <div className="text-xs font-mono text-white/50 tabular-nums">{formatNumber(p.orders_count)} un</div>
                                <div className="w-24 text-right text-xs font-mono font-bold text-[#ededed] tabular-nums">{formatCurrency(p.total_revenue)}</div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Floating Ads Cost Block (Bottom Right) */}
                <div className="absolute top-[380px] right-[100px] w-[350px] bg-gradient-to-br from-[#0070f3]/20 to-[#0a0a0a] border border-[#0070f3]/30 p-8 rounded-[40px] shadow-2xl z-30 backdrop-blur-md">
                    <p className="text-white/50 text-[10px] uppercase font-mono tracking-widest mb-6">Ad Spend Efficiency</p>
                    <div className="flex gap-8">
                        <div>
                            <p className="text-3xl font-bold text-white tabular-nums tracking-tighter">{ads?.acos?.toFixed(1) || '0.0'}%</p>
                            <p className="text-[#0070f3] text-[10px] uppercase font-mono mt-1">ACOS</p>
                        </div>
                        <div className="w-px bg-white/20" />
                        <div>
                            <p className="text-3xl font-bold text-white tabular-nums tracking-tighter">{ads?.tacos?.toFixed(1) || '0.0'}%</p>
                            <p className="text-white/50 text-[10px] uppercase font-mono mt-1">TACOS</p>
                        </div>
                    </div>
                </div>

                {/* Staggered Channel Block (Bottom Left) */}
                <div className="absolute top-[500px] left-0 w-[450px] bg-[#0a0a0a] border border-white/[0.08] p-8 rounded-2xl shadow-xl z-10">
                    <p className="text-white/30 text-[10px] uppercase font-mono tracking-widest mb-6">Channel Dispersion</p>
                    <div className="flex flex-col gap-5">
                        {(channel_performance || []).slice(0, 3).map((c: any, i: number) => {
                            const share = ((c.revenue / (kpis?.total_revenue || 1)) * 100).toFixed(1)
                            return (
                                <div key={i} className="flex flex-col gap-2">
                                    <div className="flex justify-between">
                                        <span className="text-xs uppercase text-[#ededed] tracking-wider">{c.channel_name}</span>
                                        <span className="text-xs text-white/50 font-mono tabular-nums">{share}%</span>
                                    </div>
                                    <div className="w-full h-0.5 bg-white/5 rounded-full overflow-hidden">
                                        <div className="h-full bg-white/40" style={{ width: `${share}%` }} />
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

            </div>
        </div>
    )
}
