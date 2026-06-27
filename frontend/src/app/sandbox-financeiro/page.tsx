'use client';

import React, { useState } from 'react';
import { CreditCard, DollarSign, Receipt, ArrowRight, Activity, Box, CheckCircle2, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';

// Mock Data from the screenshot
const metrics = {
    payment1: { value: 18889.20, pct: 100, label: '% da PI' },
    payment2: { value: 44074.80, pct: 0, label: '% da PI + Mold' },
    nationalization: { value: 196072.33, label: 'Diferença entre Custo Real e Pagamentos' },
    totalCif: 529781.53
};

const tableData = [
    { id: '1', container: 'Lote 1 - Setembro', pi: 8089.20, mold: 18874.80, pg1: 8089.20, pg2: 18874.80, realCost: 224894.90, nac: 81985.70 },
    { id: '2', container: 'Importação S&OP - Setembro/2026-CTN-02', pi: 10800.00, mold: 25200.00, pg1: 10800.00, pg2: 25200.00, realCost: 304886.63, nac: 114086.63 },
];

const fmtUsd = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);
const fmtBrl = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

export default function SandboxFinanceiro() {
    const [activeVariant, setActiveVariant] = useState(1);

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] font-sans selection:bg-white/20 pb-20">
            {/* Vercel-like Header / Navigation */}
            <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#000000]/80 backdrop-blur-md px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center border border-white/20">
                        <DollarSign className="w-4 h-4 text-white" />
                    </div>
                    <div>
                        <h1 className="text-sm font-medium">Financeiro da Operação</h1>
                        <p className="text-[11px] text-white/40 uppercase tracking-widest mt-0.5">Sandbox Visual (Vercel Style)</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map(v => (
                        <button
                            key={v}
                            onClick={() => setActiveVariant(v)}
                            className={cn(
                                "border px-4 py-1.5 rounded-lg text-sm transition-all duration-300",
                                activeVariant === v 
                                    ? "bg-white text-black border-white" 
                                    : "border-white/10 bg-white/5 text-white/50 hover:bg-white/10 hover:text-white"
                            )}
                        >
                            Var {v}
                        </button>
                    ))}
                </div>
            </header>

            <main className="max-w-6xl mx-auto mt-12 px-6 animate-in fade-in duration-700">
                {activeVariant === 1 && <Variant1_ClassicCards />}
                {activeVariant === 2 && <Variant2_DenseStrip />}
                {activeVariant === 3 && <Variant3_BentoGrid />}
                {activeVariant === 4 && <Variant4_TimelineFlow />}
                {activeVariant === 5 && <Variant5_HeroMetric />}
            </main>
        </div>
    );
}

/** 
 * VARIANT 1: Classic Vercel Cards + Table
 * Clean, separated cards with glows and a standard table.
 */
function Variant1_ClassicCards() {
    return (
        <div className="space-y-8 relative">
            <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none" />
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <CardV1 title="Primeiro Pagamento" value={fmtUsd(metrics.payment1.value)} subtitle={`${metrics.payment1.pct}% da PI`} highlight="text-[#0070f3]" icon={CreditCard} />
                <CardV1 title="Segundo Pagamento" value={fmtUsd(metrics.payment2.value)} subtitle={`${metrics.payment2.pct}% da PI + Mold`} highlight="text-[#f5a623]" icon={Receipt} />
                <CardV1 title="Nacionalização" value={fmtBrl(metrics.nationalization.value)} subtitle="Real TTL Import Cost - Pagamentos" highlight="text-[#4ade80]" icon={Activity} />
            </div>

            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl">
                <div className="px-6 py-5 border-b border-white/[0.08] bg-[#000]">
                    <h3 className="text-white/80 text-sm font-medium">Resumo por Contêiner</h3>
                </div>
                <TableV1 />
            </div>
        </div>
    );
}

function CardV1({ title, value, subtitle, highlight, icon: Icon }: any) {
    return (
        <div className="relative border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-6 shadow-xl overflow-hidden group hover:border-white/20 transition-all duration-300">
            <div className="flex justify-between items-start mb-6">
                <h3 className="text-white/60 text-sm font-medium">{title}</h3>
                <Icon className="w-4 h-4 text-white/20 group-hover:text-white/60 transition-colors" />
            </div>
            <div className={cn("text-3xl font-mono tracking-tight", highlight)}>{value}</div>
            <div className="mt-4 flex items-center justify-between text-xs text-white/40">
                <span>{subtitle}</span>
                <span className="font-mono bg-white/5 px-2 py-1 rounded">--/--/----</span>
            </div>
        </div>
    );
}

/**
 * VARIANT 2: Dense Strip + Minimal Table
 * High information density, metrics combined into a single horizontal strip.
 */
function Variant2_DenseStrip() {
    const [pct1, setPct1] = useState(100);
    const [pct2, setPct2] = useState(0);

    return (
        <div className="space-y-6">
            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-white/[0.08]">
                <StripMetric 
                    title="Primeiro Pagamento" 
                    value={fmtUsd(metrics.payment1.value)} 
                    color="text-[#0070f3]"
                    pct={pct1}
                    setPct={setPct1}
                    label="da PI"
                />
                <StripMetric 
                    title="Segundo Pagamento" 
                    value={fmtUsd(metrics.payment2.value)} 
                    color="text-[#f5a623]"
                    pct={pct2}
                    setPct={setPct2}
                    label="da PI + Mold"
                />
                <StripMetric 
                    title="Nacionalização" 
                    value={fmtBrl(metrics.nationalization.value)} 
                    sub="Diferença Real/Pgto" 
                    color="text-[#4ade80]" 
                />
            </div>

            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-1">
                <TableV1 condensed />
            </div>
        </div>
    );
}

function StripMetric({ title, value, sub, color, pct, setPct, label }: any) {
    return (
        <div className="flex-1 p-6 hover:bg-white/[0.02] transition-colors group flex flex-col justify-between">
            <div>
                <div className="text-white/40 text-[10px] uppercase tracking-wider mb-2">{title}</div>
                <div className={cn("text-2xl font-mono", color)}>{value}</div>
            {sub ? (
                <div className="text-white/30 text-xs mt-1 h-[26px] flex items-center">{sub}</div>
            ) : (
                <div className="flex items-center gap-2 mt-1">
                    <div className="relative flex items-center">
                        <input
                            type="number"
                            value={pct}
                            onChange={(e) => setPct(Number(e.target.value))}
                            className="w-16 bg-white/5 hover:bg-white/10 focus:bg-white/10 transition-colors rounded-md py-1 px-2 pr-5 text-white/80 text-xs font-mono outline-none border border-white/5 focus:border-white/20"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-white/40 text-[10px]">%</span>
                    </div>
                    <span className="text-white/30 text-xs">{label}</span>
                </div>
            )}
            </div>

            <div className="mt-6 pt-4 border-t border-white/5">
                <div className="text-white/30 text-[10px] mb-2">Data Prevista</div>
                <button className="bg-white/5 hover:bg-white/10 transition-colors rounded-md px-4 py-1.5 flex items-center justify-center border border-white/5 focus:outline-none focus:border-white/20">
                    <span className="text-white/40 text-xs font-mono tracking-[0.2em]">--/--/----</span>
                </button>
            </div>
        </div>
    );
}

/**
 * VARIANT 3: Bento Grid
 * Asymmetrical layout emphasizing the final nationalization cost.
 */
function Variant3_BentoGrid() {
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Hero Card */}
                <div className="md:col-span-2 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-8 shadow-xl relative overflow-hidden group hover:border-white/20 transition-colors">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-[#4ade80]/10 blur-[80px] rounded-full pointer-events-none" />
                    <h3 className="text-white/50 text-sm font-medium mb-8">Custo de Nacionalização</h3>
                    <div className="text-5xl font-mono tracking-tighter text-[#4ade80] mb-4">{fmtBrl(metrics.nationalization.value)}</div>
                    <p className="text-white/40 text-sm max-w-sm">Este valor representa a diferença final entre o custo real total (Real TTL Import Cost) e os pagamentos efetuados no exterior.</p>
                </div>
                
                {/* Secondary Cards */}
                <div className="flex flex-col gap-4">
                    <div className="flex-1 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-6 flex flex-col justify-between hover:border-white/20 transition-colors">
                        <div className="text-white/40 text-[10px] uppercase tracking-wider">1º Pagamento</div>
                        <div className="text-2xl font-mono text-[#0070f3]">{fmtUsd(metrics.payment1.value)}</div>
                    </div>
                    <div className="flex-1 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-6 flex flex-col justify-between hover:border-white/20 transition-colors">
                        <div className="text-white/40 text-[10px] uppercase tracking-wider">2º Pagamento</div>
                        <div className="text-2xl font-mono text-[#f5a623]">{fmtUsd(metrics.payment2.value)}</div>
                    </div>
                </div>
            </div>

            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden">
                <TableV1 />
            </div>
        </div>
    );
}

/**
 * VARIANT 4: Timeline / Process Flow
 * Visualizes the payments as steps in a chronological process.
 */
function Variant4_TimelineFlow() {
    return (
        <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-8">
            <h3 className="text-white/80 text-sm font-medium mb-12">Fluxo Financeiro da Operação</h3>
            
            <div className="flex flex-col md:flex-row items-center justify-between mb-16 relative">
                {/* Connecting Line */}
                <div className="hidden md:block absolute top-1/2 left-10 right-10 h-[1px] bg-white/[0.08] -translate-y-1/2 z-0" />
                
                {/* Step 1 */}
                <TimelineStep 
                    title="1º Pagamento" 
                    value={fmtUsd(metrics.payment1.value)} 
                    sub="PI 100%" 
                    color="text-[#0070f3]" 
                    bg="bg-[#0070f3]"
                    active 
                />
                
                {/* Step 2 */}
                <TimelineStep 
                    title="2º Pagamento" 
                    value={fmtUsd(metrics.payment2.value)} 
                    sub="Moldes" 
                    color="text-[#f5a623]" 
                    bg="bg-[#f5a623]"
                    active={false} 
                />
                
                {/* Step 3 */}
                <TimelineStep 
                    title="Nacionalização" 
                    value={fmtBrl(metrics.nationalization.value)} 
                    sub="Tributos/Despacho" 
                    color="text-[#4ade80]" 
                    bg="bg-[#4ade80]"
                    active={false} 
                    isLast
                />
            </div>

            <div className="mt-8 border-t border-white/[0.08] pt-8">
                <TableV1 condensed />
            </div>
        </div>
    );
}

function TimelineStep({ title, value, sub, color, bg, active, isLast }: any) {
    return (
        <div className="flex flex-col items-center relative z-10 bg-[#0a0a0a] px-4">
            <div className="text-white/40 text-[10px] uppercase tracking-wider mb-4">{title}</div>
            <div className={cn("w-4 h-4 rounded-full border-4 border-[#0a0a0a] mb-4 shadow-[0_0_15px_rgba(255,255,255,0.1)]", bg, active ? "opacity-100" : "opacity-50")} />
            <div className={cn("text-xl font-mono font-medium mb-1", color)}>{value}</div>
            <div className="text-white/30 text-[11px]">{sub}</div>
        </div>
    );
}

/**
 * VARIANT 5: Focused Hero Metric
 * Minimalist text-heavy approach, focusing purely on data clarity without boxes.
 */
function Variant5_HeroMetric() {
    return (
        <div className="py-8">
            <div className="mb-16">
                <div className="text-white/40 text-[10px] uppercase tracking-widest mb-4">Custo Total Projetado (CIF)</div>
                <div className="text-6xl font-mono tracking-tighter text-white mb-8">{fmtBrl(metrics.totalCif)}</div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-x-12 gap-y-6 max-w-3xl">
                    <div className="border-l border-white/10 pl-4">
                        <div className="text-white/40 text-xs mb-1">1º Pagamento Exterior</div>
                        <div className="text-lg font-mono text-white/90">{fmtUsd(metrics.payment1.value)}</div>
                    </div>
                    <div className="border-l border-[#f5a623]/30 pl-4">
                        <div className="text-white/40 text-xs mb-1">2º Pagamento Exterior</div>
                        <div className="text-lg font-mono text-[#f5a623]">{fmtUsd(metrics.payment2.value)}</div>
                    </div>
                    <div className="border-l border-[#4ade80]/30 pl-4">
                        <div className="text-white/40 text-xs mb-1">Nacionalização (Estimada)</div>
                        <div className="text-lg font-mono text-[#4ade80]">{fmtBrl(metrics.nationalization.value)}</div>
                    </div>
                </div>
            </div>

            <div className="border border-white/[0.08] rounded-xl bg-[#050505] overflow-hidden">
                <TableV1 />
            </div>
        </div>
    );
}

// -----------------------------------------------------------------------------
// Base Components
// -----------------------------------------------------------------------------

function TableV1({ condensed = false }: { condensed?: boolean }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="bg-[#050505] border-b border-white/[0.08]">
                        <th className="px-6 py-4 text-white/40 text-[10px] uppercase tracking-wider font-medium">Contêiner</th>
                        <th className="px-6 py-4 text-white/40 text-[10px] uppercase tracking-wider font-medium text-right">PI</th>
                        <th className="px-6 py-4 text-white/40 text-[10px] uppercase tracking-wider font-medium text-right">Mold</th>
                        <th className="px-6 py-4 text-white/40 text-[10px] uppercase tracking-wider font-medium text-right">1º Pgto</th>
                        <th className="px-6 py-4 text-white/40 text-[10px] uppercase tracking-wider font-medium text-right">2º Pgto</th>
                        <th className="px-6 py-4 text-white/40 text-[10px] uppercase tracking-wider font-medium text-right">Real TTL Cost</th>
                        <th className="px-6 py-4 text-white/40 text-[10px] uppercase tracking-wider font-medium text-right">Nacionalização</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                    {tableData.map((row) => (
                        <tr key={row.id} className="group hover:bg-white/[0.02] transition-colors">
                            <td className={cn("px-6 font-medium text-white/80 text-xs", condensed ? "py-3" : "py-4")}>
                                <div className="flex items-center gap-2">
                                    <Box className="w-3 h-3 text-white/20" />
                                    {row.container}
                                </div>
                            </td>
                            <td className={cn("px-6 text-right font-mono text-white/60 text-xs tabular-nums", condensed ? "py-3" : "py-4")}>{fmtUsd(row.pi)}</td>
                            <td className={cn("px-6 text-right font-mono text-white/60 text-xs tabular-nums", condensed ? "py-3" : "py-4")}>{fmtUsd(row.mold)}</td>
                            <td className={cn("px-6 text-right font-mono text-[#0070f3] text-xs tabular-nums font-medium", condensed ? "py-3" : "py-4")}>{fmtUsd(row.pg1)}</td>
                            <td className={cn("px-6 text-right font-mono text-[#f5a623] text-xs tabular-nums font-medium", condensed ? "py-3" : "py-4")}>{fmtUsd(row.pg2)}</td>
                            <td className={cn("px-6 text-right font-mono text-white/80 text-xs tabular-nums", condensed ? "py-3" : "py-4")}>{fmtBrl(row.realCost)}</td>
                            <td className={cn("px-6 text-right font-mono text-[#4ade80] text-xs tabular-nums font-medium", condensed ? "py-3" : "py-4")}>{fmtBrl(row.nac)}</td>
                        </tr>
                    ))}
                    {/* Totals Row */}
                    <tr className="bg-[#050505] border-t border-white/10">
                        <td className="px-6 py-4 font-bold text-white/90 text-xs">TOTAL</td>
                        <td className="px-6 py-4 text-right font-mono text-white/90 text-xs tabular-nums font-bold">{fmtUsd(18889.20)}</td>
                        <td className="px-6 py-4 text-right font-mono text-white/90 text-xs tabular-nums font-bold">{fmtUsd(44074.80)}</td>
                        <td className="px-6 py-4 text-right font-mono text-[#0070f3] text-xs tabular-nums font-bold">{fmtUsd(18889.20)}</td>
                        <td className="px-6 py-4 text-right font-mono text-[#f5a623] text-xs tabular-nums font-bold">{fmtUsd(44074.80)}</td>
                        <td className="px-6 py-4 text-right font-mono text-white/90 text-xs tabular-nums font-bold">{fmtBrl(529781.53)}</td>
                        <td className="px-6 py-4 text-right font-mono text-[#4ade80] text-xs tabular-nums font-bold">{fmtBrl(196072.33)}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    );
}
