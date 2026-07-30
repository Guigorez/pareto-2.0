'use client';

import React, { useState } from 'react';
import { 
    DollarSign, Box, Percent, Gauge, Banknote, Zap, ArrowRight, Activity, Circle, CheckCircle2, Pencil,
    Package, BarChart3, TrendingUp, Layers, Calendar, ArrowUpRight, TrendingDown
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export default function SandboxOverview() {
    const [variant, setVariant] = useState(6); // Defaulting to the newest requested variant

    const bgMap = {
        1: "bg-[#000000] text-[#ededed]",
        2: "bg-[#000000] text-[#ededed]",
        3: "bg-[#000000] text-[#ededed]",
        4: "bg-[#000000] text-[#ededed]",
        5: "bg-[#f8f9fa] text-[#202124]",
        6: "bg-slate-50 text-slate-900", // Pareto Standard Background
        7: "bg-[#f8f9ff] text-[#0b1c30]" // Stitch Background
    };

    return (
        <div className={cn("min-h-screen transition-colors duration-500 font-sans relative overflow-x-hidden", bgMap[variant as keyof typeof bgMap])}>
            {variant !== 5 && variant !== 6 && (
                <div className="fixed top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none z-0" />
            )}

            <div className="p-4 border-b flex gap-2 items-center flex-wrap sticky top-0 z-50 transition-colors backdrop-blur-md" 
                style={{ 
                    backgroundColor: variant === 5 || variant === 6 || variant === 7 ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.8)',
                    borderColor: variant === 5 || variant === 6 || variant === 7 ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.08)' 
                }}>
                <div className="text-sm font-bold mr-4 relative z-10">Propostas de Design</div>
                <div className="relative z-10 flex gap-2">
                    <TabButton active={variant === 1} onClick={() => setVariant(1)} label="1. Linear" isVercel={variant !== 5 && variant !== 6} />
                    <TabButton active={variant === 2} onClick={() => setVariant(2)} label="2. Bento" isVercel={variant !== 5 && variant !== 6} />
                    <TabButton active={variant === 3} onClick={() => setVariant(3)} label="3. Logística" isVercel={variant !== 5 && variant !== 6} />
                    <TabButton active={variant === 4} onClick={() => setVariant(4)} label="4. Tabela" isVercel={variant !== 5 && variant !== 6 && variant !== 7} />
                    <TabButton active={variant === 5} onClick={() => setVariant(5)} label="5. Enterprise" isVercel={variant !== 5 && variant !== 6 && variant !== 7} />
                    <TabButton active={variant === 6} onClick={() => setVariant(6)} label="6. Padrão Pareto" isVercel={variant !== 5 && variant !== 6 && variant !== 7} />
                    <TabButton active={variant === 7} onClick={() => setVariant(7)} label="7. Stitch" isVercel={variant !== 5 && variant !== 6 && variant !== 7} />
                </div>
            </div>

            <div className={cn("mx-auto relative z-10", variant === 6 || variant === 7 ? "p-0 max-w-none" : "p-8 max-w-[1400px]")}>
                {variant === 1 && <Variant1_Linear />}
                {variant === 2 && <Variant2_Bento />}
                {variant === 3 && <Variant3_Logistica />}
                {variant === 4 && <Variant4_Tabela />}
                {variant === 5 && <Variant5_Enterprise />}
                {variant === 6 && <Variant6_Pareto />}
                {variant === 7 && <Variant7_Stitch />}
            </div>
        </div>
    );
}

function TabButton({ active, onClick, label, isVercel }: any) {
    if (isVercel) {
        return (
            <button onClick={onClick} className={cn("px-4 py-2 text-xs font-medium rounded-lg transition-all", active ? "bg-white text-black shadow-md" : "bg-white/5 text-white/60 border border-white/10 hover:bg-white/10 hover:text-white")}>
                {label}
            </button>
        );
    }
    return (
        <button onClick={onClick} className={cn("px-4 py-2 text-xs font-bold rounded-lg transition-all shadow-sm border", active ? "bg-slate-900 text-white border-transparent shadow-md scale-105" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:scale-105 opacity-90")}>
            {label}
        </button>
    );
}

// -------------------------------------------------------------
// VERCEL REUSABLE COMPONENTS
// -------------------------------------------------------------
function VercelBaseDeCalculo() {
    return (
        <div className="flex items-center gap-3">
            <span className="text-white/40 text-[10px] uppercase tracking-wider font-semibold">Base de Cálculo:</span>
            <div className="flex bg-white/5 p-1 rounded-md border border-white/10">
                <button className="px-3 py-1 bg-white text-black text-xs font-bold rounded shadow-sm">Premissas</button>
                <button className="px-3 py-1 text-white/50 hover:text-white text-xs font-bold rounded transition-colors">Definitivo</button>
            </div>
        </div>
    );
}

function VercelTimeline() {
    const steps = ['Plan', 'Negociação', 'Fábrica', 'Embarque', 'Trânsito', 'Aduana', 'Entrega'];
    const current = 1;
    return (
        <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-6 shadow-xl relative overflow-hidden group hover:border-white/20 transition-colors">
            <div className="absolute -left-10 top-0 w-32 h-32 bg-[#0070f3] rounded-full blur-[80px] opacity-10 pointer-events-none" />
            <div className="text-white/40 text-[10px] uppercase tracking-wider font-semibold mb-8">Timeline da Importação</div>
            <div className="flex justify-between items-center relative px-2">
                <div className="absolute left-4 right-4 top-1/2 h-px bg-white/[0.08] -z-10" />
                {steps.map((s, i) => (
                    <div key={s} className="flex flex-col items-center gap-2 bg-[#0a0a0a] px-2">
                        <div className={cn(
                            "w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-mono border transition-all",
                            i === current ? "bg-white text-black border-white shadow-[0_0_10px_rgba(255,255,255,0.3)] scale-110" : 
                            i < current ? "bg-[#4ade80]/10 text-[#4ade80] border-[#4ade80]/30" : 
                            "bg-[#050505] text-white/30 border-white/[0.08]"
                        )}>
                            {i < current ? <CheckCircle2 className="w-3 h-3" /> : i + 1}
                        </div>
                        <span className={cn("text-[9px] uppercase tracking-widest transition-colors", i === current ? "text-[#ededed]" : "text-white/30")}>{s}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

function VercelCalendar() {
    return (
        <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-6 shadow-xl relative overflow-hidden hover:border-white/20 transition-colors">
            <div className="absolute -bottom-10 right-0 w-32 h-32 bg-[#f5a623] rounded-full blur-[80px] opacity-10 pointer-events-none" />
            <div className="text-white/40 text-[10px] uppercase tracking-wider font-semibold mb-4">Calendário de Importação</div>
            <div className="relative pt-2">
                <div className="flex justify-between text-[10px] text-white/30 font-mono mb-3 border-b border-white/[0.08] pb-2">
                    <span>JUL</span><span>AGO</span><span>SET</span><span>OUT</span><span>NOV</span>
                </div>
                <div className="space-y-3 relative pb-2">
                    <div className="absolute inset-0 flex justify-between z-0">
                        <div className="w-px h-full bg-white/[0.03]"></div><div className="w-px h-full bg-white/[0.03]"></div>
                        <div className="w-px h-full bg-white/[0.03]"></div><div className="w-px h-full bg-white/[0.03]"></div>
                        <div className="w-px h-full bg-white/[0.03]"></div>
                    </div>
                    <div className="relative h-6 w-full bg-[#050505] border border-white/[0.05] rounded-md overflow-hidden flex items-center group z-10">
                        <div className="absolute left-[5%] w-[45%] h-full bg-[#0070f3]/20 border-l-2 border-[#0070f3] transition-colors group-hover:bg-[#0070f3]/30" />
                        <span className="absolute left-[6%] text-[10px] text-[#0070f3] font-mono font-medium drop-shadow-md">CTN-01: Air Fryer</span>
                    </div>
                    <div className="relative h-6 w-full bg-[#050505] border border-white/[0.05] rounded-md overflow-hidden flex items-center group z-10">
                        <div className="absolute left-[15%] w-[60%] h-full bg-[#f5a623]/20 border-l-2 border-[#f5a623] transition-colors group-hover:bg-[#f5a623]/30" />
                        <span className="absolute left-[16%] text-[10px] text-[#f5a623] font-mono font-medium drop-shadow-md">CTN-02: Blender</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

// -------------------------------------------------------------
// VARIANT 1: Linear
// -------------------------------------------------------------
function Variant1_Linear() {
    return (
        <div className="space-y-6 animate-in fade-in duration-700">
            <div className="flex items-center justify-between mb-2">
                <div>
                    <h3 className="text-[#ededed] text-xl font-medium tracking-tight">Visão Geral da Operação</h3>
                    <p className="text-white/50 text-sm mt-1">Status: <span className="text-[#f5a623] font-mono">Em Negociação</span> • Op #8092</p>
                </div>
                <div className="flex items-center gap-6">
                    <VercelBaseDeCalculo />
                    <button className="px-4 py-2 rounded-lg bg-white text-black hover:bg-white/90 transition-all text-sm font-bold shadow-[0_0_15px_rgba(255,255,255,0.3)]">
                        Distribuir Produtos
                    </button>
                </div>
            </div>
            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-white/[0.08] shadow-2xl">
                <VercelMetric title="VALOR FOB TOTAL" value="$62.964,00" color="text-[#ededed]" />
                <VercelMetric title="TTL IMPORT COST" value="R$ 529.781,53" color="text-[#4ade80]" />
                <VercelMetric title="VOLUME TOTAL" value="159.09 m³" color="text-[#0070f3]" />
                <VercelMetric title="MC % SEM DIFAL" value="14.97%" color="text-[#f5a623]" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <VercelTimeline />
                <VercelCalendar />
            </div>
        </div>
    );
}

function VercelMetric({ title, value, color }: any) {
    return (
        <div className="flex-1 p-6 hover:bg-white/[0.02] transition-colors group flex flex-col justify-between min-h-[120px]">
            <div className="text-white/40 text-[10px] uppercase tracking-wider font-semibold">{title}</div>
            <div className={cn("text-3xl font-mono tracking-tight font-medium tabular-nums mt-4", color)}>{value}</div>
        </div>
    );
}

// -------------------------------------------------------------
// VARIANT 2: Bento Grid
// -------------------------------------------------------------
function Variant2_Bento() {
    return (
        <div className="space-y-4 animate-in fade-in duration-700">
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-[#ededed] text-lg font-medium tracking-tight">Op #8092 • Visão Geral</h3>
                <VercelBaseDeCalculo />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="md:col-span-2 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] shadow-xl p-6 relative overflow-hidden group hover:border-white/20 transition-all flex flex-col justify-between">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-[#4ade80] rounded-full blur-[100px] opacity-10 pointer-events-none" />
                    <div className="text-white/40 text-[10px] uppercase tracking-wider font-semibold mb-4">Composição Financeira</div>
                    <div className="space-y-4">
                        <div>
                            <div className="text-white/50 text-xs mb-1 font-medium">VALOR FOB TOTAL</div>
                            <div className="text-4xl font-mono font-medium tracking-tight text-[#ededed] tabular-nums">$62,964.00</div>
                        </div>
                        <div className="h-px w-full bg-white/[0.08]" />
                        <div>
                            <div className="text-[#4ade80]/60 text-xs mb-1 font-medium">TTL IMPORT COST</div>
                            <div className="text-3xl font-mono font-medium tracking-tight text-[#4ade80] tabular-nums">R$ 529.781,53</div>
                        </div>
                    </div>
                </div>
                <div className="md:col-span-1 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] shadow-xl p-6 relative overflow-hidden flex flex-col justify-between group hover:border-white/20 transition-all">
                     <div className="absolute top-0 right-0 w-32 h-32 bg-[#0070f3] rounded-full blur-[80px] opacity-10 pointer-events-none" />
                     <div className="text-white/40 text-[10px] uppercase tracking-wider font-semibold">Volume Total</div>
                     <div className="mt-4">
                        <div className="text-3xl font-mono text-[#0070f3] tabular-nums tracking-tight">159.09</div>
                        <div className="text-white/50 text-xs font-mono mt-1">m³ (Metros Cúbicos)</div>
                     </div>
                </div>
                <div className="md:col-span-1 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] shadow-xl p-6 relative overflow-hidden flex flex-col justify-between group hover:border-white/20 transition-all">
                     <div className="absolute top-0 right-0 w-32 h-32 bg-[#f5a623] rounded-full blur-[80px] opacity-10 pointer-events-none" />
                     <div className="text-white/40 text-[10px] uppercase tracking-wider font-semibold">MC % sem Difal</div>
                     <div className="mt-4">
                        <div className="text-3xl font-mono text-[#f5a623] tabular-nums tracking-tight">14.97%</div>
                        <div className="text-white/50 text-xs font-mono mt-1">Margem Líquida Estimada</div>
                     </div>
                </div>
                <div className="md:col-span-4 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] shadow-xl p-6 relative overflow-hidden group hover:border-white/20 transition-all">
                    <div className="grid grid-cols-2 gap-8 items-center relative z-10">
                        <div className="border-r border-white/[0.08] pr-8">
                            <VercelTimeline />
                        </div>
                        <div>
                            <VercelCalendar />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// -------------------------------------------------------------
// VARIANT 3: Foco Logístico
// -------------------------------------------------------------
function Variant3_Logistica() {
    return (
        <div className="space-y-6 animate-in fade-in duration-700">
            <div className="flex justify-between items-center mb-2">
                <VercelBaseDeCalculo />
            </div>
            <div className="flex flex-col md:flex-row gap-6">
                <div className="w-full md:w-64 shrink-0 flex flex-col gap-4">
                    <div className="text-white/40 text-[10px] uppercase tracking-wider font-semibold px-2">KPIs Essenciais</div>
                    <VercelMiniMetric title="VALOR FOB TOTAL" value="$62,964" />
                    <VercelMiniMetric title="TTL IMPORT COST" value="R$ 529K" />
                    <VercelMiniMetric title="VOLUME TOTAL" value="159 m³" />
                    <VercelMiniMetric title="MC % SEM DIFAL" value="14.97%" />
                </div>
                <div className="flex-1 flex flex-col gap-6">
                    <VercelTimeline />
                    <VercelCalendar />
                </div>
            </div>
        </div>
    );
}
function VercelMiniMetric({ title, value }: any) {
    return (
        <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] shadow-lg p-5 flex flex-col gap-2 hover:bg-white/[0.02] hover:border-white/20 transition-all">
            <span className="text-white/40 text-[10px] uppercase tracking-widest">{title}</span>
            <span className="text-[#ededed] font-mono tabular-nums text-2xl">{value}</span>
        </div>
    );
}

// -------------------------------------------------------------
// VARIANT 4: Tabela Densa
// -------------------------------------------------------------
function Variant4_Tabela() {
    return (
        <div className="space-y-4 animate-in fade-in duration-700">
            <div className="flex justify-between items-center border border-white/[0.08] rounded-lg p-3 bg-[#050505] shadow-lg">
                <VercelBaseDeCalculo />
                <div className="flex gap-6 items-center">
                    <div className="flex gap-2 items-center"><span className="text-white/30 text-[10px] uppercase tracking-wider">FOB TOTAL:</span><span className="text-[#ededed] font-mono text-sm">$62,964</span></div>
                    <div className="flex gap-2 items-center"><span className="text-white/30 text-[10px] uppercase tracking-wider">TTL IMPORT COST:</span><span className="text-[#4ade80] font-mono text-sm">R$529K</span></div>
                    <div className="flex gap-2 items-center"><span className="text-white/30 text-[10px] uppercase tracking-wider">VOLUME:</span><span className="text-[#0070f3] font-mono text-sm">159m³</span></div>
                    <div className="flex gap-2 items-center"><span className="text-white/30 text-[10px] uppercase tracking-wider">MC % SEM DIFAL:</span><span className="text-[#f5a623] font-mono text-sm">14.97%</span></div>
                </div>
            </div>
            <VercelTimeline />
            <VercelCalendar />
        </div>
    );
}

// -------------------------------------------------------------
// VARIANT 5: Enterprise Dashboard (Original mantido)
// -------------------------------------------------------------
function Variant5_Enterprise() {
    return (
        <div className="space-y-6 animate-in fade-in duration-700 font-sans text-gray-900 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <div className="flex justify-between items-center pb-4 border-b border-gray-200">
                <div>
                    <h1 className="text-2xl font-semibold text-gray-900">Visão Geral da Operação</h1>
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-gray-500 uppercase">Base de Cálculo:</span>
                        <div className="bg-gray-100 border border-gray-300 rounded-md p-1 flex items-center text-sm shadow-inner">
                            <button className="px-3 py-1 bg-white font-medium rounded text-gray-900 shadow-sm border border-gray-200">Premissas</button>
                            <button className="px-3 py-1 text-gray-500 hover:text-gray-900 font-medium rounded">Definitivo</button>
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <EnterpriseMetric title="Valor FOB Total" value="$62,964.00" />
                <EnterpriseMetric title="TTL IMPORT COST" value="R$529,781.53" />
                <EnterpriseMetric title="Volume Total" value="159.09 m³" />
                <EnterpriseMetric title="MC % sem Difal" value="14.97%" />
            </div>

            <div className="grid grid-cols-2 gap-6 mt-6">
                <div className="border border-gray-200 rounded-lg p-5">
                    <h3 className="font-semibold text-gray-700 text-sm mb-4 uppercase">Timeline da Importação</h3>
                    <div className="flex justify-between items-center relative mt-8">
                        <div className="absolute left-4 right-4 top-1/2 h-px bg-gray-200 -z-10" />
                        {['Plan', 'Negociação', 'Fábrica', 'Embarque', 'Trânsito', 'Aduana', 'Entrega'].map((s, i) => (
                            <div key={s} className="flex flex-col items-center gap-2 bg-white px-2">
                                <div className={cn(
                                    "w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-mono border",
                                    i === 1 ? "bg-blue-600 text-white border-blue-600 shadow-md" : 
                                    i < 1 ? "bg-green-100 text-green-700 border-green-300" : 
                                    "bg-white text-gray-400 border-gray-300"
                                )}>
                                    {i < 1 ? <CheckCircle2 className="w-3 h-3" /> : i + 1}
                                </div>
                                <span className={cn("text-[9px] uppercase font-bold", i === 1 ? "text-blue-600" : "text-gray-400")}>{s}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="border border-gray-200 rounded-lg p-5">
                    <h3 className="font-semibold text-gray-700 text-sm mb-4 uppercase">Calendário de Importação</h3>
                    <div className="relative pt-2">
                        <div className="flex justify-between text-[10px] text-gray-400 font-bold mb-3 border-b border-gray-200 pb-2">
                            <span>JUL</span><span>AGO</span><span>SET</span><span>OUT</span><span>NOV</span>
                        </div>
                        <div className="space-y-3 relative pb-2">
                            <div className="absolute inset-0 flex justify-between z-0">
                                <div className="w-px h-full bg-gray-100"></div><div className="w-px h-full bg-gray-100"></div>
                                <div className="w-px h-full bg-gray-100"></div><div className="w-px h-full bg-gray-100"></div>
                                <div className="w-px h-full bg-gray-100"></div>
                            </div>
                            <div className="relative h-6 w-full bg-gray-50 border border-gray-200 rounded-md overflow-hidden flex items-center z-10">
                                <div className="absolute left-[5%] w-[45%] h-full bg-blue-100 border-l-4 border-blue-500" />
                                <span className="absolute left-[6%] text-[10px] text-blue-700 font-bold">CTN-01: Air Fryer</span>
                            </div>
                            <div className="relative h-6 w-full bg-gray-50 border border-gray-200 rounded-md overflow-hidden flex items-center z-10">
                                <div className="absolute left-[15%] w-[60%] h-full bg-orange-100 border-l-4 border-orange-500" />
                                <span className="absolute left-[16%] text-[10px] text-orange-700 font-bold">CTN-02: Blender</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function EnterpriseMetric({title, value}: any) {
    return (
        <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">{title}</h4>
            <div className="text-2xl font-semibold text-gray-900 font-mono tracking-tight">{value}</div>
        </div>
    );
}


// -------------------------------------------------------------
// VARIANT 6: Padrão Pareto (Idêntico a /vendas e /financeiro)
// -------------------------------------------------------------
function Variant6_Pareto() {
    return (
        <div className="min-h-[calc(100vh-64px)] bg-slate-50 relative overflow-hidden -mx-2 sm:-mx-4 md:-mx-4 -mt-4 sm:-mt-6 md:-mt-6 p-2 sm:p-4 md:p-6 transition-colors font-sans text-slate-900 animate-in fade-in duration-700">
            {/* Header Area */}
            <div className="flex justify-between items-center mb-6 px-1">
                <div>
                    <div className="flex items-center gap-2 text-sm text-slate-500 mb-1">
                        <span>Operações</span> <ArrowRight className="w-3 h-3" /> <span className="font-medium text-slate-900">#8092 Importação Q3</span>
                    </div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">Visão Geral da Operação</h1>
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-md p-1 shadow-sm">
                        <button className="px-3 py-1.5 bg-slate-100 font-medium rounded text-slate-900 text-xs">Premissas</button>
                        <button className="px-3 py-1.5 text-slate-500 hover:text-slate-900 font-medium rounded text-xs transition-colors">Preço Definitivo</button>
                    </div>
                    <Button className="bg-slate-900 hover:bg-slate-800 text-white shadow-sm gap-2 rounded-md h-9 text-xs">
                        <Box className="w-3.5 h-3.5" /> Distribuir
                    </Button>
                </div>
            </div>

            {/* KPIs Grid - Exactly like /vendas */}
            <div className="flex overflow-x-auto snap-x snap-mandatory md:grid md:grid-cols-4 divide-x divide-slate-200 border border-slate-200 rounded-xl bg-white shadow-sm custom-scrollbar min-w-0 w-full mb-6">
                <div className="snap-start min-w-[120px] md:min-w-0 p-4 md:p-6 bg-white shrink-0">
                    <div className="flex items-center justify-between mb-1 md:mb-2">
                        <p className="text-slate-500 text-[10px] font-mono uppercase tracking-widest leading-none">Valor FOB Total</p>
                    </div>
                    <p className="text-base md:text-3xl font-bold tabular-nums tracking-tighter text-slate-900 leading-tight">
                        $62,964.00
                    </p>
                </div>
                <div className="snap-start min-w-[120px] md:min-w-0 p-4 md:p-6 bg-white shrink-0">
                    <p className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1 md:mb-2 leading-none">TTL Import Cost</p>
                    <p className="text-base md:text-3xl font-bold tabular-nums tracking-tighter text-emerald-600 leading-tight">
                        R$ 529.781,53
                    </p>
                </div>
                <div className="snap-start min-w-[120px] md:min-w-0 p-4 md:p-6 bg-white shrink-0">
                    <p className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1 md:mb-2 leading-none">Volume Total</p>
                    <p className="text-base md:text-3xl font-bold tabular-nums tracking-tighter text-blue-600 leading-tight">
                        159.09 <span className="text-slate-400 text-sm font-normal">m³</span>
                    </p>
                </div>
                <div className="snap-start min-w-[120px] md:min-w-0 p-4 md:p-6 bg-white shrink-0">
                    <p className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1 md:mb-2 leading-none">MC % Sem Difal</p>
                    <p className="text-base md:text-3xl font-bold tabular-nums tracking-tighter text-amber-600 leading-tight">
                        14.97%
                    </p>
                </div>
            </div>

            {/* Timeline & Calendar Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <div className="border border-slate-200 rounded-xl bg-white shadow-sm p-6 relative">
                    <h3 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-8">Timeline da Importação</h3>
                    <div className="flex justify-between items-center relative px-2">
                        <div className="absolute left-4 right-4 top-1/2 h-px bg-slate-200 -z-10" />
                        {['Plan', 'Negociação', 'Fábrica', 'Embarque', 'Trânsito', 'Aduana', 'Entrega'].map((s, i) => (
                            <div key={s} className="flex flex-col items-center gap-2 bg-white px-2 relative z-10">
                                <div className={cn(
                                    "w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-mono border transition-all",
                                    i === 1 ? "bg-slate-900 text-white border-slate-900 shadow-md ring-2 ring-slate-100 scale-110" : 
                                    i < 1 ? "bg-emerald-50 text-emerald-600 border-emerald-200" : 
                                    "bg-slate-50 text-slate-400 border-slate-200"
                                )}>
                                    {i < 1 ? <CheckCircle2 className="w-3.5 h-3.5" /> : i + 1}
                                </div>
                                <span className={cn("text-[9px] uppercase tracking-widest font-semibold transition-colors", i === 1 ? "text-slate-900" : i < 1 ? "text-emerald-700" : "text-slate-400")}>{s}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="border border-slate-200 rounded-xl bg-white shadow-sm p-6 relative">
                    <h3 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-4">Calendário de Importação</h3>
                    <div className="relative pt-2">
                        <div className="flex justify-between text-[10px] text-slate-400 font-mono mb-3 border-b border-slate-100 pb-2">
                            <span>JUL</span><span>AGO</span><span>SET</span><span>OUT</span><span>NOV</span>
                        </div>
                        <div className="space-y-3 relative pb-2">
                            <div className="absolute inset-0 flex justify-between z-0">
                                <div className="w-px h-full bg-slate-100"></div><div className="w-px h-full bg-slate-100"></div>
                                <div className="w-px h-full bg-slate-100"></div><div className="w-px h-full bg-slate-100"></div>
                                <div className="w-px h-full bg-slate-100"></div>
                            </div>
                            <div className="relative h-6 w-full bg-slate-50 border border-slate-200 rounded-md overflow-hidden flex items-center z-10">
                                <div className="absolute left-[5%] w-[45%] h-full bg-blue-100 border-l-2 border-blue-500" />
                                <span className="absolute left-[6%] text-[9px] uppercase tracking-widest text-blue-700 font-bold">CTN-01: Air Fryer</span>
                            </div>
                            <div className="relative h-6 w-full bg-slate-50 border border-slate-200 rounded-md overflow-hidden flex items-center z-10">
                                <div className="absolute left-[15%] w-[60%] h-full bg-amber-100 border-l-2 border-amber-500" />
                                <span className="absolute left-[16%] text-[9px] uppercase tracking-widest text-amber-700 font-bold">CTN-02: Blender</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            
            {/* Tabela de Produtos */}
            <div className="border border-slate-200 rounded-xl bg-white shadow-sm overflow-hidden min-w-0 w-full">
                <div className="px-6 py-4 border-b border-slate-200 bg-white">
                    <h3 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Explorer de Contêineres</h3>
                </div>
                <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse font-sans">
                        <thead>
                            <tr className="border-b border-slate-200 text-[10px] text-slate-500 bg-slate-50 uppercase font-mono tracking-widest">
                                <th className="px-6 py-3 font-normal">Contêiner</th>
                                <th className="px-4 py-3 font-normal">Tipo</th>
                                <th className="px-4 py-3 font-normal text-right">Ocupação</th>
                                <th className="px-4 py-3 font-normal text-right">Volume</th>
                                <th className="px-4 py-3 font-normal text-right">Valor FOB</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                                <td className="px-6 py-3.5 text-sm font-bold text-slate-800">CTN-01</td>
                                <td className="px-4 py-3.5 text-xs text-slate-500">40' High Cube</td>
                                <td className="px-4 py-3.5 text-right font-mono font-bold text-emerald-600 tabular-nums">100%</td>
                                <td className="px-4 py-3.5 text-right font-mono text-slate-600 tabular-nums">67.5 m³</td>
                                <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 tabular-nums">$31,482</td>
                            </tr>
                            <tr className="hover:bg-slate-50 transition-colors">
                                <td className="px-6 py-3.5 text-sm font-bold text-slate-800">CTN-02</td>
                                <td className="px-4 py-3.5 text-xs text-slate-500">40' High Cube</td>
                                <td className="px-4 py-3.5 text-right font-mono font-bold text-amber-600 tabular-nums">144%</td>
                                <td className="px-4 py-3.5 text-right font-mono text-slate-600 tabular-nums">91.5 m³</td>
                                <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 tabular-nums">$31,482</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

// -------------------------------------------------------------
// VARIANT 7: Stitch
// -------------------------------------------------------------
function Variant7_Stitch() {
    return (
        <div className="flex-1 w-full max-w-[1440px] mx-auto p-4 sm:p-6 flex flex-col gap-5 bg-slate-50 text-slate-900 animate-in fade-in duration-700 min-h-[calc(100vh-64px)]">
            <div className="w-full flex flex-col gap-6">
                {/* KPIs Row */}
                <section className="bg-white rounded-xl shadow-sm border border-slate-200 grid grid-cols-1 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-slate-100">
                    {/* Stat 1 */}
                    <div className="p-5 flex flex-col">
                        <div className="flex items-center gap-1.5 mb-2">
                            <DollarSign className="w-4 h-4 text-emerald-500" />
                            <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">VALOR FOB TOTAL</span>
                        </div>
                        <div className="text-xl font-bold tracking-tight text-slate-900">$67.666,00</div>
                    </div>
                    {/* Stat 2 */}
                    <div className="p-5 flex flex-col">
                        <div className="flex items-center gap-1.5 mb-2">
                            <Banknote className="w-4 h-4 text-rose-400" />
                            <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">TTL IMPORT COST</span>
                        </div>
                        <div className="text-xl font-bold tracking-tight text-slate-900">R$ 509.597,30</div>
                    </div>
                    {/* Stat 3 */}
                    <div className="p-5 flex flex-col">
                        <div className="flex items-center gap-1.5 mb-2">
                            <Box className="w-4 h-4 text-blue-500" />
                            <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">VOLUME TOTAL</span>
                        </div>
                        <div className="text-xl font-bold tracking-tight text-slate-900">127.83 m³</div>
                    </div>
                    {/* Stat 4 */}
                    <div className="p-5 flex flex-col">
                        <div className="flex items-center gap-1.5 mb-2">
                            <Gauge className="w-4 h-4 text-sky-500" />
                            <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">OCUPAÇÃO MÉDIA</span>
                        </div>
                        <div className="text-xl font-bold tracking-tight text-slate-900">197%</div>
                    </div>
                    {/* Stat 5 */}
                    <div className="p-5 flex flex-col">
                        <div className="flex items-center gap-1.5 mb-2">
                            <Percent className="w-4 h-4 text-amber-500" />
                            <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">% MC SEM DIFAL</span>
                        </div>
                        <div className="text-xl font-bold tracking-tight text-slate-900">26.22%</div>
                    </div>
                </section>

                {/* Produtos */}
                <section className="flex flex-col gap-4">
                    <h3 className="font-mono text-[10px] font-bold text-slate-500 uppercase tracking-widest px-1">PRODUTOS</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-4 gap-4 w-full">
                        {/* Produto 1 */}
                        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 hover:border-slate-300 transition-colors shadow-sm">
                            <div className="flex items-start gap-3">
                                <div className="flex flex-col w-full">
                                    <h4 className="text-base font-bold text-slate-900 leading-tight">Air Fryer 4l - Pote de Vidro</h4>
                                    <div className="grid grid-cols-[100px_1fr] gap-4 mt-1.5 items-center">
                                        <div className="text-sm text-slate-500">600 un</div>
                                        <div className="font-medium text-slate-700">$12,500.00</div>
                                    </div>
                                </div>
                            </div>
                            <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                                <div className="grid grid-cols-[100px_1fr] gap-4 flex-1">
                                    <div className="flex flex-col">
                                        <span className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-wider mb-0.5">Volume</span>
                                        <span className="text-sm font-medium text-slate-900">42.7 m³</span>
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-wider mb-0.5">Ocupação</span>
                                        <span className="text-sm font-medium text-slate-900">33%</span>
                                    </div>
                                </div>
                                <button className="text-slate-400 hover:text-slate-900 hover:bg-slate-50 p-2 rounded-lg transition-colors -mr-2">
                                    <Pencil className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        {/* Produto 2 */}
                        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 hover:border-slate-300 transition-colors shadow-sm">
                            <div className="flex items-start gap-3">
                                <div className="flex flex-col w-full">
                                    <h4 className="text-base font-bold text-slate-900 leading-tight">Air Fryer 4,5l + 4,5l</h4>
                                    <div className="grid grid-cols-[100px_1fr] gap-4 mt-1.5 items-center">
                                        <div className="text-sm text-slate-500">598 un</div>
                                        <div className="font-medium text-slate-700">$15,200.00</div>
                                    </div>
                                </div>
                            </div>
                            <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                                <div className="grid grid-cols-[100px_1fr] gap-4 flex-1">
                                    <div className="flex flex-col">
                                        <span className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-wider mb-0.5">Volume</span>
                                        <span className="text-sm font-medium text-slate-900">85.1 m³</span>
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-wider mb-0.5">Ocupação</span>
                                        <span className="text-sm font-medium text-slate-900">67%</span>
                                    </div>
                                </div>
                                <button className="text-slate-400 hover:text-slate-900 hover:bg-slate-50 p-2 rounded-lg transition-colors -mr-2">
                                    <Pencil className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        {/* Produto 3 */}
                        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 hover:border-slate-300 transition-colors shadow-sm">
                            <div className="flex items-start gap-3">
                                <div className="flex flex-col w-full">
                                    <h4 className="text-base font-bold text-slate-900 leading-tight">Fritadeira Elétrica 5L</h4>
                                    <div className="grid grid-cols-[100px_1fr] gap-4 mt-1.5 items-center">
                                        <div className="text-sm text-slate-500">450 un</div>
                                        <div className="font-medium text-slate-700">$9,850.00</div>
                                    </div>
                                </div>
                            </div>
                            <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                                <div className="grid grid-cols-[100px_1fr] gap-4 flex-1">
                                    <div className="flex flex-col">
                                        <span className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-wider mb-0.5">Volume</span>
                                        <span className="text-sm font-medium text-slate-900">38.2 m³</span>
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-wider mb-0.5">Ocupação</span>
                                        <span className="text-sm font-medium text-slate-900">45%</span>
                                    </div>
                                </div>
                                <button className="text-slate-400 hover:text-slate-900 hover:bg-slate-50 p-2 rounded-lg transition-colors -mr-2">
                                    <Pencil className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Contêineres */}
                <section className="flex flex-col gap-4">
                    <h3 className="font-mono text-[10px] font-bold text-slate-500 uppercase tracking-widest px-1">CONTÊINERES DA OPERAÇÃO (2)</h3>
                    <div className="flex gap-4 overflow-x-auto pb-4 -mb-4 custom-scrollbar">
                        <div className="min-w-[280px] bg-white border border-blue-200 shadow-sm shadow-blue-100 rounded-xl p-5 cursor-pointer ring-1 ring-blue-500/10">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 border border-blue-100">
                                    <Package className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="text-sm font-bold text-slate-900">Visão Geral (Todos)</div>
                                    <span className="inline-block bg-slate-100 text-slate-500 font-mono text-[9px] font-bold px-2 py-0.5 rounded border border-slate-200 mt-1 uppercase tracking-wider">Planejamento</span>
                                </div>
                            </div>
                            <div className="mt-2">
                                <div className="flex justify-between items-center mb-1.5">
                                    <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-wider">Ocupação Média</span>
                                    <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100">197%</span>
                                </div>
                                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                    <div className="bg-rose-500 h-full rounded-full" style={{width: '100%'}}></div>
                                </div>
                                <div className="flex gap-4 text-xs text-slate-500 mt-4 pt-4 border-t border-slate-100">
                                    <span className="flex items-center gap-1.5"><Box className="w-4 h-4 text-slate-400" /> 2</span>
                                    <span className="flex items-center gap-1.5"><Layers className="w-4 h-4 text-slate-400" /> 127.8 m³</span>
                                    <span className="flex items-center gap-1.5"><DollarSign className="w-4 h-4 text-slate-400" /> 67.7k</span>
                                </div>
                            </div>
                        </div>

                        <div className="min-w-[280px] bg-white border border-slate-200 shadow-sm rounded-xl p-5 cursor-pointer hover:border-slate-300 transition-colors">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-10 h-10 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400 border border-slate-200">
                                    <Package className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="text-sm font-bold text-slate-900">Planilha novas de ...</div>
                                    <span className="inline-block bg-slate-100 text-slate-500 font-mono text-[9px] font-bold px-2 py-0.5 rounded border border-slate-200 mt-1 uppercase tracking-wider">Planejamento</span>
                                </div>
                            </div>
                            <div className="mt-[68px] flex gap-4 text-xs text-slate-500 pt-4 border-t border-slate-100">
                                <span className="flex items-center gap-1.5"><Box className="w-4 h-4 text-slate-400" /> 2</span>
                                <span className="flex items-center gap-1.5"><Layers className="w-4 h-4 text-slate-400" /> 63.9 m³</span>
                                <span className="flex items-center gap-1.5"><DollarSign className="w-4 h-4 text-slate-400" /> 67.7k</span>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Bottom Section: Timeline & Calendar */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-2">
                    {/* Timeline */}
                    <section className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 flex flex-col gap-6">
                        <div className="flex justify-between items-center">
                            <h3 className="font-mono text-[10px] font-bold text-slate-500 uppercase tracking-widest">TIMELINE DA IMPORTAÇÃO</h3>
                        </div>
                        <div className="flex items-center justify-between w-full px-2 pb-2">
                            {/* Plan - Done */}
                            <div className="flex flex-col items-center gap-3 w-16 group cursor-pointer">
                                <div className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center transition-transform group-hover:scale-110">
                                    <CheckCircle2 className="w-4 h-4" />
                                </div>
                                <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider text-center">Plan</span>
                            </div>

                            {/* Negociação - Active */}
                            <div className="flex flex-col items-center gap-3 w-16 group cursor-pointer">
                                <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-md transition-transform group-hover:scale-110">
                                    <span className="text-[12px] font-bold font-mono">2</span>
                                </div>
                                <span className="text-[9px] font-bold text-slate-900 uppercase tracking-wider text-center">Negociação</span>
                            </div>

                            {/* Inactive steps */}
                            {["Fábrica", "Embarque", "Trânsito", "Aduana", "Entrega"].map((label, i) => (
                                <div key={label} className="flex flex-col items-center gap-3 w-16 group cursor-pointer">
                                    <div className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-300 flex items-center justify-center transition-all group-hover:border-slate-400 group-hover:text-slate-600">
                                        <span className="text-[12px] font-bold font-mono">{i+3}</span>
                                    </div>
                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider text-center group-hover:text-slate-600 transition-colors">{label}</span>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Calendar */}
                    <section className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 flex flex-col gap-6">
                        <div className="flex justify-between items-center">
                            <h3 className="font-mono text-[10px] font-bold text-slate-500 uppercase tracking-widest">CALENDÁRIO DE IMPORTAÇÃO</h3>
                        </div>
                        <div className="flex flex-col w-full text-xs">
                            {/* Months Header */}
                            <div className="grid grid-cols-5 text-slate-400 font-mono text-[10px] uppercase tracking-wider mb-2 text-center">
                                <div className="text-left pl-2">Jul</div>
                                <div>Ago</div>
                                <div>Set</div>
                                <div>Out</div>
                                <div className="text-right pr-2">Nov</div>
                            </div>
                            
                            {/* Rows container */}
                            <div className="flex flex-col border border-slate-100 rounded-md">
                                {/* Row 1 */}
                                <div className="grid grid-cols-5 h-8 border-b border-slate-100 bg-slate-50/50">
                                    <div className="col-span-2 bg-blue-50 border-r border-slate-100 border-l-2 border-l-blue-500 flex items-center px-2">
                                        <span className="text-[9px] font-bold text-blue-700 uppercase tracking-wide">CTN-01: AIR FRYER</span>
                                    </div>
                                    <div className="border-r border-slate-100"></div>
                                    <div className="border-r border-slate-100"></div>
                                    <div></div>
                                </div>
                                {/* Row 2 */}
                                <div className="grid grid-cols-5 h-8 bg-slate-50/50">
                                    <div className="border-r border-slate-100"></div>
                                    <div className="col-span-3 bg-amber-50 border-r border-slate-100 border-l-2 border-l-amber-500 flex items-center px-2">
                                        <span className="text-[9px] font-bold text-amber-700 uppercase tracking-wide">CTN-02: BLENDER</span>
                                    </div>
                                    <div></div>
                                </div>
                            </div>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
}

