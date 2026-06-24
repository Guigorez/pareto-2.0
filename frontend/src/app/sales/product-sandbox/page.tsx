'use client'

import { formatCurrency } from "@/lib/utils"
import { ChevronDown, Box, Percent, Receipt, PieChart, TrendingUp, DollarSign } from "lucide-react"

const mock = {
    product: "Air Fryer 4.5L Analógica RA430M",
    channel: "SHOPEE",
    orders: 6,
    revenue: 1113.39,
    acos: 0.0,
    tacos: 0.0,
    margin: 8.7,
    breakdown: {
        gross_revenue: 1113.39,
        commission: 331.54, 
        freight: 0,
        logistics: 24.93,
        taxes: 114.12, 
        cogs: 603.00, 
        ads: 0,
        net_profit: 39.80, 
    },
    ticket: 185.57
}

export default function ProductSandboxPage() {
    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] p-8 md:p-16 space-y-24 font-sans selection:bg-white/30">
            <div className="max-w-5xl mx-auto space-y-4">
                <h1 className="text-3xl font-bold tracking-tight">Product Detail Sandbox</h1>
                <p className="text-white/50">Três propostas Vercel-inspired para o detalhamento de performance de produtos.</p>
            </div>

            {/* V1: The Terminal Receipt (Foco em clareza absoluta e tabular-nums) */}
            <section className="max-w-5xl mx-auto space-y-6">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-white/40 border border-white/10 px-2 py-1 rounded bg-white/[0.02]">V1</span>
                    <h2 className="text-lg font-medium text-white/80">The Terminal Receipt</h2>
                </div>
                
                <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl">
                    {/* Header Strip */}
                    <div className="px-8 py-5 border-b border-white/[0.08] bg-[#050505] flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <h3 className="text-sm font-bold tracking-widest uppercase">{mock.channel}</h3>
                            <span className="text-xs font-mono text-white/30">100.0% SHARE</span>
                            <ChevronDown className="w-3 h-3 text-white/30" />
                        </div>
                        <div className="flex gap-8 text-right">
                            <div>
                                <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Pedidos</p>
                                <p className="font-mono text-sm font-medium">{mock.orders}</p>
                            </div>
                            <div>
                                <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Faturamento</p>
                                <p className="font-mono text-sm font-medium">R$ {mock.revenue.toFixed(2)}</p>
                            </div>
                            <div>
                                <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Acos</p>
                                <p className="font-mono text-sm font-medium">{mock.acos}%</p>
                            </div>
                            <div>
                                <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Margem</p>
                                <p className="font-mono text-sm font-bold text-[#4ade80]">{mock.margin}%</p>
                            </div>
                        </div>
                    </div>

                    {/* Main Content Split */}
                    <div className="flex flex-col md:flex-row">
                        {/* Receipt Ledger */}
                        <div className="flex-[2] p-8 border-r border-white/[0.08]">
                            <div className="space-y-4">
                                <div className="flex justify-between text-white/40 text-[10px] uppercase tracking-widest pb-4 border-b border-white/5">
                                    <span>Lançamento</span>
                                    <span>Valor</span>
                                </div>
                                <div className="space-y-2 font-mono text-xs">
                                    <div className="flex justify-between py-2 text-white/80">
                                        <span>+ Receita Bruta</span>
                                        <span>{mock.breakdown.gross_revenue.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between py-1.5 text-white/50 group hover:text-white/80 transition-colors">
                                        <span>- Comissão <span className="text-white/20 text-[10px] ml-2">15.0%</span></span>
                                        <span>{mock.breakdown.commission.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between py-1.5 text-white/50 group hover:text-white/80 transition-colors">
                                        <span>- Frete</span>
                                        <span>0.00</span>
                                    </div>
                                    <div className="flex justify-between py-1.5 text-white/50 group hover:text-white/80 transition-colors">
                                        <span>- Logística <span className="text-white/20 text-[10px] ml-2">REAL (R$)</span></span>
                                        <span>{mock.breakdown.logistics.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between py-1.5 text-white/50 group hover:text-white/80 transition-colors">
                                        <span>- Impostos <span className="text-white/20 text-[10px] ml-2">10.25%</span></span>
                                        <span>{mock.breakdown.taxes.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between py-1.5 text-white/50 group hover:text-white/80 transition-colors">
                                        <span>- Custo Produto <span className="text-white/20 text-[10px] ml-2">54.2%</span></span>
                                        <span>{mock.breakdown.cogs.toFixed(2)}</span>
                                    </div>
                                </div>
                                <div className="flex justify-between items-center pt-6 border-t border-white/[0.08] mt-4">
                                    <span className="font-bold text-sm tracking-widest uppercase">= Resultado</span>
                                    <div className="flex items-center gap-4">
                                        <span className="font-mono text-xs text-white/40">3.6%</span>
                                        <span className="font-mono text-xl font-bold text-[#4ade80] tracking-tighter">
                                            R$ {mock.breakdown.net_profit.toFixed(2)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Right Sidebar */}
                        <div className="flex-1 p-8 bg-[#050505]">
                            <div className="space-y-8">
                                <div>
                                    <p className="text-white/40 text-[10px] uppercase tracking-widest mb-2">Ticket Médio</p>
                                    <p className="font-mono text-2xl font-bold text-white tracking-tighter">R$ {mock.ticket.toFixed(2)}</p>
                                </div>
                                
                                <div className="space-y-4">
                                    <p className="text-white/40 text-[10px] uppercase tracking-widest">Distribuição da Receita</p>
                                    
                                    <div className="space-y-3">
                                        <div>
                                            <div className="flex justify-between text-[10px] mb-1 font-mono">
                                                <span className="text-white/50">Custo Produto</span>
                                                <span className="text-white/80">54.2%</span>
                                            </div>
                                            <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                                                <div className="h-full bg-white/20" style={{ width: '54.2%' }} />
                                            </div>
                                        </div>
                                        <div>
                                            <div className="flex justify-between text-[10px] mb-1 font-mono">
                                                <span className="text-white/50">Impostos / Op.</span>
                                                <span className="text-white/80">42.2%</span>
                                            </div>
                                            <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                                                <div className="h-full bg-white/10" style={{ width: '42.2%' }} />
                                            </div>
                                        </div>
                                        <div>
                                            <div className="flex justify-between text-[10px] mb-1 font-mono">
                                                <span className="text-white/50 text-[#4ade80]">Lucro Líquido</span>
                                                <span className="text-[#4ade80]">3.6%</span>
                                            </div>
                                            <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                                                <div className="h-full bg-[#4ade80]" style={{ width: '3.6%' }} />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* V2: The Grid Dashboard (Foco em blocos modulares e dados isolados) */}
            <section className="max-w-5xl mx-auto space-y-6">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-white/40 border border-white/10 px-2 py-1 rounded bg-white/[0.02]">V2</span>
                    <h2 className="text-lg font-medium text-white/80">The Grid Dashboard</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Resumo Card */}
                    <div className="col-span-1 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-6 relative overflow-hidden group hover:border-white/20 transition-all">
                        {/* Subtle glow */}
                        <div className="absolute top-0 right-0 w-32 h-32 bg-[#4ade80]/10 rounded-full blur-[50px] pointer-events-none" />
                        
                        <div className="space-y-6 relative">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold tracking-widest uppercase text-white/80">{mock.channel}</span>
                                <span className="px-2 py-1 bg-[#4ade80]/10 text-[#4ade80] text-[10px] font-mono rounded">NET PROFIT</span>
                            </div>
                            
                            <div>
                                <p className="text-white/40 text-[10px] uppercase tracking-widest mb-1">Lucro Líquido</p>
                                <p className="font-mono text-4xl font-bold tracking-tighter text-white">
                                    <span className="text-xl text-white/40">R$</span> {mock.breakdown.net_profit.toFixed(2)}
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/5">
                                <div>
                                    <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Margem</p>
                                    <p className="font-mono text-sm font-medium text-[#4ade80]">{mock.margin}%</p>
                                </div>
                                <div>
                                    <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Ticket</p>
                                    <p className="font-mono text-sm font-medium">R$ {mock.ticket.toFixed(2)}</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Breakdown Ledger Grid */}
                    <div className="col-span-2 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden">
                        <div className="grid grid-cols-2 lg:grid-cols-3 h-full">
                            <div className="p-6 border-b border-r border-white/[0.08] hover:bg-white/[0.02] transition-colors">
                                <p className="text-white/40 text-[10px] uppercase tracking-widest mb-2 flex justify-between">
                                    <span>Receita Bruta</span>
                                    <TrendingUp className="w-3 h-3" />
                                </p>
                                <p className="font-mono text-lg text-white">R$ {mock.breakdown.gross_revenue.toFixed(2)}</p>
                            </div>
                            <div className="p-6 border-b lg:border-r border-white/[0.08] hover:bg-white/[0.02] transition-colors">
                                <p className="text-white/40 text-[10px] uppercase tracking-widest mb-2 flex justify-between">
                                    <span>CMV (54.2%)</span>
                                    <Box className="w-3 h-3" />
                                </p>
                                <p className="font-mono text-lg text-white/80">- {mock.breakdown.cogs.toFixed(2)}</p>
                            </div>
                            <div className="p-6 border-b lg:border-b-0 border-r lg:border-r-0 border-white/[0.08] hover:bg-white/[0.02] transition-colors">
                                <p className="text-white/40 text-[10px] uppercase tracking-widest mb-2 flex justify-between">
                                    <span>Comissão (15%)</span>
                                    <Percent className="w-3 h-3" />
                                </p>
                                <p className="font-mono text-lg text-white/80">- {mock.breakdown.commission.toFixed(2)}</p>
                            </div>
                            <div className="p-6 lg:border-t-0 border-b lg:border-b-0 border-r border-white/[0.08] hover:bg-white/[0.02] transition-colors">
                                <p className="text-white/40 text-[10px] uppercase tracking-widest mb-2 flex justify-between">
                                    <span>Impostos (10.25%)</span>
                                    <Receipt className="w-3 h-3" />
                                </p>
                                <p className="font-mono text-lg text-white/80">- {mock.breakdown.taxes.toFixed(2)}</p>
                            </div>
                            <div className="p-6 lg:border-t-0 border-r border-white/[0.08] hover:bg-white/[0.02] transition-colors">
                                <p className="text-white/40 text-[10px] uppercase tracking-widest mb-2 flex justify-between">
                                    <span>Logística (Fixo)</span>
                                    <PieChart className="w-3 h-3" />
                                </p>
                                <p className="font-mono text-lg text-white/80">- {mock.breakdown.logistics.toFixed(2)}</p>
                            </div>
                            <div className="p-6 hover:bg-white/[0.02] transition-colors flex items-center justify-center bg-[#050505]">
                                <button className="border border-white/10 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/50 hover:text-white text-sm w-full">
                                    Ver Extrato Completo
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </section>


            {/* V3: The Minimal Waterfall (Foco em dados sequenciais e fluidez) */}
            <section className="max-w-5xl mx-auto space-y-6">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-white/40 border border-white/10 px-2 py-1 rounded bg-white/[0.02]">V3</span>
                    <h2 className="text-lg font-medium text-white/80">The Minimal Waterfall</h2>
                </div>

                <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-8 shadow-xl">
                    <div className="flex flex-col lg:flex-row items-center justify-between gap-12">
                        
                        {/* Sequence List */}
                        <div className="flex-1 w-full space-y-1">
                            <div className="flex justify-between items-center py-2 px-3 rounded hover:bg-white/5 transition-colors">
                                <div className="flex items-center gap-3">
                                    <div className="w-2 h-2 rounded-full bg-white/80" />
                                    <span className="text-sm font-medium text-white/80">Receita</span>
                                </div>
                                <span className="font-mono text-sm">1.113,39</span>
                            </div>
                            <div className="flex justify-between items-center py-2 px-3 rounded hover:bg-white/5 transition-colors pl-8">
                                <span className="text-sm text-white/40">CMV</span>
                                <span className="font-mono text-sm text-white/40">- 603,00</span>
                            </div>
                            <div className="flex justify-between items-center py-2 px-3 rounded hover:bg-white/5 transition-colors pl-8">
                                <span className="text-sm text-white/40">Comissão</span>
                                <span className="font-mono text-sm text-white/40">- 331,54</span>
                            </div>
                            <div className="flex justify-between items-center py-2 px-3 rounded hover:bg-white/5 transition-colors pl-8">
                                <span className="text-sm text-white/40">Impostos</span>
                                <span className="font-mono text-sm text-white/40">- 114,12</span>
                            </div>
                            <div className="flex justify-between items-center py-2 px-3 rounded hover:bg-white/5 transition-colors pl-8">
                                <span className="text-sm text-white/40">Logística</span>
                                <span className="font-mono text-sm text-white/40">- 24,93</span>
                            </div>
                            
                            <div className="mt-4 pt-4 border-t border-white/10 flex justify-between items-center px-3">
                                <div className="flex items-center gap-3">
                                    <div className="w-2 h-2 rounded-full bg-[#4ade80]" />
                                    <span className="text-sm font-bold text-white uppercase tracking-widest">Resultado</span>
                                </div>
                                <span className="font-mono text-lg font-bold text-[#4ade80]">R$ 39,80</span>
                            </div>
                        </div>

                        {/* Waterfall Chart Representation */}
                        <div className="flex-1 w-full border-l border-white/[0.08] pl-12 py-4">
                            <div className="space-y-6">
                                <div>
                                    <p className="text-[10px] uppercase tracking-widest text-white/40 mb-3 flex items-center justify-between">
                                        <span>Composição de Custos</span>
                                        <span className="font-mono">96.4% da Receita</span>
                                    </p>
                                    
                                    {/* Stacked Progress */}
                                    <div className="h-4 w-full bg-white/5 rounded overflow-hidden flex gap-0.5">
                                        <div className="h-full bg-white/30" style={{ width: '54.2%' }} title="CMV: 54.2%" />
                                        <div className="h-full bg-white/20" style={{ width: '15%' }} title="Comissão: 15%" />
                                        <div className="h-full bg-white/10" style={{ width: '10.25%' }} title="Impostos: 10.25%" />
                                        <div className="h-full bg-white/5" style={{ width: '2.2%' }} title="Logística: 2.2%" />
                                        <div className="h-full bg-[#4ade80]" style={{ width: '3.6%' }} title="Lucro: 3.6%" />
                                    </div>
                                    
                                    <div className="flex gap-4 mt-4 text-[10px] text-white/40 uppercase tracking-widest font-mono">
                                        <div className="flex items-center gap-2">
                                            <div className="w-2 h-2 bg-white/30 rounded" />
                                            <span>Produto</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2 h-2 bg-white/20 rounded" />
                                            <span>MKT</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2 h-2 bg-[#4ade80] rounded" />
                                            <span>Lucro</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="p-4 rounded-xl bg-[#050505] border border-white/[0.08]">
                                        <p className="text-[10px] uppercase tracking-widest text-white/40 mb-1">Acos Geral</p>
                                        <p className="font-mono text-xl text-white">0.0%</p>
                                    </div>
                                    <div className="p-4 rounded-xl bg-[#050505] border border-white/[0.08]">
                                        <p className="text-[10px] uppercase tracking-widest text-white/40 mb-1">Tacos</p>
                                        <p className="font-mono text-xl text-white">0.0%</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                    </div>
                </div>
            </section>

        </div>
    )
}
