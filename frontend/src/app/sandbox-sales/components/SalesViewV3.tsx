import { formatCurrency, formatNumber } from "@/lib/utils"

export function SalesViewV3({ data, ads }: { data: any; ads: any }) {
    if (!data) return null;

    const { kpis, top_products } = data;

    return (
        <div className="flex flex-col xl:flex-row min-h-screen border-t border-white/[0.08]">
            
            {/* 10% Sidebar (Extreme Asymmetry) */}
            <div className="xl:w-72 shrink-0 border-r border-white/[0.08] bg-[#050505] p-6 flex flex-col gap-10">
                <div>
                    <h2 className="text-xl font-bold tracking-tighter text-[#ededed]">V3: Asymmetry</h2>
                    <p className="text-white/40 text-xs mt-2 leading-relaxed">
                        Quebra total do Bento Grid. Navegação e métricas vitais espremidas em 10% do espaço, 
                        abrindo 90% para dados massivos.
                    </p>
                </div>

                <div className="space-y-8 flex-1">
                    <div className="space-y-1 border-l-2 border-[#4ade80] pl-4">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono">Receita Total</p>
                        <p className="text-2xl font-bold tracking-tighter text-[#ededed] tabular-nums">
                            R$ {formatCurrency(kpis?.total_revenue || 0).replace('R$', '').trim()}
                        </p>
                    </div>

                    <div className="space-y-1 border-l-2 border-white/10 pl-4 hover:border-white/30 transition-colors">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono">Volume</p>
                        <p className="text-2xl font-bold tracking-tighter text-[#ededed] tabular-nums">
                            {formatNumber(kpis?.total_orders || 0)} <span className="text-white/30 text-xs font-normal">UN</span>
                        </p>
                    </div>

                    <div className="space-y-1 border-l-2 border-[#f5a623] pl-4">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono">Margem</p>
                        <p className="text-2xl font-bold tracking-tighter text-[#ededed] tabular-nums">
                            {kpis?.gross_margin_percent?.toFixed(2) || '0.00'} <span className="text-[#f5a623] text-sm">%</span>
                        </p>
                    </div>

                    <div className="space-y-1 border-l-2 border-[#0070f3] pl-4">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest font-mono">Ad Spend (AC/TAC)</p>
                        <p className="text-2xl font-bold tracking-tighter text-[#ededed] tabular-nums">
                            {ads?.acos?.toFixed(1) || '0.0'} / {ads?.tacos?.toFixed(1) || '0.0'}
                        </p>
                    </div>
                </div>

                <div className="mt-auto pt-8">
                    <button className="w-full border border-white/10 py-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/80 text-sm font-bold">
                        Exportar Relatório
                    </button>
                </div>
            </div>

            {/* 90% Data Canvas */}
            <div className="flex-1 bg-[#000000] p-0">
                <div className="px-8 py-6 border-b border-white/[0.08] flex items-center justify-between sticky top-0 bg-[#000]/90 backdrop-blur-md z-10">
                    <h3 className="text-sm font-mono text-white/50 uppercase tracking-widest">Data Stream / Performance</h3>
                </div>

                <div className="px-8 py-6">
                    <div className="grid grid-cols-12 gap-4 pb-4 border-b border-white/[0.08] text-[10px] uppercase tracking-widest text-white/40 font-mono">
                        <div className="col-span-1">Pos</div>
                        <div className="col-span-4">Descrição do SKU</div>
                        <div className="col-span-2 text-right">Volume</div>
                        <div className="col-span-3 text-right">Faturamento</div>
                        <div className="col-span-2 text-right">ROAS Estim.</div>
                    </div>

                    <div className="flex flex-col">
                        {(top_products || []).map((p: any, i: number) => (
                            <div 
                                key={p.product_sku || p.product_name} 
                                className="grid grid-cols-12 gap-4 py-4 border-b border-white/5 hover:bg-white/[0.02] transition-colors items-center group cursor-default"
                            >
                                <div className="col-span-1 font-mono text-sm text-white/30 group-hover:text-white/80 transition-colors">
                                    {String(i + 1).padStart(2, '0')}
                                </div>
                                <div className="col-span-4 pr-4">
                                    <p className="text-[15px] font-bold text-[#ededed] truncate">{p.product_name}</p>
                                    <p className="text-[10px] font-mono text-white/40 mt-1">{p.product_sku || `SKU-00${i}`}</p>
                                </div>
                                <div className="col-span-2 text-right font-mono text-[15px] text-white/80 tabular-nums">
                                    {formatNumber(p.orders_count)}
                                </div>
                                <div className="col-span-3 text-right font-mono text-[15px] font-bold text-[#ededed] tabular-nums">
                                    {formatCurrency(p.total_revenue)}
                                </div>
                                <div className="col-span-2 text-right font-mono text-[15px] text-[#4ade80] tabular-nums">
                                    {p.acos > 0 ? (100 / p.acos).toFixed(2) : '--'}x
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

        </div>
    )
}
