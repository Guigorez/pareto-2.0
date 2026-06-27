"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { 
    ChevronDown, 
    Calendar, 
    Filter,
    Settings2
} from "lucide-react";

// ==========================================
// MOCK DATA PARA AS SUGESTÕES
// ==========================================
const months = ["Jan 2026", "Fev 2026", "Mar 2026"];

const dreData = [
    { id: "1", label: "Receita Operacional Bruta", type: "header", values: [150000, 165000, 180000] },
    { id: "2", label: "Deduções e Impostos", type: "deduction", indent: true, values: [-15000, -16500, -18000] },
    { id: "3", label: "Receita Operacional Líquida", type: "subtotal", values: [135000, 148500, 162000] },
    { id: "4", label: "Custos (CMV)", type: "deduction", values: [-60000, -65000, -70000] },
    { id: "5", label: "Margem Bruta", type: "subtotal", values: [75000, 83500, 92000] },
    { id: "6", label: "Despesas Operacionais", type: "deduction", values: [-30000, -32000, -35000] },
    { id: "7", label: "Folha de Pagamento", type: "expense", indent: true, values: [-20000, -20000, -22000] },
    { id: "8", label: "Marketing", type: "expense", indent: true, values: [-10000, -12000, -13000] },
    { id: "9", label: "EBITDA", type: "subtotal", values: [45000, 51500, 57000] },
    { id: "10", label: "Resultado Financeiro", type: "deduction", values: [-5000, -4500, -4000] },
    { id: "11", label: "Lucro Líquido", type: "total", values: [40000, 47000, 53000] },
];

const formatCurrency = (val: number) => 
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

// ==========================================
// COMPONENTES AUXILIARES
// ==========================================
function PageHeader() {
    return (
        <div className="mb-12 border-b border-white/10 pb-6">
            <h1 className="text-3xl font-bold tracking-tight text-[#ededed]">Sandbox: DRE (Visual Vercel)</h1>
            <p className="mt-2 text-white/50 text-sm">5 propostas de layout para o DRE, seguindo o design system "Clean, Elegante e Direto ao Ponto".</p>
        </div>
    );
}

function SectionWrapper({ title, description, children, number }: any) {
    return (
        <section className="mb-24 relative">
            <div className="absolute -left-10 top-0 text-white/10 font-mono text-6xl font-black select-none pointer-events-none">
                0{number}
            </div>
            <div className="mb-6 relative z-10">
                <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#0070f3] shadow-[0_0_10px_#0070f3]" />
                    {title}
                </h2>
                <p className="text-sm text-white/40 mt-1">{description}</p>
            </div>
            <div className="relative z-10">
                {children}
            </div>
        </section>
    );
}

// ==========================================
// OPÇÃO 1: O "LEDGER" CLÁSSICO VERCEL
// ==========================================
function Option1_ClassicLedger() {
    return (
        <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl relative">
            <div className="px-6 py-4 border-b border-white/[0.08] bg-[#000] flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="flex bg-white/5 p-1 rounded-lg border border-white/5">
                        <button className="px-3 py-1.5 text-xs font-medium rounded-md bg-white/10 text-white shadow-sm">Real</button>
                        <button className="px-3 py-1.5 text-xs font-medium rounded-md text-white/40 hover:text-white transition-colors">Previsto</button>
                    </div>
                    <div className="h-4 w-px bg-white/10" />
                    <button className="flex items-center gap-2 text-xs font-medium text-white/60 hover:text-white transition-colors border border-white/10 px-3 py-1.5 rounded-lg bg-white/5">
                        <Calendar className="w-3.5 h-3.5" /> Jan 2026 - Mar 2026 <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                </div>
                <div className="text-[10px] uppercase tracking-widest text-white/30 font-semibold">
                    Visão Comparativa
                </div>
            </div>

            <div className="overflow-x-auto">
                <div className="min-w-[800px]">
                    <div className="grid grid-cols-[1fr_repeat(3,150px)] px-6 py-3 border-b border-white/[0.08] bg-[#050505]">
                        <div className="text-xs font-medium text-white/40">Estrutura Contábil</div>
                        {months.map(m => (
                            <div key={m} className="text-right text-xs font-medium text-white/40">{m}</div>
                        ))}
                    </div>

                    <div className="py-2">
                        {dreData.map((row, idx) => (
                            <div 
                                key={idx} 
                                className={cn(
                                    "grid grid-cols-[1fr_repeat(3,150px)] px-6 py-2.5 items-center transition-colors group",
                                    row.type === "total" || row.type === "subtotal" ? "mt-2 border-t border-white/5" : "hover:bg-white/[0.02]",
                                    row.type === "total" ? "bg-[#050505] border-y border-white/10 py-4" : ""
                                )}
                            >
                                <div className={cn(
                                    "text-sm min-w-0",
                                    row.indent && "pl-6 text-white/50",
                                    (row.type === "total" || row.type === "subtotal" || row.type === "header") ? "text-[#ededed] font-medium" : "text-white/70"
                                )}>
                                    {row.label}
                                </div>
                                {row.values.map((v, i) => (
                                    <div key={i} className={cn(
                                        "text-right text-sm font-mono tabular-nums tracking-tight",
                                        v < 0 ? "text-red-400" : (row.type === "total" || row.type === "subtotal" ? "text-emerald-400" : "text-white/80"),
                                        row.type === "total" && "font-bold text-[15px]"
                                    )}>
                                        {formatCurrency(v)}
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ==========================================
// OPÇÃO 2: MATRIZ DE BLOCOS (EXECUTIVE)
// ==========================================
function Option2_MacroBlocks() {
    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <button className="border border-white/10 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/70 hover:text-white text-xs font-medium flex items-center gap-2">
                        <Filter className="w-3.5 h-3.5" /> Base: Real
                    </button>
                    <button className="border border-white/10 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/70 hover:text-white text-xs font-medium flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5" /> 1T 2026
                    </button>
                </div>
                <div className="text-[10px] text-white/40 uppercase tracking-widest">
                    Comparativo Trimestral
                </div>
            </div>

            <div className="grid gap-4">
                <div className="grid grid-cols-[1fr_repeat(3,140px)] px-6">
                    <div />
                    {months.map(m => (
                        <div key={m} className="text-right text-[10px] font-bold text-white/40 uppercase tracking-wider">{m}</div>
                    ))}
                </div>

                <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] overflow-hidden shadow-xl transition-all hover:border-white/20">
                    <div className="grid grid-cols-[1fr_repeat(3,140px)] items-center px-6 py-4 bg-[#050505] border-b border-white/[0.04]">
                        <div className="text-sm font-semibold text-[#ededed]">Receita Líquida</div>
                        {dreData[2].values.map((v, i) => (
                            <div key={i} className="text-right font-mono tabular-nums text-sm text-[#ededed] font-medium">{formatCurrency(v)}</div>
                        ))}
                    </div>
                </div>

                <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] overflow-hidden shadow-xl transition-all hover:border-white/20 p-2">
                    {dreData.slice(3, 8).map((row, idx) => (
                        <div key={idx} className="grid grid-cols-[1fr_repeat(3,140px)] items-center px-4 py-2 rounded-lg hover:bg-white/[0.03] transition-colors">
                            <div className={cn("text-xs", row.type === "subtotal" ? "text-emerald-400 font-medium" : "text-white/60")}>{row.label}</div>
                            {row.values.map((v, i) => (
                                <div key={i} className={cn("text-right font-mono tabular-nums text-xs", v < 0 ? "text-red-400" : (row.type === "subtotal" ? "text-emerald-400" : "text-white/70"))}>
                                    {formatCurrency(v)}
                                </div>
                            ))}
                        </div>
                    ))}
                </div>

                <div className="border border-white/[0.08] rounded-xl bg-[#000] overflow-hidden shadow-[0_0_30px_rgba(0,112,243,0.05)] relative">
                    <div className="absolute top-0 right-0 w-[300px] h-[300px] bg-emerald-500/5 blur-[80px] pointer-events-none" />
                    <div className="grid grid-cols-[1fr_repeat(3,140px)] items-center px-6 py-5 relative z-10">
                        <div className="text-sm font-bold text-[#ededed]">Lucro Líquido</div>
                        {dreData[10].values.map((v, i) => (
                            <div key={i} className="text-right font-mono tabular-nums text-lg font-bold text-emerald-400">
                                {formatCurrency(v)}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ==========================================
// OPÇÃO 3: BENTO DRE
// ==========================================
function Option3_Bento() {
    return (
        <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-1.5 shadow-2xl flex flex-col gap-1.5">
            <div className="flex flex-col md:flex-row gap-1.5 h-auto md:h-24">
                <div className="bg-[#000] border border-white/[0.05] rounded-xl p-4 flex-1 flex flex-col justify-between">
                    <div className="text-[10px] text-white/40 uppercase tracking-widest font-semibold flex items-center justify-between mb-4 md:mb-0">
                        Filtros
                        <Settings2 className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex gap-2">
                        <button className="flex items-center gap-2 text-xs text-white/70 bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-md border border-white/[0.05] transition-colors">
                            Jan-Mar 2026 <ChevronDown className="w-3 h-3 text-white/40" />
                        </button>
                        <button className="flex items-center gap-2 text-xs text-white/70 bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-md border border-white/[0.05] transition-colors">
                            Realizado <ChevronDown className="w-3 h-3 text-white/40" />
                        </button>
                    </div>
                </div>
                <div className="bg-[#000] border border-white/[0.05] rounded-xl p-4 md:w-48 flex flex-col justify-between">
                    <div className="text-[10px] text-white/40 uppercase tracking-widest mb-2 md:mb-0">Receita Acumulada</div>
                    <div className="font-mono text-xl font-bold text-white tabular-nums tracking-tight">R$ 495.000</div>
                </div>
                <div className="bg-[#000] border border-white/[0.05] rounded-xl p-4 md:w-48 flex flex-col justify-between relative overflow-hidden">
                    <div className="absolute inset-0 bg-emerald-500/[0.02] pointer-events-none" />
                    <div className="text-[10px] text-emerald-500/70 uppercase tracking-widest relative z-10 mb-2 md:mb-0">Margem Final</div>
                    <div className="font-mono text-xl font-bold text-emerald-400 tabular-nums tracking-tight relative z-10">28.2%</div>
                </div>
            </div>

            <div className="bg-[#050505] border border-white/[0.05] rounded-xl p-4 md:p-6 overflow-x-auto">
                <div className="min-w-[600px]">
                    <div className="grid grid-cols-[1fr_repeat(3,100px)] gap-4 text-[10px] uppercase tracking-widest text-white/30 border-b border-white/5 pb-3 mb-3">
                        <div>Desdobramento Contábil</div>
                        {months.map(m => <div key={m} className="text-right">{m}</div>)}
                    </div>
                    <div className="space-y-1">
                        {dreData.map((row, idx) => (
                            <div key={idx} className={cn(
                                "grid grid-cols-[1fr_repeat(3,100px)] gap-4 items-center text-xs px-2 py-1.5 rounded-lg hover:bg-white/[0.03]",
                                row.type === "total" && "bg-white/[0.02] mt-2 border-t border-white/10 pt-2"
                            )}>
                                <div className={cn(row.type === "total" ? "text-white font-semibold" : "text-white/60", row.indent && "pl-4")}>
                                    {row.label}
                                </div>
                                {row.values.map((v, i) => (
                                    <div key={i} className={cn(
                                        "text-right font-mono tabular-nums tracking-tight",
                                        v < 0 ? "text-red-400/80" : (row.type === "total" ? "text-emerald-400 font-bold" : "text-white/80")
                                    )}>
                                        {formatCurrency(v)}
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ==========================================
// OPÇÃO 4: DENSE FINANCIAL MATRIX
// ==========================================
function Option4_AnalystMatrix() {
    return (
        <div className="border border-white/10 bg-[#000] p-4 flex flex-col gap-4 overflow-x-auto rounded-xl">
            <div className="flex items-center justify-between text-[11px] font-mono text-white/50 uppercase tracking-widest min-w-[600px]">
                <span>// PARETO_DRE_ANALYSIS</span>
                <span className="flex items-center gap-4">
                    <span className="text-white">BASE: REAL</span>
                    <span>PERIODO: 1T-2026</span>
                </span>
            </div>

            <table className="w-full min-w-[600px] text-left text-sm font-mono border-collapse">
                <thead>
                    <tr className="border-b border-white/20 text-white/40 text-[10px] uppercase tracking-wider">
                        <th className="py-2 font-normal w-1/3">Estrutura</th>
                        {months.map(m => (
                            <th key={m} className="py-2 text-right font-normal">{m}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="text-[11px]">
                    {dreData.map((row, idx) => (
                        <tr key={idx} className={cn(
                            "border-b border-white/[0.05] hover:bg-white/[0.03]",
                            row.type === "total" || row.type === "subtotal" ? "border-white/20 bg-white/[0.02]" : ""
                        )}>
                            <td className={cn(
                                "py-2 text-white/70",
                                row.indent ? "pl-6" : "",
                                (row.type === "total" || row.type === "subtotal") ? "text-white font-bold" : ""
                            )}>
                                {row.label}
                            </td>
                            {row.values.map((v, i) => (
                                <td key={i} className={cn(
                                    "py-2 text-right tabular-nums",
                                    v < 0 ? "text-red-400" : (row.type === "total" ? "text-emerald-400 font-bold text-xs" : "text-white")
                                )}>
                                    {formatCurrency(v)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

// ==========================================
// OPÇÃO 5: GHOST CARDS
// ==========================================
function Option5_GhostCards() {
    return (
        <div className="relative">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[300px] bg-white/[0.02] rounded-[100%] blur-[120px] pointer-events-none" />
            
            <div className="relative z-10 flex flex-col gap-10">
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div className="flex gap-1 bg-[#050505] p-1 rounded-lg border border-white/[0.05]">
                        <button className="px-4 py-1.5 rounded text-xs font-semibold bg-white text-black">Acumulado</button>
                        <button className="px-4 py-1.5 rounded text-xs font-medium text-white/40 hover:text-white transition-colors">Meses</button>
                    </div>
                    <div className="flex gap-4 items-center">
                        <span className="text-xs text-white/40">Filtro:</span>
                        <span className="text-xs text-white border-b border-white/20 pb-0.5 font-medium cursor-pointer hover:border-white transition-colors flex items-center gap-2">
                            Janeiro - Março 2026 (Base Real) <ChevronDown className="w-3 h-3" />
                        </span>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <div className="min-w-[600px]">
                        <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr] gap-0 border-y border-white/[0.08] py-2">
                            <div className="text-[10px] uppercase tracking-widest text-white/30 font-semibold px-2">Discriminação</div>
                            {months.map(m => (
                                <div key={m} className="text-[10px] uppercase tracking-widest text-white/30 font-semibold text-right px-2">{m}</div>
                            ))}
                        </div>

                        <div className="flex flex-col gap-1 mt-2">
                            {dreData.map((row, idx) => {
                                const isHighlight = row.type === "total" || row.type === "subtotal";
                                return (
                                    <div key={idx} className={cn(
                                        "grid grid-cols-[1.5fr_1fr_1fr_1fr] gap-0 px-2 py-3 rounded-md transition-all hover:bg-[#0a0a0a]",
                                        isHighlight ? "bg-[#050505] border border-white/[0.05]" : "border border-transparent"
                                    )}>
                                        <div className={cn("text-sm min-w-0 flex items-center gap-2", row.indent && "pl-8")}>
                                            {!isHighlight && !row.indent && <div className="w-1 h-1 rounded-full bg-white/20" />}
                                            <span className={isHighlight ? "text-white font-medium" : "text-white/60"}>{row.label}</span>
                                        </div>
                                        {row.values.map((v, i) => (
                                            <div key={i} className={cn(
                                                "text-right text-sm font-mono tabular-nums tracking-tight",
                                                v < 0 ? "text-red-400" : (isHighlight ? "text-emerald-400 font-bold" : "text-white/80")
                                            )}>
                                                {formatCurrency(v)}
                                            </div>
                                        ))}
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ==========================================
// PÁGINA PRINCIPAL
// ==========================================
export default function SandboxDREPage() {
    const [activeTab, setActiveTab] = useState(1);

    const tabs = [
        { id: 1, title: "Classic Ledger", desc: "Card sólido com cabeçalho demarcado. Divisores sutis e contraste moderado.", component: <Option1_ClassicLedger /> },
        { id: 2, title: "Macro Blocks", desc: "Separação da DRE em blocos físicos distintos. Foco nos KPIs macro.", component: <Option2_MacroBlocks /> },
        { id: 3, title: "Bento Grid", desc: "Layout ultra denso acoplando KPIs numéricos grandes com a tabela detalhada.", component: <Option3_Bento /> },
        { id: 4, title: "Analyst Matrix", desc: "Estilo terminal raw. Sem bordas arredondadas internas e grids visíveis.", component: <Option4_AnalystMatrix /> },
        { id: 5, title: "Ghost Cards", desc: "O ápice do minimalismo. Sem cards envolventes, iluminação radial de fundo.", component: <Option5_GhostCards /> }
    ];

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] font-sans selection:bg-[#0070f3]/30 pb-32">
            <div className="max-w-6xl mx-auto p-6 md:p-12">
                <PageHeader />

                {/* TABS NAVIGATION */}
                <div className="flex flex-wrap items-center gap-3 mb-12 border-b border-white/[0.08] pb-6">
                    {tabs.map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={cn(
                                "px-5 py-2.5 rounded-full text-sm font-semibold transition-all duration-300 flex items-center gap-2 border",
                                activeTab === tab.id 
                                    ? "bg-white text-black border-transparent shadow-[0_0_20px_rgba(255,255,255,0.2)] scale-105" 
                                    : "bg-[#0a0a0a] text-white/50 border-white/[0.08] hover:text-white hover:bg-white/5 hover:border-white/20"
                            )}
                        >
                            <span className={cn(
                                "w-5 h-5 rounded-full flex items-center justify-center text-[10px]",
                                activeTab === tab.id ? "bg-black text-white" : "bg-white/10 text-white/50"
                            )}>
                                {tab.id}
                            </span>
                            {tab.title}
                        </button>
                    ))}
                </div>

                {/* ACTIVE CONTENT */}
                <div className="relative min-h-[600px]">
                    {tabs.map(tab => (
                        <div 
                            key={tab.id} 
                            className={cn(
                                "transition-all duration-500 absolute inset-0",
                                activeTab === tab.id 
                                    ? "opacity-100 translate-y-0 pointer-events-auto" 
                                    : "opacity-0 translate-y-4 pointer-events-none"
                            )}
                        >
                            <SectionWrapper 
                                number={tab.id} 
                                title={tab.title} 
                                description={tab.desc}
                            >
                                {tab.component}
                            </SectionWrapper>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
