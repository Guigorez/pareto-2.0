import React from 'react'
import { Package, TrendingUp, AlertCircle, ShoppingCart, Activity, Box, DollarSign, Clock, ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'

// Mock Data
const product = {
    sku: '5009',
    group: 'Geral',
    name: 'Mixer FY-7019A 400W - 220V',
    stock: 1014,
    cost: 39.64,
    sales30d: 19,
    coverage: 1601,
    leadTime: 45,
    status: 'Equilibrado',
    openPOs: 28,
    agingRisk: 20
}

const fmt = (num: number) => new Intl.NumberFormat('pt-BR').format(num)
const fmtMoney = (num: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num)

export default function SandboxQuickViewPage() {
    return (
        <div className="min-h-screen bg-black text-[#ededed] p-10 font-sans selection:bg-white/30">
            <div className="max-w-6xl mx-auto space-y-32">
                
                <div>
                    <h1 className="text-3xl font-bold tracking-tight mb-2">Sandbox: Detalhamento (Quick View)</h1>
                    <p className="text-white/50">5 conceitos visuais Vercel-inspired baseados no visual-vercel.md</p>
                </div>

                <Concept1 />
                <Concept2 />
                <Concept3 />
                <Concept4 />
                <Concept5 />
                
            </div>
        </div>
    )
}

function Concept1() {
    return (
        <section>
            <h2 className="text-sm text-white/50 font-mono mb-6 uppercase tracking-widest border-b border-white/10 pb-2">Concept 1: The Command Center (Grid)</h2>
            
            <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-2xl relative overflow-hidden group hover:border-white/20 transition-all">
                {/* Background Glow */}
                <div className="absolute top-0 right-1/4 w-[500px] h-[500px] bg-white/5 rounded-full blur-[120px] pointer-events-none" />
                
                <div className="relative flex flex-col md:flex-row min-h-[200px]">
                    {/* Imagem */}
                    <div className="w-full md:w-48 shrink-0 h-48 md:h-auto bg-[#050505] relative overflow-hidden border-b md:border-b-0 md:border-r border-white/5">
                        <img 
                            src="https://images.unsplash.com/photo-1584916201218-f4242ceb4809?q=80&w=600&auto=format&fit=crop" 
                            className="absolute inset-0 w-full h-full object-cover opacity-50 mix-blend-screen"
                            alt="Product"
                        />
                        <div className="absolute top-5 left-5">
                            <span className="bg-black/80 backdrop-blur text-[#ededed] text-[10px] font-mono tracking-widest px-2 py-1 rounded border border-white/10">
                                {product.group} &bull; {product.sku}
                            </span>
                        </div>
                        <div className="absolute bottom-5 left-5 flex flex-col">
                            <span className="text-[10px] text-white/50 uppercase tracking-widest mb-0.5">Status</span>
                            <span className="text-emerald-400 font-bold text-[15px]">{product.status}</span>
                        </div>
                    </div>

                    {/* Dados */}
                    <div className="flex-1 p-6 grid grid-cols-2 md:grid-cols-3 gap-x-8 gap-y-6 content-start">
                        
                        <div className="border-l border-white/10 pl-4">
                            <p className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Saldo & Cobertura</p>
                            <p className="text-2xl font-mono text-[#ededed]">
                                {fmt(product.stock)} <span className="text-xs text-white/40 font-sans">un</span>
                            </p>
                            <p className="text-xs font-mono text-[#4ade80] mt-1">{fmt(product.coverage)} dias <span className="text-white/40 font-sans">de fôlego</span></p>
                        </div>
                        
                        <div className="border-l border-white/10 pl-4">
                            <p className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Trânsito (PO)</p>
                            <p className="text-2xl font-mono text-[#0070f3]">
                                {product.openPOs} <span className="text-xs text-[#0070f3]/50 font-sans">un</span>
                            </p>
                            <p className="text-xs font-mono text-white/40 mt-1">Aguardando chegada</p>
                        </div>

                        <div className="border-l border-white/10 pl-4">
                            <p className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Capital Imobilizado</p>
                            <p className="text-2xl font-mono text-[#ededed]">
                                <span className="text-sm text-white/40 mr-1">R$</span>{fmtMoney(product.stock * product.cost)}
                            </p>
                            <p className="text-xs font-mono text-white/50 mt-1">Custo: R$ {fmtMoney(product.cost)}/un</p>
                        </div>

                        <div className="border-l border-white/10 pl-4">
                            <p className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Giro Físico (30d)</p>
                            <p className="text-2xl font-mono text-[#ededed] flex items-baseline gap-2">
                                {fmt(product.sales30d)} <TrendingUp className="w-4 h-4 text-white/40" />
                            </p>
                            <p className="text-xs font-mono text-[#f5a623] mt-1">Aging: {product.agingRisk}% &gt; 90d</p>
                        </div>

                        <div className="border-l border-white/10 pl-4">
                            <p className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Timing (Ação)</p>
                            <p className={cn(
                                "text-2xl font-mono",
                                product.coverage < product.leadTime ? "text-[#f43f5e]" : "text-[#ededed]"
                            )}>
                                {product.coverage < product.leadTime ? "Imediato" : `Em ${product.coverage - product.leadTime}`}
                                {product.coverage >= product.leadTime && <span className="text-xs text-white/40 font-sans ml-1">dias</span>}
                            </p>
                            <p className="text-xs font-mono text-white/40 mt-1">Lead time: {product.leadTime} dias</p>
                        </div>

                        <div className="border-l border-white/10 pl-4">
                            <p className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Decisão Sugerida</p>
                            <div className="mt-1.5">
                                <span className="bg-white/10 text-white text-[10px] uppercase tracking-widest px-3 py-1.5 rounded font-bold inline-block">
                                    Aguardar
                                </span>
                            </div>
                        </div>

                    </div>
                </div>
            </div>
        </section>
    )
}

function Concept2() {
    return (
        <section>
            <h2 className="text-sm text-white/50 font-mono mb-6 uppercase tracking-widest border-b border-white/10 pb-2">Concept 2: The Cinematic Card (Glassmorphism)</h2>
            
            <div className="relative rounded-2xl overflow-hidden border border-white/10 max-w-4xl">
                {/* Full BG Image */}
                <div className="absolute inset-0 bg-[#000]">
                    <img 
                        src="https://images.unsplash.com/photo-1584916201218-f4242ceb4809?q=80&w=1200&auto=format&fit=crop" 
                        className="w-full h-full object-cover opacity-40 grayscale mix-blend-luminosity"
                        alt="Product"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-transparent" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
                </div>

                <div className="relative p-8 md:p-12 flex flex-col md:flex-row gap-12 items-center">
                    {/* Infos Principais */}
                    <div className="w-full md:w-1/2">
                        <p className="text-[#4ade80] font-mono text-[10px] tracking-widest mb-2">
                            {product.group} // {product.sku}
                        </p>
                        <h3 className="text-3xl font-bold text-white leading-tight mb-6">{product.name}</h3>
                        
                        <div className="flex gap-4">
                            <div className="bg-black/50 backdrop-blur-md border border-white/10 rounded-xl p-4 flex-1">
                                <p className="text-[10px] text-white/50 uppercase tracking-widest mb-1">Status de Saúde</p>
                                <p className="text-lg font-mono text-[#4ade80]">{product.status}</p>
                            </div>
                            <div className="bg-black/50 backdrop-blur-md border border-white/10 rounded-xl p-4 flex-1">
                                <p className="text-[10px] text-white/50 uppercase tracking-widest mb-1">Sugestão</p>
                                <p className="text-lg font-mono text-white">Aguardar</p>
                            </div>
                        </div>
                    </div>

                    {/* Matriz de Dados Glass */}
                    <div className="w-full md:w-1/2 grid grid-cols-2 gap-4">
                        <div className="bg-black/40 backdrop-blur-lg border border-white/5 rounded-xl p-4 hover:bg-white/5 transition-colors">
                            <p className="text-[10px] text-white/50 uppercase tracking-widest mb-1">Estoque</p>
                            <p className="text-xl font-mono text-white">{fmt(product.stock)} <span className="text-[10px] text-white/30 font-sans">un</span></p>
                        </div>
                        <div className="bg-black/40 backdrop-blur-lg border border-white/5 rounded-xl p-4 hover:bg-white/5 transition-colors">
                            <p className="text-[10px] text-white/50 uppercase tracking-widest mb-1">Cobertura</p>
                            <p className="text-xl font-mono text-white">{fmt(product.coverage)} <span className="text-[10px] text-white/30 font-sans">dias</span></p>
                        </div>
                        <div className="bg-black/40 backdrop-blur-lg border border-white/5 rounded-xl p-4 hover:bg-white/5 transition-colors">
                            <p className="text-[10px] text-white/50 uppercase tracking-widest mb-1">CMV Total</p>
                            <p className="text-xl font-mono text-white"><span className="text-xs text-white/30 mr-1">R$</span>{fmtMoney(product.stock * product.cost)}</p>
                        </div>
                        <div className="bg-black/40 backdrop-blur-lg border border-white/5 rounded-xl p-4 hover:bg-white/5 transition-colors">
                            <p className="text-[10px] text-white/50 uppercase tracking-widest mb-1">Pipeline</p>
                            <p className="text-xl font-mono text-[#0070f3]">{fmt(product.openPOs)} <span className="text-[10px] text-white/30 font-sans">PO</span></p>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}

function Concept3() {
    return (
        <section>
            <h2 className="text-sm text-white/50 font-mono mb-6 uppercase tracking-widest border-b border-white/10 pb-2">Concept 3: The Split Architecture (Clean & Direct)</h2>
            
            <div className="flex flex-col md:flex-row gap-6 max-w-5xl">
                {/* Left Card: Identity */}
                <div className="bg-[#050505] border border-white/[0.08] rounded-2xl w-full md:w-80 flex flex-col overflow-hidden">
                    <div className="h-48 relative bg-black">
                        <img 
                            src="https://images.unsplash.com/photo-1584916201218-f4242ceb4809?q=80&w=400&auto=format&fit=crop" 
                            className="w-full h-full object-cover opacity-70"
                            alt="Product"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#050505] to-transparent" />
                        <div className="absolute bottom-4 left-4">
                            <p className="text-[#4ade80] font-mono text-[10px] tracking-widest mb-1">{product.sku}</p>
                            <p className="text-xs font-bold text-white/50 uppercase tracking-widest">{product.group}</p>
                        </div>
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between">
                        <h3 className="text-lg font-bold leading-tight mb-4">{product.name}</h3>
                        <div className="flex items-center justify-between border-t border-white/5 pt-4">
                            <span className="text-[10px] text-white/50 uppercase tracking-widest">Health</span>
                            <span className="text-[#4ade80] font-mono text-xs uppercase tracking-widest">{product.status}</span>
                        </div>
                    </div>
                </div>

                {/* Right Area: 2x2 Data Grid */}
                <div className="flex-1 grid grid-cols-2 gap-4">
                    <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-2xl p-6 hover:bg-white/[0.02] transition-colors">
                        <Box className="w-5 h-5 text-white/20 mb-4" />
                        <p className="text-[10px] text-white/50 uppercase tracking-widest mb-2">Físico</p>
                        <p className="text-3xl font-mono text-white mb-1">{fmt(product.stock)}</p>
                        <p className="text-xs font-mono text-white/40">Giro 30d: {product.sales30d} un</p>
                    </div>
                    
                    <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-2xl p-6 hover:bg-white/[0.02] transition-colors">
                        <Clock className="w-5 h-5 text-[#f5a623]/50 mb-4" />
                        <p className="text-[10px] text-white/50 uppercase tracking-widest mb-2">Tempo & Aging</p>
                        <p className="text-3xl font-mono text-white mb-1">{fmt(product.coverage)}<span className="text-sm text-white/30 ml-1">d</span></p>
                        <p className="text-xs font-mono text-[#f5a623]">Aging: {product.agingRisk}% risco</p>
                    </div>

                    <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-2xl p-6 hover:bg-white/[0.02] transition-colors">
                        <DollarSign className="w-5 h-5 text-white/20 mb-4" />
                        <p className="text-[10px] text-white/50 uppercase tracking-widest mb-2">Capital</p>
                        <p className="text-2xl font-mono text-white mb-1 tracking-tight">
                            <span className="text-sm text-white/30 mr-1">R$</span>
                            {fmtMoney(product.stock * product.cost)}
                        </p>
                        <p className="text-xs font-mono text-white/40">Unit: R$ {fmtMoney(product.cost)}</p>
                    </div>

                    <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-2xl p-6 hover:bg-white/[0.02] transition-colors">
                        <ShoppingCart className="w-5 h-5 text-[#0070f3]/50 mb-4" />
                        <p className="text-[10px] text-white/50 uppercase tracking-widest mb-2">Ação (PO)</p>
                        <p className="text-3xl font-mono text-[#0070f3] mb-1">{fmt(product.openPOs)}</p>
                        <p className="text-xs font-mono text-white/40">Aguardando reposição</p>
                    </div>
                </div>
            </div>
        </section>
    )
}

function Concept4() {
    return (
        <section>
            <h2 className="text-sm text-white/50 font-mono mb-6 uppercase tracking-widest border-b border-white/10 pb-2">Concept 4: The Horizontal Flow (Timeline)</h2>
            
            <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-2xl p-4 flex flex-col md:flex-row items-center gap-6 overflow-hidden relative">
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[100px] bg-[#0070f3]/10 blur-[100px] pointer-events-none" />

                {/* Id */}
                <div className="w-48 shrink-0 flex items-center gap-4 border-r border-white/10 pr-6">
                    <div className="w-12 h-12 bg-[#050505] rounded-lg border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                        <img src="https://images.unsplash.com/photo-1584916201218-f4242ceb4809?q=80&w=100&auto=format&fit=crop" className="w-full h-full object-cover opacity-60" alt="thumb"/>
                    </div>
                    <div>
                        <p className="text-[#4ade80] font-mono text-[9px] tracking-widest mb-0.5">{product.sku}</p>
                        <p className="text-xs font-medium text-white line-clamp-2 leading-tight">{product.name}</p>
                    </div>
                </div>

                {/* Flow items */}
                <div className="flex-1 flex items-center justify-between gap-4 px-2 w-full">
                    
                    <div className="flex flex-col">
                        <span className="text-[9px] text-white/40 uppercase tracking-widest mb-1">Físico</span>
                        <span className="text-lg font-mono text-white">{fmt(product.stock)}<span className="text-xs text-white/30 ml-1">un</span></span>
                    </div>

                    <ArrowRight className="w-4 h-4 text-white/10 shrink-0" />

                    <div className="flex flex-col">
                        <span className="text-[9px] text-white/40 uppercase tracking-widest mb-1">Giro</span>
                        <span className="text-lg font-mono text-white">{fmt(product.sales30d)}<span className="text-xs text-white/30 ml-1">/mês</span></span>
                    </div>

                    <ArrowRight className="w-4 h-4 text-white/10 shrink-0" />

                    <div className="flex flex-col">
                        <span className="text-[9px] text-white/40 uppercase tracking-widest mb-1">Cobertura</span>
                        <span className="text-lg font-mono text-[#4ade80]">{fmt(product.coverage)}<span className="text-xs text-[#4ade80]/50 ml-1">dias</span></span>
                    </div>

                    <ArrowRight className="w-4 h-4 text-white/10 shrink-0" />

                    <div className="flex flex-col">
                        <span className="text-[9px] text-white/40 uppercase tracking-widest mb-1">Pipeline</span>
                        <span className="text-lg font-mono text-[#0070f3]">{fmt(product.openPOs)}<span className="text-xs text-[#0070f3]/50 ml-1">POs</span></span>
                    </div>

                </div>

                {/* Action */}
                <div className="w-32 shrink-0 border-l border-white/10 pl-6 flex flex-col justify-center">
                    <span className="text-[9px] text-white/40 uppercase tracking-widest mb-2 block">Decisão</span>
                    <button className="w-full bg-white/5 border border-white/10 text-white/80 text-[10px] uppercase tracking-widest font-bold py-2 rounded hover:bg-white/10 transition-colors">
                        Aguardar
                    </button>
                </div>
            </div>
        </section>
    )
}

function Concept5() {
    return (
        <section>
            <h2 className="text-sm text-white/50 font-mono mb-6 uppercase tracking-widest border-b border-white/10 pb-2">Concept 5: The Terminal (Developer Focus)</h2>
            
            <div className="bg-[#050505] border border-white/5 rounded-xl p-6 font-mono text-sm max-w-3xl text-white/70">
                <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/5">
                    <div className="flex items-center gap-3">
                        <span className="w-2 h-2 rounded-full bg-[#4ade80] animate-pulse" />
                        <span className="text-white font-bold">{product.sku}</span>
                        <span className="text-white/30">/</span>
                        <span>{product.name}</span>
                    </div>
                    <span className="text-[#4ade80] text-xs">STATUS: OK</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-2">
                    <div className="flex justify-between items-end border-b border-white/5 pb-1">
                        <span className="text-white/40">saldo_atual</span>
                        <span className="text-white">{fmt(product.stock)} un</span>
                    </div>
                    <div className="flex justify-between items-end border-b border-white/5 pb-1">
                        <span className="text-white/40">cobertura</span>
                        <span className="text-[#4ade80]">{fmt(product.coverage)} dias</span>
                    </div>
                    <div className="flex justify-between items-end border-b border-white/5 pb-1">
                        <span className="text-white/40">cmv_total</span>
                        <span className="text-white">R$ {fmtMoney(product.stock * product.cost)}</span>
                    </div>
                    <div className="flex justify-between items-end border-b border-white/5 pb-1">
                        <span className="text-white/40">cmv_unit</span>
                        <span className="text-white">R$ {fmtMoney(product.cost)}</span>
                    </div>
                    <div className="flex justify-between items-end border-b border-white/5 pb-1">
                        <span className="text-white/40">giro_30d</span>
                        <span className="text-white">{product.sales30d} un</span>
                    </div>
                    <div className="flex justify-between items-end border-b border-white/5 pb-1">
                        <span className="text-white/40">aging_risk</span>
                        <span className="text-[#f5a623]">{product.agingRisk}%</span>
                    </div>
                    <div className="flex justify-between items-end border-b border-white/5 pb-1 mt-4">
                        <span className="text-white/40">open_pos</span>
                        <span className="text-[#0070f3]">{product.openPOs} un</span>
                    </div>
                    <div className="flex justify-between items-end border-b border-white/5 pb-1 mt-4">
                        <span className="text-white/40">action_required</span>
                        <span className="text-white">WAIT</span>
                    </div>
                </div>
            </div>
        </section>
    )
}
