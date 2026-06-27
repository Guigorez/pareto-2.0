"use client";

import React, { useState } from "react";
import { 
  TrendingUp, TrendingDown, Search, Plus, MoreVertical, 
  Settings, ArrowRight, Box, Filter, Download, Zap, Grid, List, ChevronRight, BarChart2, Calendar
} from "lucide-react";

// Fake Data for all layouts
const FAKE_KPIS = [
  { label: "META VENDAS", value: "85.200", trend: "+12%", positive: true },
  { label: "ESTOQUE INICIAL", value: "22.050", trend: "-5%", positive: false },
  { label: "COMPRAS PLANEJADAS", value: "65.400", trend: "+8%", positive: true },
  { label: "RUPTURAS", value: "0", trend: "0", positive: true },
];

const FAKE_TABS = ["Fritadeiras", "Liquidificadores", "Fornos Elétricos", "Micro-ondas", "Batedeiras"];

const FAKE_PRODUCTS = [
  { name: "Fritadeira AF-31", sku: "5018", volts: "127V" },
  { name: "Fritadeira AF-31", sku: "5019", volts: "220V" },
  { name: "Fritadeira Pro 4.5L", sku: "5012", volts: "127V" },
  { name: "Fritadeira Pro 4.5L", sku: "5013", volts: "220V" },
  { name: "Fritadeira Max 8L", sku: "5055", volts: "Bivolt" },
];

const FAKE_MONTHS = ["jan/26", "fev/26", "mar/26", "abr/26", "mai/26", "jun/26"];

export default function SandboxPage() {
  const [activeLayout, setActiveLayout] = useState(0);
  const layouts = [
    "1. Vercel Classic",
    "2. The Terminal (Dense)",
    "3. Data Grid Focus (Minimal)",
    "4. Aggregated Horizon (New)",
    "5. Ultra-Compact Inline (New)"
  ];

  return (
    <div className="min-h-screen bg-[#000000] text-[#ededed] font-sans selection:bg-white/10">
      
      {/* Sandbox Controls - Fixed at Top */}
      <div className="sticky top-0 z-50 bg-[#000]/80 backdrop-blur-md border-b border-white/10 p-4">
        <div className="max-w-[1400px] mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">S&OP UI Sandbox (Round 2)</h1>
            <p className="text-xs text-white/50">Você selecionou 1, 2 e 5. Aqui estão eles + 2 novos!</p>
          </div>
          <div className="flex gap-2">
            {layouts.map((layout, idx) => (
              <button
                key={layout}
                onClick={() => setActiveLayout(idx)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  activeLayout === idx 
                    ? "bg-[#ededed] text-black" 
                    : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
                }`}
              >
                {layout}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="p-8 max-w-[1400px] mx-auto animate-in fade-in duration-500 pb-32">
        {activeLayout === 0 && <Layout1Classic />}
        {activeLayout === 1 && <Layout2Terminal />}
        {activeLayout === 2 && <Layout3GridFocus />}
        {activeLayout === 3 && <Layout4Aggregated />}
        {activeLayout === 4 && <Layout5CompactInline />}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// LAYOUT 1: VERCEL CLASSIC (Antigo Layout 1)
// ----------------------------------------------------------------------
function Layout1Classic() {
  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold tracking-tight">Planejamento S&OP</h2>
        <div className="flex items-center gap-2">
          <button className="border border-white/10 px-3 py-1.5 rounded-md text-xs hover:bg-white/5 text-white/80 flex items-center transition-colors">
            <Calendar className="w-3 h-3 mr-2 text-white/50" /> Selecionar Data
          </button>
          <button className="border border-white/10 px-3 py-1.5 rounded-md text-xs hover:bg-white/5 text-white/80 flex items-center transition-colors">
            <Plus className="w-3 h-3 mr-2 text-white/50" /> Adicionar Meses
          </button>
          <button className="bg-white/10 px-3 py-1.5 rounded-md text-xs hover:bg-white/20 text-white flex items-center transition-colors">
            <Download className="w-3 h-3 mr-2" /> Exportar Compras
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="flex border border-white/[0.08] rounded-md bg-[#0a0a0a] shadow-sm">
        {FAKE_KPIS.map((kpi, i) => (
          <div key={i} className="flex-1 p-5 border-r border-white/[0.08] last:border-r-0">
            <div className="text-white/40 text-[10px] uppercase tracking-wider font-semibold mb-2">{kpi.label}</div>
            <div className={`text-2xl font-mono tracking-tight ${
              i === 0 ? "text-[#0070f3]" : // Azul para Meta
              i === 1 ? "text-[#ededed]" : // Branco para Estoque
              i === 2 ? "text-[#10b981]" : // Verde para Compras
              "text-[#f59e0b]" // Laranja para Rupturas
            }`}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Main Panel */}
      <div className="border border-white/[0.08] rounded-md bg-[#0a0a0a] overflow-hidden shadow-xl">
        {/* Tabs & Toolbar */}
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#050505] pr-4">
          <div className="flex items-center px-2 h-14 overflow-x-auto">
            {FAKE_TABS.map((tab, i) => (
              <div key={tab} className={`px-4 h-full flex items-center cursor-pointer border-b-2 transition-colors shrink-0 ${
                i === 0 ? "border-[#ededed] text-[#ededed]" : "border-transparent text-white/50 hover:text-white"
              }`}>
                <span className="text-sm font-medium">{tab}</span>
              </div>
            ))}
            <button className="ml-2 border border-white/10 px-3 py-1.5 rounded-lg text-xs hover:bg-white/5 text-white/70 flex items-center shrink-0">
              <Plus className="w-3 h-3 mr-1" /> Produto
            </button>
          </div>
          <div className="flex items-center gap-3 shrink-0 pl-4 border-l border-white/[0.08]">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
              <input placeholder="Buscar SKU..." className="bg-[#000] border border-white/10 rounded-lg pl-9 pr-3 py-1.5 text-sm outline-none focus:border-white/30 text-white" />
            </div>
            <button className="bg-[#ededed] text-black px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-white transition-colors">
              Salvar
            </button>
          </div>
        </div>

        {/* Grid */}
        <div className="overflow-x-auto">
          <div className="flex bg-[#050505] border-b border-white/[0.08]">
            <div className="w-72 shrink-0 p-4 border-r border-white/5 text-white/40 text-[10px] uppercase tracking-wider font-semibold">Produto</div>
            {FAKE_MONTHS.map(m => (
              <div key={m} className="flex-1 min-w-[120px] p-4 border-r border-white/5 text-center text-white/40 text-[10px] uppercase tracking-wider font-semibold">{m}</div>
            ))}
          </div>
          {FAKE_PRODUCTS.map((prod, idx) => (
            <div key={idx} className="flex border-b border-white/5 hover:bg-white/[0.02]">
              <div className="w-72 shrink-0 p-4 border-r border-white/5 flex flex-col justify-center">
                <div className="text-sm font-medium">{prod.name}</div>
                <div className="text-xs text-white/40 font-mono mt-1">{prod.sku} • {prod.volts}</div>
              </div>
              {FAKE_MONTHS.map((m, i) => (
                <div key={m} className="flex-1 min-w-[120px] border-r border-white/5 p-2 flex flex-col gap-1">
                  <div className="flex items-center justify-between px-2 py-1 bg-white/[0.03] rounded">
                    <span className="text-[9px] text-white/30">META</span>
                    <span className="text-xs font-mono">{Math.floor(Math.random() * 500) + 100}</span>
                  </div>
                  <div className="flex items-center justify-between px-2 py-1">
                    <span className="text-[9px] text-white/30">PROJ</span>
                    <span className={`text-xs font-mono ${i === 3 ? 'text-[#f43f5e]' : 'text-white/70'}`}>{Math.floor(Math.random() * 300)}</span>
                  </div>
                  <div className="flex items-center justify-between px-2 py-1 bg-white/[0.03] rounded border border-white/10">
                    <span className="text-[9px] text-[#0070f3]">COMPRA</span>
                    <span className="text-xs font-mono">{i > 1 ? Math.floor(Math.random() * 200) * 10 : 0}</span>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// LAYOUT 2: THE TERMINAL (DENSE) (Antigo Layout 2)
// ----------------------------------------------------------------------
function Layout2Terminal() {
  return (
    <div className="space-y-1 font-mono text-sm animate-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between bg-[#111] border border-white/10 p-2">
        <div className="flex gap-4">
          <span className="text-[#4ade80]">&gt;_ S&OP_MODULE</span>
          <span className="text-white/40">[{FAKE_TABS[0]}]</span>
        </div>
        <div className="flex gap-4 text-xs text-white/50">
          {FAKE_KPIS.map((kpi, i) => (
            <span key={i}>{kpi.label}: <span className="text-white">{kpi.value}</span></span>
          ))}
        </div>
      </div>

      <div className="flex items-center bg-[#0a0a0a] border border-white/10 p-2 text-xs gap-4 overflow-x-auto text-white/40">
        {FAKE_TABS.map((tab, i) => (
          <span key={tab} className={`cursor-pointer hover:text-white ${i===0 ? "text-[#ededed] bg-white/10 px-2 rounded" : ""}`}>
            {i===0 ? "*/" : "./"}{tab}
          </span>
        ))}
      </div>

      <div className="border border-white/10 bg-[#050505] overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-white/10 bg-[#111]">
              <th className="p-2 text-white/40 font-normal w-64">SKU / PRODUCT</th>
              {FAKE_MONTHS.map(m => (
                <th key={m} className="p-2 text-white/40 font-normal text-center min-w-[120px]">{m.toUpperCase()}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FAKE_PRODUCTS.map((prod, idx) => (
              <tr key={idx} className="border-b border-white/5 hover:bg-white/5">
                <td className="p-2 border-r border-white/5">
                  <div className="text-[#ededed]">{prod.sku}</div>
                  <div className="text-white/40 text-xs">{prod.name} ({prod.volts})</div>
                </td>
                {FAKE_MONTHS.map((m, i) => {
                  const meta = Math.floor(Math.random() * 500) + 100;
                  const proj = Math.floor(Math.random() * 300) - (i===2 ? 50 : 0);
                  const cmp = i > 1 ? 500 : 0;
                  return (
                    <td key={m} className="p-0 border-r border-white/5 align-top">
                      <div className="grid grid-cols-2 text-xs p-1 border-b border-white/5">
                        <span className="text-white/30">MTA:</span> <span className="text-right text-[#ededed]">{meta}</span>
                      </div>
                      <div className="grid grid-cols-2 text-xs p-1 border-b border-white/5">
                        <span className="text-white/30">EST:</span> <span className={`text-right ${proj < 0 ? 'text-[#f43f5e]' : 'text-white/60'}`}>{proj}</span>
                      </div>
                      <div className="grid grid-cols-2 text-xs p-1 bg-white/[0.02]">
                        <span className="text-[#0070f3] opacity-60">CMP:</span> 
                        <input className="text-right text-[#0070f3] bg-transparent outline-none w-full" defaultValue={cmp} />
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// LAYOUT 3: DATA GRID FOCUS (Antigo Layout 5)
// ----------------------------------------------------------------------
function Layout3GridFocus() {
  return (
    <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between pb-4 border-b border-white/10">
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-medium">S&OP Master Data</h2>
          <div className="h-4 w-px bg-white/20" />
          <select className="bg-transparent border-none outline-none text-white/70 font-medium cursor-pointer">
            {FAKE_TABS.map(tab => <option key={tab} className="bg-black">{tab}</option>)}
          </select>
        </div>
        <div className="flex gap-2">
           <button className="bg-white text-black px-4 py-1.5 rounded text-sm font-semibold hover:bg-white/90">Gravar Dados</button>
        </div>
      </div>

      <div className="border border-white/10 bg-[#050505] rounded-xl overflow-hidden">
        <div className="grid grid-cols-[300px_repeat(6,minmax(150px,1fr))]">
          <div className="bg-[#111] p-3 text-[10px] uppercase font-semibold tracking-wider text-white/40 border-b border-white/10 border-r">
            Cód / Descrição
          </div>
          {FAKE_MONTHS.map(m => (
            <div key={m} className="bg-[#111] p-3 text-[10px] uppercase font-semibold tracking-wider text-white/40 border-b border-white/10 border-r last:border-r-0 text-center">
              {m}
            </div>
          ))}
          
          {FAKE_PRODUCTS.map((prod, idx) => (
            <React.Fragment key={idx}>
              <div className="p-4 border-b border-white/10 border-r flex flex-col justify-center bg-[#0a0a0a]">
                 <span className="font-medium text-sm">{prod.name}</span>
                 <span className="font-mono text-xs text-white/40 mt-1">{prod.sku} - {prod.volts}</span>
              </div>
              
              {FAKE_MONTHS.map((m, i) => (
                <div key={m} className="p-0 border-b border-white/10 border-r last:border-r-0 flex flex-col bg-[#050505]">
                  <div className="flex-1 border-b border-white/5 p-2 flex items-center justify-between group">
                    <span className="text-[10px] text-white/30 uppercase tracking-widest">Meta</span>
                    <input className="w-16 text-right bg-transparent border-none outline-none font-mono text-sm text-[#ededed] opacity-70 focus:opacity-100" defaultValue={Math.floor(Math.random()*500)} />
                  </div>
                  <div className="flex-1 border-b border-white/5 p-2 flex items-center justify-between bg-white/[0.02]">
                    <span className="text-[10px] text-white/30 uppercase tracking-widest">Est</span>
                    <span className="font-mono text-sm text-white/50">{Math.floor(Math.random()*300)}</span>
                  </div>
                  <div className="flex-1 p-2 flex items-center justify-between group">
                    <span className="text-[10px] text-white/30 uppercase tracking-widest">Cmp</span>
                    <input className="w-16 text-right bg-transparent border-none outline-none font-mono text-sm text-[#0070f3] opacity-70 focus:opacity-100" defaultValue={0} />
                  </div>
                </div>
              ))}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// LAYOUT 4: AGGREGATED HORIZON (NOVO)
// Traz uma visão totalizadora da família no topo da tabela, ajudando
// a entender o impacto macro antes de descer para o nível do SKU.
// ----------------------------------------------------------------------
function Layout4Aggregated() {
  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Família: Fritadeiras</h2>
          <p className="text-sm text-white/50 mt-1">Visão Agregada + SKU (Jan/26 - Jun/26)</p>
        </div>
        <button className="bg-[#ededed] text-black px-4 py-2 rounded-lg text-sm font-semibold hover:bg-white transition-colors">
          Salvar
        </button>
      </div>

      <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl">
        {/* Aggregated Total Row - Pinned at top */}
        <div className="bg-[#050505] border-b border-white/[0.08] flex">
          <div className="w-72 shrink-0 p-6 border-r border-white/5 flex flex-col justify-center">
            <div className="flex items-center text-[#ededed] font-semibold text-lg">
              <BarChart2 className="w-5 h-5 mr-3 text-white/40" /> TOTAL FAMÍLIA
            </div>
            <div className="text-xs text-white/40 mt-1">Soma de todos os SKUs</div>
          </div>
          <div className="flex-1 flex overflow-x-auto">
            {FAKE_MONTHS.map((m, i) => (
              <div key={m} className="flex-1 min-w-[140px] p-4 border-r border-white/5 last:border-r-0 flex flex-col gap-2">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-white/40 text-center mb-1">{m}</div>
                <div className="flex justify-between items-center bg-white/[0.03] px-2 py-1 rounded">
                   <span className="text-[10px] text-white/40">META</span>
                   <span className="font-mono text-sm text-[#ededed]">{(Math.random()*1500 + 1000).toFixed(0)}</span>
                </div>
                <div className="flex justify-between items-center bg-[#0070f3]/10 px-2 py-1 rounded border border-[#0070f3]/20">
                   <span className="text-[10px] text-[#0070f3]">COMPRAS</span>
                   <span className="font-mono text-sm text-[#0070f3] font-semibold">{(Math.random()*800).toFixed(0)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Individual Products */}
        <div className="flex bg-[#111] border-b border-white/[0.08]">
          <div className="w-72 shrink-0 px-6 py-2 border-r border-white/5 text-white/40 text-[10px] uppercase tracking-wider font-semibold">Detalhamento por Produto</div>
        </div>
        
        <div className="overflow-x-auto">
          {FAKE_PRODUCTS.map((prod, idx) => (
            <div key={idx} className="flex border-b border-white/5 hover:bg-white/[0.02]">
              <div className="w-72 shrink-0 p-4 border-r border-white/5 flex flex-col justify-center">
                <div className="text-sm font-medium">{prod.name}</div>
                <div className="text-xs text-white/40 font-mono mt-1">{prod.sku} • {prod.volts}</div>
              </div>
              <div className="flex-1 flex">
                {FAKE_MONTHS.map((m, i) => (
                  <div key={m} className="flex-1 min-w-[140px] border-r border-white/5 p-2 flex flex-col justify-center gap-1.5">
                    <div className="flex items-center justify-between px-2">
                      <span className="text-[10px] text-white/30">MTA</span>
                      <input className="w-16 text-right font-mono text-sm bg-transparent border-b border-transparent focus:border-[#ededed] outline-none text-[#ededed]" defaultValue={Math.floor(Math.random() * 500)} />
                    </div>
                    <div className="flex items-center justify-between px-2">
                      <span className="text-[10px] text-white/30">EST</span>
                      <span className="font-mono text-sm text-white/50">{Math.floor(Math.random() * 300)}</span>
                    </div>
                    <div className="flex items-center justify-between px-2 bg-white/[0.02] rounded py-0.5">
                      <span className="text-[10px] text-[#0070f3]">CMP</span>
                      <input className="w-16 text-right font-mono text-sm bg-transparent border-b border-transparent focus:border-[#0070f3] outline-none text-[#0070f3]" defaultValue={0} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// LAYOUT 5: ULTRA-COMPACT INLINE (NOVO)
// Soluciona o problema vertical. Todos os 3 inputs (Meta, Estoque, Compra)
// ficam na mesma linha ou extremamente colados para caber dezenas de 
// produtos na mesma tela sem rolar para baixo.
// ----------------------------------------------------------------------
function Layout5CompactInline() {
  return (
    <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-700">
      
      {/* Header Compacto */}
      <div className="flex items-center justify-between bg-[#0a0a0a] border border-white/10 rounded-xl p-3">
        <div className="flex items-center gap-6">
          <h2 className="text-lg font-semibold tracking-tight">S&OP</h2>
          <div className="flex bg-[#050505] p-1 rounded-lg border border-white/10">
             {FAKE_TABS.slice(0,3).map((tab, i) => (
               <button key={tab} className={`px-4 py-1 text-xs rounded-md font-medium ${i===0 ? 'bg-white/10 text-white' : 'text-white/50'}`}>{tab}</button>
             ))}
          </div>
        </div>
        <button className="bg-[#ededed] text-black px-4 py-1.5 rounded-lg text-xs font-semibold hover:bg-white transition-colors">
          Salvar
        </button>
      </div>

      {/* Grid Inline */}
      <div className="border border-white/10 bg-[#050505] rounded-xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          
          {/* Header */}
          <div className="flex bg-[#0a0a0a] border-b border-white/10">
            <div className="w-64 shrink-0 p-3 border-r border-white/5 flex items-center">
              <span className="text-white/40 text-[10px] uppercase font-semibold">SKU / Produto</span>
            </div>
            {FAKE_MONTHS.map(m => (
              <div key={m} className="flex-1 min-w-[200px] border-r border-white/5">
                <div className="p-2 border-b border-white/5 text-center text-[10px] uppercase font-semibold text-white/50">{m}</div>
                <div className="flex text-[9px] uppercase font-semibold text-white/30 text-center">
                   <div className="flex-1 p-1">Meta</div>
                   <div className="flex-1 p-1 bg-white/[0.02]">Estoque</div>
                   <div className="flex-1 p-1 text-[#0070f3]/70">Compra</div>
                </div>
              </div>
            ))}
          </div>

          {/* Rows */}
          {FAKE_PRODUCTS.map((prod, idx) => (
            <div key={idx} className="flex border-b border-white/5 hover:bg-white/[0.02] transition-colors">
              <div className="w-64 shrink-0 p-3 border-r border-white/5 flex flex-col justify-center">
                <div className="text-sm font-medium text-[#ededed] leading-tight">{prod.name}</div>
                <div className="text-[10px] text-white/40 font-mono mt-0.5">{prod.sku} • {prod.volts}</div>
              </div>
              
              {FAKE_MONTHS.map((m, i) => (
                <div key={m} className="flex-1 min-w-[200px] border-r border-white/5 flex items-center p-1 gap-1">
                   {/* META */}
                   <div className="flex-1">
                      <input 
                        className="w-full text-center bg-[#111] border border-white/5 rounded-md py-1.5 font-mono text-xs text-[#ededed] outline-none focus:border-white/30 transition-colors" 
                        defaultValue={Math.floor(Math.random()*500)} 
                      />
                   </div>
                   
                   {/* ESTOQUE */}
                   <div className="flex-1 flex justify-center">
                      <div className="font-mono text-xs text-white/50 py-1.5">
                        {Math.floor(Math.random()*300)}
                      </div>
                   </div>

                   {/* COMPRA */}
                   <div className="flex-1">
                      <input 
                        className="w-full text-center bg-[#0070f3]/10 border border-[#0070f3]/20 rounded-md py-1.5 font-mono text-xs text-[#0070f3] outline-none focus:border-[#0070f3]/50 transition-colors" 
                        defaultValue={i > 1 ? 200 : 0} 
                      />
                   </div>
                </div>
              ))}
            </div>
          ))}

        </div>
      </div>
      
    </div>
  );
}
