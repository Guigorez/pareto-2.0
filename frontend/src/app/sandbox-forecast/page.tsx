"use client";

import React, { useState } from "react";
import { Table2, Calculator, Search, Activity, Sparkles, LayoutPanelLeft, Code2, Cpu, ChevronDown } from "lucide-react";

export default function SandboxForecastPage() {
  return (
    <div className="min-h-screen bg-[#000000] text-[#ededed] p-12 font-sans selection:bg-white/20">
      
      <div className="fixed top-[-20%] left-[-10%] w-[800px] h-[800px] bg-white/[0.03] rounded-full blur-[120px] pointer-events-none" />
      
      <div className="max-w-6xl mx-auto relative z-10 space-y-32 pb-32">
        
        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-r from-white to-white/50 bg-clip-text text-transparent">
            Forecast Simulator: UI/UX drastically different
          </h1>
          <p className="text-white/50 font-mono text-sm max-w-2xl">
            5 abordagens de layout completamente diferentes para navegar entre as visões do Forecast.
          </p>
        </div>

        {/* Suggestion 1: Horizontal Classic (Vercel) */}
        <Suggestion1 />

        {/* Suggestion 2: Vertical Sidebar Dashboard */}
        <Suggestion2 />

        {/* Suggestion 3: Big Metric Cards (Top) */}
        <Suggestion3 />

        {/* Suggestion 4: Floating Glass Dock (Bottom) */}
        <Suggestion4 />

        {/* Suggestion 5: Command Select (Minimal) */}
        <Suggestion5 />

      </div>
    </div>
  );
}

// -------------------------------------------------------------
// S1: Horizontal Classic (Vercel Padrão)
// -------------------------------------------------------------
function Suggestion1() {
  const [active, setActive] = useState("cashflow");
  
  return (
    <div className="space-y-6">
      <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest border-l-2 border-indigo-500 pl-3">1. Horizontal Classic (Abas Vercel Padrão)</h2>
      <p className="text-white/50 text-xs mb-4">O layout tradicional que estávamos usando. Seguro e reconhecível.</p>
      
      <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl p-8">
        <div className="flex items-center border-b border-white/[0.08] mb-8">
          {[
            { id: "cashflow", label: "Fluxo de Caixa", icon: Table2 },
            { id: "dre", label: "DRE Mensal", icon: Calculator },
            { id: "details", label: "Detalhamento S&OP", icon: Search },
          ].map((tab) => {
            const isActive = active === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActive(tab.id)}
                className={`relative px-6 py-4 flex items-center gap-2 text-sm transition-colors group ${isActive ? "text-white" : "text-white/40 hover:text-white/80"}`}
              >
                <tab.icon className={`w-4 h-4 ${isActive ? "text-white" : "text-white/40 group-hover:text-white/80"}`} />
                <span className={isActive ? "font-medium" : ""}>{tab.label}</span>
                {isActive && <div className="absolute bottom-[-1px] left-0 w-full h-[2px] bg-white" />}
              </button>
            );
          })}
        </div>
        <MockContent activeTab={active} />
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// S2: Vertical Sidebar Dashboard
// -------------------------------------------------------------
function Suggestion2() {
  const [active, setActive] = useState("dre");
  
  return (
    <div className="space-y-6">
      <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest border-l-2 border-emerald-500 pl-3">2. Vertical Sidebar Dashboard</h2>
      <p className="text-white/50 text-xs mb-4">Menu lateral. Libera a largura da tela para tabelas complexas (ótimo para fluxo de caixa com muitas semanas).</p>
      
      <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl flex min-h-[500px]">
        {/* Sidebar */}
        <div className="w-64 border-r border-white/[0.08] bg-[#050505] p-6 flex flex-col gap-2">
          <h3 className="text-white/40 text-xs font-mono uppercase tracking-widest mb-4">Visões</h3>
          {[
            { id: "cashflow", label: "Fluxo de Caixa", icon: Table2, desc: "Visão Semanal" },
            { id: "dre", label: "DRE Mensal", icon: Calculator, desc: "Competência" },
            { id: "details", label: "S&OP Detalhes", icon: Search, desc: "Importações" },
          ].map((tab) => {
            const isActive = active === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActive(tab.id)}
                className={`flex flex-col items-start gap-1 p-4 rounded-xl text-left transition-all border ${
                  isActive 
                    ? "bg-white/[0.05] border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]" 
                    : "bg-transparent border-transparent hover:bg-white/[0.02]"
                }`}
              >
                <div className={`flex items-center gap-2 ${isActive ? "text-white" : "text-white/60"}`}>
                  <tab.icon className="w-4 h-4" />
                  <span className="font-medium text-sm">{tab.label}</span>
                </div>
                <span className="text-white/30 text-xs pl-6">{tab.desc}</span>
              </button>
            );
          })}
        </div>
        
        {/* Content */}
        <div className="flex-1 p-8 overflow-x-auto">
          <MockContent activeTab={active} />
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// S3: Big Metric Cards (Navegação Visual)
// -------------------------------------------------------------
function Suggestion3() {
  const [active, setActive] = useState("cashflow");
  
  return (
    <div className="space-y-6">
      <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest border-l-2 border-orange-500 pl-3">3. Big Metric Cards</h2>
      <p className="text-white/50 text-xs mb-4">As abas são substituídas por cartões gigantes que já exibem um resumo da tela antes mesmo de você clicar.</p>
      
      <div className="p-8 border border-white/[0.08] rounded-2xl bg-[#0a0a0a]">
        <div className="grid grid-cols-3 gap-6 mb-8">
          {[
            { id: "cashflow", label: "Fluxo de Caixa", val: "R$ 64.180", sub: "Saldo Final", icon: Table2, color: "text-[#f5a623]", bg: "bg-[#f5a623]" },
            { id: "dre", label: "DRE Mensal", val: "R$ 55.000", sub: "Lucro Real", icon: Calculator, color: "text-[#4ade80]", bg: "bg-[#4ade80]" },
            { id: "details", label: "Detalhamento", val: "3", sub: "Operações Ativas", icon: Search, color: "text-indigo-400", bg: "bg-indigo-400" },
          ].map((tab) => {
            const isActive = active === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActive(tab.id)}
                className={`relative p-6 rounded-2xl border text-left transition-all overflow-hidden ${
                  isActive 
                    ? "border-white/20 bg-[#111] shadow-lg shadow-black/50 scale-105 z-10" 
                    : "border-white/5 bg-[#050505] hover:bg-[#0a0a0a] hover:border-white/10"
                }`}
              >
                {isActive && <div className={`absolute top-0 left-0 w-full h-1 ${tab.bg}`} />}
                <div className="flex justify-between items-start mb-4">
                  <div className={`p-2 rounded-lg ${isActive ? "bg-white/10" : "bg-white/5"}`}>
                    <tab.icon className={`w-5 h-5 ${isActive ? "text-white" : "text-white/40"}`} />
                  </div>
                  <span className={`text-xs font-mono uppercase tracking-widest ${isActive ? "text-white/80" : "text-white/30"}`}>{tab.label}</span>
                </div>
                <div>
                  <h3 className={`text-2xl font-bold font-mono tracking-tight mb-1 ${isActive ? tab.color : "text-white/60"}`}>{tab.val}</h3>
                  <p className="text-white/40 text-xs">{tab.sub}</p>
                </div>
              </button>
            );
          })}
        </div>

        <MockContent activeTab={active} />
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// S4: Floating Glass Dock (iOS/macOS style)
// -------------------------------------------------------------
function Suggestion4() {
  const [active, setActive] = useState("details");
  
  return (
    <div className="space-y-6">
      <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest border-l-2 border-pink-500 pl-3">4. Floating Glass Dock</h2>
      <p className="text-white/50 text-xs mb-4">Foco 100% na tabela. A navegação flutua como um 'Dock' na base do painel (inspirado na ilha dinâmica da Apple).</p>
      
      <div className="relative border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl h-[600px] flex flex-col">
        <div className="flex-1 p-8 overflow-y-auto pb-32">
          <h3 className="text-2xl font-bold text-white mb-6">
            {active === "cashflow" ? "Fluxo de Caixa (Tesouraria)" : active === "dre" ? "Demonstrativo de Resultados (DRE)" : "Detalhamento S&OP (Containers)"}
          </h3>
          <MockContent activeTab={active} />
        </div>

        {/* Floating Dock */}
        <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 flex items-center p-2 bg-black/60 backdrop-blur-xl border border-white/10 rounded-full shadow-[0_10px_40px_rgba(0,0,0,0.5)]">
          {[
            { id: "cashflow", label: "Caixa", icon: Table2 },
            { id: "dre", label: "DRE", icon: Calculator },
            { id: "details", label: "S&OP", icon: Search },
          ].map((tab) => {
            const isActive = active === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActive(tab.id)}
                className={`flex items-center gap-2 px-6 py-3 rounded-full text-sm font-medium transition-all ${
                  isActive 
                    ? "bg-white text-black shadow-md" 
                    : "text-white/50 hover:text-white hover:bg-white/10"
                }`}
              >
                <tab.icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// S5: Dropdown Command Select (Minimalist)
// -------------------------------------------------------------
function Suggestion5() {
  const [active, setActive] = useState("cashflow");
  const [isOpen, setIsOpen] = useState(false);
  
  const options = [
    { id: "cashflow", label: "Fluxo de Caixa Semanal" },
    { id: "dre", label: "DRE Mensal de Competência" },
    { id: "details", label: "Detalhamento de Importações S&OP" },
  ];
  
  const currentLabel = options.find(o => o.id === active)?.label;

  return (
    <div className="space-y-6">
      <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest border-l-2 border-blue-500 pl-3">5. Command Dropdown Select</h2>
      <p className="text-white/50 text-xs mb-4">Totalmente clean. Sem barra de abas. O próprio título da página é um dropdown para trocar de visão.</p>
      
      <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] shadow-xl p-8 min-h-[500px]">
        
        <div className="relative mb-12">
          <button 
            onClick={() => setIsOpen(!isOpen)}
            className="flex items-center gap-3 text-3xl font-bold text-white hover:text-white/80 transition-colors group"
          >
            <span>{currentLabel}</span>
            <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center border border-white/10 group-hover:bg-white/10">
              <ChevronDown className="w-4 h-4" />
            </div>
          </button>
          
          {isOpen && (
            <div className="absolute top-12 left-0 w-80 bg-[#111] border border-white/10 rounded-xl shadow-2xl p-2 z-50">
              {options.map(opt => (
                <button
                  key={opt.id}
                  onClick={() => { setActive(opt.id); setIsOpen(false); }}
                  className={`w-full text-left px-4 py-3 rounded-lg text-sm transition-colors ${active === opt.id ? "bg-white/10 text-white font-bold" : "text-white/60 hover:bg-white/5 hover:text-white"}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <MockContent activeTab={active} />
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// Mock Content Component (Shared)
// -------------------------------------------------------------
function MockContent({ activeTab }: { activeTab: string }) {
  const [expandedMonths, setExpandedMonths] = useState<Set<number>>(new Set());

  const toggleMonth = (mIdx: number) => {
    const next = new Set(expandedMonths);
    if (next.has(mIdx)) next.delete(mIdx);
    else next.add(mIdx);
    setExpandedMonths(next);
  };

  if (activeTab === "details") {
    return (
      <div className="border border-white/5 rounded-xl overflow-hidden bg-[#050505]">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between bg-black/40">
          <h3 className="text-white/80 font-medium text-sm">Pagamentos de Importação (Containers)</h3>
          <div className="px-3 py-1 bg-white/[0.03] border border-white/10 rounded-md text-[#f5a623] text-[10px] font-mono tracking-widest uppercase shadow-[0_0_10px_rgba(245,166,35,0.1)]">3 Operações</div>
        </div>
        
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-black/20 border-b border-white/5">
              <th className="py-3 px-6 font-medium text-white/40 w-1/3 text-xs uppercase tracking-wider">Nome da Operação</th>
              <th className="py-3 px-4 font-mono text-white/40 text-right text-xs">Jan</th>
              <th className="py-3 px-4 font-mono text-white/40 text-right text-xs">Fev</th>
              <th className="py-3 px-6 font-mono text-white/40 text-right text-xs">Mar</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-white/5 hover:bg-white/[0.02] transition-colors group">
              <td className="py-3 px-6 text-white/70 font-medium font-mono text-xs">CNTR 01 - MOLD</td>
              <td className="py-3 px-4 text-right font-mono tabular-nums text-white/50 group-hover:text-white/90">R$ 55.000</td>
              <td className="py-3 px-4 text-right font-mono tabular-nums text-white/30">-</td>
              <td className="py-3 px-6 text-right font-mono tabular-nums text-white/30">-</td>
            </tr>
            <tr className="border-b border-white/5 hover:bg-white/[0.02] transition-colors group">
              <td className="py-3 px-6 text-white/70 font-medium font-mono text-xs">CNTR 02 - CHINAS</td>
              <td className="py-3 px-4 text-right font-mono tabular-nums text-white/30">-</td>
              <td className="py-3 px-4 text-right font-mono tabular-nums text-white/50 group-hover:text-white/90">R$ 110.800</td>
              <td className="py-3 px-6 text-right font-mono tabular-nums text-white/30">-</td>
            </tr>
            <tr className="border-b border-white/[0.08] hover:bg-white/[0.02] transition-colors group">
              <td className="py-3 px-6 text-white/70 font-medium font-mono text-xs">NACIONAL - SC</td>
              <td className="py-3 px-4 text-right font-mono tabular-nums text-white/30">-</td>
              <td className="py-3 px-4 text-right font-mono tabular-nums text-white/30">-</td>
              <td className="py-3 px-6 text-right font-mono tabular-nums text-white/50 group-hover:text-white/90">R$ 113.680</td>
            </tr>
            <tr className="bg-[#000]">
              <td className="py-4 px-6 text-[#ededed] font-bold text-xs uppercase tracking-wider">Total Consolidado</td>
              <td className="py-4 px-4 text-right font-mono tabular-nums font-bold text-[#f43f5e]">R$ 55.000</td>
              <td className="py-4 px-4 text-right font-mono tabular-nums font-bold text-[#f43f5e]">R$ 110.800</td>
              <td className="py-4 px-6 text-right font-mono tabular-nums font-bold text-[#f43f5e]">R$ 113.680</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  const isDRE = activeTab === "dre";
  const mockMonths = ["Jan", "Fev", "Mar"];
  
  const renderCell = (monthIndex: number, collapsedValue: string, weeklyValues: string[]) => {
    const isExpanded = expandedMonths.has(monthIndex) && !isDRE;
    if (isExpanded) {
      return (
        <>
          <td className="py-3 px-2 text-center font-mono tabular-nums text-white/50 bg-white/[0.01] border-l border-white/[0.05]">{weeklyValues[0]}</td>
          <td className="py-3 px-2 text-center font-mono tabular-nums text-white/50 bg-white/[0.01]">{weeklyValues[1]}</td>
          <td className="py-3 px-2 text-center font-mono tabular-nums text-white/50 bg-white/[0.01]">{weeklyValues[2]}</td>
          <td className="py-3 px-2 text-center font-mono tabular-nums text-white/50 bg-white/[0.01] border-r border-white/[0.05] pr-4">{weeklyValues[3]}</td>
        </>
      );
    }
    
    return (
      <td 
        className={`py-3 px-4 text-center font-mono tabular-nums group-hover:bg-white/[0.01] transition-colors ${!isDRE ? "cursor-pointer" : ""}`} 
        onClick={() => !isDRE && toggleMonth(monthIndex)}
      >
        <span className={!isDRE ? "border-b border-dashed border-white/20 pb-0.5 text-white/70 group-hover:text-white" : "text-white/70 group-hover:text-white"}>
          {collapsedValue}
        </span>
      </td>
    );
  };

  return (
    <div className="border border-white/[0.08] rounded-xl overflow-hidden bg-[#050505] shadow-inner overflow-x-auto">
      <table className="w-full text-left text-sm border-collapse min-w-[600px]">
        <thead>
          <tr className="bg-black/40 border-b border-white/[0.08]">
            <th rowSpan={(expandedMonths.size > 0 && !isDRE) ? 2 : 1} className="py-3 px-6 font-medium text-white/40 min-w-[200px] sticky left-0 bg-black/40 z-10 align-middle">
              <div className="flex items-center justify-between">
                <span>Métricas ({isDRE ? "DRE" : "Fluxo"})</span>
              </div>
            </th>
            {mockMonths.map((m, i) => {
              const isExpanded = expandedMonths.has(i) && !isDRE;
              if (isExpanded) {
                return (
                  <th key={m} colSpan={4} className="py-2 px-4 text-sm font-bold text-white/90 text-center bg-indigo-900/30 border-l border-r border-indigo-500/30">
                    <div className="flex items-center justify-center gap-2">
                      <span className="uppercase tracking-wider font-mono">{m}</span>
                      <button onClick={() => toggleMonth(i)} className="text-indigo-400 hover:text-indigo-300 font-sans text-xs ml-2">[ - ]</button>
                    </div>
                  </th>
                );
              }
              return (
                <th 
                  key={m} 
                  rowSpan={(expandedMonths.size > 0 && !isDRE) ? 2 : 1}
                  className={`py-3 px-4 font-medium min-w-[120px] text-center align-middle ${!isDRE ? "cursor-pointer hover:bg-white/[0.02] transition-colors" : ""}`}
                  onClick={() => !isDRE && toggleMonth(i)}
                >
                  <span className="text-white/50">{m}</span> {!isDRE && <span className="text-white/20 text-xs ml-1">[+]</span>}
                </th>
              );
            })}
          </tr>
          {(expandedMonths.size > 0 && !isDRE) && (
            <tr className="bg-black/40 border-b border-white/[0.08]">
              {mockMonths.map((m, i) => {
                if (expandedMonths.has(i)) {
                  return (
                    <React.Fragment key={`${m}-weeks`}>
                      <th className="py-2 px-2 text-xs font-mono text-white/30 text-center bg-white/[0.02] border-l border-white/[0.05]">S1</th>
                      <th className="py-2 px-2 text-xs font-mono text-white/30 text-center bg-white/[0.02]">S2</th>
                      <th className="py-2 px-2 text-xs font-mono text-white/30 text-center bg-white/[0.02]">S3</th>
                      <th className="py-2 px-2 text-xs font-mono text-white/30 text-center bg-white/[0.02] border-r border-white/[0.05]">S4</th>
                    </React.Fragment>
                  );
                }
                return null;
              })}
            </tr>
          )}
        </thead>
        <tbody>
          <tr className="border-b border-white/5 hover:bg-white/[0.02] transition-colors group">
            <td className="py-3 px-6 text-white/80 font-medium sticky left-0 bg-[#050505] group-hover:bg-[#0a0a0a] z-10">{isDRE ? "Faturamento Bruto" : "(+) SALDO"}</td>
            {renderCell(0, "R$ 125.000", ["31.250", "31.250", "31.250", "31.250"])}
            {renderCell(1, "R$ 138.500", ["34.625", "34.625", "34.625", "34.625"])}
            {renderCell(2, "R$ 142.100", ["35.525", "35.525", "35.525", "35.525"])}
          </tr>
          <tr className="border-b border-white/5 hover:bg-white/[0.02] transition-colors group">
            <td className="py-3 px-6 text-white/60 sticky left-0 bg-[#050505] group-hover:bg-[#0a0a0a] z-10">{isDRE ? "Comissões" : "(+) APORTE"}</td>
            {renderCell(0, "R$ 18.750", ["0", "18.750", "0", "0"])}
            {renderCell(1, "R$ 20.775", ["0", "0", "20.775", "0"])}
            {renderCell(2, "R$ 21.315", ["10.000", "0", "0", "11.315"])}
          </tr>
          <tr className="border-b border-white/5 hover:bg-white/[0.02] transition-colors group">
            <td className="py-3 px-6 text-white/60 sticky left-0 bg-[#050505] group-hover:bg-[#0a0a0a] z-10">{isDRE ? "Frete" : "(+) EMPRÉSTIMO"}</td>
            {renderCell(0, "R$ 6.250", ["0", "0", "6.250", "0"])}
            {renderCell(1, "R$ 6.925", ["0", "0", "0", "6.925"])}
            {renderCell(2, "R$ 7.105", ["7.105", "0", "0", "0"])}
          </tr>
          <tr className="border-b border-white/5 hover:bg-white/[0.02] transition-colors group bg-white/[0.01]">
            <td className="py-3 px-6 text-[#4ade80] font-medium sticky left-0 bg-[#070907] group-hover:bg-[#0a0c0a] z-10">{isDRE ? "Faturamento Líquido" : "(-) Operações"}</td>
            {renderCell(0, "R$ 100.000", ["0", "100.000", "0", "0"])}
            {renderCell(1, "R$ 110.800", ["50.000", "0", "60.800", "0"])}
            {renderCell(2, "R$ 113.680", ["0", "113.680", "0", "0"])}
          </tr>
          <tr className="border-b border-white/[0.08] hover:bg-white/[0.02] transition-colors group">
            <td className="py-3 px-6 text-white/60 sticky left-0 bg-[#050505] group-hover:bg-[#0a0a0a] z-10">{isDRE ? "Custos Fixos / Impostos" : "(-) DESPESAS"}</td>
            {renderCell(0, "R$ 45.000", ["11.250", "11.250", "11.250", "11.250"])}
            {renderCell(1, "R$ 48.000", ["12.000", "12.000", "12.000", "12.000"])}
            {renderCell(2, "R$ 49.500", ["12.375", "12.375", "12.375", "12.375"])}
          </tr>
          <tr className="hover:bg-white/[0.02] transition-colors group bg-[#000]">
            <td className="py-4 px-6 text-white font-bold sticky left-0 bg-[#000] group-hover:bg-[#030303] z-10">{isDRE ? "Lucro Líquido Real" : "Saldo Final"}</td>
            {renderCell(0, "R$ 55.000", ["15.000", "20.000", "5.000", "15.000"])}
            {renderCell(1, "R$ 62.800", ["20.000", "12.800", "10.000", "20.000"])}
            {renderCell(2, "R$ 64.180", ["14.180", "20.000", "20.000", "10.000"])}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
