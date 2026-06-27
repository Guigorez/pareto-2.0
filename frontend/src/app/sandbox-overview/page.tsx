'use client';

import React, { useState } from 'react';
import { DollarSign, Box, Percent, Gauge, Banknote, Zap, ArrowRight, Activity, Circle, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export default function SandboxOverview() {
    const [variant, setVariant] = useState(1);

    return (
        <div className={cn("min-h-screen transition-colors duration-500", variant === 1 ? "bg-[#000000] text-[#ededed]" : "bg-slate-50 text-slate-900")}>
            <div className="p-4 border-b border-white/10 flex gap-2 items-center sticky top-0 z-50 backdrop-blur-md">
                <div className="text-sm font-bold mr-4">Preview Overview</div>
                <button onClick={() => setVariant(1)} className={cn("px-4 py-1.5 text-xs font-bold rounded-md transition-all", variant === 1 ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20")}>
                    Sugestão A: Command Center (Dark)
                </button>
                <button onClick={() => setVariant(2)} className={cn("px-4 py-1.5 text-xs font-bold rounded-md transition-all", variant === 2 ? "bg-slate-800 text-white" : "bg-slate-200 text-slate-600 hover:bg-slate-300")}>
                    Sugestão B: Bento Grid (Light)
                </button>
            </div>

            <div className="p-8 max-w-[1400px] mx-auto">
                {variant === 1 && <Variant1_CommandCenter />}
                {variant === 2 && <Variant2_BentoGrid />}
            </div>
        </div>
    );
}

// -------------------------------------------------------------
// VARIANT 1: Command Center (Dark Mode Absolute Vercel)
// -------------------------------------------------------------
function Variant1_CommandCenter() {
    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Base de Cálculo Top Bar */}
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-sm font-bold text-white/90">Base de Cálculo</h3>
                    <p className="text-xs text-white/40 mt-0.5">Visão unificada da operação.</p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-white/5 border border-white/10 rounded-lg">
                    <button className="px-4 py-1.5 text-[11px] font-bold rounded-md transition-all bg-white text-black tracking-wide shadow-sm">
                        Premissas
                    </button>
                    <button className="px-4 py-1.5 text-[11px] font-bold rounded-md transition-all text-white/40 hover:text-white/80 tracking-wide">
                        Preço Definitivo
                    </button>
                </div>
            </div>

            {/* Dense Strip KPIs */}
            <div className="border border-white/10 rounded-2xl bg-[#0a0a0a] overflow-hidden flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-white/10 shadow-2xl">
                <CommandMetric title="Valor FOB Total" value="$62.964,00" color="text-[#0070f3]" />
                <CommandMetric title="TTL Import Cost" value="R$ 529.781,53" color="text-[#4ade80]" />
                <CommandMetric title="Volume Total" value="159.09 m³" color="text-white/90" />
                <CommandMetric title="Ocupação Média" value="122%" color="text-[#f5a623]" />
                <CommandMetric title="MC % sem Difal" value="14.97%" color="text-rose-400" />
            </div>

            {/* Timelines and Data */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="col-span-1 border border-white/10 rounded-2xl bg-[#0a0a0a] p-5">
                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-white/40 mb-4">
                        Status e Ações
                    </h4>
                    <div className="space-y-4">
                        <div className="flex justify-between items-center bg-white/5 border border-white/5 p-4 rounded-xl">
                            <span className="text-xs text-white/60">Etapa Atual</span>
                            <span className="text-xs font-mono text-[#0070f3] bg-[#0070f3]/10 px-2 py-1 rounded">2: NEGOCIAÇÃO</span>
                        </div>
                        <Button className="w-full h-10 bg-white text-black hover:bg-white/90 font-bold text-xs gap-2">
                            <Zap className="w-4 h-4" /> Distribuir Produtos
                        </Button>
                    </div>
                </div>

                <div className="col-span-2 border border-white/10 rounded-2xl bg-[#0a0a0a] p-5">
                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-white/40 mb-4">
                        Gantt / Calendário
                    </h4>
                    <div className="h-32 flex flex-col justify-center space-y-3">
                         <div className="h-6 w-full bg-white/5 rounded flex items-center px-3 relative overflow-hidden">
                            <div className="absolute left-0 top-0 bottom-0 w-[40%] bg-gradient-to-r from-[#0070f3] to-[#0070f3]/50 opacity-20"></div>
                            <span className="text-xs text-white/80 z-10 font-mono">Air Fryer 12L (Lote 1)</span>
                         </div>
                         <div className="h-6 w-full bg-white/5 rounded flex items-center px-3 relative overflow-hidden">
                            <div className="absolute left-[10%] top-0 bottom-0 w-[60%] bg-gradient-to-r from-[#f5a623] to-[#f5a623]/50 opacity-20"></div>
                            <span className="text-xs text-white/80 z-10 font-mono">Air Fryer 2.5L</span>
                         </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function CommandMetric({ title, value, color }: any) {
    return (
        <div className="flex-1 p-6 hover:bg-white/[0.02] transition-colors group flex flex-col justify-between">
            <div className="text-white/40 text-[10px] uppercase tracking-wider mb-2 font-bold">{title}</div>
            <div className={cn("text-2xl font-mono tracking-tight font-bold tabular-nums", color)}>{value}</div>
        </div>
    );
}

// -------------------------------------------------------------
// VARIANT 2: Bento Grid (Light Dashboard)
// -------------------------------------------------------------
function Variant2_BentoGrid() {
    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header Area */}
            <div className="flex justify-between items-center mb-6">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight text-slate-800">Visão Geral da Operação</h2>
                    <p className="text-slate-500 text-sm mt-1">Status: Negociação • Operação #8992</p>
                </div>
                <div className="flex gap-3">
                    <Button variant="outline" className="h-10 border-slate-200 text-slate-600 bg-white shadow-sm font-bold text-[11px] uppercase tracking-wider">
                        Preço Definitivo
                    </Button>
                    <Button className="h-10 border-slate-900 bg-slate-900 text-white shadow-sm font-bold text-[11px] uppercase tracking-wider gap-2">
                        <Zap className="w-3.5 h-3.5" /> Distribuir Produtos
                    </Button>
                </div>
            </div>

            {/* Bento Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 md:grid-rows-3 gap-4 h-auto md:h-[600px]">
                
                {/* Large Block: Financials & Containers */}
                <div className="md:col-span-2 md:row-span-2 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col">
                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-6">
                        Composição Financeira
                    </h4>
                    <div className="grid grid-cols-2 gap-4 flex-1">
                        <div className="bg-slate-50 rounded-2xl p-5 border border-slate-100 flex flex-col justify-end">
                            <span className="text-slate-400 text-xs font-semibold mb-1">Total FOB</span>
                            <span className="text-3xl font-mono font-bold text-slate-800 tracking-tighter tabular-nums">$62,964</span>
                        </div>
                        <div className="bg-emerald-50 rounded-2xl p-5 border border-emerald-100 flex flex-col justify-end">
                            <span className="text-emerald-600/60 text-xs font-semibold mb-1">Total Import Cost</span>
                            <span className="text-3xl font-mono font-bold text-emerald-700 tracking-tighter tabular-nums">R$ 529K</span>
                        </div>
                        <div className="col-span-2 bg-blue-50 rounded-2xl p-5 border border-blue-100 flex items-center justify-between">
                            <div>
                                <span className="text-blue-600/60 text-xs font-semibold block mb-1">Margem Sem Difal</span>
                                <span className="text-2xl font-mono font-bold text-blue-700 tracking-tighter tabular-nums">14.97%</span>
                            </div>
                            <div className="w-16 h-16 rounded-full border-4 border-blue-200 flex items-center justify-center">
                                <Activity className="text-blue-600 w-6 h-6" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Timeline Block */}
                <div className="md:col-span-2 md:row-span-1 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-4">
                        Progresso Logístico
                    </h4>
                    <div className="flex justify-between items-center h-full">
                        {[1, 2, 3, 4, 5, 6].map((step, i) => (
                            <div key={step} className="flex flex-col items-center gap-2">
                                <div className={cn("w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold font-mono", i === 1 ? "bg-slate-900 text-white ring-4 ring-slate-100" : i < 1 ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400")}>
                                    {i < 1 ? <CheckCircle2 className="w-4 h-4" /> : step}
                                </div>
                                <span className={cn("text-[9px] font-bold uppercase", i === 1 ? "text-slate-900" : "text-slate-400")}>
                                    {i === 0 ? 'Plan' : i === 1 ? 'Negoc' : 'Fabr'}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Capacity Block */}
                <div className="md:col-span-1 md:row-span-1 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Ocupação Média
                    </h4>
                    <div>
                        <div className="text-4xl font-mono font-bold text-rose-500 tracking-tighter mb-2">122%</div>
                        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div className="bg-rose-500 w-full h-full"></div>
                        </div>
                    </div>
                </div>

                {/* Volume Block */}
                <div className="md:col-span-1 md:row-span-1 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Volume Total
                    </h4>
                    <div>
                        <div className="text-3xl font-mono font-bold text-slate-800 tracking-tighter">159.09</div>
                        <div className="text-xs text-slate-400 font-bold mt-1">m³ (CUBIC METERS)</div>
                    </div>
                </div>

                {/* Products Block */}
                <div className="md:col-span-4 md:row-span-1 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-4">
                        Principais SKUs (Visão Geral)
                    </h4>
                    <div className="flex gap-4">
                        <div className="flex-1 bg-slate-50 border border-slate-100 rounded-xl p-4 flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-700">Air Fryer 12L</span>
                            <span className="text-xs font-mono font-bold text-slate-500">17.9 m³</span>
                        </div>
                        <div className="flex-1 bg-slate-50 border border-slate-100 rounded-xl p-4 flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-700">Air Fryer 2.5L</span>
                            <span className="text-xs font-mono font-bold text-slate-500">47.1 m³</span>
                        </div>
                        <div className="flex-1 bg-slate-50 border border-slate-100 rounded-xl p-4 flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-700">Air Fryer 8L</span>
                            <span className="text-xs font-mono font-bold text-slate-500">94.1 m³</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
